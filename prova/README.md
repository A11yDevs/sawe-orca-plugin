# Prova do Orca para a SAWE 1.5.0 (P1-0)

Um plugin de teste, descartável, que responde às perguntas OR-1 a OR-9 do [roteiro](https://github.com/A11yDevs/sawe/blob/main/docs/specs/1.5.0/roteiro-orca.md). **Não é o painel do SAWE:** tem outro nome e identificador (`local.sawe-prova`), e nada daqui entra no manifesto ou no código do painel. Sai do repositório quando as respostas estiverem registradas.

**Estado:** nunca rodou em um Orca aberto. Só roda com a autorização do mantenedor.

## Rodar

Com o Orca aberto, em um terminal **fora dele**, porque voltar a um terminal do Orca mudaria o foco no meio do teste:

```sh
python3 prova/prova.py                      # mostra o que será feito; não chama o Orca
python3 prova/prova.py --testar             # todas as perguntas
python3 prova/prova.py --testar OR-1 OR-3   # só essas, e só as permissões delas
```

O script pergunta antes de carregar e antes de cada pergunta, que pode ser pulada. O Orca mostra o que cada plugin pede e espera a sua aprovação. Se ele pedir algo diferente da tabela, ou se não der para conferir, o script para e diz.

| Pergunta | O que você faz | Permissão pedida | O que fica diferente |
| --- | --- | --- | --- |
| OR-1 | Troca entre dois workspaces e, se quiser, cria e remove um de teste | `workspace:read` | Nada, se remover o de teste. Criar um cria também uma branch e uma worktree |
| OR-2 | Pede algo curto a um agente já aberto | `workspace:read`, `agent:read` | Uma mensagem na conversa do agente, que usa um pouco do seu plano |
| OR-3 | Nada | `workspace:read` | Nada |
| OR-4 | Digita um endereço público, clica e confirma | — | Uma página aberta no navegador. Não marque a opção de permitir sempre: ela pode continuar guardada |
| OR-5 | Clica e cola no terminal | — | A área de transferência |
| OR-6 | Fecha o painel e espera 10 minutos, com o Mac acordado | —, em dois plugins à parte | Nada |
| OR-7 | Diz se viu duas notificações | `notifications:show` | Duas notificações, que podem chegar também ao celular pareado |
| OR-8 | Nada, com o painel aberto | — | Nada |
| OR-9 | Abre uma segunda janela e clica no painel de cada uma | `workspace:read` | A segunda janela, até você fechá-la |

A OR-6 fica por último, porque só ela tem 10 minutos de espera. As outras duram o que você levar nos passos.

## O que ele lê

Os eventos de workspace e de agente, e a lista de workspaces do Orca. Os caminhos dela são comparados na memória com os de `orca worktree list` (OR-3) e não são gravados. O nome do workspace aparece só no painel, para você comparar. O plugin não chama a `sawe`, não abre arquivo, perfil, journal ou repositório, não guarda nada e não usa a rede. O worker roda com os privilégios da sua conta, como o de todo plugin desse tipo.

O relatório tem sim, não ou não testado, contagens, códigos e versões. Leia antes de colar.

## Retirar

O script retira os plugins no fim, também se for interrompido com Ctrl-C, e apaga a pasta temporária. Se ele não conseguir, termina com erro e diz quais ficaram: retire-os em Settings > Plugins > Development folders, ou com `orca plugin dev unload local.sawe-prova`, `local.sawe-prova-com-item` e `local.sawe-prova-sem-item`. O Orca pode continuar lembrando que você os aprovou, sem que nada rode.

## Como ler as respostas

- **Não testado** nunca vale como não. O motivo vem ao lado.
- **OR-1:** um terminal que abre ou fecha também gera aviso. Os avisos do mesmo workspace são contados à parte, separando os iguais ao anterior, e não reprovam.
- **OR-2:** só contam os estados que o Orca documenta, e a mudança tem de ser do mesmo agente.
- **OR-6:** se o item não for visto na barra, a espera nem começa, e o resultado é não testado. A resposta é a do plugin com o item. A do que não tem item vem ao lado. Se os dois continuarem vivos, o resultado é não testado: não se sabe se foi o item que manteve o worker.
- **OR-8:** se o painel não conseguir contar o que recebeu, o resultado é não testado, porque ele pode ter recebido o erro. O reinício só acontece com o pedido já no worker, e só `unavailable`, o erro que o Orca documenta para um worker que parou, vale como sim.
- **OR-7:** se as duas notificações aparecerem, fica provado só que a API não errou nesses dois casos. Se ela avisa quando *não* entrega não é testado.
- **OR-9:** a resposta é a dos eventos e do que você viu. O que o painel lê ao perguntar vem em outra linha, porque pode ser diferente.
- **Outra máquina:** a OR-3 diz quantos workspaces de outra máquina havia. Com zero, esse caso não foi testado.
- **Pastas:** a OR-3 compara também os projetos que são pastas. As pastas de grupos de projetos só saem na lista do plugin, são contadas à parte e não reprovam.

## O que o código do Orca faz esperar

Lido na tag pública `v1.4.326`. Não é resposta: é o que conferir.

- As APIs das nove perguntas existem com os nomes e as permissões do roteiro.
- **OR-9:** o workspace em foco vem de um só registro, comum a todas as janelas. É provável que a resposta seja **não**.
- **OR-7:** a API responde que entregou depois de pedir a notificação ao sistema, sem saber se ele a mostrou.
- **OR-5:** a página não recebe a API de área de transferência, mas um comentário do código diz que a cópia antiga, com um clique, funciona. É essa que se testa.
- **OR-6:** sem item, o worker é encerrado depois de 5 minutos parado. Com item, ele é mantido.

## O que os testes daqui não provam

`python3 -m unittest test.test_prova` roda o script, o worker e a página contra um Orca simulado (`test/orca_sim.mjs`), escrito a partir desse código. Eles mostram que a prova distingue um sim de um não, que nada privado sai no relatório e que os plugins são retirados. Não dizem como o Orca de verdade se comporta, nem se os passos pedidos à pessoa são claros na tela.
