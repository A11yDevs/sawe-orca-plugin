# Aceite do painel no Orca

Roteiro do mantenedor (especificação do painel, §7). Só lê. O que você não fizer é relatado como não testado. **As 13 conferências passaram** no plugin `41310fe`, em 31/12/2026, sobre cópias da configuração e do journal, **e de novo no mesmo dia, na E3,** no plugin 0.1.0, com a wheel candidata da SAWE 1.4.0 e com a configuração e o journal em uso.

**Com o script,** é uma pergunta por passo, com sim, não ou não testei:

```sh
python3 tools/accept.py
```

Ele confere sozinho os passos 1, 2 e 4 de instalar, quando o Orca deixa ler o que precisa. O passo 3 é sempre seu, porque só o painel mostra o que ele leu. Lê este documento, troca o que está entre chaves pelos seus valores, mostra o que a CLI responde para comparar com o painel, guarda cada resposta e monta o relato no fim. Rode-o no terminal do coordenador, e faça os passos fora dele: no Orca, ou em outra janela do terminal.

O repositório é público: no relato não entram caminhos, contas, tokens, títulos nem conteúdo do journal.

**Da 0.2.0, faltam duas conferências:** P4 e P5. As conferências N1 a N5, P1 a P19 e a 14 são dela. A [primeira rodada dela](#o-aceite-isolado-da-020-primeira-rodada) não foi aceita. A [segunda](#o-aceite-isolado-da-020-segunda-rodada), com a correção, não teve falha, e três das cinco que faltavam passaram no [caso real](#a-020-no-caso-real). Os outros relatos abaixo são da 0.1.0.

## O aceite isolado

Uma candidata é aceita primeiro ao lado da SAWE em uso, em uma pasta só do teste ([P7 da SAWE, §2.1](https://github.com/A11yDevs/sawe/blob/main/docs/specs/1.5.0/candidata.md)). Só se ele passar inteiro é pedida a instalação de verdade. Cada um pede a autorização do mantenedor.

É preciso ter no computador a wheel candidata, o SHA-256 dela e o `install.sh` da SAWE, do mesmo commit. No terminal do coordenador:

```sh
python3 tools/isolated.py --wheel CAMINHO.whl --sha256 SHA256 --instalador CAMINHO/install.sh
```

Ele mostra o que fará e pergunta antes. Sem resposta, não faz nada.

1. Cria `~/sawe-aceite-isolado`, ou a pasta de `--pasta`, que não pode existir.
2. Anota os comandos, a configuração, com tudo a que ela leva, e os registros do journal em uso.
3. Copia a configuração. Um link, ou um domínio que um perfil nomeia por caminho, passa a levar a uma cópia. Se algo ainda sair da pasta, para.
4. Copia o journal em uma leitura só, e confere a cópia.
5. Instala a candidata, e depois oferece o `sawe-setup --planning` dela, sobre a cópia. Vale o que ficou nela: o `sawe-setup` também termina com erro quando a conferência dele acha uma falta, que é dita. Se já há um `opa` no computador, o teste usa esse, e o relatório diz.
6. Roda o `accept.py` com esse ambiente: as respostas, e o relatório delas, são os de sempre. Antes, mostra a linha que põe outra janela do terminal nesse ambiente. Depois diz o que devolver ao Orca, e confere o que o Orca deixa ler.
7. Compara a instalação em uso com o que anotou. O que outro agente registrou no journal é dito, e não é falha.

**O que é do Orca:** o script lê a versão do plugin e as preferências, e não escreve nelas. As associações e Acompanhados, o Orca não deixa ler de fora: você os anota antes e os repõe à mão.

**Para continuar** depois de parar, também se o passo 7 fechou este terminal: abra outro, sem o ambiente do teste, e rode `python3 tools/isolated.py`, com a mesma `--pasta`, se você deu uma. Ele volta ao `accept.py`, que continua de onde estava. Enquanto faltar devolver algo ao Orca, ele diz o quê sempre que parar.

**No fim:** `--comparar` compara de novo, `--relatorio` mostra o relatório, e `--apagar` pergunta e apaga só o que o script criou. Nos passos 11 e 12 e em N1, `~/sawe-vazio` e `~/sawe-aceite` são outras pastas: apague-as você, se quiser. As respostas do `accept.py` ficam nesta pasta: para aceitar depois a instalação de verdade, comece com `python3 tools/accept.py --recomecar`.

## Uma rodada conduzida por um agente

Se o mantenedor autorizar, um agente roda os scripts e faz o que dá para fazer com cliques e com a CLI. O resto pede uma pessoa. Para ela não ir e voltar, o agente faz primeiro a parte dele e depois pede tudo de uma vez, na ordem abaixo. Ele responde ao script pelo que a pessoa disse, e o relato diz quem conferiu cada passo. O que ninguém viu é **não testado**.

**Antes de começar,** o agente pede em uma mensagem só:

- que nenhum agente esteja trabalhando no Orca, porque o passo 7 o fecha;
- a aprovação do painel candidato **duas vezes,** ao instalar e ao religar, no 14, e a da versão em uso, ao repô-la. O agente mostra o que o Orca pede em cada uma. Se ele pedir outra coisa, o agente para.

**A parte da pessoa,** por modo de uso. O agente deixa prontos um workspace sem associação, um com um trabalho que tem operações e publicações, e Acompanhados com três trabalhos:

| Modo | O que fazer | Responde a |
| --- | --- | --- |
| 1. Só o teclado | No workspace sem associação, percorra as opções. No outro, percorra tudo, escolha Atualizar e espere; depois abra e feche os detalhes de uma operação e os de uma publicação. Em Acompanhados, percorra a lista, abra um trabalho e volte | N5, 9, P15, P8 e P12 |
| 2. Zoom de 200%, painel estreito e os dois temas | Olhe os mesmos três lugares | N5, 8 e P12 |
| 3. VoiceOver | Percorra os mesmos três lugares. No do trabalho, escolha Atualizar e ouça o fim | N5, 10 e P12 |
| 4. Mouse | Copie a referência e o comando do contexto, e cole os dois em um editor. Abra o endereço da PR, e veja se a página é a certa | P17 e P16 |
| 5. Sem rede, por último | Em Acompanhados, desligue a rede, escolha Atualizar todos, leia o que aparece, religue e atualize de novo. Um agente que dependa da rede também para | P9 |

Um passo com mais de um modo só é **sim** se todos passaram. Cada pergunta inteira está no passo, mais abaixo. P18 pede uma mudança real em um trabalho: se alguma acontecer durante a rodada, a pessoa a confere no modo 3.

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

## O aceite isolado da 0.2.0, primeira rodada

Feito em 01/01/2027 no Mac do mantenedor, e **não aceito:** plugin 0.2.0 no commit `f9a6cbc`, SAWE 1.5.0 candidata, com a wheel de SHA-256 `2805be1f7a2f1a84ec78a0b9084d2dfc10bb6d49bd1d2d7236f2c9d810e93e9e`, `a11ydevs-ctk` 0.3.0 e Orca 1.4.326 com `pluginApi` 1. Um agente respondeu a tudo, com cliques na tela, a CLI e o script.

| # | Resultado |
| --- | --- |
| I1 a I4, N1 a N4, 1 a 7, 11 a 13, P1, P2, P7, P10, P11, P13 e P19 | Sim |
| P14 | **Não.** Em um trabalho associado pela issue, o plano falhava sempre. Pela PR, respondia |
| N5, 8, 9, 10, P8, P9, P12, P15 e P17 | Não testados: pedem uma pessoa, e ficaram para a versão corrigida |
| P16 | Não testado: o endereço e a recusa estavam certos, e a página aberta não foi vista |
| P3 a P6 e P18 | Não testados: o que eles esperam não aconteceu |
| 14 | Não testado: o plugin foi removido, e a CLI continuou a responder, mas religar pedia outra aprovação |

A instalação em uso ficou igual: comandos, configuração e journal. **Remover o plugin apaga no Orca as associações dele,** que foram refeitas pelo que estava anotado.

## O aceite isolado da 0.2.0, segunda rodada

Feito em 01/01/2027 no Mac do mantenedor, com o plugin no commit `42005b1` e o mesmo resto: a wheel, o `a11ydevs-ctk` e o Orca da primeira rodada. **Incompleto:** das 42 conferências, 37 passaram, nenhuma falhou e 5 não foram testadas.

| # | Resultado | Quem conferiu |
| --- | --- | --- |
| I1, I2 e I4 | Sim | O script |
| I3, N1 a N4, 1 a 7, 11 a 14, P1, P2, P7, P10, P11, P13, P14 e P19 | Sim | O agente |
| N5, 8, 9, 10, P9, P12 e P15 a P17 | Sim | O mantenedor, com uma resposta por modo de uso |
| P8 | Sim | O agente, ao parar; o mantenedor, na volta |
| P3 a P6 e P18 | Não testados: pedem um agente trabalhando, uma operação em andamento ou uma mudança real | — |

- **P14:** o plano respondeu em um trabalho associado pela issue e em outro pela PR, igual ao da CLI.
- **A instalação em uso ficou igual:** comandos, configuração e journal. As preferências e as associações foram repostas pelo que estava anotado. O plugin foi ligado, desligado e removido pela linha de comando do Orca, e não em Settings.
- **P10:** nas duas janelas os trabalhos eram os mesmos, em ordem diferente, e a segunda mostrou o workspace da primeira, com o nome certo. É o limite que a Ajuda diz.
- **Visto também:** em um workspace sem associação, o painel disse "Há uma operação pendente neste lugar" de um trabalho já mesclado. A operação terminou sem prova do efeito, e outra a substituiu. `workflow.status@1` a lista como pendente e não diz que foi substituída, também na 1.4.0. Com o trabalho associado, o painel não a conta.

## A 0.2.0 no caso real

Em 01/01/2027, no Mac do mantenedor, com o mesmo plugin, `42005b1`, e a mesma wheel, agora instalados de verdade, sobre a configuração e o journal em uso. O [relato](https://github.com/A11yDevs/sawe/blob/main/docs/specs/1.5.0/caso-real.md) está no SAWE.

| # | Resultado | Quem conferiu |
| --- | --- | --- |
| I3, I4, N2, 1 a 4, P7, P13 e P14, de novo | Sim | O agente |
| P3 | Sim, mais de uma vez | O agente |
| P6 | Sim | O agente |
| P18 | Sim | O agente; o resumo com o VoiceOver, o mantenedor |
| P4 e P5 | Não testados: não aconteceram com alguém olhando o painel | — |

**Visto também:** ao associar, a lista de pendências carregou acima do campo na hora do clique, e outro trabalho foi associado. Confira o nome antes de clicar. Depois de um merge o painel não lê sozinho, porque não há sinal de agente: a leitura fica marcada como velha até alguém escolher Atualizar.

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
4. Escolha Diagnóstico, e depois Associar. O trabalho está em Outros trabalhos pendentes ou, se outro workspace já o tem, em Trabalhos de outros workspaces.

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
2. Até o Orca avisar da troca e o painel perguntar onde está, ele ainda mostra o primeiro, com o nome do primeiro. Isso dura um instante e está certo. O que não pode é um trabalho com o nome do outro workspace.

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

## Conferir o que a 0.2.0 traz no uso

São os passos que estavam no README, de 1 a 19, na mesma ordem. No aceite isolado, use workspaces de teste. Nada é despachado para este roteiro: sem o agente ou a operação que um passo pede, ele é **não testado**.

### P1. Aprovar a permissão

**Onde:** em Settings > Plugins, e depois no painel, em Ajuda.

1. Veja o que o Orca pediu ao instalar ou atualizar.
2. Abra a Ajuda do painel.

**Pergunta:** O Orca pediu agent:read, e a Ajuda diz que o painel consulta quando um agente para?

### P2. Ir e voltar entre dois trabalhos

**Onde:** no Orca, com dois workspaces de teste associados e já lidos.

1. Vá de um ao outro, e volte.

**Pergunta:** A última leitura aparece na hora, com a idade, e nada de um aparece no outro?

### P3. Ver um agente terminar

**Onde:** no painel, em um workspace associado em que um agente já ia trabalhar. Estado done.

1. Espere a leitura ter mais de um minuto, e o agente terminar.

**Pergunta:** O painel consulta uma vez, uns 2 segundos depois, e nenhum texto diz que o trabalho terminou por causa disso?

### P4. Ver um agente parar em um bloqueio

**Onde:** no painel, como no anterior. Estado blocked.

1. Espere um agente parar em um bloqueio. Se o Orca não mostrar esse estado, responda não testei.

**Pergunta:** O painel consulta uma vez, e não dá o estado do agente como prova de nada?

### P5. Ver um agente à espera de resposta

**Onde:** no painel, como no anterior. Estado waiting.

1. Espere um agente parar à espera de uma resposta ou de uma permissão. Se o Orca não mostrar esse estado, responda não testei.

**Pergunta:** O painel consulta uma vez, e não dá o estado do agente como prova de nada?

### P6. Ver uma operação real no lugar dela

**Onde:** no workspace em que roda uma operação em andamento, registrada pelo coordenador. Sem uma, responda não testei: o caso real da 1.5 confere.

1. No aceite isolado, o journal é uma cópia: só serve uma operação registrada antes dela.
2. Deixe o workspace sem trabalho associado. Se houver um, anote-o e escolha Trocar perfil.
3. Compare o caminho do worktree que `workflow.context@1` mostra em `resources` com o do workspace no Orca.
4. No fim, associe de novo o trabalho de antes.

**Pergunta:** O painel oferece essa operação em Trabalho pendente neste lugar, e os dois caminhos são iguais?

### P7. Acompanhar três trabalhos

**Onde:** no painel, em pelo menos três trabalhos de dois perfis, um deles sem resposta.

1. Escolha Acompanhar em cada um, e abra Acompanhados.
2. Conte quantos estão em A resolver por uma pessoa só por causa de um achado que não bloqueia (`follow_up`), para o relato.
3. Olhe as operações de cada um: uma que terminou não conta como em andamento, e uma superada não aparece em nenhuma das três contagens.

**Pergunta:** A lista diz primeiro quantos foram lidos agora, quantos são velhos e quantos não foram lidos, e a soma é o total?

### P8. Parar e voltar à lista

**Onde:** no painel, em Acompanhados.

1. Escolha Atualizar todos e, em seguida, Parar.
2. Abra um trabalho da lista, e volte.

**Pergunta:** Nada novo começou depois de Parar, e a volta tem o foco no mesmo item e a mesma ordem?

### P9. Perder a rede

**Onde:** no painel, em Acompanhados.

1. Desligue a rede e escolha Atualizar todos.
2. Depois de responder, religue a rede e escolha Atualizar todos.

**Pergunta:** Cada trabalho continua na lista, com a leitura de antes marcada como velha, o motivo e a hora da nova tentativa, e em nenhum lugar aparece Nada pendente?

### P10. Abrir duas janelas

**Onde:** no Orca, com duas janelas abertas.

1. Abra Acompanhados nas duas.

**Pergunta:** Os trabalhos são os mesmos nas duas?

### P11. Voltar depois de dez minutos

**Onde:** no painel.

1. Deixe o painel aberto e sem uso por 10 minutos, e volte a ele.

**Pergunta:** A última leitura continua, ou o painel diz Ainda não lido e lê de novo?

### P12. Usar a lista com teclado, VoiceOver e zoom

**Onde:** no painel, em Acompanhados.

1. Percorra a lista só com o teclado, e depois com o VoiceOver.
2. Repita no painel mais estreito, com zoom de 200% e nos dois temas.

**Pergunta:** O foco está sempre à vista, e nada exige rolar para os lados?

### P13. Comparar o fluxo com a CLI

**Onde:** no painel, ao lado deste terminal.

1. Peça o mesmo à CLI:

```sh
sawe --profile {perfil} --consumer panel workflow.context@1 '{"target":"{trabalho}","stages":true}'
```

2. Compare com Relatos deste trabalho e Ações.

**Pergunta:** A ordem e os nomes são os mesmos, e o próximo passo continua sendo só um, no alto?

### P14. Pedir o plano

**Onde:** no painel. Se o perfil não planeja, anote a frase que aparece e responda não testei.

1. Abra o painel, troque de workspace e abra Acompanhados.
2. Escolha Ver o plano. Ele diz de que PR é, também se o trabalho foi associado pela issue. Compare com a resposta da CLI, com o número dessa PR no lugar do da issue:

```sh
sawe --profile {perfil} --consumer panel workflow.plan@1 '{"target":"{trabalho}"}'
```

3. Escolha Atualizar.

**Pergunta:** Nenhum plano veio antes do clique, e ele apareceu separado, igual ao da CLI, com a hora e a revisão, e ficou marcado como de outra leitura depois de Atualizar?

### P15. Abrir os detalhes

**Onde:** no painel, só com o teclado.

1. Abra e feche os detalhes de uma operação e os de uma publicação.

**Pergunta:** O foco foi para o que abriu e voltou ao fechar, e o que o worker alegou aparece como alegação, separado da entrega?

### P16. Abrir um endereço

**Onde:** no painel, no Resumo do trabalho.

1. Escolha Abrir o endereço da PR e, na confirmação do Orca, recuse.
2. Escolha de novo, e confirme.

**Pergunta:** O site apareceu antes, a recusa foi dita, e depois abriu a PR certa?

### P17. Copiar

**Onde:** no painel, e depois em um editor de texto.

1. Copie a referência do trabalho e o comando do contexto, e cole os dois. Rodar o comando é opcional: ele só consulta.

**Pergunta:** São iguais ao que o painel mostra, e sem nenhum título?

### P18. Ver o que mudou

**Onde:** no painel, em um trabalho em que algo vá mudar.

1. Escolha Atualizar antes e depois da mudança.
2. Troque de workspace, e volte.
3. Com o VoiceOver ligado, ouça o resumo. Depois escolha Marcar como visto.

**Pergunta:** O antes e o depois continuaram na volta, o resumo foi lido uma vez sem mover o foco, e Marcar como visto valeu só para esse trabalho?

### P19. Desligar os avisos

**Onde:** em Settings > Plugins > SAWE, e depois no painel.

1. Desligue Avisar o que mudou, e olhe o painel.
2. Ligue de novo, e escolha Atualizar.

**Pergunta:** O que mudou sumiu e o resto funcionou, e, ao ligar de novo, a comparação recomeçou da leitura seguinte?

## Desligar e remover

São as últimas: depois delas o painel não responde mais. No aceite isolado, o `isolated.py` diz em seguida como repor a versão que estava em uso.

### 13. Desligar o plugin

**Onde:** em Settings > Plugins, e depois no terminal do coordenador.

1. Desligue o SAWE.
2. Veja se a CLI ainda responde com as operações do perfil. O script pergunta por você; sem ele:

```sh
sawe --profile {perfil} --consumer panel workflow.status@1 '{}'
```

**Pergunta:** O journal e o perfil continuam como antes?

### 14. Religar e remover o plugin

**Onde:** em Settings > Plugins, e depois no terminal do coordenador.

1. Ligue o SAWE de novo, aprove o que o Orca pedir, e abra o painel.
2. Confira que as associações dos seus workspaces e a lista Acompanhados estão anotadas: o Orca as apaga com o plugin.
3. Volte a Settings > Plugins, e remova o SAWE.
4. Veja se a CLI ainda responde com as operações do perfil. O script pergunta por você.

**Pergunta:** O painel voltou ao religar e, depois de removido o plugin, o journal e o perfil continuam como antes?

## Depois

Fora do aceite isolado, o plugin ficou removido: para usá-lo, repita I1 e I2.
