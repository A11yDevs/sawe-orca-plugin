"""The probe of prova/, from the script to the page, over an Orca that is not there (orca_sim.mjs) and a person who does what is asked.

It proves that the probe tells a yes from a no, and that nothing private is reported. It says nothing of how the real Orca behaves."""
import contextlib
import io
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "prova"))
import prova  # noqa: E402

URL = "https://exemplo-secreto.org/pagina"


class Person:
    """Does in Orca what the script asks for, and answers what was seen."""

    def __init__(self, orca, **answers):
        self.orca, self.answers, self.asked = orca, {"notificação apareceu": True, **answers}, []

    def said(self, question):
        self.asked.append(question)
        does = [
            (r"Comece com o workspace B", ("focus", 1)), (r"Vá para o workspace A", ("focus", 0)), (r"Vá para o workspace B", ("focus", 1)),
            (r"Crie pelo Orca", ("create",)), (r"Remova pelo Orca", ("remove",)), (r"Peça ao agente", ("agent",)),
            (r"os dois painéis estiverem", ("window", 2)), (r"Quando terminar", ("click", "open")), (r"cole aqui", ("click", "copy")), (r"em uma só janela, e tecle", ("one",)),
        ]
        for pattern, action in does:
            if re.search(pattern, question):
                self.orca.does(*action)
        if found := re.search(r"Na (primeira|segunda) janela", question):
            window = int(found[1] == "segunda")
            self.orca.does("focus", (0, 2)[window], window)
            self.orca.does("click", "here", window)
        if "Endereço" in question:
            return URL
        return self.answers.get("colado", self.orca.does("world")["clipboard"]) if "cole aqui" in question else ""

    def yes(self, question, *, skips=False):
        self.asked.append(question)
        return next((answer for words, answer in self.answers.items() if words in question), True)


class Orca:
    def __init__(self, *wrong):
        self.calls = []
        self.process = subprocess.Popen(["node", str(ROOT / "test/orca_sim.mjs"), *wrong], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

    def _line(self, value):
        self.process.stdin.write(json.dumps(value) + "\n")
        self.process.stdin.flush()
        return json.loads(self.process.stdout.readline())

    def __call__(self, *words, timeout=60):
        self.calls.append(words)
        found = self._line({"cli": words})
        return found["code"], found["out"], found["out"]

    def does(self, *action):
        return self._line({"person": action})

    def close(self):
        self.process.stdin.close()
        self.process.wait(10)
        self.process.stdout.close()


class Probe(unittest.TestCase):
    def run_it(self, *questions, wrong=(), sleep=None, code=0, **answers):
        orca = Orca(*wrong)
        self.addCleanup(orca.close)
        person = Person(orca, **answers)
        out = io.StringIO()

        def slept(seconds):
            if seconds >= 60:
                orca.does("closed", seconds / 60)

        with (contextlib.redirect_stdout(out), mock.patch.object(prova.measure, "orca", orca), mock.patch.object(prova.measure, "said", person.said),
              mock.patch.object(prova.measure, "yes", person.yes), mock.patch.object(prova.time, "sleep", sleep or slept),
              mock.patch.object(prova.shutil, "which", lambda name: "/orca"), mock.patch.dict(prova.os.environ, clear=True),
              mock.patch.object(sys, "argv", ["prova.py", "--testar", *questions])):
            self.assertEqual(prova.main(), code)
        self.orca, self.person, self.all = orca, person, out.getvalue()
        self.report = self.all.split("=== Relatório")[1]
        return {one: re.search(rf"^{one}, .*: (sim|não|não testado)$", self.report, re.M)[1] for one in prova.QUESTIONS}

    def test_an_orca_that_does_what_it_says(self):
        self.assertEqual(self.run_it(), {one: "sim" for one in prova.QUESTIONS})
        self.assertIn("sem item, o worker continuou: não", self.report)
        self.assertIn("o painel recebeu: unavailable", self.report)
        self.assertIn("código sem clique: not_permitted", self.report)
        self.assertEqual(self.orca.does("world"), {"clipboard": self.orca.does("world")["clipboard"], "opened": [URL], "notified": 2, "loaded": 0})

    def test_nothing_private_is_reported(self):
        self.run_it()
        for word in ("segredo", "secreto", "ramo-", "/tmp", "::", "https://", "sawe-prova-"):
            self.assertNotIn(word, self.report)

    def test_only_the_cli_that_the_text_says(self):
        self.run_it()
        used = {" ".join(words[:3 if words[:2] == ("plugin", "dev") else 2]) for words in self.orca.calls}  # as its text tells the person
        self.assertEqual(used, {"--version", "plugin validate", "plugin dev load", "plugin dev request", "plugin open", "plugin restart", "plugin dev unload", "worktree list"})

    def test_each_no_is_told_from_a_yes(self):
        for question, wrong, answers in (
                ("OR-1", "no-events", {}), ("OR-2", "no-agent", {}), ("OR-2", "no-state", {}), ("OR-2", "two-agents", {}), ("OR-3", "paths", {}), ("OR-3", "no-folder", {}), ("OR-4", "opens-alone", {}), ("OR-4", "", {"pediu a sua confirmação": False}),
                ("OR-5", "no-copy", {}), ("OR-5", "", {"colado": "outro texto"}), ("OR-6", "all-stop", {}), ("OR-7", "", {"notificação apareceu": False}),
                ("OR-8", "stale", {}), ("OR-9", "one-focus", {"Cada um mostra": False}), ("OR-9", "one-focus", {})):
            with self.subTest(question, wrong=wrong, **answers):
                found = self.run_it(question, wrong=[wrong] if wrong else [], **answers)
                self.assertEqual({one for one, answer in found.items() if answer != "não testado"}, {question})
                self.assertEqual(found[question], "não")

    def test_what_was_skipped_or_not_seen_is_not_a_no(self):
        self.assertEqual(set(self.run_it(**{"Fazer esta agora": False}).values()), {"não testado"})
        for question, answers in (("OR-1", {"Criar e depois remover": False}), ("OR-4", {"abriu no navegador": None}), ("OR-7", {"notificação apareceu": None}),
                                  ("OR-6", {"fechado o tempo todo": False}), ("OR-5", {"trocar? Continuar": False, "Continuar?": False})):
            with self.subTest(question):
                self.assertEqual(self.run_it(question, **answers)[question], "não testado")

    def test_what_orca_asks_beyond_the_expected_is_never_approved(self):
        for wrong, why in (("asks-more", "permissões diferentes das previstas"), ("asks-unsaid", "não deu para conferir"), ("approved-more", "permissões diferentes das previstas")):
            with self.subTest(wrong):
                self.assertEqual(set(self.run_it("OR-3", wrong=[wrong]).values()), {"não testado"})
                self.assertIn(why, self.report)
                self.assertFalse([words for words in self.orca.calls if "--approve" in words or words[2:3] == ("request",)])
                self.assertEqual(self.orca.does("world")["loaded"], 0)

    def test_only_the_error_of_the_restart_counts(self):
        self.assertEqual(self.run_it("OR-8", wrong=["refused"])["OR-8"], "não testado")
        self.assertIn("motivo: o pedido do painel não chegou ao worker", self.report)
        self.assertFalse([words for words in self.orca.calls if words[1:2] == ("restart",)])
        self.assertEqual(self.run_it("OR-8", wrong=["other-error"])["OR-8"], "não testado")
        self.assertIn("o painel recebeu: action_failed", self.report)

    def test_without_the_item_in_sight_nobody_waits(self):
        for seen in (False, None):
            self.assertEqual(self.run_it("OR-6", **{"Apareceu Prova SAWE": seen})["OR-6"], "não testado")
            self.assertIn("motivo: o item não foi visto", self.report)
            self.assertNotIn("Esperando até", self.all)

    def test_a_plugin_that_stays_is_an_error(self):
        self.run_it("OR-3", wrong=["stays"], code=1)
        self.assertIn("retirado do Orca: não", self.report)
        self.assertIn("ATENÇÃO", self.report)

    def test_a_worker_that_takes_long_to_start_again(self):
        self.assertEqual(self.run_it("OR-8", wrong=["slow-start"])["OR-8"], "sim")
        self.assertIn("o painel recebeu: unavailable", self.report)

    def test_a_page_that_cannot_tell_is_not_a_no(self):
        self.assertEqual(self.run_it("OR-8", wrong=["mute"])["OR-8"], "não testado")
        self.assertIn("motivo: o painel não disse o que recebeu", self.report)

    def test_both_workers_alive_do_not_prove_the_item(self):
        self.assertEqual(self.run_it("OR-6", wrong=["none-stops"])["OR-6"], "não testado")
        self.assertIn("motivo: o worker sem item também continuou", self.report)
        for name in ("com", "sem"):
            self.assertIn(f"{name} item, o worker continuou: sim", self.report)

    def test_only_the_permissions_of_the_chosen_questions(self):
        kinds = lambda *chosen: [[one["kind"] for one in given["capabilities"]] for given in prova.manifests(set(chosen))]  # noqa: E731
        self.assertEqual(kinds("OR-4", "OR-5", "OR-8"), [[]])
        self.assertEqual(kinds("OR-1", "OR-3", "OR-9"), [["workspace:read"]])
        self.assertEqual(kinds(*prova.QUESTIONS), [["agent:read", "notifications:show", "workspace:read"], [], []])
        com, sem = prova.manifests({"OR-6"})
        self.assertNotIn("events", com["contributes"])  # an event would wake the worker
        self.assertEqual({key for key in com["contributes"] if com["contributes"][key] != sem["contributes"].get(key)}, {"statusBarItems"})

    def test_not_approved_and_interrupted_are_taken_out(self):
        self.run_it("OR-1", **{"Aprovar": False})
        self.assertIn("interrompido: sem aprovação", self.report)
        self.assertEqual(self.orca.does("world")["loaded"], 0)

        def stop(seconds):
            raise KeyboardInterrupt
        self.run_it("OR-1", sleep=stop)
        self.assertIn("interrompido: a pessoa parou", self.report)
        self.assertEqual(self.orca.does("world")["loaded"], 0)
        self.run_it("OR-6", sleep=stop)
        self.assertIn("a pessoa não esperou os 10 minutos", self.report)

    def test_nothing_is_called_without_asking(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.object(prova.measure, "orca", side_effect=AssertionError), mock.patch.object(sys, "argv", ["prova.py"]):
            self.assertEqual(prova.main(), 0)
        with contextlib.redirect_stdout(out), mock.patch.object(prova.measure, "orca", side_effect=AssertionError), mock.patch.object(prova.shutil, "which", lambda name: "/orca"), \
                mock.patch.object(sys, "argv", ["prova.py", "--testar"]):
            with mock.patch.dict(prova.os.environ, {"ORCA_PANE_KEY": "x"}):
                self.assertEqual(prova.main(), 1)
            with mock.patch.dict(prova.os.environ, clear=True), mock.patch.object(prova.measure, "yes", lambda question: False):
                self.assertEqual(prova.main(), 1)

    def test_the_plugin_has_no_process_file_or_network(self):
        text = "".join((ROOT / "prova/plugin" / name).read_text(encoding="utf-8") for name in ("worker.mjs", "panel.js", "panel.html"))
        self.assertEqual(re.findall(r"from '([^']+)'", text), ["node:crypto"])
        for word in ("child_process", "node:fs", "fetch(", "XMLHttpRequest", "WebSocket", "orca.storage", "'storage", "'terminal", "import("):
            self.assertNotIn(word, text)

    def test_an_address_is_public(self):
        self.assertTrue(prova.public(URL))
        for url in ("http://a.org", "https://", "https://eu:senha@a.org", "file:///x", "", "https://a.org/a b"):
            self.assertFalse(prova.public(url), url)


if __name__ == "__main__":
    unittest.main()
