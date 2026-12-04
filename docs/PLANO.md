# Plano do Sobreavisado

Documento vivo: descreve como o app funciona e por quê. Muda junto com o código; o que já aconteceu vai para o `CHANGELOG.md`.

## 1. O problema

Três colegas revezam um celular de sobreaviso. Eles precisam ver, de relance, quem está com o celular agora, até quando, quem é o próximo, como fica a semana e o mês inteiro, com a foto de cada um. A escala muda: os dias variam (um pode ficar com o fim de semana e, durante a semana, cada um fica um dia), e os colegas trocam dias entre si.

Decisões tomadas com o dono do projeto em 2026-12-03:

| Assunto | Decisão |
| --- | --- |
| Regra da escala | Totalmente configurável. A escala é dia a dia; um modelo de semana monta a proposta de cada mês, e cada dia pode ser trocado depois, por pedido. |
| Escala nova | A escala nova de um mês é uma proposta até todos os envolvidos aceitarem; até lá vale a escala aceita. Num mês sem escala aceita, os dias ficam sem ninguém, e o app diz quem falta aceitar. |
| Trocar ou passar um dia | Só o responsável pelo dia pede. O app grava o pedido e abre o WhatsApp da outra pessoa com a mensagem e o link do pedido; a troca só acontece quando ela aceita no app dela. |
| Ausências | Férias ou indisponível, sem motivo escrito. Só a própria pessoa marca, sem aceite dos colegas; duas pessoas ausentes nos mesmos dias geram aviso, não bloqueio. |
| O aceite | É regra das telas, não criptografia: quem tem o convite lê e grava a escala inteira. |
| Widget | App Android pequeno, compilado aqui sem Gradle (como o do `VibeCelularPC`), só com o widget. O app completo é o PWA, porque o Chrome no Android não oferece widget para app web. O widget mostra a semana e abre o WhatsApp do contato; ele só mudou para aceitar o formato novo. |
| Sincronia | Automática, pelo GitHub: um repositório privado guarda a escala cifrada; os três editam. |
| Celulares | Android, menos um: um colega usa iPhone, com o PWA no Safari e sem widget. |
| Contato | Cada pessoa tem o número do WhatsApp; tocar na foto abre a conversa com ela. A foto do perfil do WhatsApp não pode ser lida por outro app; a foto vem da agenda do celular (seletor de contatos do Chrome no Android), da câmera ou da galeria. |

## 2. As peças

```text
PWA (app/)                      GitHub (repositório privado)        Android (android/)
  telas, edição, modelo   <-->    escala.json = envelope AES-GCM <--  widget: lê, decifra, desenha
  IndexedDB (cópia local)         histórico pelo git                  JobScheduler, sem Gradle
```

- **PWA**: JavaScript em módulos, sem dependência e sem build, como o `cipar`. Funciona sem rede com a cópia local e sincroniza quando há rede. Roda no Chrome do Android e no Safari do iPhone.
- **Repositório de dados**: um repositório privado só com o arquivo cifrado. Nada do app mora nele, e nada legível também.
- **Widget**: um APK que só lê. Ele baixa o mesmo arquivo, decifra com a mesma chave e desenha quem está de sobreaviso na escala aceita, até quando e a semana. Tocar na foto abre o WhatsApp da pessoa; tocar no resto abre o PWA.

## 3. O documento da escala

Um objeto JSON só, cifrado inteiro. Todo registro carrega um carimbo `t` (milissegundos, relógio lógico híbrido) e `por` (o identificador do aparelho que gravou), que decidem a mesclagem.

```js
{
  formato: 2,
  leitura: 1,
  pessoas: {
    "<id>": { nome, telefone, foto, ordem, removida, t, por }
  },
  dias: {
    "AAAA-MM-DD": { p: "<id da pessoa>" | null, t, por }
  },
  ajustes: { horaPassagem: "HH:MM", primeiroDia: 0 | 1, t, por } | null,
  modelo: { semana: [7 ids ou null, índice 0 = domingo], girar, ancora: "AAAA-MM-DD", t, por } | null,
  pedidos: {
    "<id>": { de, para, entrega: ["AAAA-MM-DD"], recebe: ["AAAA-MM-DD"], estado, t, por }
  },
  propostas: {
    "AAAA-MM": { autor, dias: { "AAAA-MM-DD": "<id>" | null }, base: { "AAAA-MM-DD": "<id>" | null }, estado, t, por }
  },
  aceites: {
    "AAAA-MM/<id da pessoa>": { dias: ["AAAA-MM-DD"], t, por }
  },
  ausencias: {
    "<id>": { pessoa, inicio: "AAAA-MM-DD", fim: "AAAA-MM-DD", tipo, removida, t, por }
  }
}
```

- `telefone`: só dígitos, com o código do país (`5511999998888`). A tela aceita qualquer formato e o domínio normaliza.
- `foto`: JPEG em `data:` de no máximo 256 x 256, regravado pelo canvas (sem EXIF).
- `removida` (pessoa): a pessoa nunca some do documento, para a mesclagem não a ressuscitar; removida, perde a foto e sai da ordem, mas o nome continua para os dias passados.
- `dias` é **só a escala aceita**, a que vale: o que o calendário mostra e o widget desenha. Só existe onde alguém gravou; dia sem registro é dia sem ninguém. Ela só muda por decisão (§5).
- **Pedido**: `de` entrega a `para` os dias de `entrega` e recebe dele os de `recebe`. A troca da tela é de um dia por um dia; ao passar dias, `recebe` fica vazio. O formato pede duas pessoas diferentes, pelo menos um dia de entrega, nenhum dia nas duas listas ao mesmo tempo e até 62 dias somando as duas. `estado` é pendente, aceito, recusado ou cancelado; fora o estado, o pedido não muda (para mudar, cancela e pede de novo). Vencido e desatualizado são calculados na leitura, nunca gravados (§4).
- **Proposta**: uma por mês. `dias` cobre o mês inteiro, com os dias já encerrados ao gravar copiados da escala aceita; `base` é a escala aceita do mês quando a versão foi gravada, também o mês inteiro, para comparar as duas sem adivinhar o que um dia sem registro quer dizer. `autor` é quem gravou a última versão; `estado` é pendente, efetiva ou descartada (a lápide).
- **Aceite**: um registro por pessoa e mês, com os dias dela na versão que aceitou. A chave traz o mês e a pessoa: dois aceites feitos ao mesmo tempo em celulares diferentes não disputam a mesma chave na mesclagem.
- **Ausência**: `tipo` é `ferias` ou `indisponivel`, sem texto livre; `removida` é a lápide da ausência cancelada. Início e fim entram os dois, até 62 dias, e o fim não pode estar encerrado ao gravar (o início pode já ter passado).
- `leitura`: a menor versão de quem só lê (veja abaixo). O formato 2 grava 1.

Tudo o que vem de fora passa por `normalizarDocumento`, registro a registro, sem relógio e sem olhar outras coleções: a mesma entrada dá o mesmo registro em qualquer aparelho. Uma pessoa com um campo ruim ganha o padrão nele; um pedido, proposta, aceite ou ausência malformado sai inteiro, porque um pedido remendado, se aceito, trocaria os dias errados. As listas de dias saem em ordem e sem repetição. Um id que `Object.prototype` tem (`__proto__`, `constructor`) é recusado: ele é chave de mapa. Um documento do formato 1 vira formato 2 sem conversão à parte: as coleções novas ficam vazias, e os dias dele passam a ser a escala aceita. Um `formato` maior que 2 lança `ErroDeFormato`.

### A leitura exigida

`formato` diz o que é preciso para **gravar** o documento: o PWA não grava um formato mais novo que o dele (a sincronia para e pede para atualizar). Quem só lê, como o widget, olha outra coisa: o campo `leitura`, a menor versão de leitor capaz de ler `pessoas`, `dias` e `ajustes`. Sem `leitura` vale o `formato` (a regra de antes), e sem os dois vale 1. Só conta um inteiro de 1 para cima (`leituraExigida` em `escala.js`, repetida em `Escala.java`).

O widget é a leitura 1. Um formato novo que só acrescenta coisas que o widget não lê grava `leitura: 1` e não pede APK novo: é o caso do formato 2, em que pessoas, dias e ajustes significam o mesmo que no 1. A `leitura` só sobe quando pessoas, dias ou ajustes mudam de sentido.

### O dia de sobreaviso

O dia `D` vai de `D` na hora da passagem até `D + 1` na hora da passagem. Com passagem às 08:00, quem está escalado na sexta fica com o celular de sexta 08:00 a sábado 08:00. Antes das 08:00 de sábado, quem responde ainda é o da sexta. Passagem às 00:00 faz o dia coincidir com o do calendário.

Um dia está **encerrado** quando a passagem seguinte já aconteceu (`fimDoDia`, `diaEncerrado` em `plantao.js`), e não quando o calendário vira. Dia encerrado é história e nunca muda: a proposta copia o da escala aceita, a efetivação não o grava, o pedido com um dia encerrado vence, e uma ausência nele não é conflito. Quem diz o que está encerrado é o relógio do aparelho que lê.

### O modelo de semana

O modelo é uma semana: para cada dia da semana, uma pessoa (ou ninguém). Duas formas de repetir:

- **Repetir igual**: toda semana é a semana modelo.
- **Girar a cada semana**: na semana seguinte, cada pessoa do modelo passa para a próxima da ordem (A vira B, B vira C, C vira A). Com seg A, ter B, qua C, qui A, sex B, sáb C, dom C, cada um pega o fim de semana a cada três semanas. Rodízio diário contínuo e rodízio semanal também saem daqui.

A semana da `ancora` usa o modelo como está; a semana `k` depois dela gira `k` posições (antes dela, `-k`). A semana começa no `primeiroDia` (segunda, por padrão): com início no domingo, o sábado e o domingo de um fim de semana caem em semanas diferentes e, girando, ficam com pessoas diferentes. Quem não está na ordem (removido) não é escalado pelo modelo.

O modelo não grava na escala aceita: "Montar a escala do mês" faz com ele a proposta de um mês inteiro (§7). Quem está ausente num dia cede o dia à próxima pessoa disponível da ordem, dando a volta; com todos ausentes, o dia fica sem ninguém, e a prévia diz quem fica no lugar de quem. A âncora gravada continua enquanto a semana e a repetição não mudam: janeiro continua o rodízio de dezembro. Mudando uma das duas, a âncora passa a ser o dia 1 do mês proposto, e o modelo é gravado com ela na mesma edição da proposta.

## 4. Mesclagem

Cada aparelho guarda uma cópia inteira. Mesclar duas cópias é, registro a registro (cada pessoa, cada dia, os ajustes, o modelo, cada pedido, proposta, aceite e ausência), ficar com o maior numa ordem total; uma chave que só uma cópia tem fica como está. Em quase tudo a ordem é a do carimbo: vale o `t` maior, o empate em `t` desempata por `por`, e o empate nos dois, que só um defeito produz, desempata pelo conteúdo. `formato` e `leitura` saem como o maior dos dois. A operação é comutativa, associativa e idempotente: a ordem em que as cópias se encontram não muda o resultado.

**Nos pedidos, o estado vem antes do carimbo.** O estado só anda para a frente, e cada um tem um posto: pendente 0, recusado e cancelado 1, aceito 2. Vence o de posto maior; no mesmo posto, o carimbo. O caso que isso resolve: Bruno aceita uma troca, e os dias mudam no celular dele; antes de ver o aceite, Ana cancela o mesmo pedido no dela, com carimbo maior. Pelo carimbo valeria o cancelamento, e os dias trocados ficariam sem o pedido que os explica; pelo posto, vale o aceite. Aceitar e cancelar são decisões, e a segunda relê o arquivo e para (§5): o posto é a trava de quem só se encontra na mesclagem.

**O que é calculado na leitura fica fora da mesclagem.** Vencido e desatualizado, do pedido, e desatualizada, em conflito, quem aceitou, quem falta e pronta, da proposta, dependem do relógio ou de outras coleções. Uma regra assim deixaria de ser o máximo de cada chave, e a ordem das sincronias voltaria a mudar o resultado. Por isso são perguntas (`situacaoDoPedido`, `situacaoDaProposta`), nunca campos gravados. Pela mesma razão a mesclagem não aplica um pedido aceito aos dias nem efetiva uma proposta: isso é a decisão ou a efetivação, que carimbam o que muda e rodam depois de mesclar (§5).

O carimbo é `max(agora, maior carimbo já visto + 1)` (`proximoCarimbo`): um relógio de celular atrasado não faz uma edição nova perder para uma velha. Numa decisão, o maior carimbo já visto é o do documento recém-lido do GitHub (`estado.carimboPara`), e a decisão vence tudo o que a leitura trouxe.

Duas edições de registros diferentes nunca se perdem; de um mesmo registro (o cadastro de uma pessoa, a proposta do mês), vale a de carimbo maior. Os dias da escala aceita não chegam a esse ponto: eles só mudam por decisão, que relê o arquivo antes de gravar.

## 5. Sincronia pelo GitHub

O arquivo no repositório é um envelope `{formato: 1, iv, dados}`: AES-256-GCM com uma chave aleatória de 32 bytes e dado adicional `sobreavisado/escala/1`. Sem a chave, o GitHub e quem lê o repositório veem só bytes. O `formato` do envelope é outro que o do documento, e não mudou no formato 2.

Uma rodada (`dados/sincronia.js`):

1. `GET /repos/{dono}/{repo}/contents/{caminho}` (sem cache), que traz o `sha` do arquivo.
2. Decifra e normaliza, mescla com a cópia local e passa a mescla por `aposMesclar`.
3. Se o resultado difere do que está lá, cifra e grava com `PUT` informando o `sha` lido. Se outro aparelho gravou no meio, o GitHub responde 409 e nada é sobrescrito: a rodada volta ao passo 1, até três tentativas ao todo.
4. Guarda o resultado e o `sha` novo na cópia local.

Se o arquivo não decifra com a chave deste aparelho, não é um envelope ou é de um formato mais novo, a rodada para antes de qualquer gravação e antes de `aposMesclar`: gravar ali seria trocar a escala de todos pela cópia de um aparelho só.

**`aposMesclar` roda em toda tentativa.** O que roda ali vale só para o documento recém-lido, e por isso é refeito sobre a mescla de cada leitura, nunca uma vez só antes do laço. Numa rodada comum, ele efetiva as propostas prontas (§7). Numa decisão, ele efetiva, aplica a decisão e efetiva de novo: a decisão não desfaz uma proposta que já valia, e o último aceite de uma proposta a faz valer na mesma rodada. Se ele lança, porque a decisão recusou, a rodada para sem gravar.

**A decisão é um compare-and-swap.** `estado.decidir(transformar)` é como a tela muda a escala aceita ou decide o destino de um pedido ou de uma proposta: aceitar, recusar ou cancelar um pedido, aceitar ou descartar a proposta do mês, ficar com um dia vazio e tirar alguém do revezamento. Ela espera a rodada que estiver no ar e faz a sua, com a transformação dentro de `aposMesclar` e o carimbo tirado do documento recém-lido. O 409 de um `sha` velho é o compare-and-swap: a tentativa seguinte aplica a decisão sobre o que o outro aparelho gravou, e a transformação revalida tudo ali (o pedido que o outro cancelou não se aceita). Só depois do PUT aceito a decisão é guardada e as telas são avisadas. A transformação devolve `{documento, motivo}`; com motivo, nada é gravado, e o motivo volta à tela.

**A trava.** `estado.editar` não muda `dias`: a transformação que devolve outros dias (comparados pelo conteúdo) lança `TypeError`, e nada é guardado. Uma edição sobe pela mesclagem, sem compare-and-swap, e um dia mudado por ela venceria, calado, o aceite ou o cancelamento que outro aparelho gravou ao mesmo tempo. Fora a entrada numa escala pelo convite, `dias` só muda numa rodada que termina num PUT aceito pelo `sha` (a decisão e a efetivação) ou numa decisão sem GitHub; os dias que chegam de outro aparelho chegam pela mesclagem, e lá também passaram pelo `sha`. Criar um pedido, marcar uma ausência, montar ou editar a proposta, cadastrar pessoas e mudar os ajustes são edições: funcionam sem rede e sobem na próxima rodada.

**Sem rede.** Uma decisão sem rede, ou com o conflito esgotado nas três tentativas, não muda nada neste aparelho, e o motivo é `sem-rede` ou `conflito`. `sem-rede` não garante que o GitHub não tenha a decisão: se o PUT foi aceito e só a resposta se perdeu, ela já vale lá, e a próxima sincronia a traz. Por isso a tela diz "Não deu para confirmar sem conexão. Tente de novo com rede.", e não que nada mudou; decidir de novo responde o motivo do domínio ("Este pedido já foi aceito."). Depois de uma decisão recusada, a tela pede uma sincronia: a cópia local não se atualiza sozinha.

**O limite de tempo.** Cada chamada ao GitHub tem 20 s (`TEMPO_LIMITE`, em `dados/github.js`) para chegar inteira, da ida ao fim do corpo da resposta. Estourado o limite, o pedido é abortado e a chamada falha como rede. Sem limite, uma conexão que não responde nem cai prenderia a rodada no ar e, com ela, toda decisão que espera atrás. Um PUT abortado pode ter chegado ao GitHub; a próxima leitura mostra.

**A fila das mudanças locais.** Toda mudança no documento, na conexão ou na sincronia passa por uma fila, uma por vez, na ordem de chegada: editar, decidir sem GitHub, guardar o resultado ou o erro de uma rodada, entrar numa escala, trocar o token e sair. Cada uma lê a cópia local, grava no armazém e só então troca a cópia: sem a fila, duas que se cruzassem partiriam da mesma cópia, e a que terminasse por último apagaria a outra. A rede fica fora da fila, e uma edição não espera a sincronia. A edição feita durante uma rodada entra por mesclagem no resultado dela e sobe numa rodada logo depois. Se a conexão mudou durante a rodada (outro convite, "Sair"), o resultado e o erro dela são de outra escala, e nada deles é guardado.

**Sem GitHub.** Não há com quem disputar: a decisão vale no aparelho, na fila, como uma edição. Também não há rodada, e a proposta que fica pronta por uma edição (quem monta sozinho o mês, a edição que deixa todos aceitos) precisa de uma decisão que não muda nada para valer: é o botão "Fazer a escala de janeiro valer".

O app sincroniza ao abrir, ao voltar para a frente, quando a rede volta, 1,5 s depois de uma edição (juntando toques seguidos) e a cada 5 minutos aberto. Sem rede, as edições ficam marcadas como pendentes e vão na próxima rodada.

**O tamanho.** Um ano de uso simulado, com três fotos, mede 170 kB no arquivo do repositório (medido em 2026-12-03; o método está no `CHANGELOG.md`, 0.2.0). A API de conteúdo do GitHub entrega pelo tipo de mídia padrão, o que o app usa, arquivos de até 1 MB (docs.github.com, consultado em 2026-12-03). As lápides não se podam, e o arquivo cresce com o uso.

A mensagem de commit é sempre a mesma e não diz nada da escala: o que o git registra às claras é só quando o arquivo mudou.

## 6. O convite

Um link do PWA com tudo o que outro aparelho precisa no fragmento (a parte depois de `#`, que o navegador nunca envia ao servidor):

```text
https://<dono>.github.io/sobreavisado/#convite=<base64url de {v, dono, repo, caminho, token, chave, app}>
```

O `token` é um token de acesso refinado do GitHub com permissão só de conteúdo, só naquele repositório. **O convite é uma senha**: quem tem o link lê e edita a escala. Para revogar: gerar chave e token novos ("Trocar a chave") e mandar um convite novo; os aparelhos com o convite velho passam a dizer que a chave mudou.

O widget recebe o mesmo convite por um toque no PWA ("Configurar o widget"), que abre o app Android por um link `intent://`.

O link de um pedido ou de uma proposta (`<app>#/pedido/<id>`, `<app>#/proposta/<mes>`), que vai nas mensagens do WhatsApp, não leva nada do convite: quem o abre já precisa estar na escala. Num aparelho fora dela, a tela pede para abrir o convite antes.

## 7. O aceite, os pedidos e as ausências

As regras moram no domínio (`propostas.js`, `pedidos.js`, `ausencias.js`, `edicao.js`), que confere tudo de novo a cada gravação; a tela só oferece a ação a quem pode e mostra o motivo de quem não pode. Toda ação é de quem usa o aparelho (Ajustes); sem isso, a tela pergunta ali mesmo.

### A proposta do mês

- **Montar.** "Montar a escala do mês" faz pelo modelo a proposta de um mês inteiro e a grava, sem tocar em `dias`. Os dias encerrados vêm da escala aceita, e a `base` é a escala aceita do mês naquele momento. Quem grava conta como tendo aceitado. Substituir uma proposta que ainda espera aceite pede confirmação.
- **Quem aceita.** Os envolvidos: quem está no revezamento e tem algum dia no mês, na escala aceita ou na proposta pendente.
- **O aceite é por pessoa.** "Pedir aceite a Bruno" abre o WhatsApp com a mensagem e o link da proposta; Bruno aceita no app dele, e o aceite guarda os dias dele na versão aceita. Aceitar leva os dias que a tela mostrou: se a proposta mudou desde então, nada é gravado, e a tela diz "A proposta mudou desde que você abriu. Confira os seus dias de novo."
- **Até quando o aceite vale.** Enquanto valem as duas coisas:
  - os dias da pessoa na proposta são os que ela aceitou: editar um dia faz voltar a faltar só quem teve o dia mudado;
  - nenhum dia dela mudou na escala aceita depois do aceite: nenhum dia do mês que é dela, ou que está nos dias que ela aceitou, tem carimbo maior ou igual ao do aceite. Sem isso, o aceite dado antes de uma troca voltaria a valer para a versão que a desfaz, e a troca seria desfeita sem quem trocou ver. O empate também pede aceite (veja as escolhas conservadoras).

  Nada é apagado: o aceite velho continua gravado e só deixa de contar.
- **Editar é por dia; substituir o mês é do modelo e do Refazer.** Tocar num dia da proposta muda só aquele dia, sobre a versão pendente mais nova (`editarDiaDaProposta`), e funciona sem rede. Substituir o mês inteiro (`salvarProposta`) fica para o modelo e para o Refazer, que calculam o mês no documento que vão gravar. São dois porque a tela que mandasse o mês inteiro para mudar um dia podia estar velha e, gravada com a base de agora, desfaria calada uma troca aceita depois.
- **Desatualizada.** Quando a escala aceita do mês muda depois da proposta (uma troca aceita, um dia vazio que alguém pegou), a base deixa de bater: a proposta não é efetivada, não se edita, e "Refazer a proposta" faz a fusão de três vias. O dia mudado só na escala leva a mudança; o mudado só na proposta fica; o mudado nas duas, para pessoas diferentes, fica com a escala e aparece como choque. Depois, quem não pode ficar com o dia sai dele: o de quem está ausente passa à próxima pessoa disponível da ordem, e o de quem saiu do revezamento fica sem ninguém.
- **Em conflito.** Um dia não encerrado com alguém ausente ou fora do revezamento. A folha do dia da proposta mostra essa pessoa desabilitada, com o motivo.
- **A efetivação.** A proposta pronta (pendente, em dia, sem conflito e sem ninguém faltando) vira a escala aceita na próxima rodada de sincronia, ou na mesma decisão que a deixou pronta. São gravados só os dias **não encerrados** que mudam, com o carimbo da proposta efetiva. Efetivar duas vezes é efetivar uma. Os aceites são registros separados, e duas cópias com um aceite cada só ficam prontas depois de mescladas: por isso a efetivação roda depois da mesclagem.
- **Descartar** grava a proposta como descartada (a lápide), por decisão; a escala aceita fica como está.

### Os pedidos

- **Só o responsável pede.** Quem pede (`de`, quem usa o aparelho) tem de ser o dono dos dias que entrega, e quem recebe o pedido (`para`), o dos dias que devolve. Nenhum dia pode estar encerrado; as duas pessoas estão no revezamento; ninguém recebe um dia em que está ausente; e o dia não pode estar noutro pedido que espera resposta. Quem entrega pode estar ausente no dia que entrega: passar o dia das férias é o jeito de resolver o conflito com a ausência.
- **Só quem recebe aceita ou recusa; só quem pediu cancela**, e só o pedido pendente. Cancelar o que já foi aceito responde "Bruno já tinha aceitado: a troca está feita."
- **O aceite revalida.** Aceitar confere tudo de novo no documento recém-lido (o dono de cada dia, nenhum dia encerrado, as pessoas no revezamento, as ausências) e só então grava os dias, carimbando só o pedido e esses dias. Se algo falhar, nada é gravado e a tela diz o motivo.
- **Vencido**: algum dia do pedido encerrou. Ele não se aceita mais; recusar e cancelar continuam, para o pedido se encerrar.
- **Desatualizado, para sempre**: o dono de algum dia não é mais o esperado, ou algum dia foi gravado depois do pedido (o carimbo do dia é maior que o dele). A segunda regra fecha a ressurreição: o dia vai para outra pessoa e volta ao dono, e sem ela o pedido voltaria a esperar resposta, com o link velho valendo de novo.
- **Pendente com motivo**: o pedido que o aceite recusaria agora (quem recebe saiu do revezamento ou está ausente num dia de entrega; quem pediu está ausente num dia que recebe) continua pendente, porque pode voltar a valer se a ausência for cancelada. A tela esconde "Aceitar" e mostra o motivo. Ele continua ocupando os dias dele.
- **Onde aparecem**: "Esperando você", em Agora, traz os pedidos que quem usa o aparelho pode aceitar agora; "Pedidos de troca", em Mês, leva à lista de todos os dele. O link do WhatsApp abre o pedido direto; se ele ainda não chegou ao aparelho (quem pediu estava sem rede), a tela sincroniza e diz que ele ainda não chegou.

### Ficar com um dia e tirar do revezamento

Duas decisões que não pedem aceite de ninguém (decisão do dono do projeto, 2026-12-03):

- **"Ficar com este dia"**: só para quem usa o aparelho, num dia vazio, não encerrado e sem ausência dele. Ninguém escolhe o dia por outra pessoa.
- **"Tirar do revezamento"**: esvazia os dias da pessoa que ainda não encerraram e a marca como removida; os encerrados ficam com o nome dela. A proposta pendente de um mês em que ela tinha dia passa a pedir para ser refeita.

### As ausências

- Férias ou indisponível, sem motivo escrito. Só a própria pessoa marca, muda e cancela as suas, sem aceite dos colegas; a de outra pessoa abre só para leitura.
- A ausência não muda a escala, ela se soma a ela: um ponto no dia do calendário, os nomes na folha do dia. Quem está escalado durante a própria ausência vê "Você tem 2 dias de sobreaviso durante as suas ausências." e o atalho "Pedir para passar esses dias", que abre Passar dias já com eles.
- Duas pessoas ausentes nos mesmos dias geram aviso, não bloqueio.
- O modelo pula quem está ausente (§3); a proposta com alguém ausente num dia não encerrado está em conflito e não é efetivada; e ninguém recebe por pedido um dia em que está ausente.

### As escolhas conservadoras

Onde não dá para saber se alguém viu uma mudança, o app pede o aceite de novo:

- **Depois de efetivar**, uma proposta nova do mesmo mês pede aceite de novo a quem teve dia regravado pela efetivação: os dias efetivados levam um carimbo maior que o do aceite antigo. Quem não teve dia regravado e tem os mesmos dias na versão nova continua contando como aceito.
- **O empate de carimbo** entre um dia da escala aceita e o aceite também pede aceite. O empate só acontece entre aparelhos, e aí não dá para saber se o aceite viu a mudança.
- **O pedido desatualizado não volta**, mesmo que o dia volte ao dono: quem quer o mesmo pedido pede de novo.
- **A proposta desatualizada não se edita nem se efetiva**: o Refazer mostra os choques antes de gravar.

## 8. O widget

- Tamanho pequeno: a foto de quem está de sobreaviso, o nome, "até sex 08:00" e o próximo.
- Tamanho largo: o mesmo e a semana, com a foto de cada dia e o dia de hoje marcado.
- Lê só a escala aceita (`dias`): uma proposta, um pedido ou uma ausência não aparecem nele. O app do widget não mudou desde o 0.1.1, que lê o formato 2 porque ele exige só a leitura 1 (§3); o 0.1.0 recusa o formato 2, mostra "Atualize o app do widget." e fica na escala de antes.
- Só existe no Android. No iPhone, o app é o PWA no Safari, sem widget.
- Atualiza o desenho na hora da passagem e à meia-noite (alarme inexato, que o Android aceita sem permissão especial) e baixa a escala de tempos em tempos e no toque em "Atualizar".
- Segue o tema claro ou escuro do sistema, com as cores dos tokens do Ângulo.
- A lógica de "quem está agora" existe nas duas linguagens. Os vetores gerados pelo JavaScript (`tools/gen_vetores.mjs`) conferem o Java no JVM, sem Android: as duas implementações têm de dar a mesma resposta.

## 9. Privacidade e segurança

- Nomes, números e fotos só saem do aparelho cifrados, para o repositório privado, fora o que a própria pessoa manda pelo WhatsApp: o link da conversa (o número) e as mensagens do pedido, da resposta e do pedido de aceite, que levam o primeiro nome de quem recebe, os dias do pedido ou o mês da proposta e, menos na resposta, o link.
- Essas mensagens levam só o endereço do app com `#/pedido/<id>` ou `#/proposta/<mes>`, nunca o convite: uma mensagem de WhatsApp fica guardada em outro celular.
- O convite, a chave e o token ficam no IndexedDB do navegador e no armazenamento privado do app Android, protegidos pelo bloqueio de tela do celular. Não há PIN no app: o propósito dele é ser olhado de relance.
- O aceite é regra das telas, não criptografia: quem tem o convite pode gravar qualquer coisa no arquivo, e as regras do §7 valem para quem usa o app.
- A política de segurança de conteúdo do PWA só permite conexão com a própria origem e com `api.github.com`.
- Nada de HTML montado de texto (`innerHTML` reprova no portão do Ângulo).

## 10. Como se prova

Contagens medidas em 2026-12-03, no commit `32fed5c`:

| O quê | Como |
| --- | --- |
| Domínio: datas, dia de sobreaviso, modelo, edição, mesclagem, pedidos, propostas, ausências, mensagens, convite, número do WhatsApp | testes de unidade (`node --test`), escritos antes do código: 443 testes em 18 arquivos, todos passando; os de mesclagem conferem as três propriedades com casos sorteados |
| Cifra | ida e volta, chave errada, envelope adulterado e dado adicional trocado falham |
| Cliente do GitHub, rodada e decisões | um GitHub falso em memória, com `sha`, 409 e falhas provocadas: dois aparelhos que editam ao mesmo tempo convergem; um aceite gravado entre a leitura e o PUT efetiva a proposta; decidir sem rede não muda nada; dois aparelhos que aceitam juntos terminam iguais, com uma efetivação só; a trava recusa a edição que muda `dias`; o GitHub mudo estoura o limite de tempo |
| Padrão Ângulo | `tools/check_angulo.mjs`, com teste por mutação |
| App inteiro | Playwright no Chromium, com o GitHub falso e dois aparelhos: 36 passos, da escala vazia à proposta aceita, aos pedidos, às ausências e às decisões sem rede; capturas nos dois temas. O relógio é fixo: `E2E_AGORA` vale no Playwright (`clock`) e nas contas do Node, e os dias são escolhidos por data. Conferido em 2026-12-03 com cinco relógios (o padrão, dia 1 às 05:00, dia 15, último dia do mês às 23:30 e 29 de fevereiro) |
| Widget | vetores do JavaScript conferidos no JVM (2.289 verificações, 0 falhas); compilação do APK; a tela no celular de verdade, que ainda falta |

## 11. Etapas

1. Domínio com testes; PWA local (pessoas, mês, semana, agora, modelo, WhatsApp). Feito.
2. Sincronia pelo GitHub e convite. Feito.
3. App Android do widget. Feito; o 0.1.1, que lê o formato 2, foi publicado em 2026-12-03.
4. Publicação: repositório do app com Pages e repositório de dados. Feito em 2026-12-03.
5. A escala por aceite (0.2.0): formato 2 no domínio, rodada com efetivação e decisões por compare-and-swap, telas de propostas, pedidos e ausências. Feito no código em 2026-12-03. Publica-se depois que cada celular com o widget tiver o app do widget 0.1.1 ou mais novo, e com o OK do dono.
