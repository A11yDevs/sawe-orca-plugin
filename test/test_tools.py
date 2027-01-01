"""The scripts of the maintainer, with an Orca, a sawe and a person that are not there. Nothing is installed, and no network is used."""
import contextlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import accept  # noqa: E402
import measure  # noqa: E402


class Case(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name).resolve() / "teste"
        self.out = io.StringIO()
        self.enterContext(contextlib.redirect_stdout(self.out))

    def change(self, where, **names):
        for name, value in names.items():
            self.enterContext(mock.patch.object(where, name, value))

    def person(self, *answers):
        """What is typed, in this order. One more question than that is a failure."""
        given = iter(answers)
        self.questions = []
        self.change(measure, said=lambda question: (self.questions.append(question), next(given))[1])


class Orca:
    """The CLI, and the worker behind it, as far as the measure asks them."""

    def __init__(self, folder, **more):
        self.folder, self.calls, self.asked, self.association, self.generation = folder, [], [], None, 1
        self.settings = {"sawe": True, "folders": False, "config": True, "state": True}
        self.bases = {"config": str(folder / "config"), "state": str(folder / "estado")}
        self.workspace = {"focused": True, "matched": True, "remote": False}
        self.recognized, self.marks, self.unload = True, True, 0
        self.__dict__.update(more)

    def __call__(self, *words, timeout=60):
        self.calls.append(words[:3])
        if words[:3] == ("plugin", "dev", "request"):
            answer = self.request(words[4], json.loads(words[6]))
            text = json.dumps({"ok": True, "result": {"name": words[4], "result": answer}})
            return 0, text, text + "\num aviso"
        return (self.unload if words[:3] == ("plugin", "dev", "unload") else 0), "1.4.326", "1.4.326"

    def request(self, name, given):
        view = {"epoch": "e", "generation": self.generation, "context": f"c{self.generation}", "folders": self.bases, "association": self.association}
        if name == "environment":
            return {"settings": self.settings, "folders": True, "sawe": True, "workspace": self.workspace}
        if name == "associate":
            self.generation += 1
            self.association = {"profile": given["profile"], "target": given["target"]}
            return {**view, "association": self.association}
        if name == "ask":
            assert given["context"] == view["context"]  # without it, the worker has nothing to ask about
            self.asked.append(given["read"])
            if self.marks:
                (self.folder / "usada").touch()
            result = {"recognized": self.recognized, "why": None if self.recognized else "UNKNOWN_CONSUMER"} if given["read"] == "whoami" else {}
            return {"kind": "answer", "ms": 1, "answer": {"status": "ok", "result": result}}
        return view


class Measure(Case):
    def orca(self, **more):
        self.folder.mkdir(parents=True)
        orca = Orca(self.folder, **more)
        self.change(measure, orca=orca, seed=lambda *_: True)
        return orca

    def test_the_test_sawe_and_no_other(self):
        orca = self.orca()
        self.assertIsNone(measure.configured(self.folder))
        for more, words in (({"marks": False}, "não foi a sawe de teste"), ({"recognized": False}, "UNKNOWN_CONSUMER"),
                            ({"settings": {}}, "ainda não recebeu"), ({"settings": None, "workspace": None}, "ainda não recebeu"),
                            ({"workspace": {"focused": True, "matched": True, "remote": True}}, "workspace desta máquina")):
            with self.subTest(more), mock.patch.multiple(orca, **more):
                self.assertIn(words, measure.configured(self.folder))

    def test_with_the_folders_of_the_coordinator_nothing_is_asked_or_associated(self):
        orca = self.orca(bases={"config": "/home/x/.config", "state": "/home/x/.local/state"}, association={"profile": "real", "target": "A/B#1"})
        self.assertIn("não são as da sawe de teste", measure.configured(self.folder))
        self.assertEqual((orca.asked, orca.association), ([], {"profile": "real", "target": "A/B#1"}))

    def test_whoever_stops_is_not_measured(self):
        orca = self.orca(settings={})
        self.person("parar")
        report = {}
        measure.measure(report, self.folder)
        self.assertEqual(report["interrompido"], "a pessoa parou a medida")
        self.assertEqual(orca.asked, [])

    def test_the_whole_measure(self):
        orca = self.orca()
        self.person("abc", "#12", "sim", "não testei", "não", "sim")
        report = {}
        measure.measure(report, self.folder)
        self.assertEqual(orca.asked, ["whoami", "whoami", "doctor", "context", "context", "context"])
        self.assertEqual(orca.association, {"profile": measure.PROFILE, "target": f"{measure.REPOSITORY}#12"})
        self.assertEqual([report[one] for one in list(report)[-4:]], [True, None, False, True])
        self.assertNotIn("#12", json.dumps(report))

    def test_an_interruption_unloads_and_says_if_it_could_not(self):
        orca = self.orca(unload=1)
        self.change(measure, ready=lambda _: True, yes=lambda *_, **__: True, asked=mock.Mock(side_effect=KeyboardInterrupt))
        self.enterContext(mock.patch("shutil.which", return_value="/x"))
        self.enterContext(mock.patch.object(sys, "argv", ["measure.py", "--testar", str(self.folder)]))
        with self.assertRaises(KeyboardInterrupt):
            measure.main()
        self.assertIn(("plugin", "dev", "unload"), orca.calls)
        self.assertIn("ATENÇÃO", self.out.getvalue())

    def made(self, mark):
        for one in ("fonte/.git", "venv"):
            (self.folder / one).mkdir(parents=True)
        (self.folder / "sawe").touch()
        if mark:
            (self.folder / "preparada").write_text(mark)

    def test_a_test_sawe_of_another_commit_is_not_used(self):
        done = []
        self.change(measure, python=lambda: "/py", install=lambda folder, *_: (folder.mkdir(), done.append(folder)))
        for mark in ("outro", None):
            self.made(mark)
            self.assertFalse(measure.ready(self.folder))
            self.person("não")
            self.assertEqual(measure.prepare(self.folder), 1)
            self.assertTrue((self.folder / "sawe").exists())
            self.person("sim")
            self.assertEqual(measure.prepare(self.folder), 0)
            self.assertFalse((self.folder / "sawe").exists())
            self.folder.rmdir()
        self.assertEqual(len(done), 2)
        self.made(measure.MARK)
        self.person()
        self.assertEqual((measure.prepare(self.folder), len(done)), (0, 2))

    def test_a_folder_of_somebody_else_stays(self):
        self.folder.mkdir()
        (self.folder / "meu.txt").touch()
        self.person()
        self.assertEqual(measure.prepare(self.folder), 1)
        self.assertTrue((self.folder / "meu.txt").exists())

    def test_an_installation_that_fails_leaves_nothing(self):
        def install(folder, *_):
            folder.mkdir()
            raise OSError
        self.change(measure, python=lambda: "/py", install=install)
        self.assertEqual(measure.prepare(self.folder), 1)
        self.assertFalse(self.folder.exists())

    def test_a_python_without_venv_does_not_serve(self):
        ran = lambda words, **_: mock.Mock(returncode=int(words[0] != "/bin/python3.12"))  # noqa: E731
        self.enterContext(mock.patch("subprocess.run", ran))
        self.enterContext(mock.patch("shutil.which", lambda name, path: f"/bin/{name}"))
        self.assertEqual(measure.python(), "/bin/python3.12")

    def test_a_journal_that_was_not_read_is_not_told_as_there(self):
        def told(**journal):
            return measure.told({"kind": "answer", "ms": 1, "answer": {"status": "ok", "result": {"now": {}, "sources": {"journal": journal}}}})
        self.assertIn("há journal: sim", told(status="read"))
        self.assertIn("há journal: não,", told(status="read", why="there is no journal yet"))
        self.assertIn("há journal: não lido", told(status="unavailable"))


class Accept(Case):
    COMBINATION = {"Versão e commit do plugin": "0.0.1, abc"}

    def setUp(self):
        super().setUp()
        self.folder.mkdir()
        self.asked = []
        self.change(accept, SAVED=self.folder / ".aceite.json", combination=lambda _: dict(self.COMBINATION), query=self.query, commit=lambda _: "abc com mudanças")
        self.enterContext(mock.patch("shutil.which", return_value="/x"))
        self.change(accept, plugins=lambda: None)

    def query(self, profile, name, value):
        self.asked.append((profile, name))
        return {"status": "ok", "result": {
            "recognized": True, "now": {"next": "merge", "next_kind": "action"},
            "operations": {"status": "recorded", "items": [{"id": "op_1", "recorded_state": "committed"}]}, "reduced": {"operations": ["op_2"]}}}

    def main(self, *words, person=()):
        self.person(*person)
        self.out.seek(0)
        self.out.truncate()
        with mock.patch.object(sys, "argv", ["accept.py", *words]):
            code = accept.main()
        return code, self.out.getvalue()

    def test_the_document_has_the_whole_script(self):
        script = accept.steps()
        self.assertEqual([one["name"] for one in script], [*(f"I{n}" for n in range(1, 5)), *(f"N{n}" for n in range(1, 6)), *(str(n) for n in range(1, 13)),
                                                          *(f"P{n}" for n in range(1, 20)), "13", "14"])
        for one in script:
            self.assertTrue(one["todo"].startswith("**Onde:** ") and one["action"] and one["question"].endswith("?"), one)

    def test_each_step_is_told_with_the_values_ready_to_copy(self):
        _, out = self.main(person=["demo", "A/B#1", *["sim"] * 8, "", *["sim"] * 11, "", "sim", "", *["sim"] * 19, *["", "sim"] * 2])
        self.assertIn(f"\n    orca plugin dev unload {accept.FOLDER}\n", out)
        self.assertIn("--perfil", out)
        self.assertIn("--operacao A/B#1\n", out)
        steps = out.split("=== Relatório")[0]
        self.assertNotRegex(steps, r"\{\w+\}|\*\*|```")
        self.assertIn('\'{"target":"A/B#1","compact":true}\'', steps)

    def test_the_answers_stay_while_the_plugin_is_the_same(self):
        repository = self.folder / "plugin"
        (repository / "src").mkdir(parents=True)

        def git(*words):
            return subprocess.run(["git", "-C", str(repository), "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", *words],
                                  check=True, capture_output=True, text=True).stdout.strip()

        def write(name, text):
            (repository / name).write_text(text)
            git("add", ".")
            git("commit", "-qm", name)
            return git("rev-parse", "HEAD")
        git("init", "-q")
        for name in ("orca-plugin.json", "package.json"):
            write(name, "{}")
        first = write("src/a.js", "1")
        self.change(accept, FOLDER=repository)
        self.assertEqual(accept.accepted(""), first)
        write("roteiro.md", "outro texto")
        self.assertEqual(accept.accepted(f"0.0.1, {first}"), first)
        self.assertNotEqual(accept.accepted("0.0.1, commit desconhecido"), first)
        last = write("src/a.js", "2")
        self.assertEqual(accept.accepted(f"0.0.1, {first}"), last)
        (repository / "src/a.js").write_text("3")
        self.assertEqual(accept.accepted(f"0.0.1, {last}"), last + accept.CHANGED)
        git("checkout", "-q", "src/a.js")
        self.assertEqual(accept.accepted(""), last)
        (repository / "src/novo.js").write_text("4")  # still unknown to git
        self.assertEqual(accept.accepted(f"0.0.1, {last}"), last + accept.CHANGED)

    def test_it_stops_goes_on_and_ends(self):
        code, out = self.main(person=["demo", "A/B#1", "sim", "sim", "talvez", "sim", *["sim"] * 5, "", "sim", "parar"])
        self.assertEqual(code, 0)
        self.assertIn("sawe-orca-plugin@abc\n", out)
        self.assertIn("Operação op_1: committed", out)
        self.assertIn("Mais 1 terminadas", out)
        self.assertIn("10 de 42 passaram", out)
        saved = accept.SAVED.read_text()
        for private in ("demo", "A/B#1", str(Path.home())):
            self.assertNotIn(private, saved)
            self.assertNotIn(private, out.split("=== Relatório")[1])
        # goes on at the second one; 11 and 12 wait until what they changed is undone
        code, out = self.main(person=["demo", "A/B#1", *["sim"] * 10, "", "sim", "", *["sim"] * 19, *["", "sim"] * 2])
        self.assertIn("Conferência 2 de 14", out)
        self.assertNotIn("Conferência 1 de 14", out)
        self.assertIn("O que a 0.2.0 traz no uso, passo 19 de 19", out)
        self.assertIn("**Aceito nesta combinação:**", out)
        self.assertNotIn("O que a 0.2.0 traz, passo", out)
        code, out = self.main("--refazer", "5", person=["demo", "A/B#1", "não", "piscou | uma vez"])
        self.assertIn("**Não aceito:** 1 de 42", out)
        self.assertIn("| não | piscou \\| uma vez |", out)

    def test_another_combination_does_not_take_the_answers(self):
        self.main(person=["demo", "A/B#1", "sim", "parar"])
        self.change(accept, combination=lambda _: {"Versão e commit do plugin": "0.0.1, def"})
        code, _ = self.main(person=["não"])
        self.assertEqual((code, len(accept.load()["answers"])), (1, 1))
        code, out = self.main(person=["sim", "demo", "A/B#1", "parar"])
        self.assertIn("0 de 42 passaram", out)

    def test_while_the_settings_are_those_of_the_test_a_yes_of_before_stays(self):
        self.installed()  # the three fields are not those of the terminal
        for more, asked in ((("N1",), False), (("N1", "N5"), True), ((), False)):
            state = {"combination": {accept.PLUGIN: "0.0.1, abc"}, "answers": {"I2": {"answer": "sim"}, **{one: {"answer": "sim"} for one in more}}, "testing": True}
            accept.recheck(state)
            self.assertEqual("I2" not in state["answers"], asked, more)
        state = {"combination": {accept.PLUGIN: "0.0.1, abc"}, "answers": {"I2": {"answer": "sim"}}}  # N1 was never shown
        accept.recheck(state)
        self.assertNotIn("I2", state["answers"])

    def test_whoever_stops_in_the_first_step_of_the_test_may_have_changed_the_settings(self):
        self.main(person=["demo", "A/B#1", *["sim"] * 3, "parar"])  # shown, and not answered
        self.assertNotIn("N1", accept.load()["answers"])
        self.assertTrue(accept.load()["testing"])

    def test_no_answer_is_no_yes(self):
        code, out = self.main(person=["demo", "A/B#1", *["não testei"] * 8, "", *["não testei"] * 31, *["", "não testei"] * 2])
        self.assertIn("**Incompleto:** 1 de 42 passaram, 41 não", out)
        self.assertEqual(self.main("--relatorio")[1].count("| não testei |"), 41)

    def installed(self, commit="abc", status="running", testing=False, **settings):
        """Um Orca com o SAWE instalado e estas preferências."""
        data = self.folder / "orca/plugins-data/a11ydevs.sawe"
        data.mkdir(parents=True, exist_ok=True)
        (data / "settings.json").write_text(json.dumps(settings))
        self.enterContext(mock.patch.dict("os.environ", {"ORCA_USER_DATA_PATH": str(self.folder / "orca")}))
        found = [{"pluginKey": "a11ydevs.sawe", "isDev": False, "status": status, "source": {"resolvedCommit": commit}}]
        self.change(accept, plugins=lambda: [*found, *([{"pluginKey": "local.sawe", "isDev": True}] if testing else [])], code=lambda one: one)

    def test_a_yes_that_is_not_so_does_not_go_on(self):
        config, state = accept.bases()
        right = {"sawe": "/x", "config": config, "state": state}
        self.main(person=["demo", "A/B#1", "sim", "sim", "parar"])
        self.installed()  # as preferências foram para a versão de teste
        code, out = self.main(person=["demo", "A/B#1", "sim", "não testei", "não", "parar"])
        self.assertIn("O passo 2 de instalar tinha sim", out)
        self.assertEqual(out.split("=== Relatório")[0].count("Caminho da sawe está vazio"), 3)  # no passo 2, depois do sim, e no 3
        self.assertEqual([accept.load()["answers"][one]["answer"] for one in ("I1", "I2", "I3")], ["sim", "não testei", "não"])
        note = accept.load()["answers"]["I2"]["note"]
        self.assertIn("Caminho da sawe está vazio; Pasta-base de configuração está vazio", note)
        self.assertNotIn("/", note)
        self.installed(**{**right, "state": "/outra"})
        self.assertIn("Pasta-base de estado é outro: /outra", accept.checked("I2", {**right, "estado": state}, "")[1][0])
        self.installed(**right)
        accept.SAVED.unlink()
        # the third one is of the person: the file does not say what the panel read
        code, out = self.main(person=["demo", "A/B#1", "sim", "parar"])
        self.assertEqual(out.count("Conferi sozinho: está certo."), 3)
        self.assertIn("As duas pastas são essas?", " ".join(self.questions))
        self.assertIn("4 de 42 passaram", out)
        # whoever stops after undoing stops there
        code, out = self.main("--refazer", "11", person=["demo", "A/B#1", *["sim"] * 5, "", *["sim"] * 11, "parar"])
        self.assertNotIn("Conferência 12", out)

    def test_a_preference_is_read_as_the_plugin_reads_it(self):
        self.enterContext(mock.patch.dict("os.environ", {"HOME": str(self.folder)}))
        wanted = {"sawe": str(self.folder / "sawe"), "config": str(self.folder / "config"), "estado": str(self.folder / "estado")}
        self.installed(sawe="~/sawe", config=" ~/config ", state="~/estado")
        self.assertEqual(accept.checked("I2", wanted, ""), (True, []))
        self.assertEqual(accept.checked("I3", wanted, ""), (None, []))
        self.enterContext(contextlib.chdir(self.folder))
        self.installed(sawe="sawe", config="config", state="estado")
        for step in ("I2", "I3"):
            right, lacks = accept.checked(step, wanted, "")
            self.assertEqual((right, len(lacks)), (False, 3))
            self.assertIn("não é um caminho completo", lacks[0])
            self.assertNotIn(str(self.folder), accept.reason(lacks))

    def test_on_linux_the_folder_of_sawe_is_not_the_one_of_orca(self):
        self.change(sys, platform="linux")
        own = self.folder / "propria"
        for where, value in ((self.folder / ".config", "comum"), (own, "da pessoa")):
            with mock.patch.dict("os.environ", {"HOME": str(self.folder), "XDG_CONFIG_HOME": str(own), "ORCA_USER_DATA_PATH": ""}):
                self.assertNotEqual((accept.preferences("x") or {}).get("sawe"), value)
                (where / "orca/plugins-data/x").mkdir(parents=True)
                (where / "orca/plugins-data/x/settings.json").write_text(json.dumps({"sawe": value}))
                self.assertEqual(accept.preferences("x"), {"sawe": value})

    def test_code_without_a_commit_is_not_the_installed_one(self):
        self.installed()
        state = {"combination": {accept.PLUGIN: f"0.0.1, abc{accept.CHANGED}"}}
        values = accept.expected(state)
        self.assertEqual(values["commit"], "abc")
        right, lacks = accept.checked("I1", values, "")
        self.assertIs(right, False)
        self.assertIn("mudanças sem commit", lacks[0])

    def test_which_copy_is_installed(self):
        for given, told in (({"commit": "def"}, "outro: def"), ({"status": "pending"}, "não o ativou"), ({"testing": True}, "versão de teste")):
            self.installed(**given)
            right, lacks = accept.checked("I1", {"commit": "abc"}, "")
            self.assertIs(right, False)
            self.assertIn(told, " ".join(lacks))
        self.installed(commit="def")
        self.change(accept, code=lambda _: "")  # uma cópia sem o git
        self.assertIs(accept.checked("I1", {"commit": "abc"}, "")[0], False)
        self.change(accept, code=lambda _: "o mesmo src")
        self.assertIs(accept.checked("I1", {"commit": "abc"}, "")[0], True)
        self.change(accept, plugins=lambda: [])
        self.assertIn("não está instalado", accept.checked("I1", {"commit": "abc"}, "")[1][0])
        self.change(accept, plugins=lambda: None)
        self.assertEqual(accept.checked("I1", {"commit": "abc"}, ""), (None, []))

    def test_what_the_profile_lacks_is_told(self):
        lacking = lambda profile, name, value: ({"status": "ok", "result": {"recognized": True}} if name == "host.whoami@1" else  # noqa: E731
                                                {"status": "error", "error": {"code": "UNKNOWN_CAPABILITY" if name == "host.doctor@1" else "REQUEST_FAILED"}})
        self.change(accept, query=lacking)
        self.assertIn("panel: host.doctor@1.", accept.ability("demo"))
        self.change(accept, query=lambda *_: {})
        self.assertIn("não reconhece", accept.ability("demo"))
        self.assertIn("não respondeu", accept.seen("demo", "A/B#1")[0])

    def test_where_sawe_came_from_without_its_folder(self):
        self.assertEqual(accept.origin({"url": {"vcs_info": {"commit_id": "c1"}}}), ("c1", None))
        self.assertEqual(accept.origin({"url": {"url": "file:///home/x/w.whl", "archive_info": {"hashes": {"sha256": "s1"}}}}), (None, "s1"))
        self.assertEqual(accept.origin({"url": {"url": "file:///home/x/w.whl#sha256=" + "a" * 64, "archive_info": {}}}), (None, "a" * 64))
        self.assertEqual(accept.origin({"url": {"url": "file:///home/x/w.whl", "archive_info": {}}}), (None, None))
        self.assertEqual(accept.origin({"url": {"url": "file:///home/x", "dir_info": {}}}), ("abc com mudanças", None))
        self.assertEqual(accept.origin({}), (None, None))


if __name__ == "__main__":
    unittest.main()
