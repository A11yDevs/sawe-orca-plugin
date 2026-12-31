# Aceite do painel no Orca

Roteiro do mantenedor (especificação do painel, §7). Só lê. O que você não fizer é relatado como não testado. **Este roteiro ainda não foi executado.** Antes dele houve a medida abaixo.

**Com o script,** é uma pergunta por passo, com sim, não ou não testei:

```sh
python3 tools/accept.py
```

Ele lê este documento, preenche a combinação, mostra o que a CLI responde para comparar com o painel, guarda cada resposta e monta o relato no fim. Rode-o no terminal do coordenador.

O repositório é público: no relato não entram caminhos, contas, tokens, títulos nem conteúdo do journal.

## O que a medida já mostrou

Feita pelo mantenedor em 31/12/2026 com `tools/measure.py --testar`: plugin no commit `45380da`, carregado como pasta de desenvolvimento, Orca 1.4.326 no macOS, e uma `sawe` de teste, com pastas próprias e sem journal.

| O que | Resultado |
| --- | --- |
| Manifesto, carga e descarga | Aceitos |
| `opa`, `gh` e `orca` | Achados sem informar pastas |
| Preferências depois de reiniciar o Orca | Continuam |
| `host.whoami@1` | 175 ms |
| `host.doctor@1` | Tudo funciona, 2,0 s |
| `workflow.context@1` de uma issue, com o GitHub e o Orca lidos | 2,3 a 2,7 s em três consultas |
| Contexto na tela, outro tema, teclado com foco visível, e fechar no meio de uma consulta e voltar | Sim, pelo mantenedor |

Não serve de aceite: a `sawe` não era a wheel candidata, não havia journal, e por isso nenhuma operação foi aberta. Os textos e a troca de trabalho mudaram depois dela.

## O que é aceito

O script preenche. O aceite vale para esta combinação, e é refeito na E3 com a wheel candidata.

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
| 12 | Prepare um ambiente isolado, com uma cópia do perfil e outro journal, em que há uma operação de teste do mesmo trabalho: `python3 tools/measure.py --preparar ~/sawe-aceite --perfil ARQUIVO --operacao DONO/REPO#N`. Informe no plugin os três valores que ele mostra | O painel mostra uma operação, a de teste, e nenhuma do coordenador. Desfaça depois | |
| 13 | Desligue o plugin | O journal, o perfil e o trabalho estão como antes | |

Depois disso, sai a versão 0.1.0.
