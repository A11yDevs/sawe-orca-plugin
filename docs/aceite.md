# Aceite do painel no Orca

Roteiro do mantenedor (especificação do painel, §7). Só lê. O que você não fizer é relatado como não testado. **Nada disto foi executado ainda.**

O repositório é público: no relato não entram caminhos, contas, tokens, títulos nem conteúdo do journal.

## O que é aceito

Preencha antes de começar. O aceite vale para esta combinação, e é refeito na E3 com a wheel candidata.

| O que | Valor |
| --- | --- |
| Versão e commit do SAWE | |
| SHA-256 da wheel do SAWE | |
| Pin do CTK (`a11ydevs-ctk`) | |
| Versão e commit do plugin | |
| Versão e `pluginApi` do Orca | |

## Instalar

1. Instale do repositório, no commit que vai ser aceito: `orca plugin install A11yDevs/sawe-orca-plugin@COMMIT`. O Orca mostra o que o plugin pede: ler workspaces, e guardar as próprias preferências e associações.
2. Em Settings > Plugins > SAWE, informe o caminho da `sawe` e, se for preciso, as pastas das ferramentas.
3. No terminal em que o coordenador trabalha, rode `echo "${XDG_CONFIG_HOME:-$HOME/.config}" "${XDG_STATE_HOME:-$HOME/.local/state}"`. As duas pastas têm de ser as que aparecem no fim do painel. Se não forem, corrija-as nas preferências.
4. O perfil precisa ter o consumidor `panel` com `workflow.context@1`, `workflow.status@1`, `workflow.operation@1` e `host.doctor@1`.

## Conferir

| # | Faça | Esperado | Resultado |
| --- | --- | --- | --- |
| 1 | Abra o painel em um workspace e associe o perfil e o trabalho | Aparecem o próximo passo, os impedimentos, os achados, as operações e o que não se sabe | |
| 2 | No terminal do coordenador, rode `sawe --profile PERFIL --consumer panel workflow.context@1 '{"target":"DONO/REPO#N","compact":true}'` | O mesmo `next`, `next_kind` e as mesmas operações | |
| 3 | Abra no painel uma operação que o coordenador registrou | Os eventos dela. **É o que prova que o journal é o mesmo** | |
| 4 | Escolha Diagnóstico | O que falha é dito pelo nome | |
| 5 | Escolha Atualizar e, antes do fim, troque de workspace | O workspace novo não mostra nada do anterior | |
| 6 | Escolha Atualizar, feche o painel antes do fim e abra-o de novo | A última leitura volta com a hora dela, ou uma nova começa | |
| 7 | Reinicie o Orca | As preferências e a associação continuam | |
| 8 | Troque o tema, e use o zoom de 200% e a menor largura do painel | Tudo legível, sem rolagem para os lados | |
| 9 | Percorra tudo só com o teclado | O foco é sempre visível e não se perde ao atualizar | |
| 10 | Repita com o VoiceOver | Títulos e listas são anunciados, e o fim da consulta em uma frase | |
| 11 | Informe por um momento uma pasta de estado vazia | "Não há journal nesta pasta de estado", e nunca "nenhuma operação". Desfaça depois | |
| 12 | Prepare o ambiente isolado de `tools/measure.py --preparar PASTA`, com um perfil de mesmo nome, e informe as pastas dele | O painel não mostra as operações do coordenador. Desfaça depois | |
| 13 | Desligue o plugin | O journal, o perfil e o trabalho estão como antes | |

Depois disso, sai a versão 0.1.0.
