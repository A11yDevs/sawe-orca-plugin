# Aceite do painel no Orca

Roteiro do mantenedor (especificação do painel, §7). Só lê. O que você não fizer é relatado como não testado. **As 13 conferências passaram** no plugin `41310fe`, em 31/12/2026, sobre cópias da configuração e do journal, **e de novo no mesmo dia, na E3,** no plugin 0.1.0, com a wheel candidata da SAWE 1.4.0 e com a configuração e o journal em uso.

**Com o script,** é uma pergunta por passo, com sim, não ou não testei:

```sh
python3 tools/accept.py
```

Ele confere sozinho os passos 1, 2 e 4 de instalar, quando o Orca deixa ler o que precisa. O passo 3 é sempre seu, porque só o painel mostra o que ele leu. Lê este documento, troca o que está entre chaves pelos seus valores, mostra o que a CLI responde para comparar com o painel, guarda cada resposta e monta o relato no fim. Rode-o no terminal do coordenador, e faça os passos fora dele: no Orca, ou em outra janela do terminal.

O repositório é público: no relato não entram caminhos, contas, tokens, títulos nem conteúdo do journal.

**A 0.2.0 ainda não passou por este aceite.** As conferências N1 a N5 são dela, e rodam antes das outras, em pastas de teste. O que está relatado abaixo é da 0.1.0.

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

## O que o aceite já mostrou

Feito em 31/12/2026 no Mac do mantenedor. Ele respondeu às conferências 7 a 10; as outras foram de um agente, com cliques na tela e `orca plugin shot`: plugin 0.0.1 no commit `41310fe`, instalado do repositório, Orca 1.4.326 com `pluginApi` 1, SAWE 1.3.0 no commit `6808261` da `main`, sem wheel, e `a11ydevs-ctk` 0.3.0, SHA-256 `52ed0565cb0c119a14bdd0125c664a881507809c3d5c5831e71bfdbce66723d1`. A configuração e o journal eram cópias, em pastas próprias, com operações reais do coordenador.

| # | Resultado |
| --- | --- |
| I1 a I4 | Sim |
| 1 a 6 | Sim. As operações são as mesmas da CLI, o histórico tem datas, o diagnóstico é todo positivo e nada do primeiro workspace aparece depois da troca |
| 7 | Sim |
| 8 | Sim. A menor largura que o Orca deu foi de 219 px |
| 9 | Sim |
| 10 | Sim, com o VoiceOver |
| 11 | Sim. Avisa que não há journal, e Operações diz que não se sabe |
| 12 | Sim. Uma só operação, a de teste |
| 13 | Sim. Perfis e journals iguais aos de antes. Para religar o plugin, o Orca pede a aprovação de novo |

## O aceite da E3, com a candidata da 1.4.0

Feito em 31/12/2026 no mesmo Mac, com a configuração e o journal em uso. Os 17 passos passaram.

| O que | Valor |
| --- | --- |
| Versão e commit do SAWE | 1.4.0, wheel construída de `db607e7`. Não é a publicada: a [1.4.0](https://github.com/A11yDevs/sawe/releases/tag/v1.4.0) saiu de `0b61578`, com uma correção no SAWE, e com ela só se conferiram a instalação e o que o painel mostrou no [caso real](https://github.com/A11yDevs/sawe/blob/main/docs/specs/1.4.0/caso-real.md) |
| SHA-256 da wheel do SAWE | `4057bcddb3c2a3b7cfdd4bc31afc645ab0f7bfcc08ffc3284035d5e8c88d169d` |
| Pin do CTK (`a11ydevs-ctk`) | 0.3.0. O instalador confere o SHA-256 dele, que a instalação não guarda |
| Versão e commit do plugin | 0.1.0, `3603d57`; o que ele executa é igual ao da tag `v0.1.0` |
| Versão e `pluginApi` do Orca | 1.4.326, `pluginApi` 1 |

| Passos | Quem respondeu |
| --- | --- |
| I1, I2 e I4 | O script |
| I3, 1 a 6, 11 e 12 | Um agente, pelo que viu no painel |
| 7 a 10 e 13 | O mantenedor |

Os passos 11 e 12 usam pastas de teste, como o roteiro manda. Nelas, o validador de ACP apareceu indisponível; na configuração em uso, o diagnóstico não teve falhas.

## O que é aceito

O script preenche. O aceite vale para esta combinação. Se a wheel, o plugin ou o Orca mudar, a combinação nova é conferida. Do plugin, conta o que ele executa: `orca-plugin.json`, `package.json` e `src/`. Se só este roteiro ou o script mudar, as respostas já dadas continuam valendo.

| O que | Valor |
| --- | --- |
| Versão e commit do SAWE | |
| SHA-256 da wheel do SAWE | |
| Pin do CTK (`a11ydevs-ctk`) | |
| Versão e commit do plugin | |
| Versão e `pluginApi` do Orca | |

## Instalar

### I1. Instalar o plugin

**Onde:** em outra janela do terminal.

1. Retire a versão de teste. Se não houver nenhuma, o Orca avisa, e está certo:

```sh
orca plugin dev unload {plugin}
```

2. Instale o plugin, neste commit exato:

```sh
orca plugin install A11yDevs/sawe-orca-plugin@{commit}
```

3. O Orca mostra o que o plugin pede: ler workspaces, saber quando um agente muda de estado (agent:read), e guardar as próprias preferências e associações. Se ele imprimir um comando com --approve, copie-o e rode-o para aprovar.

**Pergunta:** O SAWE aparece em Settings > Plugins, no Orca?

### I2. Preencher as preferências

**Onde:** no Orca, em Settings > Plugins > SAWE.

1. Caminho da sawe: `{sawe}`
2. Pasta-base de configuração: `{config}`
3. Pasta-base de estado: `{estado}`

Estas preferências são do plugin instalado. As que você preencheu para a versão de teste são de outro, e não valem aqui.

4. Pastas das ferramentas: deixe vazio. Só preencha se o Diagnóstico disser que falta o opa, o gh ou o orca.

**Pergunta:** Os três campos estão preenchidos com esses valores?

### I3. Conferir as pastas

**Onde:** no Orca, no painel SAWE, na barra lateral direita. Abra antes um workspace deste computador.

1. Olhe o fim do painel. Ele diz: "Configuração em {config}. Estado em {estado}."

**Pergunta:** As duas pastas são essas?

### I4. Conferir o perfil

**Onde:** aqui mesmo. O script confere sozinho.

1. O perfil precisa ter o consumidor panel com `workflow.context@1`, `workflow.status@1`, `workflow.operation@1` e `host.doctor@1`.

**Pergunta:** O perfil tem as quatro consultas?

## Conferir o que a 0.2.0 traz

Nenhuma destas usa a configuração, o journal ou os workspaces do trabalho real. Use workspaces de teste.

### N1. Associar sem digitar o perfil

**Onde:** em outra janela do terminal, e depois no painel, em um workspace de teste que nunca foi associado.

1. Prepare um ambiente de teste, com uma cópia do perfil e um journal com uma operação de mentira. Demora cerca de um minuto:

```sh
cd {plugin}
python3 tools/measure.py --preparar ~/sawe-aceite --perfil {config}/sawe/profiles/{perfil}.json --operacao {trabalho}
```

2. Ponha nas preferências os três valores que ele mostrar, e anote os de antes: você volta a eles no N5.
3. Abra o painel. Ele diz de que workspace fala, e que ele ainda não tem um trabalho.
4. Escolha Diagnóstico, e depois Associar, em Outros trabalhos pendentes.

**Pergunta:** O diagnóstico apareceu antes de haver um perfil, e um clique associou o trabalho, sem digitar nada?

### N2. Conferir as associações da 0.1.0

**Onde:** no painel, em um workspace de teste que já estava associado quando o plugin era a 0.1.0.

1. Abra o workspace. Não associe de novo.

**Pergunta:** O perfil e o trabalho de antes continuam lá?

### N3. Ir do coordenador ao worker, e voltar

**Onde:** no Orca, com o workspace do N1 e outro de teste, sem associação.

1. Passe do primeiro para o segundo. Ele diz que não tem um trabalho, e que os outros continuam guardados.
2. Escolha o trabalho do primeiro, em Trabalhos de outros workspaces.
3. Volte ao primeiro.

**Pergunta:** O segundo ofereceu o trabalho com o nome do primeiro, um clique associou, e o primeiro está como antes?

### N4. Quebrar um perfil de teste

**Onde:** em outra janela do terminal, e depois no painel, em um workspace de teste sem associação.

1. Crie um perfil que não se lê, só na pasta de teste:

```sh
echo '{' > ~/sawe-aceite/config/sawe/profiles/quebrado.json
```

2. Escolha Atualizar no painel.

**Pergunta:** O painel diz que o perfil quebrado tem erro, e continua a oferecer o outro?

### N5. Percorrer as opções

**Onde:** no painel, no mesmo workspace sem associação.

1. Percorra as opções só com o teclado, e depois com o VoiceOver.
2. Repita com o zoom em 200% e no outro tema.
3. No fim, volte às preferências de antes do N1.

**Pergunta:** Você sempre viu o foco, cada botão disse o trabalho e o perfil, e deu para ler tudo sem rolar para os lados?

## Conferir

### 1. Ver o trabalho no painel

**Onde:** no Orca, no painel SAWE.

1. Se o workspace já tem um trabalho, escolha Trocar perfil. Informe o perfil `{perfil}` e escolha Usar este perfil.
2. Informe o trabalho `{trabalho}` e escolha Associar.
3. Espere aparecer "Consulta terminada".

**Pergunta:** Aparecem o próximo passo, os impedimentos, os achados, as operações e o que não se sabe?

### 2. Comparar com o terminal

**Onde:** no painel, ao lado deste terminal.

1. Compare o painel com a resposta da CLI. O script a mostra; sem ele, rode no terminal do coordenador:

```sh
sawe --profile {perfil} --consumer panel workflow.context@1 '{"target":"{trabalho}","compact":true}'
```

2. Na CLI o próximo passo é um código, como merge. No painel ele vem em português, com o código entre parênteses.

**Pergunta:** O próximo passo e as operações são os mesmos nos dois?

### 3. Abrir uma operação

**Onde:** no painel, em Operações. É o que prova que o journal é o mesmo do coordenador.

1. Escolha um botão "Eventos de op_…", de uma operação que o coordenador registrou.

**Pergunta:** Aparece o histórico dela, com datas?

### 4. Ver o diagnóstico

**Onde:** no painel.

1. Escolha Diagnóstico.

**Pergunta:** Ele mostra o caminho da sawe, e diz que todas as verificações funcionam, ou o nome da que falhou?

### 5. Trocar de workspace no meio

**Onde:** no Orca, com dois workspaces abertos.

1. Escolha Atualizar no painel e, antes de terminar, troque de workspace. A consulta leva uns 2 segundos.

**Pergunta:** O outro workspace aparece sem nada do primeiro?

### 6. Fechar o painel no meio

**Onde:** no painel.

1. Escolha Atualizar, feche o painel antes de terminar e abra-o de novo.

**Pergunta:** A última leitura volta com a hora dela, ou começa uma nova?

### 7. Reiniciar o Orca

**Onde:** no Orca.

1. Feche o Orca por completo e abra-o de novo no mesmo workspace.
2. Abra o painel e olhe as preferências do SAWE.

**Pergunta:** As preferências, o perfil e o trabalho continuam lá?

### 8. Ler em outro tema, com zoom e estreito

**Onde:** no Orca.

1. Troque o tema.
2. Ponha o zoom em 200%.
3. Deixe o painel o mais estreito possível.

**Pergunta:** Dá para ler tudo, sem rolar para os lados?

### 9. Usar só o teclado

**Onde:** no painel, sem o mouse.

1. Percorra tudo com Tab e Shift+Tab, e acione os botões com Enter ou Espaço.
2. Escolha Atualizar e espere terminar.

**Pergunta:** Você sempre vê onde está o foco, também depois de atualizar?

### 10. Usar o VoiceOver

**Onde:** no painel, com o leitor de tela ligado. No Mac, Cmd+F5 liga e desliga o VoiceOver.

1. Percorra o painel e escolha Atualizar.

**Pergunta:** Ele anuncia os títulos, as listas e o fim da consulta em uma frase?

### 11. Informar uma pasta sem journal

**Onde:** em outra janela do terminal, e depois em Settings > Plugins > SAWE.

1. Crie uma pasta vazia:

```sh
mkdir -p ~/sawe-vazio
```

2. Troque a Pasta-base de estado por `{casa}/sawe-vazio` e escolha Atualizar no painel.

**Pergunta:** O painel diz "Não há journal nesta pasta de estado", e em nenhum lugar "Nenhuma operação"?

### 12. Informar outro journal

**Onde:** em outra janela do terminal, e depois em Settings > Plugins > SAWE.

1. Prepare um ambiente de teste, com uma cópia do perfil e um journal com uma operação de mentira. Demora cerca de um minuto:

```sh
cd {plugin}
python3 tools/measure.py --preparar ~/sawe-aceite --perfil {config}/sawe/profiles/{perfil}.json --operacao {trabalho}
```

2. Ponha nas preferências os três valores que ele mostrar, e escolha Atualizar no painel.

**Pergunta:** Aparece uma só operação, a de teste, e nenhuma do coordenador?

### 13. Desligar o plugin

**Onde:** em Settings > Plugins, e depois no terminal do coordenador.

1. Desligue o SAWE.
2. Veja se a CLI ainda responde com as operações do perfil. O script pergunta por você; sem ele:

```sh
sawe --profile {perfil} --consumer panel workflow.status@1 '{}'
```

**Pergunta:** O journal e o perfil continuam como antes?

Depois disso, sai a versão 0.2.0.
