# Mudanças

## 0.8.1 — 2026-12-10

Pedido do dono do projeto (2026-12-10): a opção de Ajustes que deixa o aparelho sem pessoa passa a se chamar "Ninguém". Nenhuma mudança no formato da escala: a 0.8.0 e a 0.8.1 sincronizam juntas.

O que muda:

- **"Ninguém" em Ajustes (`app/js/ui/telas/ajustes.js`).** No campo "Quem usa este aparelho", a opção que deixa o aparelho sem pessoa, e destravado, passa de "Ninguém em especial" a "Ninguém", o mesmo nome da edição do mês. "Ninguém em especial" fica só para o convite que trava o aparelho sem pessoa da escala (0.8.0), e cada nome tem um sentido só.

O que foi medido em 2026-12-10 na versão 0.8.1 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 818 testes em 37 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 75 passos no Chromium, 0 falhas | `npm run e2e` |
| O e2e como controle negativo | com o rótulo antigo em Ajustes, falha ao escolher "Ninguém" no campo "Quem usa este aparelho" | o e2e novo numa cópia do repositório com a tela da 0.8.0 |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `npm run vetores && git diff --exit-code -- tests/vetores` |
| O widget | não muda: o APK publicado continua o `0.7.0` | `git diff` |

## 0.8.0 — 2026-12-10

**Atualize todos os aparelhos antes da primeira edição.** O formato 10 faz a 0.7.x parar de sincronizar, sem gravar nada, assim que um aparelho na 0.8.0 grava a escala: ela não conhece o formato e para, como manda a regra de formato. O convite "Ninguém em especial" vai na versão 2 do link, que a 0.7.x recusa com "Atualize o app". O widget não muda (`leitura: 1`, e o link dele continua na versão 1).

Pedido do dono do projeto (2026-12-10): travar quem usa o celular dentro do app. O convite já vem com a pessoa da escala, e isso deve poder mudar a partir do convite. "Ninguém em especial" deve deixar entrar um usuário de fora da escala, que não pode passar a ninguém das escalas nem das equipes. Das três perguntas, o dono escolheu: a pessoa muda pela lista de convites (com o formato novo), o "Ninguém em especial" ao lado do "Qualquer pessoa" no formulário, e o modo administrador que não solta mais a trava.

O que muda:

- **Formato 10 (`app/js/dominio/escala.js`, `app/js/dominio/mesclagem.js`, `app/js/dominio/identidades.js`).** Soma `identidades`: quem usa o aparelho de cada convite, que quem convidou muda depois de emitido. O registro fica na escala principal da licença, onde a pessoa existe, e a mesclagem fica com o de carimbo maior. O registro do convite ganha `ninguem`, gravado só quando é verdadeiro. Sem registro de identidade, vale o do convite. `leitura` continua 1.
- **"Ninguém em especial" no convite (`app/js/ui/telas/conexao.js`, `app/js/dominio/convite.js`).** O formulário escolhe "Qualquer pessoa (escolhe no aparelho)", "Ninguém em especial (fora da escala)" ou uma pessoa. O "Ninguém em especial" entra sem pessoa da escala e travado, na equipe do convite e nas outras dele, mesmo onde participa. O link dele vai na versão 2. A tela de entrar diz o que ele faz quando pede confirmação.
- **A pessoa do convite muda em "Mudar acesso".** O primeiro campo da folha é quem usa o aparelho do convite. Quem muda é quem muda o acesso naquela equipe, com as mesmas recusas: quem não concede o que o convite tem não troca a pessoa dele. A pessoa que saiu da escala não se escolhe. O título do convite na lista passa a ser o de quem usa o aparelho agora. O aparelho do convidado segue na sincronia dele, e já na entrada. Nas outras equipes do convite, ele fica na pessoa que corresponde à do convite lá, ou sem pessoa e travado. "Qualquer pessoa" destrava e mantém quem estava.
- **O modo administrador não solta mais a trava (`app/js/ui/permissoes.js`).** Antes, ele deixava trocar a pessoa do convite pessoal em Ajustes. Agora só o convite muda quem usa o aparelho. Ajustes mostra quem é e diz por quê, sem falar do modo administrador. Agora deixa de mandar escolher em Ajustes uma pessoa que não se escolhe, e as telas que perguntariam quem usa o aparelho dizem por que não há escolha (`travaDeQuemUsa`, `textoDaTrava`). A trava da equipe só de consulta, sem pessoa, também não se solta mais pelo modo administrador.
- **O aparelho que se destravou pelo modo administrador volta para a pessoa do convite** na primeira sincronia da 0.8.0. O convite de antes, sem registro de identidade, segue a pessoa do registro do convite.
- **A trava não se solta por uma falha (`app/js/equipes.js`).** Enquanto a escala principal está no aparelho mas não se lê (o token, a chave, o arquivo), quem usa o aparelho fica como está. O caminho antigo destravaria o "eu" vazio de quem participa.
- **A licença de uma equipe é a do convite na conexão dela, e não a do item da lista.** Na entrada por um convite novo numa equipe que já existe, a conexão muda antes do item, e o ajuste que roda no meio leria o convite velho. O e2e achou isso: o Super administrador voltava com a pessoa do convite pessoal de antes. O teste novo reproduz a corrida no Node, com a gravação de quem usa o aparelho atrasada como no IndexedDB. O item também guardava o id depois de "Sair da escala", e a escala que o aparelho ligasse depois nesse lugar ficaria presa ao convite de antes.
- **Tirar a escala principal do aparelho não solta a trava (achado do revisor).** Remover a equipe principal, ou sair da escala dela, deixava as outras equipes da licença sem regra, e o caminho antigo as destravava: o convidado escolheria qualquer pessoa delas. Agora elas ficam como estão.
- **Sair da escala tira quem usa o aparelho e a trava (`app/js/estado.js`, achado do revisor).** Como na revogação. Antes, a trava do convite ficava no lugar da equipe, e a escala ligada depois ali não deixaria escolher a pessoa; até a 0.7.1, o modo administrador era a saída.
- **A escolha de quem usa o aparelho confere a trava antes de gravar (`app/js/ui/pessoa.js`, `app/js/ui/telas/ajustes.js`).** A trava pode chegar com uma folha aberta, que a sincronia não redesenha; a escolha, então, avisa e não grava.
- **A tela de entrar não escreve mais "undefined" nem "false".** Quando ela pede confirmação de um convite, as faixas que não valiam (sem Super administrador, sem pessoa, a equipe que já existe) iam ao `append` nativo, que as escrevia como texto. O defeito vinha de antes, e a faixa nova do "Ninguém em especial" o aumentaria. Achado na captura do e2e.

O que foi medido em 2026-12-10 na versão 0.8.0 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 818 testes em 37 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 75 passos no Chromium, 0 falhas | `npm run e2e` |
| O e2e como controle negativo | antes da correção da corrida, falhou no passo do Super administrador: o aparelho ficava com Bruno Reis, a pessoa do convite pessoal de antes, em vez de ninguém | o e2e novo, com a regra que lia a licença no item da lista |
| Mutações | 54 nos testes de unidade (19 do formato 10 e do domínio, 4 do link, 9 da regra do aparelho, 2 da trava mantida, 9 de por que o aparelho está travado e dos textos, 7 do título, da escolha e de quem muda a pessoa, e 4 das correções da revisão) e 7 no e2e (o link sem o "ninguém", o modo administrador que solta a trava, Agora que manda escolher a pessoa, a faixa do "ninguém" que falta, o título sem a pessoa de agora, a folha que não grava a pessoa, e a tela de entrar sem o filtro): todas fazem um teste falhar. Duas da regra do aparelho não mordiam de primeira, e os testes foram corrigidos; uma terceira era de código morto, que saiu | cada uma aplicada sozinha e desfeita; as do e2e, numa cópia do repositório |
| As correções provadas pela reprodução | a trava mantida, a corrida da entrada e os dois achados do revisor (a principal que sai do aparelho, e sair da escala com a trava): os testes novos falham sem a correção e passam com ela | `node --test tests/equipes.test.mjs tests/estado.test.mjs` |
| Revisão | um revisor de contexto limpo: com ressalvas. Os dois achados importantes estão corrigidos acima, e o de um link montado à mão sem o id do convite ficou registrado como limite (`docs/PLANO.md` §9) | a leitura do diff, e os achados executados numa cópia |
| O que não tem teste automático | a conferência da trava na escolha de quem usa o aparelho com a folha aberta, e a leitura da licença pela conexão em `travaDeQuemUsa` (a mesma da regra, que tem teste) | lidas |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `npm run vetores && git diff --exit-code -- tests/vetores` |
| O widget | não muda: `android/`, `app/widget/` e `tests/vetores/` são os da 0.7.1, e o APK publicado continua o `0.7.0` | `git diff main` |

## 0.7.1 — 2026-12-10

Dois pedidos do dono do projeto (2026-12-10): tirar as ações do GitHub do Node 20 e, na edição do mês da Escala livre, limpar um dia com um toque. Nenhuma mudança no formato da escala: a 0.7.0 e a 0.7.1 sincronizam juntas.

O que muda:

- **O toque inverte o dia na edição do mês (`app/js/ui/planilha.js`, `app/js/ui/telas/mes.js`).** Em "Editar planilha deste mês", tocar num dia que já mostra a pessoa escolhida o deixa sem ninguém, e o toque seguinte o devolve. Antes, esse toque não fazia nada, e limpar um dia pedia trocar a pessoa para "Ninguém". O modo administrador, que usa a mesma edição, faz igual. Com "Ninguém" escolhido, o toque esvazia o dia, como antes. A frase da edição diz isso.
- **As ações do GitHub no Node 24 (`.github/workflows/`).** `actions/checkout` e `actions/setup-node` passam à v7, `actions/configure-pages` à v6, e `actions/upload-pages-artifact` e `actions/deploy-pages` à v5: as versões de antes rodavam no Node 20, que o GitHub descontinuou. O `action.yml` de cada versão nova declara `node24`, e o do `upload-artifact` que o `upload-pages-artifact` v5 fixa por dentro também (conferido no GitHub em 2026-12-10). O Node dos testes continua o 22, e o `setup-node` fica sem cache, porque o projeto não tem dependência. Desde a v4, o `upload-pages-artifact` deixa de fora os arquivos que começam com ponto, e `app/` não tem nenhum.
- **A publicação espera o artefato (`.github/workflows/pages.yml`, depois de publicada a 0.7.1).** A primeira publicação da 0.7.1 falhou: o deploy procurou o artefato 0,4 s depois do envio e não o achou, o defeito intermitente da issue `actions/deploy-pages#451`. Uma execução nova do mesmo commit publicou. Agora o deploy espera 10 s e, se falhar, espera mais 30 s e tenta uma vez de novo.

O que foi medido em 2026-12-10 na versão 0.7.1 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 775 testes em 35 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 74 passos no Chromium, 0 falhas | `npm run e2e` |
| O e2e como controle negativo | com o `mes.js` da 0.7.0, falha no toque que devia deixar o dia sem ninguém | o e2e novo numa cópia com a tela de antes |
| Mutações | 4 em `tests/planilha.test.mjs` (o toque que só pinta, a mudança igual à escala aceita que fica na lista, a lista recebida alterada, o toque que olha só a escala aceita): todas fazem um teste falhar | cada uma aplicada sozinha e desfeita |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `npm run vetores && git diff --exit-code -- tests/vetores` |
| O widget | não muda: `android/` e `tests/vetores/` são os da 0.7.0, e o APK publicado continua o `0.7.0` | `git diff` |

## 0.7.0 — 2026-12-10

**Atualize todos os aparelhos antes da primeira edição.** O formato 9 faz a 0.6.0 parar de sincronizar, sem gravar nada, assim que um aparelho na 0.7.0 grava a escala: ela não conhece o formato e para, como manda a regra de formato. O widget não muda (`leitura: 1`).

Três pedidos do dono do projeto (2026-12-10): pôr uma pequena descrição nos convites, para saber a quem cada um foi mandado; alinhar os botões da lista de convites e fazê-los ocupar menos espaço; e deixar a lista retraída, só com a descrição à mostra, abrindo o conteúdo e os botões com um toque.

O que muda:

- **Formato 9 (`app/js/dominio/escala.js`, `app/js/dominio/mesclagem.js`, `app/js/dominio/edicao.js`).** Soma `descricoes`: a descrição de cada convite emitido, até 60 letras, mesclada pelo carimbo (`definirDescricao`). Ela mora fora de `convites` pelo motivo do acesso: lá o estado vence o carimbo, e a descrição escrita depois perderia, calada, para o uso do convite gravado ao mesmo tempo noutro aparelho. `leitura` continua 1.
- **A descrição do convite (`app/js/ui/telas/conexao.js`).** O formulário do convite tem o campo "Descrição", e a lista de convites emitidos, o botão "Editar descrição", que também a apaga. Ela não vai no link, e digitá-la não troca o convite. Ela se grava em cada escala do convite que o aparelho edita e sobe cifrada, como o resto; quem convida na equipe a vê na lista. Se ela mudou noutro aparelho com a folha aberta, a folha não grava e pede para abrir de novo; depois de uma falha no meio, a nova tentativa grava só onde falta (`decisaoDaDescricao`).
- **A lista de convites emitidos retraída (`app/js/ui/emitidos.js`, `app/css/app.css`).** Fechado, cada convite mostra só a descrição; sem ela, o título e a data em que foi criado, para dois convites à mesma pessoa não ficarem iguais. Um toque abre o selo, os detalhes e os botões, numa grade de colunas iguais (duas no celular, três na tela larga), com o selo fora da grade. O item aberto continua aberto quando a sincronia redesenha a lista. Abaixo de 400 px, os botões da grade ficam sem ícone, para nenhum rótulo quebrar de linha a 360 px. "Mudar acesso" passa a ter o ícone da chave, e o lápis fica com "Editar descrição".
- **O APK do widget recompilado (`app/widget/sobreavisado-widget.apk`).** Agora é o `0.7.0` (`versionCode 101`), assinado com a mesma chave. O código do widget não muda desde a 0.5.0. O site servia o `0.5.1` (`versionCode 95`): os APKs da 0.5.2 à 0.5.4 foram compilados, mas ficaram só em `android/dist/` (fora do git) e nunca foram copiados para `app/widget/`. O widget de antes e o de agora fazem o mesmo; o número novo instala por cima dos dois.

O que foi medido em 2026-12-10 na versão 0.7.0 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 770 testes em 34 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 74 passos no Chromium, 0 falhas | `npm run e2e` |
| O e2e como controle negativo | contra a tela da 0.6.0, falha no primeiro passo alterado (o convite de Super administrador, à espera do item que abre) | o e2e novo, antes da tela nova |
| Mutações | 20 nos testes de unidade (13 do formato 9, 4 do resumo do item e 3 da decisão da folha) e 4 no e2e (a grade dos botões trocada por flex, o item que não lembra que estava aberto, o campo da descrição que troca o convite, e os ícones na grade a 360 px): todas fazem um teste falhar | cada uma aplicada sozinha e desfeita; as do e2e, numa cópia do repositório |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `npm run vetores && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.372 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.7.0` (`versionCode 101`), assinado v2/v3, com o mesmo certificado do `0.5.1` que o site servia (SHA-256 `7680fdaa…`) | `npm run android`, `apksigner verify --print-certs` e `aapt2 dump badging` |

## 0.6.0 — 2026-12-10

**Atualize todos os aparelhos antes da primeira edição.** O formato 8 faz a 0.5.x parar de sincronizar, sem gravar nada, assim que um aparelho na 0.6.0 grava a escala: ela não conhece o formato e para, como manda a regra de formato. O widget não muda (`leitura: 1`).

Quatro pedidos do dono do projeto (2026-12-10): mudar as permissões das licenças (os convites) já emitidas; uma permissão para fazer a escala do mês sem o aceite dos colegas; escolher em quais planilhas (equipes) a licença dá essa permissão; e pôr pessoas de uma equipe na escala de outra, sem que ninguém fique de sobreaviso nas duas ao mesmo tempo.

O que muda:

- **Formato 8 (`app/js/dominio/escala.js`, `app/js/dominio/mesclagem.js`).** Soma `acessos` (o acesso de cada convite na equipe, que muda depois de emitido) e `vinculos` (a marca de que uma pessoa está também noutra equipe), os dois mesclados pelo carimbo. `leitura` continua 1.
- **Escala livre (`livre`).** A permissão nova publica a escala do mês sem o aceite dos colegas ("Publicar a escala", no construtor) e muda, em Mês e na folha do dia, os dias que ainda não passaram. Ela dá também Montar escalas.
- **O acesso das licenças muda depois de emitido (`app/js/dominio/acessos.js`, `app/js/ui/acesso.js`, `app/js/ui/telas/conexao.js`).** "Mudar acesso", na lista de convites emitidos, escolhe em cada equipe da licença só consulta ou participa, e as permissões, até as que o aparelho concede lá. No formulário do convite, cada equipe extra tem o acesso dela: só consulta, participa ou participa com a Escala livre. A linha do convite emitido diz o acesso em cada equipe. O aparelho do convidado segue a mudança na sincronia seguinte, e o modo administrador se desliga quando nenhuma equipe o permite mais.
- **O Modo administrador não vai mais, pelo convite, aonde quem convida não o concede.** Até a 0.5.4, um convite com o Modo administrador o levava a toda equipe extra dele. Agora a equipe em que quem convida não o concede fica de fora de um convite com ele, com o motivo e o que fazer.
- **Pessoas em mais de uma equipe (`app/js/dominio/vinculos.js`, `app/js/ui/vinculo.js`).** "Adicionar de outra equipe" e "Vincular a um cadastro de outra equipe", em Pessoas. Ninguém fica de sobreaviso em duas equipes ao mesmo tempo, cada uma contada pela sua hora de passagem; o aparelho que não lê a escala da outra equipe não dá dia a quem está nela, e a frase pede um convite de consulta; o plantão na outra equipe conta como indisponível no saldo; e o conflito que passar aparece numa faixa em Agora e em Mês.
- **O relógio dos aparelhos D do e2e (`tests/e2e/fluxo.e2e.mjs`).** Os aparelhos do passo das permissões rodavam na hora real, e não no AGORA: os convites e os usos deles saíam com a data de quem roda o teste. O relógio deles agora para no AGORA, e o último passo confere que todo convite das escalas de A foi criado, usado e revogado nele.

O que foi medido em 2026-12-10 na versão 0.6.0 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 756 testes em 33 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 73 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| A justiça sem outras equipes | saída idêntica à da 0.5.4 em 400 casos sorteados (semente 20261210; sha256 `25211c21…` nos dois) | `app/js/dominio/justica.js` do `main` (514db05) contra o desta versão, no Node |
| Tempo da sugestão, 3 pessoas e 12 meses de história | sem outra equipe, 1,63 ms em média (a primeira chamada, 10,6 ms); com as 3 também na Predial, 2,00 ms (a primeira, 9,0 ms) | média de 200 chamadas no Node |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.372 verificações, 0 falhas, 0 pulados | `npm run android:teste` |

## 0.5.4 — 2026-12-06

Exibe as permissões concedidas em cada convite emitido e permite excluir o histórico de convites revogados mantendo o bloqueio permanente dos links.

O que muda:

- **Formato 7 (`app/js/dominio/escala.js`, `app/js/dominio/mesclagem.js`, `app/js/dominio/edicao.js`, `app/js/estado.js`).** Soma `perms`, `equipesExtras` e `oculto` (tombstone monotônico `disponível < usado < revogado < revogado e oculto`) em `convites`, mantendo `leitura: 1` para o widget Android e preservando `conviteRevogado` ativo mesmo após ocultar do histórico.
- **Convites emitidos (`app/js/ui/telas/conexao.js`).** Lista as permissões concedidas e equipes extras de consulta abaixo de cada convite e adiciona os botões **Excluir** (por item revogado) e **Excluir histórico de revogados** (em lote), ambos com confirmação destrutiva e sincronia.

O que foi medido em 2026-12-06 na versão 0.5.4 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 641 testes em 28 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 65 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.372 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.5.4` (`versionCode 98`), assinado v2/v3 | `npm run android` |

## 0.5.3 — 2026-12-06

Sincroniza de forma criptografada no JSON da equipe (`escala.json`, Formato 6) as configurações do modelo de exportação em PDF (incluindo o logo em JPEG) e restringe a edição a administradores.

O que muda:

- **Formato 6 (`app/js/dominio/escala.js`, `app/js/dominio/mesclagem.js`, `app/js/dominio/edicao.js`).** Soma o bloco `exportacao` (tipo, área, títulos, código, revisão, data do formulário, telefone, `logo` JPEG em base64 até `200_000` caracteres e carimbo `{ t, por }` para mesclagem), mantendo `leitura: 1` para o widget Android.
- **Exportar sincronizado e somente admin (`app/js/ui/exportar.js`).** Remove o armazenamento local (`localStorage`), passa a ler e salvar o modelo diretamente na escala da equipe (subindo cifrado em AES-GCM para o GitHub) e restringe edição, envio/remoção de logo e salvamento a administradores (`podeUsarAdmin`). Demais usuários veem o resumo somente leitura com o logo e exportam o PDF normalmente.

O que foi medido em 2026-12-06 na versão 0.5.3 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 640 testes em 28 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 65 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.368 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.5.3` (`versionCode 97`), assinado v2/v3 | `npm run android` |

## 0.5.2 — 2026-12-06

Aprimora o recurso **Exportar** em Ajustes (`#/ajustes/exportar`) com modelo corporativo completo em PDF A4 e embutimento de logo em JPEG.

O que muda:

- **Layout corporativo no gerador PDF (`app/js/dominio/pdf.js`).** Adiciona cabeçalho institucional em duas linhas, bloco de código/revisão/data do formulário, faixa de área em destaque, mês/ano, cabeçalho de tabela (`DATA`, `DIA DA SEMANA`, `RESPONSÁVEL`), linhas diárias em maiúsculas (com primeiro nome e destaque de sexta a domingo) e rodapé com observação e telefone de sobreaviso, além de suporte a embutimento binário de imagens JPEG (`/Im1` `DCTDecode`).
- **Formulário e pré-visualização de logo (`app/js/ui/exportar.js`, `app/css/app.css`).** Adiciona os campos configuráveis do modelo corporativo (**Área**, **Título linha 1**, **Título linha 2**, **Código do formulário**, **Revisão**, **Data do formulário** e **Logo da empresa**) com conversão local de imagem para JPEG, pré-visualização e remoção do logo, mantendo as preferências por equipe no aparelho.

O que foi medido em 2026-12-06 na versão 0.5.2 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 637 testes em 28 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 65 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.364 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.5.2` (`versionCode 96`), assinado v2/v3 | `npm run android` |

## 0.5.1 — 2026-12-06

Adiciona a base do recurso **Exportar** em Ajustes (`#/ajustes/exportar`) para gerar a planilha mensal de sobreaviso em PDF A4.

O que muda:

- **Gerador PDF A4 puro (`app/js/dominio/pdf.js`).** Gera um PDF 1.4 válido sem dependências externas, com codificação WinAnsi e tabela dinâmica de 3 colunas (**Dia**, **Dia da semana**, **Nome**) ajustada automaticamente para 28, 29, 30 ou 31 dias em uma página A4.
- **Categoria Exportar em Ajustes (`app/js/ui/exportar.js`, `app/js/ui/menu.js`, `app/js/ui/telas/ajustes.js`).** Permite escolher o mês, alternar entre **Padrão do app** e **Modelo da empresa** (com título, código da Qualidade, revisão e telefone de sobreaviso na última linha do cabeçalho, além de Equipe e Mês/Ano acima da tabela), baixar em `.pdf` ou compartilhar no celular.

O que foi medido em 2026-12-06 na versão 0.5.1 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 635 testes em 28 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 65 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.364 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.5.1` (`versionCode 95`), assinado v2/v3 | `npm run android` |

## 0.5.0 — 2026-12-06

Convites de uso único e revogação individual com encerramento total do acesso no PWA e no widget Android.

O que muda:

- **Formato 5 (`app/js/dominio/escala.js`, `app/js/dominio/mesclagem.js`, `app/js/dominio/edicao.js`).** Soma a coleção `convites` com estado monotônico (`Disponível < Usado < Revogado`) e `leitura: 1`: o widget Android (`0.1.1+`) continua lendo a escala, e PWAs anteriores param a sincronia sem sobrescrever o arquivo até atualizar.
- **Convite de uso único (`app/js/estado.js`, `app/js/dominio/convite.js`).** Cada link emitido carrega um `id` único; na entrada (`entrarComConvite`), o primeiro aparelho consome o convite via compare-and-swap no GitHub (`usadoPor`, `usadoEm`), bloqueando qualquer segundo aparelho ou reutilização (`ErroDeConviteUsado`).
- **Revogação individual com encerramento total (`app/js/estado.js`, `app/js/equipes.js`, `app/js/app.js`).** Ao revogar um convite, qualquer aparelho vinculado a ele aborta gravações antes do `PUT`, apaga documento, conexão, sincronia e identidade local (incluindo equipes extras `ver` e `Super administrador`), exibe alerta persistente e bloqueia o link em `#/entrar` (`ErroDeConviteRevogado`).
- **Painel de convites emitidos (`app/js/ui/telas/conexao.js`, `app/css/app.css`).** Lista os convites emitidos com selos (`Disponível`, `Usado`, `Revogado`, `Este aparelho`), datas de criação/uso/revogação, botão **Revogar** com confirmação destrutiva, atualização ao vivo sem perder as opções do formulário e orientação para **Trocar a chave** caso o link tenha vazado fora do app.
- **Widget Android (`android/`).** `Convite.java`, `Escala.java`, `Sincronia.java`, `Sincronizador.java` e `Armazenamento.java` passam a ler o `id` do convite e apagar a escala local quando marcado como revogado (`CONVITE_REVOGADO`).

O que foi medido em 2026-12-06 na versão 0.5.0 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 631 testes em 27 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 64 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.364 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.5.0` (`versionCode 94`), assinado v2/v3 | `npm run android` |

## 0.4.6 — 2026-12-06

Preserva a referência do dia de "hoje" ao deslizar o calendário semanal e oculta o seletor de equipes nas páginas em que trocar a equipe ativa não tem efeito prático.

O que muda:

- **Referência de "hoje" no carrossel semanal (`app/js/ui/gesto.js`, `app/js/ui/telas/agora.js`).** `criarCarrosselHorizontal` passa a usar `indiceInicial` como fonte única de verdade do índice absoluto (eliminando a soma dupla de `deslocamentoSemana` ao deslizar múltiplas semanas) e sincroniza `passoFinal`/`passoTotal` em `espelhar` e `cancelar`.
- **Seletor de equipes apenas onde tem efeito (`app/js/ui/menu.js`, `app/js/app.js`).** Adicionada `rotaUsaSeletorDeEquipe`: o seletor `.topo-equipe` fica oculto na tela inicial (`#/`), em telas globais (`#/ajustes/equipes`, `#/ajustes/app`, `#/ajustes/licenca`, `#/entrar`, `#/ajustes/permissoes` no Super admin) e em rotas presas a um registro (`#/pedido/:id`, `#/pessoas/:id`, `#/ausencias/:id`), aparecendo apenas nas telas que operam sobre a equipe ativa (`tests/menu.test.mjs`).

O que foi medido em 2026-12-06 na versão 0.4.6 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 624 testes em 27 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 63 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.6` (`versionCode 92`), assinado v2/v3 | `npm run android` |

## 0.4.5 — 2026-12-06

Aplica ao calendário semanal da tela inicial (`#/`) os mesmos ajustes de estabilidade visual do calendário mensal: remove as setas de seleção de semana e fixa a altura e largura das colunas da faixa semanal.

O que muda:

- **Remoção das setas de seleção de semana (`app/js/ui/telas/agora.js`).** Removidos os botões de seta anterior/próximo do cabeçalho da semana, mantendo a troca por deslize horizontal no carrossel e o atalho **Hoje** (`Voltar para esta semana`).
- **Altura fixa e colunas estáveis na faixa da semana (`app/css/app.css`, `AGENTS.md`).** A faixa `.semana` passa a ter `width: 100%; min-width: 0; height: 116px;` (`124px` a partir de `960 px`), com `.semana > li { min-width: 0; height: 100%; }` e `.semana-dia` com `min-width: 0; min-height: 0; height: 100%; overflow: hidden;`, mantendo a largura das 7 colunas e a posição vertical idênticas ao deslizar entre semanas.

O que foi medido em 2026-12-06 na versão 0.4.5 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 621 testes em 26 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 63 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.5` (`versionCode 91`), assinado v2/v3 | `npm run android` |

## 0.4.4 — 2026-12-06

Estabiliza a largura das colunas e a altura do calendário em qualquer mês, sincroniza o carrossel com a taxa de atualização da tela e remove as setas de seleção de mês.

O que muda:

- **Largura das colunas estável (`app/css/app.css`).** Adicionado `scrollbar-gutter: stable` em `html` e `min-width: 0; width: 100%` em `.carrossel`, impedindo que o aparecimento da barra de rolagem vertical altere a largura das colunas de dias.
- **Altura fixa do calendário (`app/css/app.css`, `AGENTS.md`).** A grade `.calendario` passa a ter altura fixa por faixa de largura (`424 px` até `479 px`, `472 px` padrão e `544 px` a partir de `960 px`), com `grid-auto-rows: minmax(0, 1fr)` e `row-gap: 1px`, eliminando saltos do conteúdo abaixo entre meses de 4, 5 e 6 semanas.
- **Compatibilidade com qualquer taxa de atualização (`app/js/ui/gesto.js`).** A largura do carrossel é cacheada ao iniciar o arraste horizontal, as escritas de `transform` são sincronizadas com o VSync via `requestAnimationFrame`, a camada de GPU (`.carrossel-trilho.ativo`) é promovida apenas durante o movimento e todas as durações continuam baseadas em tempo (`ms`, `FALLBACK_TRANSICAO_MS = 320`), funcionando igual em telas de 60, 90, 120, 144 ou 240 Hz.
- **Remoção das setas de seleção de mês (`app/js/ui/telas/mes.js`).** Removidos os botões de seta do cabeçalho do mês, mantendo a troca por deslize horizontal e o atalho **Hoje**.

O que foi medido em 2026-12-06 na versão 0.4.4 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 621 testes em 26 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 63 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.4` (`versionCode 90`), assinado v2/v3 | `npm run android` |

## 0.4.3 — 2026-12-06

Torna a troca de semana (`#/`) e de mês (`#/mes`) um carrossel horizontal fluido (1:1 com o dedo) e sem fim, eliminando qualquer salto vertical ao navegar para fora do dia ou do mês atual.

O que muda:

- **Carrossel horizontal fluido e sem fim (`app/js/ui/gesto.js`).** Em repouso mantém apenas um painel no DOM; ao arrastar horizontalmente, monta os painéis vizinhos sob demanda, acompanha o ponteiro em `1:1` (`translate3d`), recicla sem fim quando o gesto ultrapassa uma largura e anima suavemente ao soltar (`240 ms`). Botões de seta e **Hoje** usam a mesma animação deslizante, e múltiplas equipes na tela inicial deslizam sincronizadas.
- **Zero salto vertical na tela inicial (`#/`).** O cabeçalho da semana mantém título em 1 linha, botão **Hoje** sempre reservado ao lado das setas (`data-inativo` na semana atual) e linha fixa com o intervalo da semana (`semana-intervalo`) em todas as semanas.
- **Zero salto vertical na tela de mês (`#/mes`).** Removida a linha condicional de apoio do cabeçalho; **Hoje** fica ao lado das setas com `[data-inativo]` no mês atual, `faixaDoMes` desce para baixo do calendário e a rolagem é preservada ao trocar de mês.

O que foi medido em 2026-12-06 na versão 0.4.3 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 621 testes em 26 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 63 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.3` (`versionCode 89`), assinado v2/v3 | `npm run android` |

## 0.4.2 — 2026-12-06

Centraliza o dia atual na faixa da semana da tela inicial e adiciona navegação por deslize horizontal para trocar de semana (`#/`) e de mês (`#/mes`).

O que muda:

- **Dia atual centralizado na tela inicial (`#/`).** A faixa da semana (`semanaCentrada` / `diasCentrados`) mostra sete dias seguidos com o dia de hoje exatamente no centro (3 dias antes e 3 depois), com setas (`Semana anterior` / `Próxima semana`) e botão `Voltar para esta semana` quando deslocada.
- **Troca de semana e mês por deslize horizontal (`app/js/ui/gesto.js`).** Deslizar o dedo (ou ponteiro) horizontalmente na faixa da semana (`#/`) avança ou volta 7 dias, e no calendário (`#/mes`) avança ou volta um mês. O gesto preserva a rolagem vertical, desativa o drag nativo de avatares com foto (`draggable="false"`) e suprime o clique acidental após o deslize para não abrir a folha do dia.

O que foi medido em 2026-12-06 na versão 0.4.2 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 620 testes em 26 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 63 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.2` (`versionCode 88`), assinado v2/v3 | `npm run android` |

## 0.4.1 — 2026-12-06

Adiciona o item e a tela de **Licença** no padrão do `simut-pro` / `simut`, com portão automatizado de consistência e avisos formais de terceiros.

O que muda:

- **Item e tela de Licença (`#/ajustes/licenca`).** No rodapé do menu hambúrguer, logo abaixo da versão (`Sobreavisado 0.4.1`), o item **Licença** (sempre acessível, inclusive em convites restritos) abre três cartões: **Em resumo** (explicação em linguagem simples em português), **Licença MIT** (texto oficial em inglês, idêntico ao arquivo `LICENSE`) e **Avisos de terceiros** (Bricolage Grotesque e Lucide Icons).
- **Avisos de terceiros e portão de consistência.** Adicionado `THIRD_PARTY_NOTICES.md` na raiz do repositório e a suíte `tests/licenca.test.mjs`, garantindo que o texto exibido na UI é idêntico a `LICENSE`, que ano (`2026`) e titular (`Ângelo Moisés Alves`) batem em todos os arquivos e que os componentes de terceiros correspondem aos arquivos de `LICENSES/`.

O que foi medido em 2026-12-06 na versão 0.4.1 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 615 testes em 25 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 62 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.1` (`versionCode 87`), assinado v2/v3 | `npm run android` |

## 0.4.0 — 2026-12-06

O app passa a suportar **múltiplas equipes independentes** no mesmo aparelho (no PWA e no widget Android), controle granular de **permissões por convite** com **Super administrador global**, **modo administrador**, **aprovação da hora de passagem** pelos colegas (documento no **formato 4**) e nova **tela Agora**. **Antes de editar na 0.4.0, os colegas precisam saber que o PWA 0.3.0 recusa o formato 4 e, ao encontrá-lo, para de sincronizar, sem gravar, até atualizar.**

A parada começa na primeira gravação no formato 4, e não na publicação. Um aparelho na 0.4.0 que só abre e sincroniza sem gravar mantém o arquivo no formato anterior até a primeira edição, decisão ou efetivação de proposta. A partir dela, o PWA 0.3.0 mostra a mensagem pedindo atualização e preserva o que foi editado localmente até atualizar. O widget 0.1.1+ continua lendo o formato 4 (`leitura: 1`), e o APK **0.4.0** adiciona suporte a múltiplas equipes.

O que muda para quem usa:

- **Múltiplas equipes no mesmo aparelho (`equipes.js`).** Cada equipe tem sua própria planilha, arquivo no GitHub, sincronia e usuário local, com migração transparente da 0.3.0 e seletor de equipe na barra superior.
- **Nova tela Agora.** Destaque para quem está de sobreaviso agora com foto grande, cabeçalho superior `Equipe <Nome>`, detalhes e WhatsApp em folha sobreposta ao clicar na pessoa, e semanas de todas as equipes abaixo.
- **Menu hambúrguer e aparência.** Ajustes reorganizados em gaveta lateral por categorias (**Organização**, **Conexão e acesso** e **Sistema**), layout responsivo de largura controlada no computador e escolha de tema (claro/escuro) e cor de destaque em `app/css/aparencia.css`.
- **Convites personalizados, permissões e Super administrador global.**
  - Convite pode travar o destinatário (`pessoa`, `pessoaNome`), incluir equipes extras para consulta (`ver`), limitar permissões (`perms`) respeitando o teto do aparelho que convida, ou conceder **Super administrador** global (acesso total em todas as equipes, sem vínculo fixo com uma equipe ou pessoa).
  - Novo item **Permissões** no menu listando todas as funções do app com marcação apenas do que está habilitado.
  - Proteção contra rebaixamento acidental ao abrir um convite mais restrito no mesmo aparelho.
- **Modo administrador e hora de passagem (`formato 4`).** Modo administrador permite editar dias e preencher planilhas de meses passados; alterar a hora da passagem fora do modo administrador cria proposta (`propostaHora`/`aceitesHora`) para aprovação de todos do revezamento.
- **Widget Android 0.4.0 multi-equipe.** Recebe todas as equipes conectadas no aparelho, sincroniza cada uma de forma independente (`escala_<hash>.json`), oferece o modo **Todas as equipes** com atalhos individuais para o WhatsApp e botão **Trocar** por instância de widget.
- **Prova da passkey (`app/prova/`).** Página isolada do cache do service worker para testar WebAuthn/passkey no aparelho (`tests/e2e/prova.e2e.mjs`).
- **Licença e autoria.** Projeto licenciado sob a **Licença MIT** (`LICENSE`), com autoria de **Ângelo Moisés Alves**.

O que foi medido em 2026-12-06 na versão 0.4.0 neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 611 testes em 24 arquivos, todos passando; Ângulo sem achado | `npm run portoes` |
| Fluxo completo ponta a ponta | 62 passos no Chromium, 0 falhas | `npm run e2e` |
| Prova isolada da passkey | 12 passos no Chromium, 0 falhas | `node tests/e2e/prova.e2e.mjs` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.324 verificações, 0 falhas, 0 pulados | `npm run android:teste` |
| APK do widget | `0.4.0` (`versionCode 86`), assinado v2/v3 | `npm run android` |

## 0.3.0 — 2026-12-04

A escala do mês passa a ser montada por um construtor que sugere os dias pelo saldo de cada um, e o documento passa ao formato 3. **Antes de esta versão ser publicada, os colegas precisam saber que o PWA 0.2.0 recusa o formato 3 e, ao encontrá-lo, para de sincronizar, sem gravar, até atualizar.**

A parada começa na primeira gravação, e não na publicação. Um aparelho na 0.3.0 que só abre o app e sincroniza não regrava o documento: o arquivo continua no formato 2 até a primeira edição, decisão ou efetivação de proposta feita por um aparelho na 0.3.0 (conferido em 2026-12-04, com o código das duas versões). A partir dela, cada aparelho na 0.2.0 deixa de sincronizar e mostra "A escala foi gravada por uma versão mais nova do app. Atualize o app para ver e editar a escala." **Atualizar todos os aparelhos antes da primeira edição evita a parada.** Atualizar é tocar, em Ajustes, em "Procurar atualização" e em "Atualizar agora": a escala não é tocada, e o que se editou na 0.2.0 enquanto o aparelho estava parado sobe na primeira sincronia depois de atualizar. O app do widget não muda: o 0.1.1 continua lendo a escala (leitura 1), e o 0.1.0 não lê o formato 2 nem o 3.

O que muda para quem usa:

- **O construtor da escala.** "Montar a escala do mês" abre uma tela só, com o mês já sugerido. Tocar num dia troca a pessoa e fixa o dia, com o alfinete; "Sugerir de novo" refaz só os dias soltos, e "Soltar os dias fixos" solta todos. O painel "Como fica o saldo" mostra, por pessoa, os dias e os feriados do mês e o saldo antes e depois, com uma faixa quando a diferença entre o maior e o menor passa de 3 dias. "Propor a escala de janeiro" grava a proposta e segue o aceite de antes. O rascunho de cada mês fica na memória da página até Propor ou Cancelar.
- **A justiça.** O saldo de cada um, nos últimos 12 meses, é o que recebeu menos a parte justa, e a parte justa de cada dia se divide entre quem estava disponível nele. Férias e dias indisponíveis não geram dívida, e cobrir um dia não gera crédito. Sexta a domingo fica com a mesma pessoa, e um feriado na quinta ou na segunda emenda no bloco, até 5 dias. Os feriados têm saldo à parte. A sugestão evita dias seguidos e fins de semana seguidos com a mesma pessoa e roda quatro começos, ficando com o de menor custo. As garantias e as medições estão no topo de `app/js/dominio/justica.js`.
- **Feriados.** Os nacionais, o do Rio Grande do Sul (20/9) e os de Montenegro (5/5, São João em 24/6, Carnaval na segunda e na terça, Corpus Christi) valem por regra, para qualquer ano. Em Ajustes, a lista do ano permite desligar, ligar e marcar outros feriados, e qualquer pessoa da escala faz isso, sem aceite. No calendário, o número do feriado vem sublinhado.
- **A proposta usa o mesmo calendário.** O calendário, a folha do dia e o painel do saldo (este só para ler) são os do construtor. "Refazer a proposta" dá os dias de quem não pode ficar com eles (ausente, ou fora do revezamento) a quem está mais atrás no saldo, e não à próxima da ordem. "Montar a escala de novo" abre o construtor com os dias da proposta.
- **O modelo de semana saiu.** Montar o mês é só pelo construtor. `#/modelo` continua abrindo o construtor, para o link guardado e o histórico do navegador.
- **O formato 3.** O documento ganha a coleção `feriados` (um registro por dia, mesclado pelo carimbo), perde o `modelo` e continua gravando `leitura: 1` (docs/PLANO.md §3).
- **Menores.** Em Ajustes, a hora digitada e ainda não salva sobrevive a outra edição, como ligar um feriado, e "Salvar ajustes da escala" diz quando o aparelho não conseguiu guardar. Pessoas e Ajustes dizem o que a ordem da lista e o começo da semana fazem agora.

O que as revisões acharam e foi corrigido antes de publicar:

- **O Propor que desfazia uma troca.** O rascunho é montado antes, e uma troca aceita em outro aparelho depois dele muda a escala aceita: gravar o rascunho com a base de agora desfaria a troca sem ninguém ver, o mesmo defeito que a revisão da 0.2.0 achou na proposta. O rascunho passou a guardar a escala aceita que viu, e o Propor recusa, sem gravar, o dia não encerrado que mudou nela: "A escala de sex, 8 de jan mudou depois que você montou o mês: agora é de Bruno. Toque em Sugerir de novo para refazer esse dia." Sugerir de novo renova essa base. Quem refaz o mês pela proposta ("Montar a escala de novo") começa pelos dias dela, e um rascunho velho na memória oferece "Começar pela proposta".
- **O dia que a saída do revezamento esvaziava.** Tirar alguém do revezamento esvazia os dias dele que ainda não acabaram, e a fusão do Refazer tratava esse dia como uma escolha de deixá-lo sem ninguém. Agora ele conta como não mudado e vai para a sugestão (ou fica com quem a proposta já tinha dado a ele).
- **O saldo que não fechava de um mês para o outro.** No mês que se monta, quem saiu do revezamento não dividia a parte do dia, e o "depois" de um mês diferia do "antes" do seguinte. Agora ele divide até o último dia dele, como na janela, e um teste prende a igualdade.
- **A sugestão que dependia da ordem do guloso.** A melhoria local para no primeiro ótimo local, e a ordem do guloso decidia em qual. A sugestão passou a rodar quatro começos e a ficar com o de menor custo (a medição está no topo de `justica.js`). Também: os dias de dentro do mesmo bloco não contam como seguidos, os avisos de um mesmo dia têm ordem fixa, e um mês sem ninguém no revezamento não gera aviso de "todos ausentes".
- **O e2e que passava sem a correção.** A falha de gravação que o e2e provocava chegava por um `throw` na mesma tarefa do clique, e o botão voltava ao ar com o foco ainda nele: o e2e passava sem o `focus()` que devolve o foco depois da falha. Ela passou a chegar como a de verdade, pelo `onerror` depois de dois quadros, e sem o `focus()` o e2e agora falha.
- **A hora digitada que sumia.** Ligar ou desligar um feriado, ou trocar quem usa o aparelho, redesenha Ajustes. A hora e o começo da semana digitados e ainda não salvos ficam agora num rascunho da tela e sobrevivem a isso, até salvar ou mudar de rota.
- **A volta do ano e o foco, em Feriados.** A folha de "Marcar feriado" devolve o foco a "Salvar feriado" depois de uma falha, e a lista continua no ano de antes quando falha a gravação de um dia do ano seguinte.
- **O rascunho que se perdia ao sair da tela.** Ir a Pessoas ou a Ausências e voltar mostra os fixos e as pessoas como estavam: cada mês guarda o seu rascunho, e só o Propor que grava e o Cancelar o descartam. A faixa só diz que a proposta "está aqui" quando a pendente é aquela de onde o rascunho começou, e deixa de dizer depois de Sugerir de novo ou de soltar um dia: a versão nova de outro aparelho não troca o rascunho calada.
- **O alfinete sobre a foto.** O alfinete do dia fixo ficava sobre a foto; foi para o lado do número, no alto da célula, a 16 px (desvio registrado em AGENTS.md).
- **O feriado acrescentado sem nome.** Um documento de fora pode trazer um feriado acrescentado com o nome vazio; ele seria listado e contado sem nome para mostrar, e agora não conta. Também: a frase do feriado desligado ("já tem o feriado Natal, que está desligado") concorda com qualquer nome.

O que foi medido em 2026-12-04, no código de `079e0c9` com a versão 0.3.0 por cima, neste computador (Node 22.23.2):

| O que | Resultado | Como |
| --- | --- | --- |
| Testes de unidade e portão do Ângulo | 546 testes em 20 arquivos, todos passando; o Ângulo sem achado | `npm run portoes` |
| Teste de ponta a ponta | 56 passos em cada um dos cinco relógios (o padrão, 2027-01-01T05:00, 2026-12-15T12:00, 2026-12-31T23:30 e 2028-02-29T12:00), cerca de 65 s cada, rodados juntos | `npm run e2e`, com `E2E_AGORA` nos quatro últimos |
| O mesmo e2e no WebKit | 55 dos 56 passos; o último, que confere o console, falha pelo ruído do WebKit (AGENTS.md, §6) | um calço no `NODE_PATH`, fora do repositório, que entrega o WebKit do Playwright quando o e2e pede `chromium` |
| Vetores do widget | iguais aos que o JavaScript gera | `node tools/gen_vetores.mjs && git diff --exit-code -- tests/vetores` |
| Java do widget, no JVM | 2.289 verificações, 0 falhas | `npm run android:teste` |
| Uma sugestão, no Node | cerca de 2 ms, a mediana de 20 rodadas (1,95, 2,01 e 1,95 ms em três execuções); a primeira chamada de um processo novo, sem aquecer, leva cerca de 10 ms (10,08 a 10,15 ms em três processos) | script de medição fora do repositório, com `performance.now` |
| O tamanho de 20 feriados | 1.779 bytes de JSON e 2.372 bytes no arquivo cifrado, 1,4% dos 169.732 bytes medidos na 0.2.0 | `gravarFeriado`, `cifrar` e `novoId` do app |

A sugestão medida é a de janeiro de 2027 (31 dias, sem avisos) para três pessoas com 12 meses de história aceita (2026 inteiro, 365 dias, cada mês aceito como a própria sugestão o fez). O tempo no celular não foi medido.

## 0.2.0 — 2026-12-03

A escala passa a mudar por aceite. **Antes de esta versão ser publicada, cada celular com o widget precisa ter o app do widget 0.1.1 ou mais novo**: ela grava a escala no formato 2, e o app do widget 0.1.0 mostra "Atualize o app do widget." e fica na escala de antes.

O que muda para quem usa:

- **A escala do mês é uma proposta.** "Preencher com modelo" virou "Montar a escala do mês": a semana modelo monta a proposta de um mês e a grava, sem tocar na escala que vale. Ela passa a valer quando todos que têm dia no mês aceitam; até lá vale a escala aceita, e o mês sem escala aceita fica sem ninguém. Mês e Agora dizem quem falta aceitar. O modelo pula quem está ausente e continua o rodízio de um mês para o outro.
- **O aceite pelo WhatsApp.** "Pedir aceite a Bruno" abre o WhatsApp com a mensagem e o link da proposta, que nunca leva o convite. Aceitar confere os dias que a pessoa viu, e editar um dia da proposta faz voltar a faltar só quem teve dia mudado.
- **Trocar e passar dias viraram pedidos.** A folha do dia não escolhe mais a pessoa: no seu dia, "Passar este dia" e "Trocar com outro dia"; no de outra pessoa, "Mandar mensagem"; no dia vazio, "Ficar com este dia". "Passar dias" pede à outra pessoa que fique com os seus dias de um período. O pedido vai pelo WhatsApp, e a escala só muda quando a outra pessoa aceita no app dela. Agora ganha "Esperando você", e Mês, "Pedidos de troca".
- **Ausências.** Férias ou indisponível, marcadas pela própria pessoa, sem aceite: um ponto no dia do calendário, os nomes na folha do dia, um aviso quando a ausência cruza a de outra pessoa e outro quando alguém está escalado durante a própria ausência, com o atalho para passar esses dias.
- **Decisões pedem rede.** Aceitar, recusar e cancelar um pedido, aceitar e descartar a proposta, ficar com um dia vazio e tirar do revezamento só valem confirmados pelo GitHub. Sem rede, a tela diz que não deu para confirmar.
- **O formato 2.** O documento ganha pedidos, propostas, aceites e ausências, e grava `leitura: 1` (docs/PLANO.md §3). Um PWA 0.1.x que encontrar o formato 2 para a sincronia sem gravar e pede para atualizar.
- **No iPhone**, o app funciona no Safari, sem widget (README, "No iPhone").

O que as revisões acharam e foi corrigido antes de publicar:

- **O pedido que ressuscitava.** Um dia que ia para outra pessoa e voltava ao dono fazia o pedido antigo voltar a esperar resposta, e o link velho valia de novo. Agora o pedido com um dia gravado depois dele fica desatualizado para sempre.
- **Salvar a proposta desfazia uma troca.** A tela mandava o mês inteiro para mudar um dia. Aberta antes de uma troca aceita, ela gravava o mês velho com a base de agora, e a efetivação desfaria a troca sem ninguém ver. Editar virou uma operação por dia, sobre a versão mais nova; substituir o mês inteiro ficou para o modelo e para o Refazer; e o aceite perde a validade quando um dia da pessoa muda na escala aceita depois dele (o empate de carimbo também pede aceite).
- **A decisão sem GitHub que se perdia.** Sem GitHub, uma decisão e uma edição feitas juntas partiam da mesma cópia local, e a que terminava por último apagava a outra. Agora toda mudança local passa por uma fila, uma por vez.
- **O e2e que falhava por acaso.** O passo "no arquivo do repositório só há cifra" procurava "Ana" no arquivo, e esse trecho aparecia por acaso no base64 da cifra: o passo caía sem defeito no app. Ele passou a procurar os nomes completos.
- Também: cada chamada ao GitHub ganhou um limite de 20 s (um GitHub mudo prendia a rodada e, com ela, toda decisão que esperava atrás); a resposta que cai no meio do corpo conta como falta de rede, e a que não é JSON, como erro inesperado; e um id herdado de `Object.prototype` (`constructor`, `__proto__`) sai na normalização.

O tamanho da escala, medido em 2026-12-03 com um ano de uso simulado (kB = 1.000 bytes):

- **O documento**: três pessoas com foto (três fotos de paisagem reduzidas pela própria `fotoDe` do app, 256 x 256 em JPEG, de 6,5 a 30,0 kB cada); 12 meses de escala aceita (365 dias), feitos por 12 propostas efetivas com 36 aceites; 60 pedidos, 24 deles de passar dias (30 aceitos, 10 recusados, 12 cancelados e 8 pendentes, que venceram); e 20 ausências, 4 delas canceladas.
- **Como**: montado com as funções do domínio, com o relógio andando pelo ano e o carimbo de cada edição; a normalização não tirou nada; gravado e lido de volta pela sincronia, pelo cliente do GitHub e pela cifra do app, num GitHub falso, e o arquivo decifrado é o documento montado.

| O que | Bytes |
| --- | --- |
| Texto antes da cifra (o JSON que a cifra recebe) | 127.246 |
| Arquivo no repositório (o JSON do envelope) | 169.732 |
| Corpo do PUT | 226.356 |
| Resposta do GET | 233.972 |

Sem as fotos, o mesmo ano ocupa 88.260 bytes no arquivo: é o que um ano de uso acrescenta. Com o pior caso de foto nas três pessoas (ruído puro, que o JPEG quase não comprime: 59 kB de texto cada), o arquivo chega a 324.056 bytes.

Cabe com folga. A API de conteúdo do GitHub entrega pelo tipo de mídia padrão, o que o app usa, arquivos de até 1 MB (docs.github.com, consultado em 2026-12-03): o arquivo medido é 17% disso, e o do pior caso das fotos, 32%. No limite de 20 s por chamada, a resposta do GET pede 11,7 kB/s (94 kbit/s) de descida, e o PUT, 11,3 kB/s de subida; no pior caso das fotos, 22,3 e 21,6 kB/s. Neste computador, com o GitHub falso (sem rede no meio), gravar e ler o ano inteiro pela sincronia levou 21 e 18 ms. As lápides não se podam: no ritmo medido, a folga até 1 MB dura uns nove anos.

## 0.1.1 — 2026-12-03

- O app do widget passa a ler a escala de um formato mais novo quando ela diz que basta a leitura 1 (campo `leitura`, docs/PLANO.md §3). É o preparo para a próxima versão do app, que muda o formato da escala: instale este app do widget por cima nos celulares antes dela. Sem isso, o widget antigo mostra "Atualize o app do widget." e fica na escala de antes.
- Leitura 0 ou negativa não conta: um documento corrompido não destrava um formato que o widget não conhece.

## 0.1.0 — 2026-12-03

Primeira versão.

- PWA com as telas Agora, Mês, Pessoas e Ajustes; modelo de semana que repete igual ou girando; passar dias de uma pessoa para outra; troca de dois dias; cadastro com foto (sem EXIF), WhatsApp e seletor de contatos do Chrome no Android.
- Sincronia pelo GitHub: escala cifrada em AES-256-GCM num repositório privado, mesclagem registro a registro, convite por link; a sincronia para sem gravar quando não consegue abrir o arquivo.
- App Android do widget, sem Gradle, conferido contra os vetores do JavaScript (1.749 verificações no JVM). Ainda não foi visto num celular de verdade.
- "Trocar o token" em Ajustes: o token do GitHub vence e pode ser trocado sem trocar a chave da escala.
- O widget pede confirmação antes de aceitar um convite para outra escala: a tela que recebe o convite é aberta pelo Chrome, e qualquer página poderia mandar um.
- Achado no teste de ponta a ponta antes de publicar: `h()` gravava `data-*="undefined"` para valores ausentes em `dataset`, e todo dia do calendário aparecia como de fora do mês. Corrigido em `ui/dom.js`.
