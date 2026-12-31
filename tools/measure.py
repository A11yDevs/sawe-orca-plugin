#!/usr/bin/env python3
"""E2-a: mede, no seu Orca, o que o painel do SAWE precisa saber. Só lê.

    python3 tools/measure.py                     mostra o que será feito; não chama o Orca
    python3 tools/measure.py --preparar PASTA    instala em PASTA, que não pode existir, uma sawe de teste
    python3 tools/measure.py --testar            pergunta antes, carrega esta pasta como plugin de desenvolvimento, mede e a descarrega

Com --preparar, baixa o SAWE em um commit fixo, instala-a em um ambiente próprio e copia os perfis de exemplo do Core e da Toolbox.
A sua sawe, os seus perfis e o seu journal não são lidos nem mudados: a de teste usa só PASTA. Para desfazer, apague PASTA.

Com --testar, chama só a CLI do Orca: version, plugin validate, plugin dev load, plugin dev request, plugin open e plugin dev unload.
O plugin roda a sawe com cinco consultas possíveis e nenhum registro; esta medida usa três. Cada contexto pergunta ao GitHub e ao Orca.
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
SAWE = "68082610d55ff639a01c2dc261ba6b219172235a"  # main after E2-b; the CI has the same
SAID = {True: "sim", False: "não", None: "não lido"}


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


def yes(question: str) -> bool:
    for _ in range(5):
        answer = said(f"{question} [sim/não]").lower()
        if answer in ("sim", "s", "não", "nao", "n"):
            return answer in ("sim", "s")
        print("Responda sim ou não.")
    return False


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
        found = asked("ask", {"epoch": now.get("epoch"), "generation": now.get("generation"), "read": read})
        if found.get("kind") not in ("stale", "busy", "cancelled"):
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


def prepare(folder: Path) -> int:
    """Uma sawe de teste, que só responde com a configuração e o estado de teste. Assim a medida prova que as duas preferências chegam a ela."""
    if not (3, 11) <= sys.version_info[:2] <= (3, 14):
        print(f"O SAWE pede Python 3.11 a 3.14, e este é o {sys.version.split()[0]}. Rode com outro, como python3.13. Nada foi feito.")
        return 1
    if folder.exists() or FOLDER == folder or FOLDER in folder.parents:
        print("A pasta já existe, ou está dentro do plugin. Escolha outra. Nada foi feito.")
        return 1
    source, venv, config = folder / "fonte", folder / "venv", folder / "config" / "sawe"
    source.mkdir(parents=True)
    for words in (["git", "init", "-q", str(source)],
                  ["git", "-C", str(source), "fetch", "-q", "--depth", "1", "https://github.com/A11yDevs/sawe", SAWE],
                  ["git", "-C", str(source), "checkout", "-q", "FETCH_HEAD"],
                  [sys.executable, "-m", "venv", str(venv)],
                  [str(venv / "bin" / "pip"), "install", "-q", "--disable-pip-version-check", str(source)]):
        subprocess.run(words, check=True)
    (config / "profiles").mkdir(parents=True)
    shutil.copytree(source / "tests/fixtures/domains/software-development", config / "domains/software-development")
    for name in ("acessilia-observe", "acessilia-toolbox-observe"):
        shutil.copy(source / f"integration/profiles/{name}.json", config / "profiles")
    program = folder / "sawe"
    program.write_text(f"#!/bin/sh\n[ \"$XDG_CONFIG_HOME\" = {shlex.quote(str(folder / 'config'))} ] &&"
                       f" [ \"$XDG_STATE_HOME\" = {shlex.quote(str(folder / 'estado'))} ] || exit 64\n"
                       f"exec {shlex.quote(str(venv / 'bin' / 'sawe'))} \"$@\"\n", encoding="utf-8")
    program.chmod(0o755)
    print(f"Pronto. No Orca, informe:\nCaminho da sawe: {program}\nPasta-base de configuração: {folder / 'config'}\n"
          f"Pasta-base de estado: {folder / 'estado'}\nSem as duas pastas, a sawe de teste não responde (foreign). Perfis: acessilia-observe e acessilia-toolbox-observe.")
    return 0


def measure(report: dict[str, Any]) -> None:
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
    print("\nNo Orca, abra Settings > Plugins > SAWE e confira o Caminho da sawe e as pastas-base de configuração e de estado. Se o opa, o gh ou o orca estiverem em outra pasta, informe-a também.")
    said("Tecle Enter quando terminar.")
    found = asked("environment", {})
    report |= {name: found.get(key) for name, key in (("API do host", "api"), ("runtime do worker", "runtime"), ("plataforma", "platform"),
               ("preferências lidas", "settings"), ("sawe encontrada", "sawe"), ("ferramentas no PATH", "tools"), ("workspace", "workspace"),
               ("variáveis do worker", "variables"))}
    report["XDG_CONFIG_HOME ou XDG_STATE_HOME no terminal"] = any(one in os.environ for one in ("XDG_CONFIG_HOME", "XDG_STATE_HOME"))
    report["GH_TOKEN ou GITHUB_TOKEN no terminal"] = any(one in os.environ for one in ("GH_TOKEN", "GITHUB_TOKEN"))
    profile, target = said("Perfil do SAWE para testar (não entra no relatório):"), said("Trabalho, como DONO/REPO#N (não entra no relatório):")
    if profile and target and not associated(profile, target):
        report["interrompido"] = "o Orca não associou o trabalho: é preciso um workspace desta máquina em foco"
    elif profile and target:
        for name, read in (("reconhecimento", "whoami"), ("diagnóstico", "doctor"), *((f"contexto {n}", "context") for n in (1, 2, 3))):
            print(f"Consultando: {name}…")
            report[name] = told(reading(read))
    report["painel aberto pela CLI"] = orca("plugin", "open", KEY, "--panel", "sawe")[0] == 0
    print("\nNo painel SAWE do Orca, o workspace já está associado ao perfil e ao trabalho. Espere a consulta.")
    for name, question in (
            ("painel mostra o contexto", "Apareceram o próximo passo, os impedimentos, os achados, as operações e o que não se sabe, legíveis?"),
            ("legível no outro tema", "Troque o tema do Orca. O texto e os botões continuam legíveis?"),
            ("tudo pelo teclado, com foco visível", "Só com o teclado, dá para atualizar, abrir uma operação e trocar o trabalho, vendo onde está o foco?"),
            ("fechar no meio e voltar funciona", "Escolha Atualizar, troque de aba do painel antes do fim e volte. O painel abre e consulta de novo?")):
        report[name] = yes(question)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--testar", action="store_true", help="carregar o plugin no Orca, depois de perguntar")
    parser.add_argument("--preparar", metavar="PASTA", type=Path, help="instalar uma sawe de teste em uma pasta nova")
    args = parser.parse_args()
    if args.preparar is not None:
        return prepare(args.preparar.expanduser().resolve())
    if not args.testar:
        print(f"{__doc__}\nNada foi executado. Primeiro --preparar PASTA, depois --testar")
        return 0
    if shutil.which("orca") is None:
        print("A CLI do Orca não está no PATH. Nada foi feito.")
        return 1
    if not yes("Carregar este plugin no Orca desta máquina, medir e descarregá-lo no fim?"):
        print("Nada foi feito.")
        return 1
    report: dict[str, Any] = {}
    try:
        measure(report)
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
    print("\nPara saber se as preferências ficam, feche o Orca, abra-o e rode de novo: vale a linha 'preferências já preenchidas ao carregar'.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
