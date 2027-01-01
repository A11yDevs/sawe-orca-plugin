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
import shlex
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import measure  # noqa: E402

FOLDER = measure.FOLDER
SCRIPT, SAVED = FOLDER / "docs" / "aceite.md", FOLDER / ".aceite.json"
WHEEL, PLUGIN, CODE = "SHA-256 da wheel do SAWE", "Versão e commit do plugin", ("orca-plugin.json", "package.json", "src")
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
CHANGED = " com mudanças"


class Stopped(Exception):
    """A pessoa parou. O que respondeu está guardado."""


def steps() -> list[dict[str, str]]:
    """Os passos, do próprio documento: o script não tem outro roteiro. I1 a I4 são os de instalar; N1 a N5 e P1 a P19, o que a 0.2.0 traz; 1 a 14, as outras conferências."""
    found = []
    for part in re.split(r"^### ", SCRIPT.read_text(encoding="utf-8"), flags=re.M)[1:]:
        title, body = part.split("\n## ")[0].split("\n", 1)
        name, _, action = title.partition(". ")
        todo, _, question = body.partition("**Pergunta:** ")
        found.append({"name": name, "action": action, "todo": todo.strip(), "question": question.split("\n")[0].strip()})
    return found


def shown(text: str, values: dict[str, str]) -> str:
    """O texto de um passo no terminal: os seus valores, e cada comando em uma linha só dele, pronto para copiar."""
    text = re.sub(r"\{(\w+)\}", lambda one: values.get(one[1], one[0]), text)
    lines, command = [], False
    for line in text.split("\n"):
        if line.startswith("```"):
            command = not command
        elif command:
            lines.append(f"    {line}")
        else:
            lines.append(line.replace("**", "").replace("`", ""))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines))


def ran(*words: str, timeout: int = 150) -> str:
    try:
        return subprocess.run(words, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


def commit(folder: str) -> str | None:
    head = ran("git", "-C", folder, "rev-parse", "HEAD")
    return head and head + (CHANGED if ran("git", "-C", folder, "status", "--porcelain", "--untracked-files=no") else "") or None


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
    if "archive_info" in url and not sha:  # o uv, que o install.sh da sawe usa, deixa o SHA que conferiu só no endereço
        sha = (re.search(r"#sha256=([0-9a-f]{64})$", str(url.get("url"))) or [None, None])[1]
    if "vcs_info" in url:
        return url["vcs_info"].get("commit_id"), sha
    return (commit(str(url.get("url")).removeprefix("file://")) if "dir_info" in url else None), sha


def combination(before: dict[str, str]) -> dict[str, str]:
    """O que é aceito. Se mudar, as respostas de antes não valem."""
    found = installed(shutil.which("sawe") or "")
    sawe, ctk = found.get("sawe") or {}, found.get("ctk") or {}
    where, wheel = origin(sawe)
    manifest = json.loads((FOLDER / "orca-plugin.json").read_text(encoding="utf-8"))
    version = re.search(r"\d+\.\d+\.\d+\S*", measure.orca("--version")[2])
    return {
        "Versão e commit do SAWE": f"{sawe.get('version', 'não lida')}, {where or 'commit não registrado na instalação'}",
        WHEEL: wheel or "não foi instalado de uma wheel com SHA registrado",
        "Pin do CTK (`a11ydevs-ctk`)": f"{ctk.get('version', 'não lido')}, {origin(ctk)[1] or 'sem SHA registrado'}",
        PLUGIN: f"{manifest['version']}, {accepted(before.get(PLUGIN, ''))}",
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


def program() -> str:
    """O caminho da sawe deste terminal, sem atalhos: o mesmo em todos os passos."""
    return str(Path(shutil.which("sawe") or "sawe").resolve())


def again() -> str:
    """O que uma janela nova do terminal precisa para ser igual a esta."""
    given = [f"{name}={shlex.quote(os.environ[name])}" for name in ("XDG_CONFIG_HOME", "XDG_STATE_HOME", "GH_CONFIG_DIR") if os.environ.get(name)]
    return " ".join(["export", *given, f'PATH={shlex.quote(str(Path(program()).parent))}:"$PATH"'])


def plugins() -> list[dict[str, Any]] | None:
    """Os plugins que o Orca tem. None, se a CLI não disser."""
    try:
        found = json.loads(measure.orca("plugin", "list", "--json")[1])["result"]["plugins"]
    except (ValueError, KeyError, TypeError):
        return None
    return [one for one in found if isinstance(one, dict)] if isinstance(found, list) else None


def copies() -> tuple[dict[str, Any] | None, bool]:
    """O SAWE instalado, e se a versão de teste está carregada: cada um tem as suas preferências."""
    ours = [one for one in plugins() or () if str(one.get("pluginKey", "")).endswith(".sawe")]
    return next((one for one in ours if not one.get("isDev")), None), any(one.get("isDev") for one in ours)


def preferences(key: str) -> dict[str, Any] | None:
    """As preferências que o Orca guardou para este plugin, só lidas. None, se a pasta do Orca não for a esperada."""
    given = os.environ.get("ORCA_USER_DATA_PATH")
    usual = Path.home() / ("Library/Application Support" if sys.platform == "darwin" else ".config")
    # XDG_CONFIG_HOME pode ser só da sawe deste terminal: ela só vale para o Orca se ele guarda algo ali.
    base = os.environ.get("XDG_CONFIG_HOME") if sys.platform != "darwin" else None
    places = [Path(given)] if given else [*([Path(base) / "orca"] if base else []), usual / "orca"]
    data = next((one / "plugins-data" for one in places if (one / "plugins-data").is_dir()), None)
    if data is None:
        return None
    try:
        found = json.loads((data / key / "settings.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        return None
    return found if isinstance(found, dict) else None


def place(given: str) -> Path | None:
    """O caminho de uma preferência, como o plugin o lê: aceita ~, e recusa um relativo."""
    path = Path.home() / given[2:] if given.startswith("~/") else Path.home() if given == "~" else Path(given)
    return path.resolve() if path.is_absolute() else None


def reason(lacks: list[str]) -> str:
    """O que faltou, para o relatório, que é público: sem os caminhos, que vêm depois de dois-pontos ou de um ponto."""
    return "; ".join(["conferido pelo script", *(re.split(r": |\. ", line)[0].rstrip(".") for line in lacks)])


def checked(name: str, values: dict[str, str], profile: str) -> tuple[bool | None, list[str]]:
    """O que o script confere sozinho: se está certo, e o que falta. None: só a pessoa sabe."""
    if name == "I4":
        said = ability(profile)
        return said.startswith("Conferi"), [said]
    if name not in ("I1", "I2", "I3") or plugins() is None:
        return None, []
    installed_one, testing = copies()
    if installed_one is None:
        return False, ["O SAWE ainda não está instalado no Orca." + (" Só a versão de teste está carregada." if testing else "")]
    if name == "I1":
        wrong = ["A versão de teste ainda está carregada: retire-a com o primeiro comando."] if testing else []
        if values.get("mudanças"):
            wrong.append("O código do plugin nesta pasta tem mudanças sem commit. O instalado não as tem: guarde-as em um commit, ou desfaça-as, e rode de novo.")
        found = (installed_one.get("source") or {}).get("resolvedCommit")
        # Sem os objetos do git não se sabe o que cada commit executa: aí só vale o mesmo commit.
        if found and found != values["commit"] and not (code(found) and code(found) == code(values["commit"])):
            wrong.append(f"O commit instalado é outro: {found}.")
        if installed_one.get("status") not in ("running", "idle"):
            wrong.append(f"O Orca ainda não o ativou ({installed_one.get('status')}). Aprove-o, ou ligue-o em Settings > Plugins.")
        return (False, wrong) if wrong else (True if found else None, [])
    kept = preferences(str(installed_one["pluginKey"]))
    if kept is None:
        return None, []
    wrong = []
    for key, title, wanted in (("sawe", "Caminho da sawe", values["sawe"]), ("config", "Pasta-base de configuração", values["config"]),
                               ("state", "Pasta-base de estado", values["estado"])):
        has = kept.get(key)
        if not isinstance(has, str) or not has.strip():
            wrong.append(f"{title} está vazio. O valor é {wanted}")
        elif place(has.strip()) is None:
            wrong.append(f"{title} não é um caminho completo: {has.strip()}. O valor é {wanted}")
        elif place(has.strip()) != Path(wanted).resolve():
            wrong.append(f"{title} é outro: {has.strip()}. O valor é {wanted}")
    # O arquivo diz o que o Orca guardou, e não o que o painel lê: no passo 3, só a pessoa vê o painel.
    return (False, wrong) if wrong else (True if name == "I2" else None, [])


def helped(number: str, profile: str, target: str) -> list[str]:
    """O que o script pode adiantar em um passo."""
    if number in ("2", "3"):
        print("Consultando a sawe deste terminal…")
        return seen(profile, target)
    if number == "7":
        return ["Se este terminal é do Orca, ele fecha junto. Abra outro e rode:", f"    {again()}", f"    cd {shlex.quote(str(FOLDER))}", "    python3 tools/accept.py",
                "O script volta a esta pergunta."]
    if number in ("13", "14"):
        measure.said(f"Tecle Enter quando {'desligar' if number == '13' else 'remover'} o plugin.")
        found = query(profile, "workflow.status@1", {})
        counts = (found.get("result") or {}).get("journal") or {}
        return [f"A CLI respondeu: {codes(found)}. Operações deste perfil: {', '.join(f'{n} {state}' for state, n in sorted(counts.items())) or 'nenhuma'}."]
    return []


def code(one: str) -> str:
    """O que o plugin executa, naquele commit. Vazio, se não der para saber."""
    return ran("git", "-C", str(FOLDER), "rev-parse", *(f"{one}:{path}" for path in CODE)) if re.fullmatch(r"[0-9a-f]{40}|HEAD", one) else ""


def accepted(before: str) -> str:
    """O commit que se aceita: o das respostas guardadas, se o plugin ainda é o mesmo. O roteiro e os scripts podem mudar."""
    if ran("git", "-C", str(FOLDER), "status", "--porcelain", "--", *CODE):
        return f"{ran('git', '-C', str(FOLDER), 'rev-parse', 'HEAD') or 'commit desconhecido'}{CHANGED}"
    old = before.rpartition(", ")[2]
    if old and code(old) and code(old) == code("HEAD"):
        return old
    return ran("git", "-C", str(FOLDER), "rev-parse", "HEAD") or "commit desconhecido"


def expected(state: dict[str, Any]) -> dict[str, str]:
    """O que se espera achar no Orca."""
    config, folder = bases()
    told = state["combination"][PLUGIN].rpartition(", ")[2]
    return {"commit": told.removesuffix(CHANGED), "mudanças": "sim" if told.endswith(CHANGED) else "", "sawe": program(), "config": config, "estado": folder}


def undo(number: str) -> list[str]:
    config, state = bases()
    return ["", "Agora desfaça, em Settings > Plugins > SAWE:", f"  Caminho da sawe: {program()}", f"  Pasta-base de configuração: {config}",
            f"  Pasta-base de estado: {state}"] if number in ("N5", "11", "12") else []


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


def report(state: dict[str, Any], script: list[dict[str, str]]) -> str:
    answers, cell = state["answers"], lambda text: text.replace("|", "\\|")
    row = lambda name, action: f"| {name} | {cell(action)} | {answers.get(name, {}).get('answer', 'sem resposta')} | {cell(answers.get(name, {}).get('note', ''))} |"  # noqa: E731
    return "\n".join([
        verdict(answers, [one["name"] for one in script]), "", "| O que | Valor |", "| --- | --- |", *(f"| {name} | {value} |" for name, value in state["combination"].items()), "",
        "| # | Passo | Resultado | O que aconteceu |", "| --- | --- | --- | --- |",
        *(row(one["name"], one["action"]) for one in script)])


def recheck(state: dict[str, Any]) -> None:
    """Um sim de instalar vale enquanto for verdade: as preferências podem ser as de outra cópia, ou ter mudado depois. O perfil é conferido adiante."""
    answers = state["answers"]
    # Depois do 13 o plugin já foi desligado; de N1 a N5, as preferências são as de teste.
    if "13" in answers or (state.get("testing") and "N5" not in answers):
        return
    values = expected(state)
    for name in ("I1", "I2", "I3"):
        if answers.get(name, {}).get("answer") == "sim" and checked(name, values, "")[0] is False:
            del answers[name]
            print(f"O passo {name[1:]} de instalar tinha sim, mas conferi e não está certo. Vou perguntar de novo.")


def run(state: dict[str, Any], script: list[dict[str, str]]) -> None:
    pending = [one for one in script if one["name"] not in state["answers"]]
    if not pending:
        return
    print("\nO que é aceito:", *(f"  {name}: {value}" for name, value in state["combination"].items()), sep="\n")
    print("\nO perfil e o trabalho não são guardados. Escolha um trabalho com operações registradas pelo coordenador.")
    profile, target = measure.said("Perfil do SAWE:"), measure.said("Trabalho, como DONO/REPO#N:")
    if not measure.PROFILES.fullmatch(f"{profile}.json") or not target:
        print("Sem um perfil e um trabalho não dá para conferir. Nada foi respondido.")
        raise Stopped
    values = {**expected(state), "plugin": str(FOLDER), "perfil": profile, "trabalho": target, "casa": str(Path.home())}
    print("\nDeixe esta janela aberta e faça cada passo fora dela, onde ele disser. Depois volte e responda. Com parar, dá para continuar outra hora.")
    for one in pending:
        name = one["name"]
        of = len([x for x in script if x["name"][0] == name[0] or (name + x["name"]).isdigit()])
        kind = f"{'Instalar, passo' if name.startswith('I') else 'O que a 0.2.0 traz no uso, passo' if name.startswith('P') else 'O que a 0.2.0 traz, passo'} {name[1:]} de {of}" if not name.isdigit() else f"Conferência {name} de {of}"
        if name == "N1":  # quem parar aqui já pode ter trocado as preferências
            state["testing"] = True
            save(state)
        print(f"\n=== {kind}: {one['action']} ===\n\n{shown(one['todo'], values)}\n")
        right, lacks = checked(name, values, profile)
        while right is False:
            print("\n".join(["Conferi, e falta:", *(f"  {line}" for line in lacks)]))
            answer = ANSWERS.get(measure.said("Tecle Enter para eu conferir de novo, ou responda não, não testei ou parar:").lower())
            if answer == "parar":
                raise Stopped
            if answer in ("não", "não testei"):
                break
            right, lacks = checked(name, values, profile)
        if right is not None:
            state["answers"][name] = {"answer": "sim" if right else answer, "note": reason(lacks)}
            save(state)
            if right:
                print("Conferi sozinho: está certo.")
            continue
        for line in (told := helped(name, profile, target)):
            print(line)
        if told:
            print()
        answer = ask(shown(one["question"], values))
        note = measure.said("O que aconteceu? Uma linha, sem caminhos, contas nem títulos. Enter deixa em branco:") if answer == "não" else ""
        state["answers"][name] = {"answer": answer, **({"note": note} if note else {})}
        save(state)
        for line in (back := undo(name) if answer != "não testei" or name == "N5" else []):
            print(line)
        while back:
            stop = measure.said("Tecle Enter quando desfizer.").lower() in ("parar", "p")
            right, lacks = checked("I2", values, profile)
            if right is False:
                print("\n".join(["Conferi, e falta:", *(f"  {line}" for line in lacks)]))
            if stop:
                raise Stopped
            if right is not False:
                break


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refazer", metavar="N", nargs="+", help="perguntar de novo: 1 a 14, N1 a N5 e P1 a P19 para o que a 0.2.0 traz, ou I1 a I4 para os passos de instalar")
    parser.add_argument("--relatorio", action="store_true", help="só mostrar o relatório")
    parser.add_argument("--recomecar", action="store_true", help="apagar as respostas e começar")
    args = parser.parse_args()
    script = steps()
    names = {one["name"] for one in script}
    state = load()
    if args.relatorio:
        print(report(state, script) if state else "Ainda não há respostas.")
        return 0
    if args.refazer and (wrong := [one for one in args.refazer if one.upper() not in names]):
        parser.error(f"não há {', '.join(wrong)} no roteiro")
    missing = [name for name in ("sawe", "orca") if shutil.which(name) is None]
    if missing:
        print(f"Não achei no PATH deste terminal: {', '.join(missing)}. Rode no terminal do coordenador, com o ambiente da sawe ativado. Nada foi feito.")
        return 1
    if args.recomecar and state and not measure.yes("Apagar as respostas já dadas?"):
        return 1
    current = combination(state.get("combination", {}))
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
        recheck(state)
        run(state, script)
    except (Stopped, KeyboardInterrupt):
        print("\nParado. As respostas dadas estão guardadas. Para continuar: python3 tools/accept.py")
    print(f"\n=== Relatório: cole daqui para baixo, depois de ler ===\n{report(state, script)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
