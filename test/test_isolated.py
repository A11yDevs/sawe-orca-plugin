"""The acceptance of a candidate, with an installation, an Orca and a person that are not there. All of it is in a temporary folder."""
import hashlib
import json
import os
import shutil
import sqlite3
import stat
import sys
import time
import unittest
from contextlib import closing
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_tools import Case  # noqa: E402
import accept  # noqa: E402
import isolated  # noqa: E402
import measure  # noqa: E402

INSTALLER = """set -eu
app=$XDG_DATA_HOME/sawe-engine
mkdir -p "$app/versions/1" "$SAWE_BIN"
: > "$app/.sawe-install"
for name in sawe sawe-setup; do
  printf '#!/bin/sh\\n' > "$app/versions/1/$name"
  chmod +x "$app/versions/1/$name"
  ln -s "$app/versions/1/$name" "$SAWE_BIN/$name"
done
printf '%s\\n' "$SAWE_WHEEL_SHA256" "$SAWE_NO_SETUP" "$XDG_CONFIG_HOME" "$XDG_STATE_HOME" "${SAWE_SOURCE:-none}" > "$app/told"
"""
NOTED = {"sawe": "/antes/sawe", "config": "", "news": True}


def everything(root):
    """Each file, folder and link, with what is in it. What SQLite has beside a journal is its own."""
    found = {}
    for base, folders, files in os.walk(root):
        for path in (Path(base) / one for one in (*folders, *files) if not one.endswith(("-wal", "-shm"))):
            found[str(path)] = os.readlink(path) if path.is_symlink() else path.read_bytes() if path.is_file() else None
    return found


class Isolated(Case):
    def setUp(self):
        super().setUp()
        self.home = self.folder / "casa"
        self.test = self.folder / "ao-lado"
        self.outside = {name: self.folder / name for name in ("perfis", "dominios", "relativo", "nomeado")}
        for one in self.outside.values():
            one.mkdir(parents=True)
            (one / "sentinela").write_text("igual")
        root = self.home / ".config/sawe"
        (root / "profiles").mkdir(parents=True)
        self.write(self.outside["perfis"] / "absoluto.json", {"name": "absoluto", "domain": "software-development"})
        self.write(self.outside["relativo"] / "relativo.json", {"name": "relativo", "domain": "um"})
        self.write(self.outside["dominios"] / "um/domain.json", {"name": "um"})
        self.write(self.outside["nomeado"] / "dois/domain.json", {"name": "dois"})
        (root / "profiles/absoluto.json").symlink_to(self.outside["perfis"] / "absoluto.json")
        (root / "profiles/relativo.json").symlink_to("../../../../relativo/relativo.json")
        (root / "domains").symlink_to(self.outside["dominios"])
        self.write(root / "profiles/caminho.json", {"name": "caminho", "domain": "../../../../nomeado/dois", "config": {"título": "é"}})
        self.write(root / "profiles/quebrado.json", None)
        self.root = root
        self.journal = self.home / ".local/state/sawe/journal.db"
        self.journal.parent.mkdir(parents=True)
        self.writer = self.connection()
        self.writer.execute("pragma journal_mode=wal")
        self.writer.execute("pragma wal_autocheckpoint=0")
        for table in ("operations (operation_id text primary key, state text)", "attempts (attempt_id text primary key, n integer)",
                      "events (id integer primary key autoincrement, kind text)"):
            self.writer.execute(f"create table {table}")
        self.writer.execute("insert into operations values ('op_segredo', 'committed')")
        self.writer.execute("insert into events (kind) values ('um')")
        (self.home / ".local/bin").mkdir(parents=True)
        engine = self.home / ".local/share/sawe-engine/versions/velha"
        engine.mkdir(parents=True)
        for name in ("sawe", "sawe-setup"):
            (engine / name).write_text("#!/bin/sh\n")
            (engine / name).chmod(0o755)
            (self.home / ".local/bin" / name).symlink_to(engine / name)
        (self.home / ".config/gh").mkdir()
        self.wheel, self.installer = self.folder / "candidata.whl", self.folder / "install.sh"
        self.wheel.write_bytes(b"wheel")
        self.installer.write_text(INSTALLER)
        self.sha = hashlib.sha256(b"wheel").hexdigest()
        kept = {name: value for name, value in os.environ.items() if not name.startswith(("XDG_", "SAWE_", "GH_", "ORCA_"))}
        self.enterContext(mock.patch.dict(os.environ, {**kept, "HOME": str(self.home), "PATH": f"{self.home}/.local/bin:{os.environ['PATH']}", "SAWE_SOURCE": "/outra"}, clear=True))
        self.answers, self.talked = {}, []
        self.orca = {"pluginKey": "a.sawe", "isDev": False, "status": "running", "source": {"resolvedCommit": "c1"}}
        self.settings = dict(NOTED)
        self.change(accept, installed=lambda _: {"sawe": {"version": "1.5.0", "url": {"url": f"file:///w.whl#sha256={self.sha}", "archive_info": {}}}},
                    plugins=lambda: [self.orca] if self.orca else [], preferences=lambda _: self.settings, load=lambda: {"answers": self.answers, "combination": {accept.WHEEL: self.wheel_of_answers}} if self.answers else {})
        self.accepted, self.wheel_of_answers = 0, self.sha
        self.recognized, self.lacking, self.setup, self.asked = True, [], 0, []
        self.change(isolated, talk=self.talk, told=self.told)
        self.before = everything(self.folder)

    def connection(self):
        connection = sqlite3.connect(self.journal, isolation_level=None)
        self.addCleanup(connection.close)
        return connection

    def write(self, path, value):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("{" if value is None else json.dumps(value))

    def told(self, words, env):
        """What the candidate answers of the copy."""
        self.asked.append(words)
        if words[-2] == "host.doctor@1":
            return {"status": "blocked", "details": {"checks": [{"check": one, "ok": False} for one in self.lacking]}}
        return {"result": {"recognized": self.recognized}}

    def talk(self, words, env):
        self.talked.append((words, env))
        if words[-1].endswith("accept.py"):
            if self.accepted:
                return self.accepted
            self.answers = {one["name"]: {"answer": "sim"} for one in accept.steps()}
            return 0
        return self.setup

    def main(self, *words, person=(), new=True):
        self.person(*person)
        self.out.seek(0)
        self.out.truncate()
        given = ["--wheel", str(self.wheel), "--sha256", self.sha, "--instalador", str(self.installer)] if new else []
        with mock.patch.object(sys, "argv", ["isolated.py", "--pasta", str(self.test), *given, *words]):
            return isolated.main(), self.out.getvalue()

    def unchanged(self):
        """Nothing outside the folder of the test is other than it was."""
        now = {path: what for path, what in everything(self.folder).items() if not Path(path).is_relative_to(self.test)}
        self.assertEqual(now, self.before)

    # begin, install, planning; noted, begin the checks; the four that go back: two of them only the person knows
    WHOLE = ("sim", "sim", "sim", "sim", "sim", "", "", "", "sim", "", "sim")

    def test_the_whole_of_it(self):
        code, out = self.main(person=self.WHOLE)
        self.assertEqual(code, 0, out)
        self.unchanged()
        config = self.test / "config/sawe"
        self.assertEqual(json.loads((config / "profiles/absoluto.json").read_text())["name"], "absoluto")
        self.assertEqual(json.loads((config / "profiles/relativo.json").read_text())["name"], "relativo")
        self.assertEqual(json.loads((config / "domains/um/domain.json").read_text())["name"], "um")
        named = json.loads((config / "profiles/caminho.json").read_text())
        self.assertEqual(json.loads((Path(named["domain"]) / "domain.json").read_text())["name"], "dois")
        self.assertEqual((named["config"], (config / "profiles/quebrado.json").read_text()), ({"título": "é"}, "{"))
        for one in (config / "profiles/absoluto.json", config / "profiles/relativo.json", config / "domains", Path(named["domain"])):
            self.assertTrue(one.resolve().is_relative_to(self.test), one)
        self.assertEqual((self.test / "dados/sawe-engine/told").read_text().split(), [self.sha, "1", str(self.test / "config"), str(self.test / "estado"), "none"])
        self.assertEqual(stat.S_IMODE(self.test.stat().st_mode), 0o700)
        (setup, env), (accepted, same) = self.talked
        self.assertEqual(setup, [str(self.test / "bin/sawe-setup"), "--planning"])
        self.assertEqual(accepted[-1], str(accept.FOLDER / "tools/accept.py"))
        self.assertEqual((env["XDG_STATE_HOME"], env["PATH"].split(":")[0], env["GH_CONFIG_DIR"]),
                         (str(self.test / "estado"), str(self.test / "bin"), str(self.home / ".config/gh")))
        self.assertEqual(env, same)
        report = out.split("=== Relatório")[1].split("\nA pasta do teste")[0]
        self.assertIn(self.sha, report)
        for private in (str(self.folder), "/", "absoluto", "op_segredo", "c1"):
            self.assertNotIn(private, report.replace("install.sh", ""))
        self.assertNotIn("op_segredo", (self.test / "notas.json").read_text())

    def test_what_is_still_in_the_wal_is_in_the_copy(self):
        with closing(sqlite3.connect(f"file:{self.journal}?mode=ro&immutable=1", uri=True)) as alone:  # without the -wal there is nothing
            self.assertRaises(sqlite3.Error, alone.execute, "select * from operations")
        self.assertEqual(isolated.copy_journal(self.journal, self.test / "estado/sawe/journal.db"), {"operations": 1, "attempts": 0, "events": 1})
        with closing(sqlite3.connect(self.test / "estado/sawe/journal.db")) as copy:
            self.assertEqual(copy.execute("select * from operations").fetchall(), [("op_segredo", "committed")])
        self.unchanged()

    def test_a_record_of_while_it_is_copied_is_in_neither(self):
        taken = isolated.picture

        def picture(connection):
            found = taken(connection)
            self.writer.execute("insert or ignore into operations values ('op_outra', 'intended')")
            return found
        self.change(isolated, picture=picture)
        self.assertEqual(isolated.copy_journal(self.journal, self.test / "estado/sawe/journal.db")["operations"], 1)

    def test_a_copy_that_lacks_a_record_stops(self):
        seen = iter([{"forma": "", "tabelas": {name: {"a": "1"} for name in isolated.TABLES}}, {"forma": "", "tabelas": {name: {} for name in isolated.TABLES}}])
        self.change(isolated, picture=lambda _: next(seen))
        with self.assertRaisesRegex(isolated.Stopped, "mesmos registros"):
            isolated.copy_journal(self.journal, self.test / "estado/sawe/journal.db")

    def test_the_journal_in_use_cannot_be_written(self):
        with closing(isolated.reading(self.journal)) as opened:
            opened.execute("pragma query_only=off")  # the way it is opened is enough
            self.assertRaisesRegex(sqlite3.Error, "readonly", opened.execute, "delete from events")

    def test_a_journal_that_is_not_one_stops(self):
        self.writer.execute("drop table events")
        with self.assertRaisesRegex(isolated.Stopped, "events"):
            isolated.copy_journal(self.journal, self.test / "estado/sawe/journal.db")

    def test_no_answer_writes_nothing(self):
        for person in (("não",), ("",) * 5):
            code, out = self.main(person=person)
            self.assertEqual(code, 1)
            self.assertIn("Nada foi feito", out)
            self.assertFalse(self.test.exists())
        self.unchanged()

    def test_another_wheel_or_folder_writes_nothing(self):
        self.assertIn("não é a do SHA-256", self.main("--sha256", "0" * 64)[1])
        self.assertFalse(self.test.exists())
        self.test.mkdir()
        (self.test / "meu.txt").write_text("meu")
        for words in ((), ("--apagar",)):
            self.assertIn("não foi feita por este script", self.main(*words)[1])
        self.assertEqual([one.name for one in self.test.iterdir()], ["meu.txt"])
        shutil.rmtree(self.test)
        self.test.symlink_to(self.outside["perfis"])
        self.assertIn("é um link", self.main("--apagar", new=False)[1])
        self.test.unlink()
        self.unchanged()

    def test_whoever_stops_after_each_step_goes_on(self):
        """Stopped as soon as each step did its work, and before it was written down as done."""
        done = {"anotar": 1, "configuração": 1, "journal": 1, "instalar": 2, "planejamento": 3, "painel": 5, "devolver": 11, "comparar": 11}
        for name, answers in done.items():
            with self.subTest(name):
                self.talked, self.answers = [], {}

                def stopped(notes, folder, does=isolated.DO[name]):
                    does(notes, folder)
                    raise KeyboardInterrupt
                with mock.patch.dict(isolated.DO, {name: stopped}):
                    code, out = self.main(person=self.WHOLE[:answers])
                self.assertEqual(code, 1)
                self.assertIn("python3 tools/isolated.py", out)
                self.assertEqual("Falta devolver ao Orca" in out, name == "painel")
                self.unchanged()
                again = ("sim",) if name in isolated.LEFT else ()  # what was left is taken away only with a yes
                rest = {"instalar": self.WHOLE[1:], "planejamento": self.WHOLE[2:], "painel": self.WHOLE[4:], "devolver": ()}.get(name, self.WHOLE[answers:])
                if again:
                    self.assertEqual(self.main(person=("não",), new=False)[0], 1)
                    self.assertIn("você não confirmou", self.out.getvalue())
                    self.assertEqual(len(self.questions), 1)
                    self.assertTrue(self.questions[0].startswith("Apagar o que ele deixou"), self.questions)
                code, out = self.main(person=(*again, *rest), new=False)
                self.assertEqual(code, 0, out)
                self.unchanged()
                self.assertEqual(self.main("--apagar", person=("sim",), new=False)[0], 0)
                self.assertFalse(self.test.exists())
                self.unchanged()

    def test_a_stop_in_the_middle_of_the_installer_stops_it(self):
        self.installer.write_text('trap \'echo parou > "$XDG_DATA_HOME.parou"; exit 1\' TERM\nsleep 30 & wait\n')
        self.before = everything(self.folder)
        waits = isolated.subprocess.Popen.wait

        def wait(one, timeout=None):
            if timeout is None:
                time.sleep(0.3)
                raise KeyboardInterrupt
            return waits(one, timeout)
        with mock.patch.object(isolated.subprocess.Popen, "wait", wait):
            with self.assertRaises(KeyboardInterrupt):
                isolated.work(["sh", str(self.installer)], {**os.environ, "XDG_DATA_HOME": str(self.folder / "dados")})
        self.assertTrue((self.folder / "dados.parou").exists())

    def test_what_gets_out_stops(self):
        self.main(person=("sim", "não"))
        enclosed = lambda: isolated.leaks(self.test)  # noqa: E731
        self.assertEqual(enclosed(), [])
        config = self.test / "config/sawe"
        for target in (str(self.outside["perfis"]), "../../../perfis", "../../../nao-existe"):
            (config / "saida").symlink_to(target)
            self.assertEqual(enclosed(), [str(config / "saida")])
            (config / "saida").unlink()
        self.write(config / "profiles/novo.json", {"domain": "../../../../nomeado/dois"})
        self.assertEqual(enclosed(), ["o domínio do perfil novo.json"])
        code, out = self.main(person=("sim",), new=False)
        self.assertEqual(code, 1)
        self.assertIn("sai da pasta do teste por", out)
        self.assertFalse((self.test / "dados").exists())  # it was not installed
        (config / "profiles/novo.json").unlink()
        (self.test / "dados").symlink_to(self.outside["perfis"])
        self.assertIn(str(self.test / "dados"), enclosed())
        (self.test / "dados").unlink()
        (self.test / "dados").symlink_to("estado")
        self.assertIn("duas das pastas do teste são a mesma", enclosed())
        self.unchanged()

    def test_a_link_to_what_has_the_configuration_or_is_not_a_file_stops(self):
        for target in (self.home, self.folder):
            (self.root / "volta").symlink_to(target)
            code, out = self.main(person=("sim",))
            self.assertEqual(code, 1)
            self.assertIn("a configuração leva a", out)
            (self.root / "volta").unlink()
            self.assertEqual(self.main("--apagar", person=("sim",), new=False)[0], 0)
        os.mkfifo(self.root / "fila")
        self.assertIn("não é um arquivo", self.main(person=("sim",))[1])
        (self.root / "fila").unlink()
        self.unchanged()

    def test_a_link_to_what_has_the_folder_of_the_test_stops(self):
        (self.root / "fora").symlink_to(self.outside["perfis"])
        with self.assertRaisesRegex(isolated.Stopped, "pasta do teste"):
            isolated.copy_config(self.root, self.outside["perfis"] / "teste")

    def test_a_link_to_nothing_stays_so_and_inside(self):
        (self.root / "nada").symlink_to(self.folder / "nada")
        (self.root / "ela").symlink_to("profiles")
        isolated.copy_config(self.root, self.test)
        self.assertEqual(isolated.leaks(self.test), [])
        self.assertFalse((self.test / "config/sawe/nada").exists())
        self.assertEqual((self.test / "config/sawe/ela").resolve(), self.test / "config/sawe/profiles")

    def test_only_what_it_made_is_erased(self):
        self.main(person=("sim", "não"))
        (self.test / "meu.txt").write_text("meu")
        (self.test / "estado/link").symlink_to(self.outside["perfis"])
        shutil.rmtree(self.test / "config")
        (self.test / "config").symlink_to(self.outside["dominios"])
        self.assertEqual(self.main("--apagar", person=("não",), new=False)[0], 1)
        self.assertTrue((self.test / "notas.json").exists())
        code, out = self.main("--apagar", person=("sim",), new=False)
        self.assertEqual((code, [one.name for one in self.test.iterdir()]), (0, ["meu.txt"]))
        self.assertIn("meu.txt", out)
        self.unchanged()

    def test_the_folder_stays_while_the_panel_may_use_it(self):
        code, out = self.main(person=(*self.WHOLE[:5], "parar"))
        self.assertEqual(code, 1)
        self.assertIn("plugin@c1", out)
        self.assertIn('sawe: "/antes/sawe"', out)
        self.assertIn("devolva antes", self.main("--apagar", new=False)[1].lower())
        self.assertTrue((self.test / "config").exists())

    def test_what_orca_has_is_compared_with_what_it_had(self):
        self.main(person=(*self.WHOLE[:5], "parar"))
        self.orca["source"] = {"resolvedCommit": "c2"}
        self.settings["sawe"] = str(self.test / "bin/sawe")
        code, out = self.main(person=("", "parar"), new=False)
        self.assertEqual(code, 1)
        self.assertIn("ainda não está como antes", out)
        self.orca["source"] = {"resolvedCommit": "c1"}
        code, out = self.main(person=("", "", "parar"), new=False)
        self.assertNotIn("\n  a versão do plugin:", out.split("Parei")[1])
        self.assertIn("\n  as preferências do plugin:", out.split("Parei")[1])
        self.settings = {"sawe": "/antes/sawe", "config": None}
        self.assertEqual(self.main(person=("", "", "não", "", "sim", "", "sim"), new=False)[0], 0)

    def test_what_orca_does_not_tell_is_of_the_person(self):
        self.change(accept, plugins=lambda: None)
        code, out = self.main(person=(*self.WHOLE[:5], *["", "sim"] * 4))
        self.assertEqual(code, 0)
        self.assertIn("não disse que plugins há", out)
        self.assertEqual(out.split("=== Relatório")[1].count("conferido pela pessoa"), 4)
        self.assertEqual(isolated.returned("preferências", {"lido": True, "chave": "a.sawe", "preferências": None}), None)

    def test_another_agent_is_told_and_is_no_failure(self):
        self.main(person=self.WHOLE)
        self.writer.execute("insert into operations values ('op_outra', 'intended')")
        self.writer.execute("update operations set state = 'failed' where operation_id = 'op_segredo'")
        self.writer.execute("insert into events (kind) values ('dois')")
        code, out = self.main("--comparar", new=False)
        self.assertEqual(code, 0)
        self.assertIn("events: 1 a mais; operations: 1 a mais, 1 com outro conteúdo", out)
        self.assertIn("outro agente", out)

    def test_a_record_that_is_gone_is_a_failure(self):
        before = isolated.journal(self.journal)
        self.writer.execute("delete from operations")
        self.assertEqual(isolated.recorded(before, isolated.journal(self.journal)), (False, "operations: 1 a menos"))
        self.writer.execute("update events set kind = 'x'")
        self.assertIn("events: 1 com outro conteúdo", isolated.recorded(before, isolated.journal(self.journal))[1])
        self.writer.execute("insert into operations values ('op_segredo', 'committed')")
        self.assertIs(isolated.recorded(before, isolated.journal(self.journal))[0], False)  # an event is never written again
        self.writer.execute("alter table attempts add column mais text")
        self.assertEqual(isolated.recorded(before, isolated.journal(self.journal)), (False, "a forma dele mudou"))
        self.assertEqual(isolated.recorded(before, None)[0], False)
        self.assertEqual(isolated.recorded(None, before)[0], True)

    def test_what_changed_in_use_is_a_failure(self):
        self.main(person=self.WHOLE)
        (self.outside["nomeado"] / "dois/domain.json").write_text("{}")
        (self.home / ".local/bin/sawe").unlink()
        code, out = self.main("--comparar", new=False)
        self.assertEqual(code, 1)
        self.assertIn(str(self.outside["nomeado"] / "dois/domain.json"), out)
        self.assertIn(str(self.home / ".local/bin/sawe"), out)
        code, out = self.main("--relatorio", new=False)
        self.assertIn("| Em uso, depois: configuração | 1 diferentes |", out)

    def test_an_installer_that_touches_what_is_in_use_or_fails_stops(self):
        for more, words in ((f'rm "{self.home}/.local/bin/sawe"', "mudaram durante a instalação"), ("exit 3", "terminou com erro (3)")):
            self.installer.write_text(INSTALLER + more)
            code, out = self.main(person=("sim", "sim"))
            self.assertEqual(code, 1)
            self.assertIn(words, out)
            self.main("--apagar", person=("sim",), new=False)
            if not (self.home / ".local/bin/sawe").is_symlink():
                (self.home / ".local/bin/sawe").symlink_to(self.home / ".local/share/sawe-engine/versions/velha/sawe")

    def test_what_was_installed_says_its_wheel(self):
        self.change(accept, installed=lambda _: {})
        self.assertIn("não diz que veio desta wheel", self.main(person=("sim", "sim"))[1])

    def test_answers_of_before_do_not_pass_for_the_ones_of_this_candidate(self):
        whole = {one["name"]: {"answer": "sim"} for one in accept.steps()}
        self.answers, self.accepted = dict(whole), 1  # of another one, and the person said no to begin again; or there is no orca
        code, out = self.main(person=self.WHOLE[:5])
        self.assertEqual(code, 1)
        self.assertIn("o accept.py terminou com erro (1)", out)
        self.assertIn("Falta devolver ao Orca", out)
        self.assertNotIn("painel", json.loads((self.test / "notas.json").read_text())["feito"])
        self.accepted, self.wheel_of_answers = 0, "0" * 64
        self.assertIn("não são desta candidata", self.main(person=("sim",), new=False)[1])
        self.assertNotIn("painel", json.loads((self.test / "notas.json").read_text())["feito"])
        self.wheel_of_answers = self.sha
        code, out = self.main(person=self.WHOLE[4:], new=False)
        self.assertEqual(code, 0, out)

    def test_answers_of_the_same_wheel_from_before_are_told(self):
        self.answers = {"I1": {"answer": "sim"}}
        self.assertIn("1 respostas são de antes deste teste", self.main(person=self.WHOLE)[1].split("=== Relatório")[1])

    def test_the_settings_of_a_development_copy_are_of_the_person(self):
        one = {"lido": True, "chave": "a.sawe", "commit": "c1", "ligado": True, "desenvolvimento": True, "preferências": dict(NOTED)}
        self.assertIsNone(isolated.returned("preferências", one))
        self.assertIs(isolated.returned("preferências", {**one, "preferências": {"sawe": "/outra"}}), False)
        none = {**one, "chave": None, "commit": None, "preferências": {}}
        self.orca = None
        self.assertIsNone(isolated.returned("preferências", none))
        self.assertIn("cópia de desenvolvimento", isolated.how("preferências", none)[0])
        self.assertIs(isolated.returned("preferências", {**none, "desenvolvimento": False}), True)

    def test_the_command_to_go_on_has_the_folder(self):
        self.assertIn(f"Para continuar: python3 tools/isolated.py --pasta {self.test}\n", self.main(person=("sim", "não"))[1])
        self.assertIn(f"python3 tools/isolated.py --pasta {self.test} --apagar", self.main(person=self.WHOLE[1:], new=False)[1])
        self.assertEqual(isolated.again(self.home / "sawe-aceite-isolado"), "python3 tools/isolated.py")

    def test_planning_is_told_by_what_is_in_the_copy_and_not_by_the_code(self):
        self.setup, self.recognized = 1, False
        code, out = self.main(person=self.WHOLE[:3])
        self.assertEqual(code, 1)
        self.assertIn("sem o consumidor planner: absoluto.", out)
        self.assertEqual([words[1:] for words in self.asked], [["--profile", "absoluto", "--consumer", "planner", "host.whoami@1", "{}"]])
        self.assertEqual(self.asked[0][0], str(self.test / "bin/sawe"))
        self.recognized, self.lacking = True, ["gh-auth", "profile:segredo"]  # written now, or before: it ends with 1 all the same
        code, out = self.main(person=self.WHOLE[2:], new=False)
        self.assertEqual(code, 0, out)
        report = out.split("=== Relatório")[1]
        self.assertIn("feito. O sawe-setup terminou com falta na conferência dele: gh-auth, uma de um perfil |", report)
        self.assertNotIn("segredo", report)

    def test_a_code_of_zero_is_not_enough_either(self):
        self.recognized = False
        self.assertIn("sem o consumidor planner", self.main(person=self.WHOLE[:3])[1])

    def test_which_profiles_are_of_software(self):
        isolated.copy_config(self.root, self.test)
        self.assertEqual(isolated.software(self.test), ["absoluto"])
        self.write(self.test / "config/sawe/fora/novo/domain.json", {"name": "software-development"})
        self.write(self.test / "config/sawe/profiles/novo.json", {"domain": "../fora/novo"})
        self.assertEqual(isolated.software(self.test), ["absoluto", "novo"])

    def test_which_opa_is_used(self):
        (self.folder / "ferramentas").mkdir()
        opa = self.folder / "ferramentas/opa"
        opa.write_text("#!/bin/sh\n")
        opa.chmod(0o755)
        os.environ["PATH"] = f"{opa.parent}:/usr/bin:/bin"
        self.assertIn("| OPA | o que já estava no computador", self.main(person=self.WHOLE)[1])
        self.main("--apagar", person=("sim",), new=False)
        self.installer.write_text(INSTALLER.replace("for name in sawe sawe-setup", "for name in sawe sawe-setup opa"))
        self.assertIn("| OPA | trazido pelo instalador |", self.main(person=self.WHOLE)[1])

    def test_without_a_journal_and_without_planning(self):
        self.writer.close()
        shutil.rmtree(self.journal.parent)
        code, out = self.main(person=(*self.WHOLE[:2], "pular", *self.WHOLE[3:]))
        self.assertEqual(code, 0, out)
        self.assertIn("não há journal em uso", out)
        self.assertIn("| feito: nada mudou |", out)
        self.assertIn("pulado: o plano fica não testado", out)
        self.assertEqual(len(self.talked), 1)
        self.assertFalse(self.journal.parent.exists())


if __name__ == "__main__":
    unittest.main()
