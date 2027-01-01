#!/usr/bin/env python3
"""P1-0 da SAWE 1.5.0: um plugin de prova, para saber o que o Orca permite ao painel. Descartável, e separado do painel do SAWE.

    python3 prova/prova.py                    mostra o que será feito e o que o plugin pede; não chama o Orca
    python3 prova/prova.py --testar           pergunta antes, carrega o plugin de prova, testa e o retira
    python3 prova/prova.py --testar OR-1 OR-3 só essas perguntas, e só as permissões delas

Rode em um terminal fora do Orca, com o Orca aberto. Cada pergunta pode ser pulada. A OR-6 fica por último e leva 10 minutos.

O que o plugin faz: ouve os eventos do Orca, lê a lista de workspaces, mostra uma notificação e um item na barra de estado, e tem
uma página com três botões. Ele não chama a sawe nem outro programa, não abre arquivo, perfil, journal ou repositório, não guarda
nada e não usa a rede. O endereço da OR-4 é você que escolhe, e quem o abre é o seu navegador. O worker roda com os privilégios da
sua conta: não é isolamento, e o Orca pede a sua aprovação.

Este script chama só a CLI do Orca: version, plugin validate, plugin dev load, plugin dev request, plugin open, plugin restart,
plugin dev unload e, na OR-3, worktree list. O plugin fica em uma pasta temporária, apagada no fim.

O relatório tem só sim, não ou não testado, contagens, códigos e versões: nenhum caminho, nome, endereço ou conta. Leia antes de colar.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import shutil
import sys
import tempfile
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "tools"))
import measure  # noqa: E402  só para chamar a CLI do Orca e fazer perguntas

ID, ENGINE, PANEL = "sawe-prova", "1.4.291", "prova"
QUESTIONS = {
    "OR-1": "trocar de workspace dá um evento por mudança, com o id certo",
    "OR-2": "um agente que muda de estado dá um evento, com o workspace e o estado",
    "OR-3": "a lista de workspaces dá o mesmo caminho e a mesma máquina que o Orca",
    "OR-4": "um endereço https abre com um clique e confirmação, e é recusado sem clique",
    "OR-5": "um clique copia um texto",
    "OR-6": "com o painel fechado por 10 minutos, o item na barra de estado mantém o worker",
    "OR-7": "a API de notificação diz se entregou",
    "OR-8": "um worker reiniciado no meio de um pedido dá erro ao painel",
    "OR-9": "com duas janelas, cada painel recebe o workspace da sua",
}
ORDER = ("OR-1", "OR-3", "OR-9", "OR-2", "OR-8", "OR-4", "OR-5", "OR-7", "OR-6")  # as que mais decidem primeiro; a mais longa no fim
NEEDS = {"OR-1": {"workspace:read"}, "OR-2": {"workspace:read", "agent:read"}, "OR-3": {"workspace:read"}, "OR-7": {"notifications:show"},
         "OR-9": {"workspace:read"}}
EVENTS = {"workspace:read": ("workspace.changed", "workspace.created", "workspace.removed"), "agent:read": ("agent.status.changed",)}
IDLE = 10 * 60
STATES = {"working", "blocked", "waiting", "done"}  # os que o Orca documenta
CODE = re.compile(r"[a-z][a-z_-]{0,39}")
SAID = {True: "sim", False: "não", None: "não testado"}
Parts = dict[str, Any]


class Stop(Exception):
    """A pergunta não pôde ser respondida: fica como não testada, com o motivo."""


def manifest(name: str, chosen: set[str], *, item: bool = False) -> dict[str, Any]:
    needs = sorted(set().union(*(NEEDS.get(one, set()) for one in chosen)))
    contributes: dict[str, Any] = {"panels": [{"id": PANEL, "title": "Prova do SAWE", "icon": "bug", "entry": "panel.html"}]}
    events = [{"on": event} for need in needs for event in EVENTS.get(need, ())]
    if events:
        contributes["events"] = events
    if item:
        contributes["statusBarItems"] = [{"id": "prova", "text": "Prova SAWE", "icon": "bug", "tooltip": "Plugin de teste do SAWE"}]
    return {
        "manifestVersion": 2, "execution": "trusted-worker", "id": name, "name": f"Prova do SAWE ({name})", "version": "0.0.1",
        "description": "Plugin de teste, descartável. Não é o painel do SAWE.", "engines": {"orca": f">={ENGINE}"}, "pluginApi": 1,
        "main": "worker.mjs", "contributes": contributes, "capabilities": [{"kind": need} for need in needs]}


def manifests(chosen: set[str]) -> list[dict[str, Any]]:
    """O plugin das perguntas e, para a OR-6, dois que só diferem no item da barra e que nenhum evento acorda."""
    found = [manifest(ID, chosen - {"OR-6"})] if chosen - {"OR-6"} else []
    return found + ([manifest(f"{ID}-com-item", set(), item=True), manifest(f"{ID}-sem-item", set())] if "OR-6" in chosen else [])


def verdict(*parts: bool | None) -> bool | None:
    """Um não basta para não. Sem ele, o que faltou testar impede o sim."""
    return False if False in parts else None if None in parts or not parts else True


def code(value: Any) -> str:
    return value if isinstance(value, str) and CODE.fullmatch(value) else "outro"


class Plugin:
    """Um plugin de prova carregado como pasta de desenvolvimento."""

    def __init__(self, root: Path, given: dict[str, Any]) -> None:
        self.folder, self.key = root / given["id"], f"local.{given['id']}"
        shutil.copytree(HERE / "plugin", self.folder)
        (self.folder / "orca-plugin.json").write_text(json.dumps(given, indent=2) + "\n", encoding="utf-8")
        self.needs = {need["kind"] for need in given["capabilities"]}
        self.touched, self.epoch = False, None

    def load(self) -> None:
        if measure.orca("plugin", "validate", str(self.folder))[0] != 0:
            raise Stop("o Orca recusou o manifesto")
        self.touched = True  # desde aqui há o que retirar, também se faltar a aprovação
        loaded, found = self._load()
        if not loaded:
            error = found.get("error") if isinstance(found.get("error"), dict) else {}
            asked = error.get("data") if isinstance(error.get("data"), dict) else {}
            mark = asked.get("approvalFingerprint")
            if error.get("code") != "approval_required" or not isinstance(mark, str) or not re.fullmatch(r"[\w:.+/=-]+", mark):
                raise Stop("o Orca não carregou o plugin")
            self._expected(asked, asked.get("grants"))
            print(str(error.get("message")).replace(str(self.folder), "PASTA"))
            if not measure.yes("O Orca mostrou acima o que este plugin de teste pede. Aprovar?"):
                raise Stop("sem aprovação")
            loaded, found = self._load("--approve", mark)
        if not loaded:
            raise Stop("o Orca não carregou o plugin")
        plugin = (found.get("result") or {}).get("plugin")  # também se uma aprovação de antes dispensou a pergunta
        self._expected(plugin, plugin)

    def _load(self, *more: str) -> tuple[bool, dict[str, Any]]:
        done, text, _ = measure.orca("plugin", "dev", "load", str(self.folder), *more, "--json")
        try:
            found = json.loads(text)
        except ValueError:
            found = None
        return done == 0, found if isinstance(found, dict) else {}

    def _expected(self, plugin: Any, grants: Any) -> None:
        """O roteiro manda parar se o Orca pedir o que não está previsto. O que não se consegue ler também para."""
        try:
            kinds = {one["kind"] for one in grants["capabilities"]}
            same = (plugin["pluginKey"], grants["execution"]) == (self.key, "trusted-worker") and not grants.get("replacements")
        except (AttributeError, KeyError, TypeError):
            raise Stop("não deu para conferir as permissões que o Orca pede") from None
        if kinds != self.needs or not same:
            raise Stop("o Orca pede permissões diferentes das previstas")

    def unload(self) -> bool:
        return measure.orca("plugin", "dev", "unload", str(self.folder))[0] == 0

    def open(self) -> bool:
        return measure.orca("plugin", "open", self.key, "--panel", PANEL)[0] == 0

    def ask(self, name: str, **value: Any) -> dict[str, Any]:
        """O que o worker respondeu, pelo caminho que o painel usa."""
        done, text, _ = measure.orca("plugin", "dev", "request", str(self.folder), name, "--data", json.dumps(value),
                                     "--timeout-ms", "60000", "--json", timeout=100)
        found = result(done, text)
        if found.get("name") == name and isinstance(found.get("result"), dict):
            return found["result"]
        raise Stop(f"o worker não respondeu a {name}")

    def panels(self) -> list[dict[str, Any]]:
        """Os painéis abertos, com o workspace que cada um recebeu."""
        self.ask("post", event="roll")
        time.sleep(1.5)
        return self.ask("panels")["panels"]

    def told(self, about: str, since: int = 0) -> list[dict[str, Any]]:
        return [one for one in self.ask("told")["told"] if one["about"] == about][since:]

    def waited(self, about: str, since: int, seconds: int) -> dict[str, Any] | None:
        for _ in range(seconds):
            try:
                found = self.told(about, since)
            except Stop:  # um worker que acabou de ser reiniciado pode ainda recusar
                found = []
            if found:
                return found[0]
            time.sleep(1)
        return None

    def ready(self) -> None:
        """As perguntas da página pedem um painel aberto, e só um."""
        for _ in range(3):
            self.open()
            time.sleep(1)
            count = len(self.panels())
            if count == 1:
                return
            measure.said("Deixe o painel Prova do SAWE aberto na barra lateral direita do Orca, em uma só janela, e tecle Enter.")
        raise Stop(f"{count} painéis abertos responderam, e era preciso um")


def result(done: int, text: str) -> dict[str, Any]:
    """O resultado de uma chamada da CLI com --json, que vem dentro de um envelope."""
    try:
        found = json.loads(text)
    except ValueError:
        return {}
    if done != 0 or not isinstance(found, dict):
        return {}
    return found["result"] if "name" not in found and isinstance(found.get("result"), dict) else found


def step(plugin: Plugin, text: str, *kinds: str) -> list[dict[str, Any]]:
    """Os eventos que chegaram enquanto a pessoa fazia o que se pediu."""
    since = plugin.ask("events", since=10**9)["count"]
    measure.said(f"{text} Depois volte aqui e tecle Enter.")
    time.sleep(1.5)  # o Orca espera um pouco antes de avisar
    found = plugin.ask("events", since=since)
    if found["epoch"] != plugin.epoch:  # parado há mais de 5 minutos, o Orca o encerra, e a memória dele se perde
        raise Stop("o worker foi trocado no meio, e os eventos se perderam")
    return [one for one in found["events"] if one["event"] in kinds]


def or1(plugin: Plugin) -> Parts:
    print("Você vai trocar entre dois workspaces, A e B, clicando neles na barra lateral. Escolha quais.")
    measure.said("Comece com o workspace B em foco e tecle Enter.")
    seen, right, repeated, equal = [plugin.ask("focus")["workspace"]], [], 0, 0
    for name in "ABA":
        found = step(plugin, f"Vá para o workspace {name}.", "changed")
        now = plugin.ask("focus")["workspace"]
        # Um terminal que abre ou fecha também avisa: conta a mudança de foco, e o resto é dito como repetição.
        moves = [one for one, before in zip(found, [seen[-1], *(one["workspace"] for one in found)]) if one["workspace"] != before]
        repeated += len(found) - len(moves)
        equal += sum(one["same"] for one in found)
        right.append(len(moves) == 1 and moves[0]["workspace"] == now and moves[0]["listed"])
        seen.append(now)
    parts: Parts = {}
    if seen[0] != seen[2] or seen[1] != seen[3] or seen[0] == seen[1] or None in seen:
        parts["trocas"] = None
        parts["motivo"] = "o foco lido não foi B, A, B, A"
    else:
        parts["trocas"] = all(right)
    parts |= {"trocas com um só evento e o id certo": f"{sum(right)} de 3", "avisos do mesmo workspace, com terminais ou nome diferentes": repeated - equal,
              "avisos do mesmo workspace, iguais ao anterior": equal}
    if measure.yes("Criar e depois remover um workspace de teste, em um projeto Git? Isso cria e apaga uma branch e uma worktree."):
        made = step(plugin, "Crie pelo Orca um workspace novo, só para este teste.", "created")
        gone = step(plugin, "Remova pelo Orca esse mesmo workspace, e nenhum outro.", "removed")
        parts["criar"] = len(made) == 1 and made[0]["listed"]
        parts["remover"] = len(gone) == 1 and not gone[0]["listed"] and [one["workspace"] for one in gone] == [one["workspace"] for one in made]
        parts |= {"eventos ao criar": len(made), "eventos ao remover": len(gone)}
    else:
        parts |= {"criar": None, "remover": None}
    return {"resposta": verdict(parts["trocas"], parts["criar"], parts["remover"]), **parts}


def or2(plugin: Plugin) -> Parts:
    measure.said("Deixe em foco um workspace com um agente de teste já aberto e parado, e tecle Enter.")
    focus = plugin.ask("focus")["workspace"]
    found = step(plugin, "Peça ao agente algo curto, como: responda só oi. Isso usa um pouco do seu plano. Espere ele terminar.", "agent")
    mine = [one for one in found if one["workspace"] == focus is not None and one["listed"]]
    known = [one for one in mine if one.get("state") in STATES]
    states: dict[str, set[str]] = {}
    for one in known:
        states.setdefault(one["agent"], set()).add(one["state"])
    changed = any(len(each) > 1 for each in states.values())  # no mesmo agente: dois agentes parados não são uma mudança
    if not changed and not measure.yes("O agente respondeu?"):
        raise Stop("o agente não mudou de estado")
    return {"resposta": changed, "eventos desse workspace": len(mine), "deles, sem um estado conhecido": len(mine) - len(known),
            "agentes": len(states), "eventos ao todo": len(found), "estados": sorted({one["state"] for one in known})}


def or3(plugin: Plugin) -> Parts:
    given = plugin.ask("list")
    done, text, _ = measure.orca("worktree", "list", "--limit", "500", "--json")
    orca = result(done, text)
    if not isinstance(orca.get("worktrees"), list):
        raise Stop("a CLI do Orca não deu a lista de worktrees")
    local = lambda host: host or "local"  # noqa: E731  sem máquina escrita, é esta
    place = lambda rows: {(one.get("path"), local(one.get("hostId"))) for one in rows}  # noqa: E731
    ours, theirs = place(given["workspaces"]), place(orca["worktrees"])
    # A CLI também lista um projeto que é uma pasta. Já a pasta de um grupo de projetos só sai no plugin.
    extra = place(one for one in given["workspaces"] if one["kind"] == "worktree") - theirs
    missing = theirs - ours
    whole = not given["truncated"] and not orca.get("truncated")
    same = None if not whole or not theirs else not extra and not missing
    return {"resposta": same, "iguais": len(ours & theirs), "só no plugin": len(extra), "só na CLI": len(missing),
            "pastas só no plugin": len(ours - theirs - extra),
            "mesmo caminho, outra máquina": len({path for path, _ in ours - theirs} & {path for path, _ in missing}),
            "em outra máquina": sum(host != "local" for _, host in theirs), "listas inteiras": whole}


def or4(plugin: Plugin) -> Parts:
    plugin.ready()
    print("Escolha uma página pública, sem nada seu no endereço. Ela não entra no relatório.")
    for _ in range(5):
        url = measure.said("Endereço, começando com https://:")
        if public(url):
            break
        print("É preciso um endereço https, sem usuário nem senha.")
    else:
        raise Stop("nenhum endereço foi informado")
    since = len(plugin.told("open"))
    plugin.ask("post", event="url", value=url)
    plugin.ask("post", event="open")
    without = plugin.waited("open", since, 30)
    refused = None if without is None or without["code"] == "still_active" else without["opened"] is False and without["code"] == "not_permitted"
    print("No painel, clique em Abrir o endereço. Se o Orca perguntar, confirme, sem marcar a opção de permitir sempre.")
    measure.said("Quando terminar, tecle Enter.")
    clicked = next((one for one in plugin.told("open", since) if one["clicked"]), None)
    asked = measure.yes("O Orca pediu a sua confirmação antes de abrir?", skips=True) if clicked else None
    opened = measure.yes("A página abriu no navegador?", skips=True) if clicked else None
    return {"resposta": verdict(refused, asked, opened, clicked and clicked["opened"]), "sem clique, recusado": refused,
            "código sem clique": code(without["code"]) if without else None, "com clique, pediu confirmação": asked,
            "com clique, abriu": opened, "a API disse que abriu": clicked and clicked["opened"]}


def public(url: str) -> bool:
    try:
        parts = urlsplit(url)
        return parts.scheme == "https" and bool(parts.hostname) and "@" not in parts.netloc and not re.search(r"\s", url)
    except ValueError:
        return False


def or5(plugin: Plugin) -> Parts:
    plugin.ready()
    text = f"prova {secrets.token_hex(3)}"
    since = len(plugin.told("copy"))
    plugin.ask("post", event="text", value=text)
    if not measure.yes("Isto troca o que está na sua área de transferência. Continuar?"):
        raise Stop("a pessoa não quis trocar a área de transferência")
    print("No painel, clique em Copiar o texto.")
    pasted = measure.said("Depois cole aqui e tecle Enter:")
    clicked = next(iter(plugin.told("copy", since)), None)
    if clicked is None:
        raise Stop("o botão não foi usado")
    return {"resposta": pasted == text, "a página disse que copiou": clicked["copied"]}


def or7(plugin: Plugin) -> Parts:
    print("Vão aparecer duas notificações de teste. Se o Orca do seu celular estiver pareado, elas podem chegar lá também.")
    parts: Parts = {}
    agree = []
    for number, (name, where) in enumerate((("com o Orca em foco", "clique no Orca e deixe-o na frente"), ("fora de foco", "deixe outro aplicativo na frente")), 1):
        measure.said(f"Tecle Enter e, em 8 segundos, {where}.")
        delivered = plugin.ask("notify", seconds=8, number=number)["delivered"]
        seen = measure.yes(f"A notificação apareceu, com o título Teste {number} de 2 do SAWE, na tela ou na Central de Notificações?", skips=True)
        agree.append(None if seen is None else delivered == seen)
        parts |= {f"{name}, a API disse que entregou": delivered, f"{name}, apareceu": seen}
    return {"resposta": verdict(*agree), **parts}


def or8(plugin: Plugin) -> Parts:
    plugin.ready()
    before, token = plugin.ask("who")["epoch"], secrets.token_hex(4)
    plugin.ask("post", event="slow", value=token)
    for _ in range(10):  # só vale reiniciar um worker que já está com este pedido
        now = plugin.ask("who")
        if now["epoch"] == before and token in now["running"]:
            break
        time.sleep(0.5)
    else:
        raise Stop("o pedido do painel não chegou ao worker")
    if measure.orca("plugin", "restart", "--plugin", plugin.key)[0] != 0:
        raise Stop("o Orca não reiniciou o worker")
    found = plugin.waited("slow", 0, 45)  # a memória do worker é nova: o que há nela foi dito depois do reinício
    another = plugin.ask("who")["epoch"] != before
    if not another:
        raise Stop("o worker continuou o mesmo")
    if found is None:  # ele pode ter recebido o erro sem conseguir contar
        raise Stop("o painel não disse o que recebeu")
    if found["token"] != token:
        raise Stop("o painel respondeu a outro pedido")
    if found["code"] not in (None, "unavailable"):  # o que o Orca documenta para um worker que parou
        return {"resposta": None, "motivo": "o erro não é o de um worker que parou", "o painel recebeu": code(found["code"])}
    return {"resposta": found["code"] is not None, "o painel recebeu": code(found["code"]) if found["code"] else "uma resposta"}


def or9(plugin: Plugin) -> Parts:
    plugin.open()
    print("Clique com o botão direito em um workspace e abra-o em uma janela nova. Deixe outro, com outro nome, na primeira janela.")
    print("Abra o painel Prova do SAWE na barra lateral direita das duas janelas.")
    measure.said("Quando os dois painéis estiverem à vista, tecle Enter.")
    count = len(plugin.panels())
    if count != 2:
        raise Stop(f"{count} painéis abertos responderam, e eram precisos dois")
    clicks, views = [], []
    for name in ("primeira", "segunda", "primeira"):
        since = len(plugin.told("here"))
        measure.said(f"Na {name} janela, clique no workspace dela e depois em Estou nesta janela, no painel. Volte e tecle Enter.")
        found = plugin.told("here", since)
        if len(found) != 1:
            raise Stop("era preciso um clique no botão, em uma só janela")
        clicks.append(found[0]["panel"])
        views.append({one["panel"]: one for one in plugin.panels()})
    if clicks[0] != clicks[2] or clicks[0] == clicks[1] or any(set(view) != set(clicks) for view in views):
        raise Stop("os cliques não foram na primeira, na segunda e na primeira janela")
    steady = {kind: all(len({view[panel][kind] for view in views}) == 1 and views[0][panel][kind] for panel in clicks) for kind in ("event", "context")}
    apart = {kind: steady[kind] and views[0][clicks[0]][kind] != views[0][clicks[1]][kind] for kind in ("event", "context")}
    follows = all(len({one["event"] for one in view.values()}) == 1 for view in views)
    seen = measure.yes("Olhe os dois painéis agora. Cada um mostra o nome do workspace da sua própria janela?", skips=True)
    return {"resposta": verdict(apart["event"], seen), "isolamento dos eventos: cada painel ficou com o seu": apart["event"],
            "isolamento das consultas: cada painel leu o seu": apart["context"], "os dois painéis mostraram sempre o mesmo": follows, "visto na tela": seen}


def or6(plugins: list[Plugin]) -> Parts:
    alive, begun = {}, {}
    for name, plugin in zip(("com", "sem"), plugins):
        plugin.load()
        plugin.open()
        begun[name] = plugin.ask("who")["epoch"]
    plugins[0].ask("item")
    if not measure.yes("Apareceu Prova SAWE na barra de estado do Orca? Se a barra estiver escondida, mostre-a antes de responder.", skips=True):
        raise Stop("o item não foi visto na barra de estado, e sem ele a espera não diria nada")
    measure.said("Feche a barra lateral direita do Orca, para fechar o painel, e tecle Enter. Depois não a abra, nem deixe o Mac dormir, por 10 minutos.")
    for name, plugin in zip(("com", "sem"), plugins):  # fechar o painel não pode ter trocado o worker antes da espera
        begun[name] = plugin.ask("who")["epoch"]
    clock, wall = time.monotonic(), time.time()
    print(f"Esperando até {time.strftime('%H:%M:%S', time.localtime(wall + IDLE))}. Ctrl-C desiste desta pergunta.")
    try:
        time.sleep(IDLE)
    except KeyboardInterrupt:
        raise Stop("a pessoa não esperou os 10 minutos") from None
    slept = abs((time.time() - wall) - (time.monotonic() - clock)) > 30
    for name, plugin in zip(("com", "sem"), plugins):
        alive[name] = plugin.ask("who")["epoch"] == begun[name]
    quiet = measure.yes("O painel ficou fechado o tempo todo?")
    why = ("o Mac dormiu" if slept else "o painel não ficou fechado" if not quiet else
           "o worker sem item também continuou, e não se sabe se foi o item que manteve o outro" if alive["com"] and alive["sem"] else None)
    return {"resposta": None if why else alive["com"], **({"motivo": why} if why else {}), "com item, o worker continuou": alive["com"], "sem item, o worker continuou": alive["sem"],
            "o item apareceu": True, "o Mac dormiu": slept, "o painel ficou fechado": quiet}


RUN = {"OR-1": or1, "OR-2": or2, "OR-3": or3, "OR-4": or4, "OR-5": or5, "OR-7": or7, "OR-8": or8, "OR-9": or9}


def test(chosen: list[str], plugins: list[Plugin], report: dict[str, Any]) -> None:
    version = re.search(r"\d+\.\d+\.\d+", measure.orca("--version")[2])
    report["versão do Orca"] = version[0] if version else None
    pair = plugins[-2:] if "OR-6" in chosen else []
    main = plugins[0] if len(plugins) > len(pair) else None
    if main:
        main.load()
        who = main.ask("who")
        report["API do host"] = f"{who['api']['major']}.{who['api']['minor']}"
        report["plataforma"] = code(who["platform"])
    for one in chosen:
        print(f"\n--- {one}: {QUESTIONS[one]}")
        report[one] = {"resposta": None, "motivo": "interrompida"}
        try:
            if not measure.yes("Fazer esta agora? Não pula."):
                report[one] = {"resposta": None, "motivo": "pulada"}
                continue
            if one != "OR-6":
                main.epoch = main.ask("who")["epoch"]
            report[one] = or6(pair) if one == "OR-6" else RUN[one](main)
        except Stop as why:
            report[one] = {"resposta": None, "motivo": str(why)}
        print(f"{one}: {SAID[report[one]['resposta']]}")


def shown(value: Any) -> str:
    if value is None or isinstance(value, bool):
        return SAID[value]
    return ", ".join(value) or "nenhum" if isinstance(value, list) else str(value)


def lines(report: dict[str, Any]) -> list[str]:
    told = [f"{name}: {shown(value)}" for name, value in report.items() if name not in QUESTIONS]
    for one, text in QUESTIONS.items():
        parts = dict(report.get(one) or {"resposta": None, "motivo": "não escolhida"})
        told.append(f"{one}, {text}: {shown(parts.pop('resposta'))}")
        told += [f"  {name}: {shown(value)}" for name, value in parts.items()]
    return told


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--testar", nargs="*", metavar="OR-N", help="testar no Orca, depois de perguntar: todas, ou só estas")
    args = parser.parse_args()
    wanted = {one.upper() for one in args.testar or ()} or set(QUESTIONS)
    if wanted - set(QUESTIONS):
        parser.error("as perguntas vão de OR-1 a OR-9")
    chosen = [one for one in ORDER if one in wanted]
    given = manifests(wanted)
    if args.testar is None:
        print(__doc__)
        for one in given:
            print(f"{one['id']} pede: {', '.join(need['kind'] for need in one['capabilities']) or 'nenhuma permissão além de rodar'}")
        print("\nNada foi executado. Para testar: --testar")
        return 0
    if shutil.which("orca") is None:
        print("A CLI do Orca não está no PATH. Nada foi feito.")
        return 1
    if "ORCA_PANE_KEY" in os.environ or "ORCA_TERMINAL_HANDLE" in os.environ:
        print("Este terminal é do Orca, e voltar a ele mudaria o foco no meio do teste. Rode em outro aplicativo de terminal. Nada foi feito.")
        return 1
    if not measure.yes(f"Carregar {len(given)} plugin(s) de teste no Orca desta máquina, para {', '.join(chosen)}, e retirá-los no fim?"):
        print("Nada foi feito.")
        return 1
    root = Path(tempfile.mkdtemp(prefix="sawe-prova-")).resolve()
    plugins: list[Plugin] = []
    report: dict[str, Any] = {}
    try:
        plugins = [Plugin(root, one) for one in given]
        test(chosen, plugins, report)
    except Stop as why:
        report["interrompido"] = str(why)
    except KeyboardInterrupt:
        report["interrompido"] = "a pessoa parou"
    finally:
        left = [plugin.key for plugin in plugins if plugin.touched and not plugin.unload()]
        shutil.rmtree(root, ignore_errors=True)
    report["retirado do Orca"] = not left
    print("\n=== Relatório: cole daqui para baixo ===")
    print("\n".join(lines(report)))
    if left:
        print(f"\nATENÇÃO: retire à mão, em Settings > Plugins > Development folders: {', '.join(left)}.")
    return 1 if left else 0


if __name__ == "__main__":
    sys.exit(main())
