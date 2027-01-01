# SAWE for Orca

A side panel for [Orca](https://github.com/stablyai/orca) that shows what [SAWE](https://github.com/A11yDevs/sawe) knows about the work open in your workspace: next step, blockers, findings, operations and what is still unknown.

**Status:** 0.2.0 is in development: what is below is of it. The released one is 0.1.0, for [SAWE 1.4.0](https://github.com/A11yDevs/sawe/releases/tag/v1.4.0). Its acceptance passed in Orca 1.4.326 on macOS, with a candidate package of SAWE 1.4.0, before the released one ([docs/aceite.md](docs/aceite.md)). Part of the [SAWE 1.4.0](https://github.com/A11yDevs/sawe/issues/170) plan.

## What it does

- Queries the `sawe` installed on your machine and displays the answer.
- Read-only. It does not record anything, dispatch agents, publish or merge.
- Optional for using SAWE: the command line offers the same queries.

## Requirements

- Orca 1.4.291 or later, desktop app.
- [SAWE 1.4.0](https://github.com/A11yDevs/sawe/releases/tag/v1.4.0), with a profile that declares the `panel` consumer.
- `opa`, `gh` and `orca` installed, with `gh` authenticated by `gh auth login`: Orca does not pass `GH_TOKEN` to plugins.

In Orca, under Settings > Plugins > SAWE, give the path of `sawe` and, if needed, the folders of those tools. Orca does not pass `XDG_CONFIG_HOME` or `XDG_STATE_HOME` either: if whoever coordinates the work uses them, give both base folders there too. With another state folder, the panel would read another journal, and it always shows which folders it uses. `gh` uses its login in that configuration folder, if there is one, or the usual one in `~/.config/gh`.

With no path, the panel looks for `sawe` in those folders, in `/opt/homebrew/bin`, in `/usr/local/bin` and in `~/.local/bin`, where the installer of SAWE puts it.

Open the panel in a workspace. If something is wrong in the installation, it says what, before there is a profile; **Diagnóstico** says it at any time. Then it offers the work that has a pending operation in the folder of this workspace, the works of your other workspaces, the pending ones of each profile, and the profiles. One click associates, and nothing is associated without one. You can also type the profile and the work, as `OWNER/REPO#N`. The plugin remembers it for that workspace, and the other workspaces keep theirs. The settings, those associations and the list of **Acompanhados** are what goes to disk. Workspaces on another machine are not supported.

The panel always says how long ago the work was read, and marks a reading of more than 5 minutes as old. It asks again when you choose **Atualizar** and after a signal: the panel opens, you go to another workspace, or an agent of that work stops. A signal asks only if the last reading is more than a minute old; the one of an agent that stops waits until it is, and only a reading that began after it, and succeeded, answers it. After a failure, signals wait 1, 2, 4, 8 and then 15 minutes. Nothing is asked in an interval or with the panel closed, so a merge made outside Orca may not show until the next reading. The last reading of up to 12 works stays in memory, never on disk, and is shown at once when you come back to it.

**Relatos deste trabalho** and **Ações** say where the work is: of which revision each report is and whether it is still missing, and which actions are admitted now, are barred, or are not known to be, with everything that is in the way. They are lists, in the order that SAWE gave, for any domain. Admitted is neither recommended nor authorized. They need a SAWE whose `workflow.context@1` takes `stages`, which is the one of 1.5.0; with another one, the panel says so and the rest works.

**Ver o plano** asks for what may come after, and only when you choose it: in software it asks GitHub about twice as much as a reading. What comes is shown apart, as foreseen and not done, with its own time and revision, and is marked when the work was read again or is at another revision. It stays while the panel is open. The profile has to plan and to list `workflow.plan@1` for the consumer `panel`. If it does not plan, SAWE does not tell the panel why there is no plan, and the panel says that.

**Resumo do trabalho** has the issue, the PR, the HEAD that was evaluated, the stage that is missing and the checks. SAWE lists only the checks that did not pass, so an empty list is not an approval: the state of the required ones is what counts. The details of a finding, an operation or a publication open with a click and ask nothing. Each dimension of an operation is on its own line: what the worker claims is a claim, and proves nothing of the delivery. What the answer does not bring is "não informado". An operation that SAWE left out to keep the answer short can be asked for by its id, and then shows only what the journal recorded.

**Abrir** and **Copiar** act only on a click. An address has to be `https`, with no user, password or port, and its site is shown before; Orca asks you to confirm. The address of a check was chosen by somebody else, and the panel says so. An address inside a quotation is never a link. What can be copied is the name of the work, the reference of a publication and a command that only queries, for the consumer `coordinator`. The command has the base folders if they are not the usual ones, and nothing that somebody else wrote about the work. The panel does not run it. A value with a line break or another control character gives no command.

**Acompanhados** is a second view, with up to 12 works that you choose with **Acompanhar**, whatever the workspace or the window in focus. It says first how many of them were read now, how many are old and how many were not read; then, of each one, the next step, the blockers, the operations under way, the decisions of a person, what was not read, and its age. Opening it reads the unread ones and then the old ones, two at a time, and **Parar** stops it. One that failed stays there, with the reason and the time of the next try; **Atualizar todos** does not wait. An agent that stops makes only its own work be read. The order follows the next step that SAWE answered and is only a way to show them: it changes when you open the list or choose **Ordenar de novo**, and never under your cursor. Only the profile and the name of each work go to disk. With a full list, memory keeps those 12 readings and the one of the workspace.

**O que mudou** compares the reading that you marked as seen with the newest one of the same work: the next step or the end of the work, whether a decision can be taken, the state of a finding, one that was not in the list, the recorded state of an operation, and the revision. Each has what there was and what there is, and the panel concludes nothing of it. What is missing in one of the two is told as not compared, never as new or settled. The first reading that serves is where it begins; only **Marcar como visto** moves it, and opening, refreshing or changing of workspace does not. A reading that fails, or in which SAWE withheld the next step, changes nothing, and the panel says why it did not serve. In **Acompanhados** each work has its number, and a filter shows only those that changed. It asks nothing more, stays in memory, and begins again with the worker or after a change of the settings. There is no notification of the system. **Avisar o que mudou**, in the settings, turns it off.

To know that an agent stopped, 0.2.0 asks for one more permission, `agent:read`, which you approve when you update. It gives more than the panel uses: only the workspace and the state are read, never the title of the session. The state only tells when to ask, and is never shown as proof that something is done. Without that permission, the panel works without that signal and says so in **Ajuda**.

With more than one Orca window, the panel may show the workspace of another window, because Orca tells the same one to all of them. The name that is shown is the one that counts: check it before you associate a work.

The agent that coordinates should call `host.whoami@1` when it starts, to know whether SAWE recognizes it. The panel cannot see the permissions that the platform gives to that agent: if the platform refuses a command, the panel does not show it.

## Security

The plugin runs `sawe` in a process with your account's privileges. This is not isolation, and Orca asks for your approval before enabling it. The plugin does not request or store credentials.

## Acceptance of 0.2.0

The script of the maintainer, in Portuguese. It was not run yet. It runs once, before 0.2.0, and only with an authorization of its own.

<details>
<summary>Roteiro de aceite da 0.2.0 no Orca</summary>

Só lê, e nada é despachado para ele. Anote **sim**, **não** ou **não testado** em cada passo. O repositório é público: no relato não entram caminhos, contas, títulos nem conteúdo do journal. Anote também o commit do plugin, a versão do Orca e a da SAWE.

**Antes:** faça I1 a I4, N1 a N5 e 1 a 13 de [docs/aceite.md](docs/aceite.md), com `python3 tools/accept.py`. O N1 a N5 é o que a 0.2.0 mudou na entrada; volte às preferências de uso no fim dele.

1. **Permissão.** Ao instalar ou atualizar, o Orca pede `agent:read`, e a Ajuda do painel diz que ele consulta quando um agente para?
2. **Ida e volta.** Com dois workspaces associados e já lidos, vá de um ao outro e volte. A última leitura aparece na hora, com a idade, e nada de um aparece no outro?
3. **Agente em `done`.** Com um agente que já ia trabalhar em um workspace associado, e a leitura com mais de um minuto, espere ele terminar. O painel consulta uma vez, uns 2 segundos depois, e nenhum texto diz que o trabalho terminou por causa disso?
4. **Agente em `blocked`.** O mesmo, quando um agente parar em um bloqueio. Anote se o Orca mostrou esse estado. Se ele não ocorrer, é "não testado".
5. **Agente em `waiting`.** O mesmo, quando um agente parar à espera de uma resposta ou de uma permissão.
6. **Operação real no lugar dela.** Só se já houver uma operação em andamento, registrada pelo coordenador. Abra o workspace em que ela roda, sem trabalho associado (se houver, anote-o e escolha Trocar perfil). O painel oferece essa operação em "Trabalho pendente neste lugar"? Compare, sem copiar para o relato, o caminho do worktree que `workflow.context@1` mostra em `resources` com o do workspace no Orca: são iguais? No fim, associe de novo o trabalho de antes. Sem operação em andamento, é "não testado", e o caso real da 1.5 confere.
7. **Acompanhados.** Escolha Acompanhar em pelo menos três trabalhos e abra a lista. Ela diz primeiro quantos foram lidos agora, quantos são velhos e quantos não foram lidos, e a soma é o total? Anote também quantos trabalhos estão em "A resolver por uma pessoa" só por causa de um achado que não bloqueia (`follow_up`).
8. **Parar e voltar.** Escolha Atualizar todos e, em seguida, Parar. Nada novo começa? Abra um trabalho da lista e volte: o foco está no mesmo item, e a ordem é a mesma?
9. **Falha.** Com a rede desligada, escolha Atualizar todos. Cada trabalho continua na lista, com a leitura de antes marcada como velha, o motivo e a hora da nova tentativa? Em nenhum lugar aparece "Nada pendente"? Religue a rede e escolha Atualizar todos.
10. **Duas janelas.** Com duas janelas do Orca, Acompanhados mostra os mesmos trabalhos nas duas?
11. **Worker parado.** Deixe o painel aberto e sem uso por 10 minutos, e volte a ele. A última leitura continua, ou ele diz "Ainda não lido" e lê de novo? As duas respostas servem; anote qual.
12. **Acesso.** Percorra a lista só com o teclado, e depois com o VoiceOver, no painel mais estreito, com zoom de 200% e nos dois temas. O foco está sempre à vista, e nada exige rolar para os lados?
13. **Fluxo.** Com uma SAWE que informa as etapas, compare Relatos deste trabalho e Ações com o que `workflow.context@1` responde com `stages`: a ordem e os nomes são os mesmos? O próximo passo continua sendo só um, no alto?
14. **Plano.** Abra o painel, troque de workspace e abra Acompanhados: nenhum plano é pedido? Escolha Ver o plano, e ele aparece separado, com a hora e a revisão? Escolha Atualizar: ele fica marcado como de outra leitura? Se o perfil não planeja, anote a frase que aparece.
15. **Detalhes.** Abra os detalhes de uma operação e de uma publicação, com o teclado. O foco vai para o que abriu e volta ao fechar? O que o worker alegou aparece como alegação, separado da entrega?
16. **Abrir.** Escolha Abrir o endereço da PR. O site aparece antes, o Orca pede confirmação, e abre a PR certa? Recuse uma vez: o painel diz que não abriu?
17. **Copiar.** Copie a referência do trabalho e o comando do contexto, e cole em um editor de texto. São iguais ao que o painel mostra, e sem nenhum título? Rode o comando no terminal só se quiser: ele só consulta.
18. **O que mudou.** Num trabalho em que algo vá mudar, escolha Atualizar antes e depois. O painel mostra o antes e o depois, e isso continua ao trocar de workspace e voltar? Escolha Marcar como visto: some só nesse trabalho? Com o VoiceOver, o resumo é lido uma vez, sem mover o foco?
19. **Avisos desligados.** Desligue Avisar o que mudou em Settings > Plugins > SAWE. "O que mudou" some, e o resto funciona? Ligue de novo: a comparação recomeça da leitura seguinte?

</details>

## Development

JavaScript, with no runtime dependencies and no build step. See [AGENTS.md](AGENTS.md). What the maintainer checks in Orca before a release is in [docs/aceite.md](docs/aceite.md), in Portuguese. The specification is in [SAWE](https://github.com/A11yDevs/sawe/blob/main/docs/specs/1.4.0/especificacao-painel.md), in Portuguese.
