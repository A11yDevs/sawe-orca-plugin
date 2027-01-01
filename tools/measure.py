#!/usr/bin/env python3
"""E2-a: mede, no seu Orca, o que o painel do SAWE precisa saber. Só lê.

    python3 tools/measure.py                     mostra o que será feito; não chama o Orca
    python3 tools/measure.py --testar [PASTA]    pergunta antes, instala em PASTA uma sawe de teste, se ela ainda não existe, carrega
                                                 esta pasta como plugin de desenvolvimento, mede e a descarrega
    python3 tools/measure.py --preparar PASTA [--perfil ARQUIVO] [--operacao DONO/REPO#N]
                                                 só instala a sawe de teste; copia também esse perfil, e registra no journal de teste uma
                                                 operação de mentira desse trabalho, que ninguém despachou

Sem PASTA, vale ~/sawe-teste. A preparação baixa o SAWE em um commit fixo, instala-a em um ambiente próprio e copia os perfis de exemplo do Core e da Toolbox.
A sua sawe, os seus perfis e o seu journal não são lidos nem mudados: a de teste usa só PASTA, e a medida não pergunta nada enquanto as
preferências do plugin forem outras. A única exceção é o arquivo que você indicar em --perfil, que é copiado. Para desfazer, apague PASTA.

A medida chama só a CLI do Orca: version, plugin validate, plugin dev load, plugin dev request, plugin open e plugin dev unload.
O plugin roda a sawe com oito consultas possíveis e nenhum registro; esta medida usa três. Cada contexto pergunta ao GitHub e ao Orca.
O worker roda com os privilégios da sua conta: não é isolamento, e o Orca pede a sua aprovação.

O relatório tem sim e não, tempos, códigos, versões e nomes de variáveis: nenhum valor, caminho, conta, repositório ou branch. O
perfil e o trabalho que você digitar não aparecem nele. Leia antes de colar.
"""
from __future__ import annotations

import argparse
import contextlib
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import termios
import time
from pathlib import Path
from typing import Any

FOLDER, KEY = Path(__file__).resolve().parent.parent, "local.sawe"
SAWE = "5b1c9d5fcfba95d992a7e72520ad864837c022bb"  # of 1.5.0, with the stages and the addresses (SAWE PR 213); the CI has the same
PROFILE, REPOSITORY = "acessilia-observe", "A11yDevs/acessilia"
MARK = f"{SAWE} 2"  # o número muda quando a preparação muda
PROFILES = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]*\.json")
SAID = {True: "sim", False: "não", None: "não lido ou não testado"}


def orca(*args: str, timeout: int = 60) -> tuple[int, str, str]:
    """O código, a saída, e a saída com os avisos, que não são da resposta."""
    try:
        done = subprocess.run(["orca", *args], capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return 127, "", type(exc).__name__
    return done.returncode, done.stdout, done.stdout + done.stderr


def asked(name: str, value: dict[str, Any]) -> dict[str, Any]:
    """O que o worker respondeu, pelo caminho que o painel usa."""
    code, text, _ = orca("plugin", "dev", "request", str(FOLDER), name, "--data", json.dumps(value), "--timeout-ms", "120000", "--json", timeout=170)
    try:
        found = json.loads(text)
    except ValueError:
        return {}
    for _ in range(3):  # com --json, a CLI pode pôr a resposta dentro de um envelope
        if isinstance(found, dict) and found.get("name") != name and isinstance(found.get("result"), dict):
            found = found["result"]
    return found["result"] if code == 0 and isinstance(found, dict) and isinstance(found.get("result"), dict) else {}


def said(question: str) -> str:
    """Só vale o que for digitado depois da pergunta."""
    with contextlib.suppress(termios.error, OSError, ValueError):  # não é um terminal
        termios.tcflush(sys.stdin, termios.TCIFLUSH)
    try:
        return input(f"{question} ").strip()
    except EOFError:
        print("\nSem um terminal para responder.")
        return ""


def yes(question: str, *, skips: bool = False) -> bool | None:
    """None, se a pessoa não testou: isso não é um não."""
    for _ in range(5):
        answer = said(f"{question} [{'sim/não/não testei' if skips else 'sim/não'}]").lower()
        if answer in ("sim", "s", "não", "nao", "n"):
            return answer in ("sim", "s")
        if skips and answer in ("não testei", "nao testei", "nt"):
            return None
        print("Responda sim, não ou não testei." if skips else "Responda sim ou não.")
    return None if skips else False


def associated(profile: str, target: str | None) -> bool:
    """Associa o workspace em foco, como a pessoa faria no painel. Só há resposta para o que está associado."""
    now = asked("view", {})
    given = {"epoch": now.get("epoch"), "generation": now.get("generation"), "profile": profile, "target": target}
    return (asked("associate", given) if now else {}).get("association") == {"profile": profile, "target": target}


def reading(read: str) -> dict[str, Any]:
    """Uma consulta, pelo mesmo pedido que o painel faz. Se ele também estiver consultando, espera a vez."""
    found: dict[str, Any] = {}
    for _ in range(20):
        now = asked("view", {})
        found = asked("ask", {"epoch": now.get("epoch"), "generation": now.get("generation"), "context": now.get("context"), "read": read})
        if found.get("kind") not in ("stale", "busy", "full", "cancelled"):
            break
        time.sleep(1)
    return found


def told(found: dict[str, Any]) -> str:
    """Uma leitura, sem nada do trabalho."""
    if not found:
        return "sem resposta do worker"
    if found.get("kind") != "answer":
        return f"{found.get('kind')}, {found.get('ms')} ms"
    answer = found["answer"]
    codes = [one["code"] for one in (*answer.get("reasons", ()), *([answer["error"]] if "error" in answer else ()))]
    result, more = answer.get("result") or {}, []
    if "recognized" in result:
        more = [f"reconhecido: {SAID[result['recognized']]}", *([str(result["why"])] if result.get("why") else [])]
    if "now" in result:
        journal = (result.get("sources") or {}).get("journal") or {}
        there = journal.get("why") != "there is no journal yet" if journal.get("status") == "read" else None  # não lido não é ausente
        more = [f"próximo conhecido: {SAID[result['now'].get('next') is not None]}", f"next_kind {result['now'].get('next_kind')}",
                *(f"{name} {one.get('status')}" for name, one in result.get("sources", {}).items()),
                f"há journal: {SAID[there]}", f"{len(json.dumps(result))} caracteres"]
    checks = (answer.get("details") or result).get("checks", ())
    # O nome do perfil e o do domínio vêm depois dos dois-pontos.
    more += [f"{one['check'].partition(':')[0]} {SAID.get(one['ok'])}" for one in checks]
    return ", ".join([answer["status"], *codes, *more, f"{found.get('ms')} ms"])


def python() -> str | None:
    """Um Python que o SAWE aceita, 3.11 a 3.14, e que cria ambientes: este, ou um dos que há na máquina."""
    places = os.pathsep.join((os.environ.get("PATH", ""), "/opt/homebrew/bin", "/usr/local/bin"))
    others = (shutil.which(name, path=places) for name in ("python3.13", "python3.14", "python3.12", "python3.11"))
    for found in (sys.executable if (3, 11) <= sys.version_info[:2] <= (3, 14) else None, *others):
        if found and subprocess.run([found, "-c", "import venv, ensurepip"], capture_output=True).returncode == 0:
            return found
    return None


def ready(folder: Path) -> bool:
    """A preparação escreve a marca por último. Com outra marca, a sawe de teste é de outro commit, ou foi preparada de outro jeito."""
    with contextlib.suppress(OSError):
        return (folder / "preparada").read_text(encoding="utf-8") == MARK
    return False


def values(folder: Path) -> str:
    return (f"  Caminho da sawe:             {folder / 'sawe'}\n  Pasta-base de configuração:  {folder / 'config'}\n"
            f"  Pasta-base de estado:        {folder / 'estado'}")


def prepare(folder: Path, profile: Path | None = None) -> int:
    """Uma sawe de teste, que só responde com a configuração e o estado de teste. Assim a medida prova que as duas preferências chegam a ela."""
    if ready(folder) and profile is None:
        print(f"A sawe de teste já está pronta. As preferências do plugin são:\n{values(folder)}")
        return 0
    if FOLDER == folder or FOLDER in folder.parents or (folder.exists() and not ours(folder)):
        print("A pasta já existe e não tem uma sawe de teste, ou está dentro do plugin. Escolha outra. Nada foi feito.")
        return 1
    if profile is not None and not PROFILES.fullmatch(profile.name):
        print("O perfil é um arquivo NOME.json, da pasta de perfis da sawe. Nada foi feito.")
        return 1
    interpreter = python()
    if interpreter is None:
        print(f"O SAWE pede Python 3.11 a 3.14. Este é o {sys.version.split()[0]}, e não achei outro. Com o Homebrew: brew install python@3.13. Nada foi feito.")
        return 1
    if folder.exists():
        if not yes(f"A sawe de teste em {folder} é de outra versão, ou vai receber outro perfil. Apagar essa pasta e instalar de novo?"):
            print("Nada foi feito.")
            return 1
        shutil.rmtree(folder)
    print("Instalando a sawe de teste. Leva cerca de um minuto…")
    try:
        install(folder, interpreter, profile)
    except BaseException as exc:  # o que ficou pela metade é só desta pasta, que não existia
        shutil.rmtree(folder, ignore_errors=True)
        if not isinstance(exc, (OSError, subprocess.CalledProcessError)):
            raise
        print("A instalação da sawe de teste falhou, e o que ela criou foi apagado. O motivo está acima.")
        return 1
    print(f"Pronta. As preferências do plugin são:\n{values(folder)}")
    return 0


def ours(folder: Path) -> bool:
    """Se a pasta é uma que a preparação fez, também a de antes da marca."""
    return (folder / "sawe").is_file() and (folder / "fonte" / ".git").is_dir() and (folder / "venv").is_dir()


def seed(folder: Path, target: str, profile: str = PROFILE) -> bool:
    """Uma operação de mentira no journal de teste, para haver o que abrir no painel."""
    words = [str(folder / "venv/bin/python"), str(FOLDER / "tools/seed.py"), str(folder / "estado/sawe"), target, profile]
    return subprocess.run(words, capture_output=True).returncode == 0


def install(folder: Path, interpreter: str, profile: Path | None = None) -> None:
    source, venv, config = folder / "fonte", folder / "venv", folder / "config" / "sawe"
    source.mkdir(parents=True)
    for words in (["git", "init", "-q", str(source)],
                  ["git", "-C", str(source), "fetch", "-q", "--depth", "1", "https://github.com/A11yDevs/sawe", SAWE],
                  ["git", "-C", str(source), "checkout", "-q", "FETCH_HEAD"],
                  [interpreter, "-m", "venv", str(venv)],
                  [str(venv / "bin" / "pip"), "install", "-q", "--disable-pip-version-check", str(source)]):
        subprocess.run(words, check=True)
    (config / "profiles").mkdir(parents=True)
    shutil.copytree(source / "tests/fixtures/domains/software-development", config / "domains/software-development")
    for name in ("acessilia-observe", "acessilia-toolbox-observe"):
        shutil.copy(source / f"integration/profiles/{name}.json", config / "profiles")
    if profile is not None:
        shutil.copy(profile, config / "profiles")
    program = folder / "sawe"
    program.write_text(f"#!/bin/sh\n[ \"$XDG_CONFIG_HOME\" = {shlex.quote(str(folder / 'config'))} ] &&"
                       f" [ \"$XDG_STATE_HOME\" = {shlex.quote(str(folder / 'estado'))} ] || exit 64\n"
                       f": > {shlex.quote(str(folder / 'usada'))}\n"
                       f"exec {shlex.quote(str(venv / 'bin' / 'sawe'))} \"$@\"\n", encoding="utf-8")
    program.chmod(0o755)
    (folder / "preparada").write_text(MARK, encoding="utf-8")


def configured(folder: Path) -> str | None:
    """O que ainda falta para a sawe de teste responder pelo worker, ou None. Nada é perguntado a uma sawe com outras pastas."""
    found = asked("environment", {})
    if not found:
        return "o worker do plugin não respondeu"
    given, workspace = found.get("settings") or {}, found.get("workspace") or {}
    missing = [title for key, title in (("sawe", "Caminho da sawe"), ("config", "Pasta-base de configuração"), ("state", "Pasta-base de estado"))
               if not given.get(key)]
    if missing:
        return f"o plugin ainda não recebeu: {', '.join(missing)}"
    bases = asked("view", {}).get("folders") or {}
    if bases != {"config": str(folder / "config"), "state": str(folder / "estado")}:
        return "as pastas-base informadas não são as da sawe de teste. Se forem as suas, anote-as antes de trocar"
    if not found.get("sawe"):
        return "não há um programa no Caminho da sawe informado"
    if not (workspace.get("focused") and workspace.get("matched")) or workspace.get("remote"):
        return "é preciso um workspace desta máquina em foco no Orca"
    if not associated(PROFILE, None):
        return "o Orca não associou o workspace ao perfil de teste"
    (folder / "usada").unlink(missing_ok=True)
    who = reading("whoami")
    if who.get("kind") != "answer":
        return f"a sawe de teste não respondeu ({who.get('kind', 'sem resposta')})"
    if not (folder / "usada").exists():
        return "quem respondeu não foi a sawe de teste: confira o Caminho da sawe"
    result = who["answer"].get("result") or {}
    return None if result.get("recognized") is True else f"a sawe de teste não reconheceu o perfil ({result.get('why', 'sem motivo')})"


def measure(report: dict[str, Any], folder: Path) -> None:
    """Escreve em ``report`` à medida que sabe: o que já se sabe serve também se a medida for interrompida."""
    version = re.search(r"\d+\.\d+\.\d+", orca("--version")[2])
    report["versão do Orca"] = version[0] if version else None
    code, _, text = orca("plugin", "validate", str(FOLDER))
    report["manifesto válido"] = code == 0
    if code != 0:
        print(text.replace(str(FOLDER), "PASTA"))
        return
    report["carregado"] = False  # desde aqui há o que descarregar, também se a medida for interrompida
    code, _, text = orca("plugin", "dev", "load", str(FOLDER))
    if code != 0:
        print(text.replace(str(FOLDER), "PASTA"))
        mark = re.search(r"--approve[ =]([\w:.+/=-]+)", text)
        if mark is None or not yes("O Orca mostrou acima o que o plugin pede. Aprovar?"):
            report["aprovação pedida"] = mark is not None
            return
        code, _, text = orca("plugin", "dev", "load", str(FOLDER), "--approve", mark[1])
    report["carregado"] = code == 0
    if code != 0:
        return
    first = asked("environment", {})
    report["preferências já preenchidas ao carregar"] = any((first.get("settings") or {}).values()) if first else None
    mine = asked("view", {}).get("association") or {}
    if mine.get("profile") not in (None, PROFILE) and not yes("Este workspace já tem um trabalho associado no painel, e a medida troca essa associação. Continuar?"):
        report["interrompido"] = "o workspace já tinha uma associação"
        return
    wrong = configured(folder)
    if wrong is None:
        print("\nAs preferências da rodada anterior continuam no Orca, e a sawe de teste respondeu.")
    else:
        print(f"\nNo Orca, abra Settings > Plugins > SAWE e cole estes três valores. Deixe Pastas das ferramentas vazio.\n{values(folder)}")
        for _ in range(6):
            if said("Tecle Enter quando terminar, ou digite parar.").lower() == "parar":
                wrong = "a pessoa parou a medida"
                break
            wrong = configured(folder)
            if wrong is None:
                break
            print(f"Ainda não: {wrong}.")
    found = asked("environment", {})
    report |= {name: found.get(key) for name, key in (("API do host", "api"), ("runtime do worker", "runtime"), ("plataforma", "platform"),
               ("preferências lidas", "settings"), ("sawe encontrada", "sawe"), ("ferramentas no PATH", "tools"), ("workspace", "workspace"),
               ("variáveis do worker", "variables"))}
    report["XDG_CONFIG_HOME ou XDG_STATE_HOME no terminal"] = any(one in os.environ for one in ("XDG_CONFIG_HOME", "XDG_STATE_HOME"))
    report["GH_TOKEN ou GITHUB_TOKEN no terminal"] = any(one in os.environ for one in ("GH_TOKEN", "GITHUB_TOKEN"))
    if wrong is not None:
        # Sem a sawe não há o que ver no painel, e um "não" das perguntas de baixo não diria nada dele.
        report["interrompido"] = wrong
        return
    print(f"\nEscolha uma issue ou uma PR do A11yDevs/acessilia. O perfil de teste é {PROFILE}, que é desse repositório.")
    target = ""
    for _ in range(5):
        number = said("Só o número dela (não entra no relatório):").lstrip("#")
        if number.isdecimal():
            target = f"{REPOSITORY}#{number}"
            break
        print("Digite só o número, como 123.")
    if not target:
        report["interrompido"] = "nenhum trabalho foi informado"
        return
    report["operação de teste registrada"] = seed(folder, target)
    if not associated(PROFILE, target):
        report["interrompido"] = "o Orca não associou o trabalho ao workspace em foco"
        return
    for name, read in (("reconhecimento", "whoami"), ("diagnóstico", "doctor"), *((f"contexto {n}", "context") for n in (1, 2, 3))):
        print(f"Consultando: {name}…")
        report[name] = told(reading(read))
    report["painel aberto pela CLI"] = orca("plugin", "open", KEY, "--panel", "sawe")[0] == 0
    print(f"\nNo painel SAWE do Orca, que fica na barra lateral direita, o workspace já está associado a {target}. Espere aparecer Consulta terminada.")
    for name, question in (
            ("painel mostra o contexto", "Apareceram o próximo passo, os impedimentos, os achados, as operações e o que não se sabe, legíveis?"),
            ("legível no outro tema", "Troque o tema do Orca. O texto e os botões continuam legíveis?"),
            ("tudo pelo teclado, com foco visível", "Só com o teclado, dá para atualizar, abrir os eventos da operação de teste e trocar o trabalho, vendo onde está o foco?"),
            ("fechar no meio e voltar funciona", "Escolha Atualizar, troque de aba do painel antes do fim e volte. O painel abre e consulta de novo?")):
        report[name] = yes(question, skips=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--testar", metavar="PASTA", type=Path, nargs="?", const=Path("~/sawe-teste"), help="medir no Orca, depois de perguntar")
    parser.add_argument("--preparar", metavar="PASTA", type=Path, help="instalar uma sawe de teste em uma pasta nova")
    parser.add_argument("--perfil", metavar="ARQUIVO", type=Path, help="com --preparar: copiar também este perfil")
    parser.add_argument("--operacao", metavar="DONO/REPO#N", help="com --preparar: registrar no journal de teste uma operação deste trabalho")
    args = parser.parse_args()
    if args.preparar is None and (args.perfil or args.operacao):
        parser.error("--perfil e --operacao só valem com --preparar")
    if args.preparar is not None:
        folder, profile = args.preparar.expanduser().resolve(), args.perfil and args.perfil.expanduser().resolve()
        failed = prepare(folder, profile)
        if failed or not args.operacao:
            return failed
        done = seed(folder, args.operacao, profile.stem if profile else PROFILE)
        print(f"A operação de teste de {args.operacao} {'está' if done else 'NÃO foi registrada'} no journal de teste.")
        return 0 if done else 1
    if args.testar is None:
        print(f"{__doc__}\nNada foi executado. Para medir: --testar")
        return 0
    if shutil.which("orca") is None:
        print("A CLI do Orca não está no PATH. Nada foi feito.")
        return 1
    folder = args.testar.expanduser().resolve()
    if not ready(folder):
        if not yes(f"Instalar uma sawe de teste em {folder}, separada da sua?"):
            print("Nada foi feito.")
            return 1
        if prepare(folder) != 0:
            return 1
    if not yes("Carregar este plugin no Orca desta máquina, medir e descarregá-lo no fim?"):
        print("Nada foi feito.")
        return 1
    report: dict[str, Any] = {}
    try:
        measure(report, folder)
    finally:  # também se foi interrompido
        if "carregado" in report:  # também se só faltou aprovar: a pasta fica na lista do Orca
            gone = orca("plugin", "dev", "unload", str(FOLDER))[0] == 0
            if report["carregado"]:
                report["descarregado"] = gone
            if not gone:
                print(f"ATENÇÃO: retire o plugin {KEY} à mão, em Settings > Plugins.")
    print("\n=== Relatório: cole daqui para baixo ===")
    for name, value in report.items():
        print(f"{name}: {SAID[value] if value is None or isinstance(value, bool) else value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)}")
    print("\nSe você fechou e abriu o Orca desde a rodada anterior, a linha 'preferências já preenchidas ao carregar' diz se elas ficaram.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
