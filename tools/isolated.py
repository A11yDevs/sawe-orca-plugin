#!/usr/bin/env python3
"""O aceite de uma candidata da SAWE ao lado da que está em uso, em uma pasta só do teste (P7, §2.1 e §2.2).

    python3 tools/isolated.py --wheel W --sha256 H --instalador I   começa: a wheel, o SHA-256 dela e o install.sh do mesmo commit
    python3 tools/isolated.py                continua de onde parou
    python3 tools/isolated.py --comparar     só compara a instalação em uso com o que foi anotado no começo
    python3 tools/isolated.py --relatorio    mostra o relatório
    python3 tools/isolated.py --apagar       apaga a pasta do teste, depois de perguntar

Com --pasta, a pasta do teste é outra: a usual é ~/sawe-aceite-isolado. Rode no terminal do coordenador, sem um ambiente de teste ativado.

O script escreve só na pasta do teste, e pergunta antes. A configuração, o journal e os comandos em uso são só lidos. No Orca quem muda é
você, e ele diz o que anotar antes e o que devolver depois. As conferências do painel são as do accept.py, com o ambiente do teste.

As anotações, com os caminhos e as preferências, ficam na pasta do teste. O relatório não tem caminho, conta, título nem conteúdo do journal.
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
import os
import re
import shlex
import shutil
import signal
import sqlite3
import stat
import subprocess
import sys
from contextlib import closing
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import accept  # noqa: E402
import measure  # noqa: E402

USUAL, NOTES = "~/sawe-aceite-isolado", "notas.json"
PARTS = {"XDG_DATA_HOME": "dados", "SAWE_BIN": "bin", "XDG_CONFIG_HOME": "config", "XDG_STATE_HOME": "estado"}
COMMANDS = ("sawe", "sawe-setup", "opa")
SOFTWARE = "software-development"
TABLES = ("operations", "attempts", "events")
MOST, LARGEST = 20_000, 500_000_000  # mais que isso não é uma configuração: é um link para uma pasta grande
STEPS = {"anotar": "Anotar o que não pode mudar", "configuração": "Copiar a configuração", "journal": "Copiar o journal",
         "instalar": "Instalar a candidata", "planejamento": "Ligar o planejamento na cópia", "painel": "Conferir o painel, com accept.py",
         "devolver": "Devolver ao Orca o que era dele", "comparar": "Comparar com o que foi anotado"}
SAME = ("igual", "não havia, e não há")  # do journal em uso, sem nenhuma mudança
LEFT = {"configuração": ("config",), "journal": ("estado",), "instalar": ("dados", "bin")}  # o que um passo interrompido deixa
BACK = {"versão": "a versão do plugin", "preferências": "as preferências do plugin", "associações": "as associações dos workspaces",
        "acompanhados": "a lista Acompanhados"}


class Stopped(Exception):
    """Nada mais é feito, e este é o motivo."""


def digest(path: Path) -> str:
    told = hashlib.sha256()
    with open(path, "rb") as file:
        while part := file.read(1 << 20):
            told.update(part)
    return told.hexdigest()


def inside(path: Path, folder: Path) -> bool:
    return path == folder or folder in path.parents


def real(path: Path) -> Path:
    try:
        return path.resolve()
    except (OSError, RuntimeError):
        raise Stopped(f"{path} é um link que dá voltas, ou não se lê") from None


def must(question: str) -> None:
    if not measure.yes(question):
        raise Stopped("você não confirmou")


# O que está em uso: só leitura.

def named(profiles: Path) -> dict[str, Path]:
    """Os perfis que nomeiam um domínio por caminho, e a pasta a que ele leva, como a SAWE o lê. O que ela não lê não nomeia nada."""
    found = {}
    for one in sorted(profiles.glob("*.json")):
        try:
            domain = json.loads(one.read_text(encoding="utf-8")).get("domain")
        except (OSError, ValueError, AttributeError):
            continue
        if isinstance(domain, str) and "/" in domain:
            found[one.name] = real(profiles / domain)
    return found


def reached(root: Path) -> dict[str, list[str]]:
    """Cada arquivo, pasta e link da configuração, e de tudo a que ela leva: o SHA-256 de um, o destino do outro."""
    found: dict[str, list[str]] = {}
    pending, size = [root, *named(root / "profiles").values()], 0
    while pending:
        path = pending.pop()
        if str(path) in found:
            continue
        try:
            about = path.lstat()
            if stat.S_ISLNK(about.st_mode):
                found[str(path)] = ["link", os.readlink(path), str(real(path))]
                pending.append(real(path))
            elif stat.S_ISDIR(about.st_mode):
                if path in real(root).parents:
                    raise Stopped(f"a configuração leva a {path}, que é a pasta em que ela está")
                found[str(path)] = ["pasta"]
                pending += path.iterdir()
            elif stat.S_ISREG(about.st_mode):
                size += about.st_size
                if size > LARGEST:
                    raise Stopped("a configuração leva a arquivos grandes demais para serem dela")
                found[str(path)] = ["arquivo", digest(path)]
            else:
                raise Stopped(f"{path} não é um arquivo, uma pasta nem um link")
        except (FileNotFoundError, NotADirectoryError):
            found[str(path)] = ["não existe"]
        except OSError as exc:
            raise Stopped(f"não consegui ler {path}: {exc.strerror}") from None
        if len(found) > MOST:
            raise Stopped("a configuração leva a arquivos demais para serem dela")
    return found


def commands(folders: list[str], engine: str) -> dict[str, list[str]]:
    """Para onde levam os comandos em uso, e as versões que o instalador guarda."""
    found = {}
    for path in (Path(one) / name for one in folders for name in COMMANDS):
        if path.is_symlink() or path.exists():
            leads = real(path)
            found[str(path)] = [os.readlink(path) if path.is_symlink() else "", str(leads), digest(leads) if leads.is_file() else "não existe"]
    versions = Path(engine) / "versions"
    found[engine] = sorted(one.name for one in versions.iterdir()) if versions.is_dir() else []
    return found


def picture(connection: sqlite3.Connection) -> dict[str, Any]:
    """Os registros do journal, sem o conteúdo: o SHA-256 da chave e o da linha."""
    connection.text_factory = lambda given: given.decode("utf-8", "surrogateescape")
    sha = lambda value: hashlib.sha256(repr(value).encode("utf-8", "surrogateescape")).hexdigest()  # noqa: E731
    shape = connection.execute("select type, name, sql from sqlite_master order by type, name").fetchall()
    tables = {}
    for name in (one[1] for one in shape if one[0] == "table" and not one[1].startswith("sqlite_")):
        quoted = '"' + name.replace('"', '""') + '"'
        keys = [one[0] for one in connection.execute(f"pragma table_info({quoted})").fetchall() if one[5]]
        rows = connection.execute(f"select * from {quoted}").fetchall()
        tables[name] = {sha([row[key] for key in keys] or row): sha(row) for row in rows}
    return {"forma": sha([shape, connection.execute("pragma user_version").fetchone()[0]]), "tabelas": tables}


def reading(path: Path) -> sqlite3.Connection:
    """O journal, só para ler, do jeito que a SAWE o abre."""
    connection = sqlite3.connect(f"file:{quote(str(real(path)))}?mode=ro", uri=True, timeout=5, isolation_level=None)
    connection.execute("pragma query_only=on")
    return connection


def journal(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        with closing(reading(path)) as source:
            source.execute("begin")
            return picture(source)
    except sqlite3.Error as exc:
        raise Stopped(f"não consegui ler o journal em uso: {exc}") from None


# A cópia: só dentro da pasta do teste.

def copy_config(root: Path, folder: Path) -> None:
    """A configuração, com cada link apontado para uma cópia do destino, e cada domínio nomeado por caminho também."""
    config = folder / PARTS["XDG_CONFIG_HOME"]
    roots: dict[Path, Path] = {}
    pending: list[tuple[Path, Path]] = []

    def place(source: Path) -> Path:
        for known, copy in roots.items():
            if inside(source, known):
                return copy / source.relative_to(known)
        if inside(folder, source) or source in real(root).parents:
            raise Stopped(f"a configuração leva a {source}, que tem a própria configuração ou a pasta do teste")
        roots[source] = config / "fora" / str(len(roots)) / source.name
        pending.append((source, roots[source]))
        return roots[source]

    def write() -> None:
        while pending:
            source, copy = pending.pop()
            if source.is_symlink():
                copy.symlink_to(place(real(source)))
            elif source.is_dir():
                copy.mkdir(parents=True)
                pending.extend((one, copy / one.name) for one in source.iterdir())
            elif source.exists():  # um link que já não levava a nada continua assim, e também dentro da pasta
                copy.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, copy)
                copy.chmod(stat.S_IMODE(source.stat().st_mode) | 0o600)

    roots[real(root)] = config / "sawe"
    pending.append((real(root), config / "sawe"))
    write()
    for name, domain in named(root / "profiles").items():
        copy = place(domain)
        write()
        profile = real(config / "sawe/profiles" / name)
        if not inside(profile, real(folder)):
            raise Stopped(f"a cópia do perfil {name} sai da pasta do teste")
        profile.write_text(json.dumps({**json.loads(profile.read_text(encoding="utf-8")), "domain": str(copy)}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def leaks(folder: Path) -> list[str]:
    """O que, depois de resolvido, sai da pasta do teste."""
    found, home = [], real(folder)
    places = [folder / part for part in PARTS.values()]
    found += [str(one) for one in places if not inside(real(one), home) or real(one) == home]
    if len({real(one) for one in places}) < len(places):
        found.append("duas das pastas do teste são a mesma")
    for top in (one for one in places if one.name != PARTS["XDG_DATA_HOME"]):  # a dos dados é do instalador, e não uma cópia
        for base, folders, files in os.walk(top):
            found += [str(path) for path in (Path(base) / name for name in (*folders, *files)) if path.is_symlink() and not inside(real(path), home)]
    profiles = folder / PARTS["XDG_CONFIG_HOME"] / "sawe/profiles"
    return [*found, *(f"o domínio do perfil {name}" for name, domain in named(profiles).items() if not inside(domain, home))]


def enclosed(folder: Path) -> None:
    if found := leaks(folder):
        raise Stopped("\n  ".join(["a cópia sai da pasta do teste por:", *found]))


def copy_journal(source: Path, copy: Path) -> dict[str, int]:
    """Um retrato inteiro, em uma leitura só: com o que foi confirmado e ainda está no -wal."""
    copy.parent.mkdir(parents=True)
    try:
        with closing(reading(source)) as origin, closing(sqlite3.connect(copy, isolation_level=None)) as target:
            origin.execute("begin")
            before = picture(origin)
            origin.backup(target)
            sound = [one[0] for one in target.execute("pragma integrity_check").fetchall()]
            after = picture(target)
    except sqlite3.Error as exc:
        raise Stopped(f"não consegui copiar o journal: {exc}") from None
    if sound != ["ok"]:
        raise Stopped("a cópia do journal não passou pelo integrity_check")
    if missing := [name for name in TABLES if name not in before["tabelas"]]:
        raise Stopped(f"o journal em uso não tem {', '.join(missing)}: não é o da SAWE")
    if before != after:
        raise Stopped("a cópia do journal não tem os mesmos registros vistos na mesma leitura")
    return {name: len(after["tabelas"][name]) for name in TABLES}


def removed(folder: Path, part: str) -> None:
    """Retira só o que está na pasta do teste. De um link, ele; o que está do outro lado, nunca."""
    path = folder / part
    if path.is_symlink() or path.is_file():
        path.unlink()
    elif path.exists():
        shutil.rmtree(path)  # não segue links


# O ambiente do teste.

def environment(notes: dict[str, Any], folder: Path) -> dict[str, str]:
    """O deste terminal, com as quatro pastas do teste. O gh continua com a conta dele, que não é copiada."""
    bin = str(folder / PARTS["SAWE_BIN"])
    kept = {name: value for name, value in os.environ.items() if not name.startswith("SAWE_")}
    path = [one for one in kept.get("PATH", "").split(os.pathsep) if one and one != bin]
    return {**kept, **{name: str(folder / part) for name, part in PARTS.items()}, "PATH": os.pathsep.join([bin, *path]),
            **({"GH_CONFIG_DIR": notes["gh"]} if notes["gh"] else {})}


def work(words: list[str], env: dict[str, str]) -> int:
    """Um programa que não pergunta nada. Se a pessoa parar, ele e os que ele abriu param antes."""
    done = subprocess.Popen(words, env=env, stdin=subprocess.DEVNULL, start_new_session=True)
    try:
        return done.wait()
    except BaseException:
        with contextlib.suppress(ProcessLookupError):
            os.killpg(done.pid, signal.SIGTERM)
        try:
            done.wait(20)
        except subprocess.TimeoutExpired:
            os.killpg(done.pid, signal.SIGKILL)
            done.wait()
        raise


def talk(words: list[str], env: dict[str, str]) -> int:
    """Um programa que conversa com a pessoa. Ctrl+C é dele primeiro, para ele guardar o que tem."""
    pressed = []
    before = signal.signal(signal.SIGINT, lambda *_: pressed.append(1))
    try:
        code = subprocess.run(words, env=env).returncode
    finally:
        signal.signal(signal.SIGINT, before)
    if pressed:
        raise KeyboardInterrupt
    return code


# As anotações.

def save(notes: dict[str, Any], folder: Path) -> None:
    fresh = folder / f"{NOTES}.novo"
    fresh.write_text(json.dumps(notes, ensure_ascii=False, indent=1), encoding="utf-8")
    fresh.replace(folder / NOTES)  # nunca pela metade


def load(folder: Path) -> dict[str, Any] | None:
    """None, se não há uma pasta do teste. Uma que não é deste script não é tocada."""
    if folder.is_symlink():
        raise Stopped(f"{folder} é um link. Diga outra pasta em --pasta")
    if not folder.exists() or (folder.is_dir() and not any(one.name != f"{NOTES}.novo" for one in folder.iterdir())):
        return None
    try:
        found = json.loads((folder / NOTES).read_text(encoding="utf-8"))
        if found["pasta"] == str(folder) and isinstance(found["feito"], dict):
            return found
    except (OSError, ValueError, KeyError, TypeError):
        pass
    raise Stopped(f"{folder} já existe, e não foi feita por este script. Diga outra pasta em --pasta")


def begin(args: argparse.Namespace, folder: Path) -> dict[str, Any]:
    """O que se vai usar, só lido. Nada foi escrito ainda."""
    if not (args.wheel and args.sha256 and args.instalador):
        raise Stopped("para começar, diga --wheel, --sha256 e --instalador")
    if any(one.isspace() for one in str(folder)):
        raise Stopped("o caminho da pasta do teste tem um espaço, e com ele não dá para conferir o que foi instalado. Diga outra em --pasta")
    wheel, installer = real(Path(args.wheel).expanduser()), real(Path(args.instalador).expanduser())
    for one in (wheel, installer):
        if not one.is_file():
            raise Stopped(f"não achei {one}")
    if wheel.suffix != ".whl" or digest(wheel) != args.sha256.lower():
        raise Stopped("a wheel não é a do SHA-256 que você informou")
    config, state = accept.bases()
    if not all(Path(one).is_absolute() for one in (config, state)):
        raise Stopped("XDG_CONFIG_HOME ou XDG_STATE_HOME não é um caminho completo")
    if not (Path(config) / "sawe").is_dir():
        raise Stopped("não achei a configuração da SAWE em uso. Rode no terminal do coordenador")
    home = Path.home()
    engine = Path(os.environ.get("XDG_DATA_HOME") or home / ".local/share") / "sawe-engine"
    found = [str(Path(one).parent) for one in (shutil.which("sawe"), shutil.which("sawe-setup")) if one]
    told = (engine / ".sawe-install").read_text(encoding="utf-8").split("\n") if (engine / ".sawe-install").is_file() else []
    gh = [Path(one) for one in (os.environ.get("GH_CONFIG_DIR"), f"{config}/gh", home / ".config/gh") if one]
    return {"pasta": str(folder), "wheel": str(wheel), "sha256": args.sha256.lower(), "instalador": str(installer), "instalador_sha256": digest(installer),
            "config": config, "estado": state, "engine": str(engine), "gh": next((str(one) for one in gh if one.is_dir()), None),
            "comandos_em": list(dict.fromkeys([*found, *filter(None, [os.environ.get("SAWE_BIN"), *told]), "/opt/homebrew/bin", "/usr/local/bin", str(home / ".local/bin")])),
            "feito": {}}


def explain(notes: dict[str, Any]) -> None:
    print(f"""
O que será feito, só em {notes['pasta']}:

  1. Criar a pasta, com {', '.join(PARTS.values())} dentro dela.
  2. Anotar os comandos, a configuração e os registros do journal em uso. Só leitura.
  3. Copiar a configuração de {notes['config']}/sawe, e aquilo a que ela leva por links ou por caminhos.
  4. Copiar o journal de {notes['estado']}/sawe, por uma leitura só.
  5. Rodar o instalador com a wheel candidata. Ele baixa um Python e as dependências, e só escreve nessa pasta.
     Depois, o sawe-setup --planning da candidata, sobre a cópia.
  6. Conferir o painel com accept.py. No Orca quem muda é você, e antes disso eu pergunto de novo.
  7. Comparar a instalação em uso com o que foi anotado.

Dá para parar em qualquer pergunta, ou com Ctrl+C, e continuar depois.""")


# Os passos.

def note(notes: dict[str, Any], folder: Path) -> str:
    notes["antes"] = {"comandos": commands(notes["comandos_em"], notes["engine"]), "configuração": reached(Path(notes["config"]) / "sawe"),
                      "journal": journal(Path(notes["estado"]) / "sawe/journal.db")}
    return "feito"


def config(notes: dict[str, Any], folder: Path) -> str:
    root = Path(notes["config"]) / "sawe"
    copy_config(root, folder)
    enclosed(folder)
    if changes(notes["antes"]["configuração"], reached(root)):
        raise Stopped("a configuração em uso mudou enquanto era copiada. Veja quem a mudou, apague a pasta do teste com --apagar e comece de novo")
    return "feito"


def state(notes: dict[str, Any], folder: Path) -> str:
    source = Path(notes["estado"]) / "sawe/journal.db"
    if not source.exists():
        (folder / PARTS["XDG_STATE_HOME"]).mkdir()
        return "não há journal em uso"
    counts = copy_journal(source, folder / PARTS["XDG_STATE_HOME"] / "sawe/journal.db")
    enclosed(folder)
    return f"feito: {counts['operations']} operações, {counts['attempts']} tentativas e {counts['events']} eventos, íntegro"


def install(notes: dict[str, Any], folder: Path) -> str:
    for name in ("wheel", "instalador"):
        if not Path(notes[name]).is_file() or digest(Path(notes[name])) != notes["sha256" if name == "wheel" else "instalador_sha256"]:
            raise Stopped(f"{'a wheel' if name == 'wheel' else 'o instalador'} mudou desde o começo")
    must("Instalar a candidata na pasta do teste?")
    enclosed(folder)
    env = {**environment(notes, folder), "SAWE_WHEEL": notes["wheel"], "SAWE_WHEEL_SHA256": notes["sha256"], "SAWE_NO_SETUP": "1"}
    code = work(["sh", notes["instalador"]], env)
    if changes(notes["antes"]["comandos"], commands(notes["comandos_em"], notes["engine"])):
        raise Stopped("os comandos ou as versões em uso mudaram durante a instalação. Rode com --comparar para ver quais")
    if code:
        raise Stopped(f"o instalador terminou com erro ({code})")
    enclosed(folder)
    for name in COMMANDS[:2]:
        if not (folder / PARTS["SAWE_BIN"] / name).is_file():
            raise Stopped(f"o instalador não deixou {name} na pasta do teste")
    about = accept.installed(str(folder / PARTS["SAWE_BIN"] / "sawe")).get("sawe") or {}
    if accept.origin(about)[1] != notes["sha256"]:
        raise Stopped("a SAWE instalada não diz que veio desta wheel")
    notes["versão"] = str(about.get("version"))
    opa = shutil.which("opa", path=env["PATH"])
    notes["opa"] = "não achado" if not opa else "trazido pelo instalador" if inside(real(Path(opa)), real(folder)) else "o que já estava no computador, e não outro"
    return "feito"


def told(words: list[str], env: dict[str, str]) -> dict[str, Any]:
    """A resposta da SAWE candidata, com o ambiente do teste. Vazia, se não houver."""
    try:
        found = json.loads(subprocess.run(words, env=env, capture_output=True, text=True, timeout=150, stdin=subprocess.DEVNULL).stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return {}
    return found if isinstance(found, dict) else {}


def software(folder: Path) -> list[str]:
    """Os perfis da cópia que são do domínio de software, pelo nome dele, ou pelo que o domínio nomeado por caminho diz ser."""
    profiles, found = folder / PARTS["XDG_CONFIG_HOME"] / "sawe/profiles", []
    places = named(profiles)
    for one in sorted(profiles.glob("*.json")):
        try:
            source = places[one.name] / "domain.json" if one.name in places else one
            name = json.loads(source.read_text(encoding="utf-8")).get("name" if one.name in places else "domain")
        except (OSError, ValueError, AttributeError):
            continue
        found += [one.stem] if name == SOFTWARE else []
    return found


def planned(notes: dict[str, Any], folder: Path, code: int) -> str:
    """O que ficou na cópia. O código do sawe-setup é 1 também quando ele escreveu, ou não tinha o que mudar, e a conferência dele achou uma falta."""
    sawe, env = str(folder / PARTS["SAWE_BIN"] / "sawe"), environment(notes, folder)
    profiles = software(folder)
    without = [one for one in profiles if (told([sawe, "--profile", one, "--consumer", "planner", "host.whoami@1", "{}"], env).get("result") or {}).get("recognized") is not True]
    if without or not profiles:
        raise Stopped((f"sem o consumidor planner: {', '.join(without)}" if without else "não há na cópia um perfil de software") + ". Ao continuar, este passo é oferecido de novo")
    if not code:
        return "feito"
    checks = []
    for one in profiles:  # a mesma conferência: com uma falta, a resposta vem em details
        answer = told([sawe, "--profile", one, "--consumer", "panel", "host.doctor@1", "{}"], env)
        checks += (answer.get("details") or answer.get("result") or {}).get("checks") or []
    lacks = sorted({str(one.get("check")) for one in checks if isinstance(one, dict) and one.get("ok") is not True})
    lacks = [one if re.fullmatch(r"[a-z-]{1,30}", one) else "uma de um perfil" for one in lacks]  # o relatório é público
    return f"feito. O sawe-setup terminou com falta na conferência dele: {', '.join(dict.fromkeys(lacks)) or 'ele disse qual no terminal'}"


def planning(notes: dict[str, Any], folder: Path) -> str:
    print("O sawe-setup da candidata mostra o que mudaria na cópia, e pergunta antes de escrever.")
    for _ in range(5):
        answer = measure.said("Ligar o planejamento na cópia? [sim/pular/parar]").lower()
        if answer == "pular":
            return "pulado: o plano fica não testado"
        if answer in ("sim", "s"):
            enclosed(folder)
            code = talk([str(folder / PARTS["SAWE_BIN"] / "sawe-setup"), "--planning"], environment(notes, folder))
            enclosed(folder)
            return planned(notes, folder, code)
        if answer in ("parar", "p"):
            break
    raise Stopped("você parou antes do planejamento")


def orcas() -> dict[str, Any]:
    """O que o Orca deixa ler do SAWE instalado. As associações e Acompanhados, ele não deixa."""
    if accept.plugins() is None:
        return {"lido": False}
    one, testing = accept.copies()
    one = one or {}
    key = one.get("pluginKey")
    return {"lido": True, "chave": key, "commit": (one.get("source") or {}).get("resolvedCommit"), "ligado": one.get("status") in ("running", "idle"),
            "desenvolvimento": testing, "preferências": accept.preferences(str(key)) if key else {}}


def answered(notes: dict[str, Any]) -> dict[str, Any] | None:
    """As respostas que o accept.py guardou, só se forem desta wheel."""
    found = accept.load()
    return found["answers"] if found and found["combination"].get(accept.WHEEL) == notes["sha256"] else None


def panel(notes: dict[str, Any], folder: Path) -> str:
    if "orca" not in notes:
        found = orcas()
        print("Antes de mudar algo no Orca, é preciso poder devolver:\n")
        if not found["lido"]:
            print("  A CLI do Orca não disse que plugins há. Anote à mão a versão do plugin, se ele está ligado e as preferências dele.")
        else:
            print(f"  Versão do plugin: {'anotei' if found['commit'] else 'não há um instalado' if not found['chave'] else 'o Orca não disse: anote à mão o commit'}.")
            print(f"  Preferências: {'anotei' if found['preferências'] is not None else 'o Orca não deixou ler: anote-as à mão'}.")
            if found["desenvolvimento"]:
                print("  Há uma cópia de desenvolvimento carregada, com as preferências dela. Anote à mão a pasta e as preferências: o roteiro a retira.")
        print("  Associações: o Orca não deixa o script ler. Anote o perfil e o trabalho dos workspaces de teste, ou que não têm. Anote também os dos")
        print("  outros workspaces: a última conferência remove o plugin, e não se sabe se o Orca apaga com ele todas as associações.")
        print("  Acompanhados: o Orca não deixa o script ler. Abra a lista e anote o perfil e o nome de cada trabalho.\n")
        print("Anote no papel ou em um arquivo seu, e não no relato. Use só workspaces de teste.")
        must("Anotou tudo o que está à mão acima?")
        notes["orca"] = found
        save(notes, folder)
    env = environment(notes, folder)
    given = " ".join(f"{name}={shlex.quote(env[name])}" for name in (*PARTS, "GH_CONFIG_DIR") if name in env)
    print("\nOnde o roteiro pedir outra janela do terminal, rode isto nela primeiro. Sem isso, a sawe de lá é a que está em uso:\n")
    print(f"    export {given} PATH={shlex.quote(str(folder / PARTS['SAWE_BIN']))}:\"$PATH\"")
    print("\nDaqui em diante o painel passa a usar a pasta do teste. As conferências que desligam e retiram o plugin são as últimas.")
    must("Começar as conferências?")
    if "painel" not in notes:
        notes["respostas de antes"] = len(answered(notes) or {})
    notes["painel"] = "teste"  # antes de qualquer mudança: quem parar agora já pode ter trocado algo
    save(notes, folder)
    enclosed(folder)
    if code := talk([sys.executable, str(accept.FOLDER / "tools/accept.py")], env):
        raise Stopped(f"o accept.py terminou com erro ({code}), e as conferências não valem. Veja acima por quê")
    answers = answered(notes)
    if answers is None:
        raise Stopped("as respostas guardadas pelo accept.py não são desta candidata, e não valem")
    old = f". {count} respostas são de antes deste teste, com a mesma wheel" if (count := notes["respostas de antes"]) else ""
    if left := [one["name"] for one in accept.steps() if one["name"] not in answers]:
        print(f"\nFicaram sem resposta: {', '.join(left)}. Elas contam como não testadas.")
        must("Encerrar as conferências assim mesmo?")
        return f"encerrado, com {len(left)} sem resposta{old}"
    return f"feito: o resultado está no relatório do accept.py{old}"


def kept(found: dict[str, Any] | None) -> dict[str, Any]:
    """As preferências que dizem algo: uma vazia, ou os avisos ligados, é o mesmo que não estar lá."""
    return {name: value for name, value in (found or {}).items() if value not in (None, "") and (name, value) != ("news", True)}


def returned(name: str, noted: dict[str, Any]) -> bool | None:
    """Se o Orca já tem de volta o que tinha. None: ele não diz."""
    now = orcas()
    if name not in ("versão", "preferências") or not (noted["lido"] and now["lido"]):
        return None
    if name == "versão":
        if noted["desenvolvimento"] or (noted["chave"] and not noted["commit"]):
            return None
        return all(now[one] == noted[one] for one in ("chave", "commit", "ligado", "desenvolvimento"))
    if noted["chave"]:
        if now["chave"] != noted["chave"]:
            return False
        if noted["preferências"] is None or now["preferências"] is None:
            return None
        if kept(now["preferências"]) != kept(noted["preferências"]):
            return False
    return None if noted["desenvolvimento"] else True  # as da cópia de desenvolvimento não foram lidas


def how(name: str, noted: dict[str, Any]) -> list[str]:
    if name == "versão":
        lines = ["Recarregue também a cópia de desenvolvimento que você anotou, com as preferências dela."] if noted.get("desenvolvimento") else []
        if noted.get("commit"):
            off = [] if noted["ligado"] else ["Depois desligue-o em Settings > Plugins: era assim que estava."]
            return [f"orca plugin install A11yDevs/sawe-orca-plugin@{noted['commit']}", "Aprove o que o Orca pedir.", *off, *lines]
        return ["Não havia um instalado: retire-o em Settings > Plugins.", *lines] if noted["lido"] and not noted["chave"] else ["Instale de novo a versão que você anotou.", *lines]
    if name == "preferências":
        other = ["Nas da cópia de desenvolvimento, ponha o que você anotou."] if noted.get("desenvolvimento") else []
        if noted["lido"] and not noted["chave"]:
            return other or ["Não havia um plugin: não há o que devolver."]
        if noted["lido"] and noted["preferências"] is not None:
            given = [f"{one}: {json.dumps(value, ensure_ascii=False)}" for one, value in sorted(kept(noted["preferências"]).items())]
            return ["Em Settings > Plugins > SAWE, deixe só isto:", *(given or ["nada preenchido"]), *other]
        return ["Em Settings > Plugins > SAWE, ponha o que você anotou.", *other]
    return ["No painel, em cada workspace que você anotou, associe o trabalho de antes, ou deixe sem associação.", "Confira também os que não são de teste."] if name == "associações" else [
        "No painel, em Acompanhados, deixe só os trabalhos que você anotou."]


def give_back(notes: dict[str, Any], folder: Path) -> str:
    back = notes.setdefault("devolvido", {})
    for name, title in BACK.items():
        if name in back:
            continue
        print(f"\nDevolva {title}:", *(f"  {line}" for line in how(name, notes["orca"])), sep="\n")
        for _ in range(20):
            if measure.said("Enter quando devolver, ou parar:").lower() in ("parar", "p"):
                raise Stopped("você parou antes de devolver tudo ao Orca")
            right = returned(name, notes["orca"])
            if right is None and measure.yes(f"O Orca não me diz. Você conferiu {title}?"):
                back[name] = "conferido pela pessoa"
            elif right:
                back[name] = "conferido pelo script"
            if name in back:
                save(notes, folder)
                break
            print("Conferi, e ainda não está como antes." if right is False else "Então ainda falta.")
        else:
            raise Stopped("o que era do Orca não foi devolvido")
    notes["painel"] = "em uso"
    return "feito: " + ", ".join(f"{name} {told}" for name, told in back.items())


def changes(before: dict[str, Any], now: dict[str, Any]) -> list[str]:
    return sorted(one for one in {*before, *now} if before.get(one) != now.get(one))


def recorded(before: dict[str, Any] | None, now: dict[str, Any] | None) -> tuple[bool, str]:
    """O que mudou no journal. Registrar mais, ou adiante, é de quem trabalha nele; perder um registro ou mudar a forma, não."""
    if before is None or now is None:
        return (True, SAME[1]) if before is now else (before is None, "foi criado neste meio-tempo" if before is None else "sumiu")
    if before["forma"] != now["forma"]:
        return False, "a forma dele mudou"
    told, right = [], True
    for name, rows in before["tabelas"].items():
        there = now["tabelas"][name]
        new, lost = len(there.keys() - rows.keys()), len(rows.keys() - there.keys())
        other = sum(there.get(key, row) != row for key, row in rows.items())
        told += [f"{name}: {', '.join(f'{count} {word}' for count, word in ((new, 'a mais'), (other, 'com outro conteúdo'), (lost, 'a menos')) if count)}"] if new or lost or other else []
        right = right and not lost and not (name == "events" and other)  # um evento não é reescrito
    return right, "; ".join(told) or SAME[0]


def compare(notes: dict[str, Any], folder: Path) -> str:
    before, told = notes["antes"], {}
    for name, now in (("comandos", lambda: commands(notes["comandos_em"], notes["engine"])), ("configuração", lambda: reached(Path(notes["config"]) / "sawe"))):
        found = changes(before[name], now())
        told[name] = [not found, f"{len(found)} diferentes" if found else "igual"]
        if found:
            print(f"Mudou desde o começo, em {name}:", *(f"  {one}" for one in found), sep="\n")
    right, said = recorded(before["journal"], journal(Path(notes["estado"]) / "sawe/journal.db"))
    told["journal"] = [right, said]
    print(f"Journal em uso: {said}.")
    if right and said not in SAME:
        print("O teste usa outro journal, e o script não sabe quem registrou isso. Confira que foi o trabalho de outro agente.")
    notes["comparação"] = told
    return "feito: nada mudou" + ("" if said in SAME else ", salvo o que o journal registrou") if all(one[0] for one in told.values()) else "não passou: algo em uso mudou"


DO: dict[str, Callable[[dict[str, Any], Path], str]] = {
    "anotar": note, "configuração": config, "journal": state, "instalar": install, "planejamento": planning, "painel": panel, "devolver": give_back, "comparar": compare}


def again(folder: Path, *words: str) -> str:
    """O comando que volta a este teste, com a pasta dele, se não for a usual."""
    usual = Path(USUAL).expanduser()
    return " ".join(["python3 tools/isolated.py", *([] if folder == usual.parent.resolve() / usual.name else ["--pasta", shlex.quote(str(folder))]), *words])


def owed(notes: dict[str, Any]) -> list[str]:
    """O que ainda é preciso devolver ao Orca."""
    if notes.get("painel") != "teste":
        return []
    lines = ["Falta devolver ao Orca, porque o painel pode estar com o ambiente do teste:"]
    for name, title in BACK.items():
        if name not in notes.get("devolvido", {}):
            lines += [f"  {title}:", *(f"    {line}" for line in how(name, notes["orca"]))]
    return lines


def run(notes: dict[str, Any], folder: Path) -> None:
    for name, title in STEPS.items():
        if name in notes["feito"]:
            continue
        print(f"\n=== {title} ===\n")
        if notes.get("começado") == name and (left := [one for one in LEFT.get(name, ()) if os.path.lexists(folder / one)]):
            print(f"Este passo ficou pela metade, e deixou na pasta do teste: {', '.join(left)}.")
            must("Apagar o que ele deixou ali e refazer?")
            for one in left:
                removed(folder, one)
        notes["começado"] = name
        save(notes, folder)
        said = DO[name](notes, folder)
        notes["feito"][name] = said
        save(notes, folder)
        print(f"{said[0].upper()}{said[1:]}.")


def report(notes: dict[str, Any]) -> str:
    done = notes["feito"]
    return "\n".join([
        "| O que | Valor |", "| --- | --- |", f"| Versão do SAWE candidato | {notes.get('versão', 'não instalada')} |", f"| SHA-256 da wheel | {notes['sha256']} |",
        f"| SHA-256 do install.sh | {notes['instalador_sha256']} |", f"| OPA | {notes.get('opa', 'não conferido')} |", "", "| Passo do ambiente isolado | Resultado |", "| --- | --- |",
        *(f"| {title} | {done.get(name, 'não feito')} |" for name, title in STEPS.items()),
        *(f"| Em uso, depois: {name} | {said} |" for name, (_, said) in notes.get("comparação", {}).items())])


def erase(notes: dict[str, Any], folder: Path) -> None:
    if owed(notes):
        raise Stopped("o painel ainda pode usar esta pasta. Devolva antes o que é do Orca, rodando sem --apagar")
    if "comparar" not in notes["feito"]:
        print("A comparação com a instalação em uso ainda não foi feita. Sem a pasta, as anotações se perdem.")
    print(f"Serão apagados, em {folder}: {', '.join(PARTS.values())} e as anotações. De um link sai só ele.")
    must("Apagar?")
    for part in PARTS.values():
        removed(folder, part)
    for part in (f"{NOTES}.novo", NOTES):  # por último: quem parar no meio ainda pode apagar o resto
        removed(folder, part)
    if left := sorted(one.name for one in folder.iterdir()):
        print(f"Não fui eu que criei, e ficou: {', '.join(left)}.")
    else:
        folder.rmdir()
        print("Apagada.")


def stop(*_: Any) -> None:
    raise KeyboardInterrupt


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--wheel", help="o arquivo da wheel candidata")
    parser.add_argument("--sha256", help="o SHA-256 dela")
    parser.add_argument("--instalador", help="o install.sh da SAWE, do commit da wheel")
    parser.add_argument("--pasta", default=USUAL, help=f"a pasta do teste, que não pode existir ({USUAL})")
    only = parser.add_mutually_exclusive_group()
    for name, text in (("comparar", "só comparar o que está em uso com o anotado"), ("relatorio", "só mostrar o relatório"), ("apagar", "apagar a pasta do teste")):
        only.add_argument(f"--{name}", action="store_true", help=text)
    args = parser.parse_args()
    given = Path(args.pasta).expanduser().absolute()
    folder = given.parent.resolve() / given.name
    notes: dict[str, Any] | None = None
    for one in (signal.SIGTERM, signal.SIGHUP):  # fechar o terminal também é parar
        signal.signal(one, stop)
    try:
        notes = load(folder)
        if notes is None:
            if args.comparar or args.relatorio or args.apagar:
                raise Stopped(f"não há um teste em {folder}")
            fresh = begin(args, folder)
            explain(fresh)
            must("Começar?")
            folder.mkdir(mode=0o700, exist_ok=True)
            folder.chmod(0o700)
            notes = fresh
            save(notes, folder)
        elif args.relatorio:
            print(report(notes))
            return 0
        elif args.apagar:
            erase(notes, folder)
            return 0
        elif args.comparar:
            if "antes" not in notes:
                raise Stopped("nada foi anotado ainda")
            compare(notes, folder)
            save(notes, folder)
            return 0 if all(one[0] for one in notes["comparação"].values()) else 1
        elif (args.wheel and real(Path(args.wheel).expanduser()) != Path(notes["wheel"])) or (args.sha256 and args.sha256.lower() != notes["sha256"]) or (
                args.instalador and real(Path(args.instalador).expanduser()) != Path(notes["instalador"])):
            raise Stopped("este teste é de outra candidata ou de outro instalador. Apague-o com --apagar, ou diga outra pasta em --pasta")
        run(notes, folder)
    except (Stopped, KeyboardInterrupt, OSError) as exc:
        print(f"\nParei: {str(exc) or 'você interrompeu'}.")
        print("Este script não escreve na instalação em uso." + (f" Para continuar: {again(folder)}" if notes else " Nada foi feito."))
        print(*owed(notes or {}), sep="\n")
        return 1
    print(f"\n=== Relatório: cole daqui para baixo, depois de ler, junto com o do accept.py ===\n{report(notes)}")
    print(f"\nA pasta do teste continua em {shlex.quote(str(folder))}. Para apagá-la: {again(folder, '--apagar')}")
    return 0 if all(one[0] for one in notes["comparação"].values()) else 1


if __name__ == "__main__":
    sys.exit(main())
