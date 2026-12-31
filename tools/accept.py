#!/usr/bin/env python3
"""E2-d: o roteiro de docs/aceite.md, uma pergunta por vez. Responda sim, não ou não testei.

    python3 tools/accept.py                 começa, ou continua de onde parou
    python3 tools/accept.py --refazer 5 9   pergunta de novo essas conferências
    python3 tools/accept.py --relatorio     mostra o relatório do que já foi respondido
    python3 tools/accept.py --recomecar     apaga as respostas e começa

Rode no terminal em que o coordenador trabalha: a sawe, o perfil e as pastas são os dele. Cada resposta é guardada na hora em .aceite.json,
nesta pasta e fora do git: dá para parar, ou fechar o Orca com o terminal dentro, e continuar depois.

O script só lê. Pede à sawe o reconhecimento, o diagnóstico e o contexto, como consumidor panel, e à CLI do Orca a versão. Não instala, não
muda preferência e não desliga nada: isso é com você, em cada passo.

O relatório tem as versões, as respostas e o que você escrever sobre um não. O perfil, o trabalho e as pastas não entram nele nem no arquivo.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import measure  # noqa: E402

FOLDER = measure.FOLDER
SCRIPT, SAVED = FOLDER / "docs" / "aceite.md", FOLDER / ".aceite.json"
ANSWERS = {"sim": "sim", "s": "sim", "não": "não", "nao": "não", "n": "não", "não testei": "não testei", "nao testei": "não testei",
           "nt": "não testei", "parar": "parar", "p": "parar"}
# Roda no Python da sawe: quem ela é, e de onde veio.
ABOUT = """
import importlib.metadata as m, json
def one(name):
    try: d = m.distribution(name)
    except m.PackageNotFoundError: return None
    return {"version": d.version, "url": json.loads(d.read_text("direct_url.json") or "{}")}
print(json.dumps({"sawe": one("sawe-engine"), "ctk": one("a11ydevs-ctk")}))
"""


class Stopped(Exception):
    """A pessoa parou. O que respondeu está guardado."""


def steps() -> tuple[list[str], list[tuple[str, str, str]]]:
    """Os passos de instalar e as conferências, do próprio documento: o script não tem outro roteiro."""
    text = SCRIPT.read_text(encoding="utf-8").replace("**", "")
    part = lambda title: text.split(f"\n## {title}\n")[1].split("\n## ")[0]  # noqa: E731
    install = re.findall(r"^\d+\. (.+)$", part("Instalar"), re.M)
    checks = re.findall(r"^\| (\d+) \| (.+?) \| (.+?) \| *\|$", part("Conferir"), re.M)
    return install, checks


def ran(*words: str, timeout: int = 150) -> str:
    try:
        return subprocess.run(words, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


def commit(folder: str) -> str | None:
    head = ran("git", "-C", folder, "rev-parse", "HEAD")
    return head and head + (" com mudanças" if ran("git", "-C", folder, "status", "--porcelain", "--untracked-files=no") else "") or None


def installed(program: str) -> dict[str, Any]:
    """A sawe e o CTK do ambiente em que o programa roda. Vazio, se ele não disser que Python usa."""
    try:
        with open(program, "rb") as file:
            first = file.readline(500).decode("utf-8", "replace")
        found = json.loads(ran(first[2:].strip(), "-I", "-c", ABOUT)) if first.startswith("#!") and "python" in first else {}
    except (OSError, ValueError):
        return {}
    return found


def origin(one: dict[str, Any]) -> tuple[str | None, str | None]:
    """O commit e o SHA-256, conforme o jeito da instalação. A pasta local nunca é dita."""
    url = one.get("url") or {}
    archive = url.get("archive_info") or {}
    sha = (archive.get("hashes") or {}).get("sha256") or str(archive.get("hash") or "").removeprefix("sha256=") or None
    if "vcs_info" in url:
        return url["vcs_info"].get("commit_id"), sha
    return (commit(str(url.get("url")).removeprefix("file://")) if "dir_info" in url else None), sha


def combination() -> dict[str, str]:
    """O que é aceito. Se mudar, as respostas de antes não valem."""
    found = installed(shutil.which("sawe") or "")
    sawe, ctk = found.get("sawe") or {}, found.get("ctk") or {}
    where, wheel = origin(sawe)
    manifest = json.loads((FOLDER / "orca-plugin.json").read_text(encoding="utf-8"))
    version = re.search(r"\d+\.\d+\.\d+\S*", measure.orca("--version")[2])
    return {
        "Versão e commit do SAWE": f"{sawe.get('version', 'não lida')}, {where or 'commit não registrado na instalação'}",
        "SHA-256 da wheel do SAWE": wheel or "não foi instalado de uma wheel com SHA registrado",
        "Pin do CTK (`a11ydevs-ctk`)": f"{ctk.get('version', 'não lido')}, {origin(ctk)[1] or 'sem SHA registrado'}",
        "Versão e commit do plugin": f"{manifest['version']}, {commit(str(FOLDER)) or 'commit desconhecido'}",
        "Versão e `pluginApi` do Orca": f"{version[0] if version else 'não lida'}, {manifest['pluginApi']} no manifesto",
    }


def query(profile: str, name: str, value: dict[str, Any]) -> dict[str, Any]:
    """A mesma pergunta do painel, pela CLI, com o ambiente deste terminal."""
    try:
        found = json.loads(ran("sawe", "--profile", profile, "--consumer", "panel", name, json.dumps(value)))
    except ValueError:
        return {}
    return found if isinstance(found, dict) else {}


def codes(answer: dict[str, Any]) -> str:
    told = [str(one.get("code")) for one in (*answer.get("reasons", ()), *([answer["error"]] if answer.get("error") else ()))]
    return ", ".join([str(answer.get("status", "sem resposta do contrato")), *told])


def bases() -> tuple[str, str]:
    home = Path.home()
    return os.environ.get("XDG_CONFIG_HOME") or str(home / ".config"), os.environ.get("XDG_STATE_HOME") or str(home / ".local/state")


def ability(profile: str) -> str:
    """Se o perfil deixa o painel fazer o que o passo 4 pede. O alvo não existe: uma recusa diz da permissão, e não do trabalho."""
    who = query(profile, "host.whoami@1", {})
    if (who.get("result") or {}).get("recognized") is not True:
        return f"A sawe não reconhece o consumidor panel neste perfil: {(who.get('result') or {}).get('why') or codes(who)}."
    refused = [name for name, value in (("workflow.context@1", {"target": "-"}), ("workflow.status@1", {}), ("workflow.operation@1", {"operation": "-"}),
                                        ("host.doctor@1", {})) if "UNKNOWN_CAPABILITY" in codes(query(profile, name, value))]
    return f"Falta no perfil, para o consumidor panel: {', '.join(refused)}." if refused else "Conferi: o perfil tem as quatro consultas."


def seen(profile: str, target: str) -> list[str]:
    """O que a CLI do coordenador responde sobre o trabalho, para comparar com o painel."""
    answer = query(profile, "workflow.context@1", {"target": target, "compact": True})
    if answer.get("status") != "ok":
        return [f"A CLI não respondeu ao contexto: {codes(answer)}."]
    result = answer["result"]
    now, given = result.get("now") or {}, result.get("operations") or {}
    lines = [f"Pela CLI: next {now.get('next')}, next_kind {now.get('next_kind')}."]
    if given.get("status") not in ("recorded", "none_recorded"):
        return [*lines, "A CLI também não leu as operações."]
    left = (result.get("reduced") or {}).get("operations") or []
    lines += [f"Operação {one.get('id')}: {one.get('recorded_state')}" for one in given.get("items") or ()]
    lines += [f"Mais {len(left)} terminadas, deixadas de fora por tamanho."] if left else []
    if len(lines) == 1:
        lines.append("Nenhuma operação registrada para este trabalho. As conferências 2 e 3 só provam o journal com um trabalho que tenha alguma.")
    return lines


def helped(number: str, profile: str, target: str) -> list[str]:
    """O que o script pode adiantar em uma conferência."""
    config, state = bases()
    if number in ("2", "3"):
        print("Consultando a sawe deste terminal…")
        return seen(profile, target)
    if number == "7":
        return ["Se este terminal é do Orca, pode fechar: rode o script de novo depois, e ele volta a esta pergunta."]
    if number == "12":
        return ["Em outro terminal, nesta pasta:",
                f"  python3 tools/measure.py --preparar ~/sawe-aceite --perfil {config}/sawe/profiles/{profile}.json --operacao {target}",
                "No painel deve aparecer uma só operação, com a intenção registrada: é a de teste."]
    return []


def undo(number: str) -> list[str]:
    config, state = bases()
    return [f"Desfaça agora, em Settings > Plugins > SAWE: configuração {config}, estado {state}, e o Caminho da sawe de antes."] if number in ("11", "12") else []


def ask(question: str) -> str:
    for _ in range(10):
        answer = ANSWERS.get(measure.said(f"{question} [sim/não/não testei/parar]").lower())
        if answer == "parar":
            raise Stopped
        if answer:
            return answer
        print("Responda sim, não, não testei ou parar.")
    raise Stopped


def load() -> dict[str, Any]:
    try:
        found = json.loads(SAVED.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return found if isinstance(found, dict) and isinstance(found.get("answers"), dict) and isinstance(found.get("combination"), dict) else {}


def save(state: dict[str, Any]) -> None:
    fresh = SAVED.with_suffix(".novo")
    fresh.write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")
    fresh.replace(SAVED)  # nunca pela metade


def verdict(answers: dict[str, Any], names: list[str]) -> str:
    said = [answers.get(one, {}).get("answer") for one in names]
    if "não" in said:
        return f"**Não aceito:** {said.count('não')} de {len(names)} não passaram."
    if said.count("sim") == len(names):
        return "**Aceito nesta combinação:** todas passaram."
    return f"**Incompleto:** {said.count('sim')} de {len(names)} passaram, {said.count('não testei')} não foram testadas e {said.count(None)} estão sem resposta."


def report(state: dict[str, Any], install: list[str], checks: list[tuple[str, str, str]]) -> str:
    answers, cell = state["answers"], lambda text: text.replace("|", "\\|")
    row = lambda name, action: f"| {name} | {cell(action)} | {answers.get(name, {}).get('answer', 'sem resposta')} | {cell(answers.get(name, {}).get('note', ''))} |"  # noqa: E731
    names = [*(f"I{n}" for n in range(1, len(install) + 1)), *(one[0] for one in checks)]
    return "\n".join([
        verdict(answers, names), "", "| O que | Valor |", "| --- | --- |", *(f"| {name} | {value} |" for name, value in state["combination"].items()), "",
        "| # | Passo | Resultado | O que aconteceu |", "| --- | --- | --- | --- |",
        *(row(f"I{n}", action) for n, action in enumerate(install, 1)), *(row(number, action) for number, action, _ in checks)])


def run(state: dict[str, Any], install: list[str], checks: list[tuple[str, str, str]]) -> None:
    items = [*((f"I{n}", action, "") for n, action in enumerate(install, 1)), *checks]
    pending = [one for one in items if one[0] not in state["answers"]]
    if not pending:
        return
    print("\nO que é aceito:", *(f"  {name}: {value}" for name, value in state["combination"].items()), sep="\n")
    print("\nO perfil e o trabalho não são guardados. Escolha um trabalho com operações registradas pelo coordenador.")
    profile, target = measure.said("Perfil do SAWE:"), measure.said("Trabalho, como DONO/REPO#N:")
    if not measure.PROFILES.fullmatch(f"{profile}.json") or not target:
        print("Sem um perfil e um trabalho não dá para conferir. Nada foi respondido.")
        raise Stopped
    head = (commit(str(FOLDER)) or "COMMIT").split()[0]
    for name, action, expected in pending:
        title = f"Instalar {name[1:]} de {len(install)}" if name.startswith("I") else f"Conferência {name} de {len(checks)}"
        print(f"\n=== {title} ===\n{action.replace('@COMMIT', f'@{head}').replace('PERFIL', profile).replace('DONO/REPO#N', target)}")
        if expected:
            print(f"Esperado: {expected}")
        told = [ability(profile)] if name == "I4" else [f"Neste terminal: {' e '.join(bases())}"] if name == "I3" else helped(name, profile, target)
        for line in told:
            print(line)
        answer = ask("Feito?" if name.startswith("I") else "Foi como o esperado?")
        note = measure.said("O que aconteceu? Uma linha, sem caminhos, contas nem títulos. Enter deixa em branco:") if answer == "não" else ""
        state["answers"][name] = {"answer": answer, **({"note": note} if note else {})}
        save(state)
        for line in undo(name) if answer != "não testei" else ():
            print(line)
            measure.said("Tecle Enter quando desfizer.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refazer", metavar="N", nargs="+", help="perguntar de novo: 1 a 13, ou I1 a I4 para os passos de instalar")
    parser.add_argument("--relatorio", action="store_true", help="só mostrar o relatório")
    parser.add_argument("--recomecar", action="store_true", help="apagar as respostas e começar")
    args = parser.parse_args()
    install, checks = steps()
    names = {*(f"I{n}" for n in range(1, len(install) + 1)), *(one[0] for one in checks)}
    state = load()
    if args.relatorio:
        print(report(state, install, checks) if state else "Ainda não há respostas.")
        return 0
    if args.refazer and (wrong := [one for one in args.refazer if one.upper() not in names]):
        parser.error(f"não há {', '.join(wrong)} no roteiro")
    missing = [name for name in ("sawe", "orca") if shutil.which(name) is None]
    if missing:
        print(f"Não achei no PATH deste terminal: {', '.join(missing)}. Rode no terminal do coordenador. Nada foi feito.")
        return 1
    if args.recomecar and state and not measure.yes("Apagar as respostas já dadas?"):
        return 1
    current = combination()
    if state and not args.recomecar and state["combination"] != current:
        changed = [name for name, value in current.items() if state["combination"].get(name) != value]
        print(f"Mudou desde as respostas guardadas: {', '.join(changed)}. O aceite vale para uma combinação só.")
        if not measure.yes("Apagar as respostas de antes e começar com a combinação atual?"):
            print("Nada foi mudado. Para ver as respostas de antes: --relatorio")
            return 1
        state = {}
    if args.recomecar or not state:
        state = {"combination": current, "answers": {}}
    for one in args.refazer or ():
        state["answers"].pop(one.upper(), None)
    try:
        run(state, install, checks)
    except (Stopped, KeyboardInterrupt):
        print("\nParado. As respostas dadas estão guardadas. Para continuar: python3 tools/accept.py")
    print(f"\n=== Relatório: cole daqui para baixo, depois de ler ===\n{report(state, install, checks)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
