# AGENTS.md

Manual de quem mexe neste repositório, pessoa ou agente. O `README.md` diz o que o app faz; o `docs/PLANO.md` diz como ele funciona e por quê (formato do documento, o construtor justo, mesclagem, sincronia, convite, as regras do aceite, widget); este arquivo diz como ele é mantido.

## 1. Portões antes de um push

```sh
node tools/carimbar_sw.mjs   # se qualquer arquivo de app/ mudou
npm run portoes              # testes + portão do Ângulo; o CI roda o mesmo
npm run e2e                  # quando a mudança toca tela, dados, sincronia ou service worker
npm run vetores              # quando a mudança toca o documento, o plantão, o convite ou a cifra
npm run android:teste        # idem, e quando toca android/
```

O `e2e` pede o Playwright com o Chromium, que não é dependência do projeto: rode com `NODE_PATH` apontando para um `node_modules` que o tenha. Ele fixa o relógio da página e o das contas do Node no mesmo instante, quinta 2026-12-03 às 12:00. Para outra data, use `E2E_AGORA="AAAA-MM-DDTHH:MM"`. Ele grava capturas dos dois temas em `tests/e2e/saida/` (fora do git), e uma captura de cada aparelho quando um passo falha: olhe-as antes de dar uma tela por pronta. `node tests/e2e/prova.e2e.mjs` exercita a página isolada da passkey (`app/prova/`). O CI confere que `tests/vetores/` está em dia com o JavaScript e roda o Java contra eles.

## 2. Regras da casa

- **Sem dependência em tempo de execução e sem build.** O app é o que está em `app/`. O widget usa só o SDK do Android e o JDK.
- **O domínio é puro.** `app/js/dominio/` não toca em DOM, IndexedDB, rede, relógio nem sorteio: quem precisa de "agora" recebe um `Date`, e quem grava recebe o carimbo pronto. A sugestão da escala depende disso: a mesma entrada dá a mesma sugestão em qualquer aparelho (`tests/justica.test.mjs`, I5), e por isso ela desempata em texto simples, sem `localeCompare`. Regra de negócio nova entra ali, com teste, e a tela só pergunta.
- **Toda edição devolve um documento novo e carimba só o que mudou.** Um registro carimbado sem ter mudado venceria, na mesclagem, a edição de verdade de outro aparelho (`docs/PLANO.md` §4).
- **O que muda a escala aceita é decisão.** A função do domínio que muda `dias` a pedido da tela, ou que decide um pedido ou uma proposta, devolve `{documento, motivo}`: com `motivo` null, a decisão vale; com um motivo (a frase da tela, ou um código que ela traduz), nada foi gravado e o documento é o mesmo que entrou. A tela a chama por `estado.decidir`, nunca por `estado.editar`. Hoje são `aceitarPedido`, `recusarPedido`, `cancelarPedido`, `aceitarProposta`, `descartarProposta`, `ficarComDia`, `tirarDoRevezamento`, `definirDias` (o modo administrador), `publicarEscala` e `mudarDiasLivre` (a Escala livre). `efetivarPropostas` também muda `dias`, mas só por `estado.js`, dentro da rodada e da decisão; `atribuirDias` é peça das decisões. Nenhuma tela chama uma nem outra. Os feriados não mudam `dias`: marcar, ligar e desligar um é edição (`gravarFeriado`), de qualquer pessoa da escala, e só muda o que a sugestão propõe.
- **O dia é texto.** Datas da escala são chaves `"AAAA-MM-DD"` e as contas passam por `dominio/datas.js`; um `Date` só aparece para "agora" e para o instante da passagem.
- **Tudo o que vem de fora passa por `normalizarDocumento`.** Ele descarta o que está fora do formato (o campo ruim de uma pessoa ganha o padrão; o pedido, a proposta, o aceite, a ausência ou o feriado malformados saem inteiros) e o campo que não conhece, e recusa um `formato` mais novo que o do app (`ErroDeFormato`; hoje, maior que 10): um app antigo não pode regravar para todos uma escala que não entende.
- **Coleção nova no documento.** Entra em `documentoVazio`, em `COLECOES_NOVAS` e em `maiorCarimbo` (`app/js/dominio/escala.js`) e em `mesclar` (`mesclagem.js`), e o `FORMATO` sobe; o e2e, que confere as chaves do documento guardado (`CHAVES_DO_FORMATO_10`, em ordem alfabética, porque ele compara com as chaves ordenadas), e o sorteio de `tests/mesclagem.test.mjs` acompanham. A `leitura` só sobe se pessoas, dias ou ajustes mudarem de sentido (§5). O app da versão de antes passa a recusar o arquivo e a parar de sincronizar, sem gravar: o `CHANGELOG.md` abre a versão com o aviso, e atualizar todos os aparelhos antes da primeira edição evita a parada (`docs/PLANO.md` §3).
- **Permissão nova sobe o `FORMATO`.** A normalização tira o convite e o acesso que citam uma permissão que ela não conhece (`app/js/dominio/escala.js`): um app antigo que regravasse o arquivo os apagaria para todos. Uma permissão nova em `PERMISSOES_DO_CONVITE` (`app/js/dominio/convite.js`) vem com o formato novo, a descrição em `DESCRICAO_DAS_PERMISSOES` (`app/js/ui/permissoes.js`) e o aviso no `CHANGELOG.md`.
- **Ninguém concede o que não tem.** Todo acesso que uma tela grava passa antes por `podeDarAcesso` (a emissão do convite) ou `podeGravarAcesso` (a folha "Mudar acesso"), em `app/js/ui/permissoes.js`: quem dá convida naquela equipe, e o acesso cabe nas permissões que ele concede lá. O link do convite não diz o acesso de cada equipe extra: o que o formulário escolhe para ela vai num registro de acesso na escala de lá (`emissaoNaExtra`, `app/js/ui/acesso.js`), e a equipe em que o aparelho não concede o Modo administrador fica de fora de um convite com ele, porque o link o leva a ela antes de o registro chegar.
- **As outras equipes entram pelas escalas.** Toda regra que dá um dia a alguém recebe, por último, `escalas`, as cópias das outras equipes deste aparelho (`equipes.escalasDeFora`), e confere o plantão que cruza (`app/js/dominio/vinculos.js`). Numa decisão, elas são lidas dentro da transformação, a cada tentativa, e a tela sincroniza as outras equipes antes (`equipes.sincronizarOutras`). Sem a escala da outra equipe de uma pessoa marcada, a regra recusa: falha fechada. A efetivação das propostas não olha outras equipes, porque precisa dar o mesmo resultado em qualquer aparelho.
- **Consulta não grava, fora a marca de vínculo.** A equipe só de consulta não edita nada pela tela; a exceção registrada é a marca de vínculo, que `equipes.reconciliarVinculos` e "Adicionar de outra equipe" gravam também na escala que o aparelho só consulta: ela não muda a escala, e sem ela os aparelhos de lá não sabem que precisam conferir a pessoa.
- **A sincronia para sem gravar quando não consegue ler.** Chave errada, envelope ilegível ou formato mais novo: nenhuma gravação. `tests/sincronia.test.mjs` prende isso, e cada regra foi conferida por mutação.
- **Nada da escala às claras fora do aparelho**, fora o que a própria pessoa manda pelo WhatsApp. O que vai para o GitHub sai de `dados/cripto.js`. A mensagem de commit é fixa (`MENSAGEM_DE_COMMIT`) e não diz nada da escala. As mensagens do WhatsApp são montadas em `dominio/mensagens.js` e levam só o endereço do app com `#/pedido/<id>` ou `#/proposta/<mes>`, nunca o convite. O token e a chave nunca vão para log.
- **O convite é uma senha.** Ele só aparece como link para compartilhar ou copiar, nunca escrito na página, e sai da barra de endereço assim que é lido (`app.js`).
- **Ninguém publica `/.well-known/webauthn` em angelointj.github.io.** A passkey da prova (`app/prova/`) nasce com o `rp.id` do endereço, `angelointj.github.io`, e o Chrome lê esse arquivo para saber que outros sites podem usar as passkeys de um domínio (as Related Origin Requests: na prova de 2026-12-04, o `rp.id` `github.io` fez o Chrome buscar `https://github.io/.well-known/webauthn`). Publicado, ele abriria as nossas passkeys a esses sites. O arquivo ficaria na raiz do domínio, que o Pages deste repositório não alcança (ele serve `app/` em `/sobreavisado/`): a regra vale para qualquer repositório da conta que publique lá.
- **Nada de HTML a partir de texto.** Elementos são criados com `h()` de `ui/dom.js`. `innerHTML` e afins reprovam no portão.
- **Comentário explica o porquê.** Cada arquivo abre dizendo para que existe e quais decisões carrega. Código e comentários em português, como o vocabulário do domínio.
- **Indentação de dois espaços** no JavaScript, LF, UTF-8 (`.editorconfig`). O Java e o XML do Android usam quatro, o padrão de lá.

## 3. O padrão de interface: o Ângulo

Tudo o que tem tela segue o `ANGULO.md`, cópia idêntica à do `simut` e do `cipar`. Leia o §2 (as oito regras), o §7 (microcopy) e o §8 (o checklist) antes de desenhar.

| Onde | O que é | Quando um token muda |
| --- | --- | --- |
| `ANGULO.md` | o guia, byte a byte | recopiar; nunca editar aqui |
| `app/assets/angulo.css` | cópia byte a byte dos tokens; sha256 fixado em `tools/check_angulo.mjs` | recopiar e atualizar o hash |
| `app/assets/fonts/` | a face de display (subconjunto) e a licença OFL | recopiar juntas |
| `app/assets/icones.svg` | sprite do Lucide, gerado por `tools/gen_sprite.mjs` | acrescentar o ícone em `ICONES` e regerar |
| `app/icones/*.png` | ícones do app, gerados por `tools/gen_icones.mjs` lendo as cores do `angulo.css` | rodar de novo |
| `android/res/values*/colors.xml` | as cores do widget, só hex que existem no `angulo.css` | copiar os hex novos |
| `app/css/app.css` e `app/css/aparencia.css` | todo o estilo do app, tema e cor de destaque: só `var(--…)` | nada |

### Desvios registrados

Desvio registrado não é defeito; desvio calado é.

- **Ajustes não tem botão primário.** Cada grupo de lá tem o seu secundário: nenhuma ação é "a" da tela (o mesmo do `cipar`).
- **O véu de diálogo** é `--tinta` com opacidade, em `dialog::backdrop`: ausência de conteúdo, não cor de conteúdo (o §12 do guia trata o véu assim). No tema escuro ele clareia o fundo em vez de escurecer; continua cumprindo o papel de recuar o que está atrás.
- **O aviso passageiro** usa `superficie` com `linha-forte` e a sombra flutuante; o guia cita o toast sem especificá-lo.
- **Medidas de peças.** Avatares de 24, 32, 40, 64 e 96 px, a célula do calendário (64 a 72 px) e a altura fixa da grade do calendário (424, 472 e 544 px, para comportar 6 semanas sem salto entre meses), a faixa da semana (116 e 124 px), o ponto de 6 px do dia com ausência no calendário e o sublinhado de 2 px do número do feriado são dimensões de componente, como os 40 px do botão no guia, e não distâncias da grade. O ponto é a mesma medida do `.selo::before` (ANGULO.md §4.3, "ponto de 6px"). O sublinhado leva a cor do próprio número, em qualquer estado do dia, e por isso não cria combinação nova; o nome do feriado vai também no rótulo do dia, na folha e na legenda, porque a marca sozinha não diz o que é.
- **O nome de quem está de sobreaviso é o display da tela Agora**: é o único texto que se lê de longe, e o guia permite um display por tela.
- **O dia de hoje no calendário** é o número sobre um círculo de `acento`: é o destaque da tela de mês, e o par `acento`/`acento-tinta` é o da tabela de combinações.
- **O alfinete do dia fixo, no calendário do construtor,** tem 16 px, e não os 20 ou 24 do §6: fica ao lado do número, no alto da célula, e a 390 px de largura a célula tem 50 px, com 42 px por dentro; o número de hoje (o círculo de 24 px) e o alfinete de 16 ocupam 40 deles, e um de 20 não caberia (medido em 2026-12-04). O desenho e o traço (`stroke-width` 1,5) são os do conjunto, em `tinta-2`. No dia fixo, o ponto da ausência desce do canto para a altura da foto, porque no alto ele encostaria no alfinete.
- **Sem cor por pessoa.** O guia permite cor de dado em gráfico, e um calendário com uma cor por pessoa caberia nessa exceção; preferimos a foto, que identifica melhor e não abre a paleta. Uma cor por pessoa, se vier, entra aqui como desvio, com contraste medido.
- **O dia que muda de pessoa na proposta do mês** usa o par `alerta-suave`/`alerta` no fundo e no texto da célula do calendário, e não só em selo e faixa, onde o guia o cita: é uma pendência (só vale com o aceite de todos), e o par é o da tabela de combinações. No hover, a célula ganha uma linha de 2 px de `alerta` em vez do fundo `superficie-2`, porque `superficie-2` com texto de `alerta` não está na tabela. O número de hoje continua no círculo de `acento`. O dia vazio que a proposta preenche não leva o destaque, que senão pintaria o mês inteiro.
- **A opção desabilitada da folha da proposta** (quem está ausente ou fora do revezamento) usa o desabilitado do campo (§4.2: `superficie-2`, `linha`, `tinta-2`), e não a opacidade de 0,45 do botão: o motivo escrito embaixo do nome precisa continuar legível. Só a foto recua (opacidade 0,6, a mesma do dia de fora do mês no calendário).

### O que é verificado por máquina

`npm run angulo` (`tools/check_angulo.mjs`) sai com 1 em qualquer achado: cópia dos tokens (sha256), cor literal, gradiente, sombra, raio, distância fora da grade, texto fora da escala em `app/css/app.css`; cores do manifesto, do `theme-color` e do widget Android só de tokens; nenhum emoji no app, no widget, nos testes, nas ferramentas e nos documentos; JavaScript sem cor e sem HTML montado de texto; carimbo do service worker em dia. Cada regra tem um teste por mutação em `tests/angulo.test.mjs`.

O que é seu: o checklist do §8 do guia, nos dois temas.

## 4. Sincronia e dados

- `app/js/estado.js` é a única ponte entre as telas e os dados. Ele guarda **antes** de avisar a tela, e uma edição feita enquanto uma sincronia está no ar não se perde: o resultado da rodada é mesclado com a cópia do momento (`tests/estado.test.mjs`).
- **`dias` só muda por `decidir` (a trava).** `estado.editar` lança `TypeError` quando a transformação devolve outros `dias` (comparados pelo conteúdo), e nada é guardado: uma edição sobe pela mesclagem, sem compare-and-swap, e um dia mudado por ela venceria, calado, a decisão que outro aparelho gravou ao mesmo tempo. `estado.decidir` aplica a transformação dentro da rodada, sobre o documento recém-lido e com o carimbo tirado dele, entre duas efetivações das propostas prontas, e só guarda depois do PUT aceito pelo `sha` (o 409 é o compare-and-swap). Sem GitHub, a decisão vale no aparelho. Toda rodada efetiva as propostas prontas depois de mesclar (`docs/PLANO.md` §5).
- **Uma fila para as mudanças locais.** Editar, decidir sem GitHub, guardar o resultado ou o erro de uma rodada, entrar numa escala, trocar o token e sair passam por `naFila`, uma por vez, na ordem de chegada: sem ela, duas que se cruzassem partiriam da mesma cópia, e a última apagaria a outra. Uma mudança nova no documento, na conexão ou na sincronia entra na fila também. A rede fica fora dela, e nada na fila espera uma rodada: a rodada guarda o resultado pela fila, e as duas se esperariam para sempre.
- **Decisão recusada, tela sincroniza.** Depois de uma decisão com motivo, a tela chama `sincronizarAgora`: a cópia local não se atualiza sozinha. `sem-rede` não garante que nada mudou (o PUT pode ter sido aceito e só a resposta se perdido): a frase da tela não afirma isso (`ui/decisao.js`).
- Cada chamada ao GitHub tem 20 s (`TEMPO_LIMITE`, `dados/github.js`); estourado, ela falha como rede.
- **Nada decide pelo `navigator.onLine`.** Num Android 16 com o Chrome 158, ele continuou `true` no modo avião, com o Wi-Fi desligado (prova da passkey, 2026-12-04). Quem diz se há rede é a resposta da chamada; o evento `online` só pede uma rodada (`app/js/app.js`).
- A raiz da API do GitHub é trocada pelo GitHub falso (`tools/servir.mjs --github`) só em localhost, e só com a preferência `sobreavisado:api` = `falsa`. Em produção ela é ignorada, e a política de segurança da página só permite `self` e `api.github.com`.
- O GitHub falso (`tests/apoio/github_falso.mjs`) imita o que o app usa da API de conteúdo, inclusive o 409 do `sha` velho; quando o app passar a usar outra rota da API, ensine-a ao falso antes.

## 5. O widget Android

O código fica em `android/`, compilado sem Gradle (`android/compilar.sh`). As regras que valem lá:

- A lógica de "quem está agora", a leitura do envelope e do convite e a regra da leitura exigida (`leituraExigida`) existem em Java e em JavaScript. O JavaScript é a referência: `tools/gen_vetores.mjs` grava entradas e respostas em `tests/vetores/`, e `android/testar.sh` confere o Java contra elas no JVM. Mudou a regra no JavaScript, gere os vetores; o teste do Java falha até ele acompanhar.
- A chave de assinatura do APK nunca entra no repositório (veja `android/LEIA-ME.md`). Sem ela não há atualização do app instalado: guarde uma cópia.
- O widget só lê. Ele nunca grava no GitHub e nunca apaga a última escala boa por causa de uma falha.
- O widget lê do documento só `formato`, `leitura`, `pessoas`, `dias` e `ajustes`, e ignora o resto, em todos os formatos de 1 a 10 (o comentário de `Escala.java` ainda cita os formatos 1 a 3: o que ele lê não mudou desde então). Dos convites, lê só se o seu foi revogado.
- **Desvio registrado: o convite na versão 2 só existe no JavaScript.** O PWA lê as versões 1 e 2 do convite (`VERSAO_DO_CONVITE`, `app/js/dominio/convite.js`); `Convite.java` lê só a 1. A versão 2 é a do convite "Ninguém em especial" (`ninguem`, formato 10), que o widget não usa: o link do widget (`linkParaWidget`) monta os campos um a um, sem o `ninguem`, e sai sempre na versão 1. Um campo novo que o widget precise ler sobe a versão nos dois lados, com os vetores.
- Na 0.4.0, o widget passou a suportar múltiplas equipes (`equipes`, `ver`, armazenamento isolado `escala_<hash>.json` com fallback legado, modo `Todas as equipes` e botão `Trocar` por instância).
- Formato novo que só acrescenta coisas que o widget não lê grava `leitura: 1` (docs/PLANO.md §3). Subir a `leitura` obriga cada celular a instalar o APK novo antes: só suba quando pessoas, dias ou ajustes mudarem de sentido.

## 6. O que vem depois

- O widget ainda não foi visto num celular de verdade (2026-12-03): a máquina de desenvolvimento não tem emulador com aceleração. Trate relato de desenho errado no celular como provável.
- "Fazer a escala valer" (`fazerValerNoAparelho`, em `app/js/ui/proposta.js`, chamada pela tela da proposta e pelo Propor do construtor) só age sem GitHub e não trata uma falha do armazém: a exceção sobe sem aviso (achado em 2026-12-03, ainda sem correção nem teste; conferido em 2026-12-04).
- O e2e roda só no Chromium, e um dos colegas usa o app no Safari do iPhone. No WebKit do Playwright (um calço no `NODE_PATH`, fora do repositório, que devolve o WebKit quando o teste pede `chromium`), 55 dos 56 passos passaram em 2026-12-04; o último, que confere o console, falha pelo ruído do WebKit (o aviso de CSP que ele solta nas capturas de tela e os erros de rede das etapas sem conexão). O que é do iPhone não foi conferido: o link do WhatsApp abre no Safari, e o app posto na tela de início pode guardar os dados à parte dele. Trate relato de defeito no iPhone como provável.
- As lápides não se podam, e o arquivo da escala cresce com o uso: um ano simulado soma 88 kB ao arquivo (medido em 2026-12-03, `CHANGELOG.md` 0.2.0), e 20 feriados somam 2,4 kB (2026-12-04, `CHANGELOG.md` 0.3.0). Nesse ritmo, a folga até o 1 MB que a API de conteúdo entrega pelo tipo de mídia padrão dura uns nove anos.
- O tempo da sugestão da escala no celular não foi medido. No Node, a de um mês com 3 pessoas e 12 meses de história leva cerca de 2 ms, e a primeira chamada de um processo novo, cerca de 10 ms (2026-12-04, `CHANGELOG.md` 0.3.0).
- A conta da justiça é exata, no pior caso, até 12 pessoas no revezamento: com 13, o maior custo possível passa de 2^53 (conta refeita em 2026-12-04; `app/js/dominio/justica.js`). O app não limita as pessoas do revezamento.
- Os limites de F1b, F3 e F4 e os números das histórias de `tests/justica.test.mjs` são hipóteses conferidas com sementes fixas, e não provas: a semente que quebrar vira caso fixo e se investiga antes de mexer no limite.
- As leis dos feriados não foram conferidas: a do 20/9 do Rio Grande do Sul e as de Montenegro. Carnaval, Corpus Christi e 24/6 entram porque os usuários os confirmaram como feriados do sobreaviso em 2026-12-03, e o 5/5 e o 24/6 citam o calendário de eventos de 2026 da prefeitura (`app/js/dominio/feriados.js`). Uma regra errada distorce o saldo de feriados; a lista de Ajustes desliga o que estiver errado.
- O rascunho do construtor vive só na memória da página: recarregar a página, ou fechar o app, o perde.
- As telas da 0.6.0 (a Escala livre, "Mudar acesso", o acesso de cada equipe extra no convite e as pessoas em duas equipes) e as da 0.7.0 (a descrição do convite e a lista retraída de convites emitidos) não foram vistas num celular de verdade nem no Safari: o e2e as exercita no Chromium, na tela de 390 px (2026-12-10).
- Copiar, compartilhar e mandar o convite pelo WhatsApp não avisam quando o registro dele não é guardado neste aparelho: `registrarAtual` (`app/js/ui/telas/conexao.js`) engole a falha, e o convite não aparece na lista, nem a descrição dele (achado em 2026-12-10, sem correção nem teste).
- Não há compare-and-swap entre dois arquivos: duas equipes que dão, ao mesmo tempo, o mesmo horário à mesma pessoa, cada uma conferindo a cópia que tinha da outra, gravam as duas. A tela sincroniza as outras equipes antes de decidir, e o conflito que passar aparece na faixa (`docs/PLANO.md` §3, "O que não se garante"; 2026-12-10).
- Um aparelho que entrou por um convite com as nove permissões de antes da 0.6.0, explícitas (o "Acesso completo" da 0.5.x), não tem a Escala livre e deixa de ter acesso total (`temAcessoTotalNaEquipe`): não cria convite de Super administrador nem muda a licença sem permissões registradas. Quem tem a Escala livre a dá em "Mudar acesso" (2026-12-10).
- A equipe extra registrada antes da 0.6.0 não guardou o Modo administrador que o convite levou a ela: o acesso de agora o tira do registro do principal neste aparelho (`permissoesDoPrincipal`). O aparelho que só tem a extra mostra a licença sem ele, e o teto de "Mudar acesso" também não o vê. E o registro que o uso criou numa extra antes da 0.6.0, quando quem convidou não a editava, saiu sem a marca (o nome "Convite aberto"): a licença aparece como participa lá, e "Mudar acesso" abre nela com Participa marcado (2026-12-10).
