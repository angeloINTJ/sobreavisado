# Plano do Sobreavisado

Documento vivo: descreve como o app funciona e por quê. Muda junto com o código; o que já aconteceu vai para o `CHANGELOG.md`.

## 1. O problema

Três colegas revezam um celular de sobreaviso. Eles precisam ver, de relance, quem está com o celular agora, até quando, quem é o próximo, como fica a semana e o mês inteiro, com a foto de cada um. A escala muda: os dias variam (um pode ficar com o fim de semana e, durante a semana, cada um fica um dia), e os colegas trocam dias entre si.

Decisões tomadas com o dono do projeto em 2026-12-03:

| Assunto | Decisão |
| --- | --- |
| Regra da escala | A escala é dia a dia. O app sugere o mês pelo saldo de cada um (o construtor justo, §3), a pessoa troca o que quiser antes de propor, e cada dia pode ser trocado depois, por pedido. |
| Justiça | O total de dias, todo dia valendo igual. O saldo de cada pessoa é o que ela recebeu menos a parte justa, e a parte justa de cada dia se divide entre quem estava disponível nele: férias não geram dívida, e cobrir não gera crédito. |
| Fim de semana | Sexta a domingo com a mesma pessoa. Nos dias de semana, um dia para cada um, evitando, quando der, a mesma pessoa em dias seguidos e em fins de semana seguidos. |
| Feriados | Os nacionais, o do Rio Grande do Sul (20/9) e os de Montenegro (5/5, São João em 24/6, Carnaval na segunda e na terça, Corpus Christi) vêm por regra no código, todos ligados; os usuários ligam, desligam e acrescentam. Um feriado na quinta ou na segunda emenda no bloco, e os feriados se dividem à parte, com saldo próprio. Carnaval, Corpus Christi e 24/6 foram confirmados como feriados do sobreaviso. |
| Uma tela só | O calendário já sugerido; tocar num dia troca a pessoa e fixa o dia; "Sugerir de novo" refaz o resto; um painel mostra o saldo; "Propor" segue o aceite. |
| Escala nova | A escala nova de um mês é uma proposta até todos os envolvidos aceitarem; até lá vale a escala aceita. Num mês sem escala aceita, os dias ficam sem ninguém, e o app diz quem falta aceitar. |
| Trocar ou passar um dia | Só o responsável pelo dia pede. O app grava o pedido e abre o WhatsApp da outra pessoa com a mensagem e o link do pedido; a troca só acontece quando ela aceita no app dela. |
| Ausências | Férias ou indisponível, sem motivo escrito. Só a própria pessoa marca, sem aceite dos colegas; duas pessoas ausentes nos mesmos dias geram aviso, não bloqueio. |
| O aceite | É regra das telas, não criptografia: quem tem o convite lê e grava a escala inteira. |
| Widget | App Android pequeno, compilado aqui sem Gradle (como o do `VibeCelularPC`), só com o widget. O app completo é o PWA, porque o Chrome no Android não oferece widget para app web. O widget mostra a semana e abre o WhatsApp do contato; ele lê a escala pela leitura exigida (§3) e não muda quando o formato só acrescenta coisas. |
| Sincronia | Automática, pelo GitHub: um repositório privado guarda a escala cifrada; os três editam. |
| Celulares | Android, menos um: um colega usa iPhone, com o PWA no Safari e sem widget. |
| Contato | Cada pessoa tem o número do WhatsApp; tocar na foto abre a conversa com ela. A foto do perfil do WhatsApp não pode ser lida por outro app; a foto vem da agenda do celular (seletor de contatos do Chrome no Android), da câmera ou da galeria. |

## 2. As peças

```text
PWA (app/)                      GitHub (repositório privado)        Android (android/)
  telas, edição, justiça  <-->    escala.json = envelope AES-GCM <--  widget: lê, decifra, desenha
  IndexedDB (cópia local)         histórico pelo git                  JobScheduler, sem Gradle
```

- **PWA**: JavaScript em módulos, sem dependência e sem build, como o `cipar`. Funciona sem rede com a cópia local e sincroniza quando há rede. Roda no Chrome do Android e no Safari do iPhone. Suporta múltiplas equipes independentes no mesmo aparelho (`equipes.js`), menu hambúrguer por categorias, controle de permissões por convite e modo administrador.
- **Repositório de dados**: um repositório privado (ou arquivos separados por equipe) só com o arquivo cifrado. Nada do app mora nele, e nada legível também.
- **Widget**: um APK que só lê. Ele baixa os arquivos das equipes conectadas, decifra com as respectivas chaves e desenha quem está de sobreaviso na escala aceita (em modo `Todas as equipes` ou equipe individual com a semana). Tocar na foto abre o WhatsApp da pessoa; tocar no resto abre o PWA.

## 3. O documento da escala

Um objeto JSON só, cifrado inteiro. Todo registro carrega um carimbo `t` (milissegundos, relógio lógico híbrido) e `por` (o identificador do aparelho que gravou), que decidem a mesclagem.

```js
{
  formato: 4,
  leitura: 1,
  pessoas: {
    "<id>": { nome, telefone, foto, ordem, removida, t, por }
  },
  dias: {
    "AAAA-MM-DD": { p: "<id da pessoa>" | null, t, por }
  },
  ajustes: { horaPassagem: "HH:MM", primeiroDia: 0 | 1, t, por } | null,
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
  },
  feriados: {
    "AAAA-MM-DD": { nome, ativo, t, por }
  },
  propostaHora: { autor, horaPassagem: "HH:MM", estado, t, por } | null,
  aceitesHora: {
    "<id da pessoa>": { horaPassagem: "HH:MM", tProposta, t, por }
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
- **Feriado**: um registro por dia, só do que os usuários mudam. Os feriados embutidos vêm de regras no código (`dominio/feriados.js`), e não de uma lista por ano: valem para qualquer ano, porque uns têm data fixa e outros andam com a Páscoa. `ativo: true` acrescenta um feriado (tipo "marcado") num dia que nenhuma regra cobre, ou religa o embutido do dia; `ativo: false` desliga o embutido ou remove o acrescentado, e o registro fica como lápide, para a mesclagem não trazer o feriado de volta de uma cópia velha. Num dia embutido o registro só liga e desliga: o nome e o tipo vêm da regra. Sem registro, o embutido está ligado. A tabela `REGRAS` de `feriados.js` é a lista dos embutidos (os nacionais, o 20/9 do Rio Grande do Sul e os de Montenegro), com as fontes e o que não foi conferido.
- `leitura`: a menor versão de quem só lê (veja abaixo). Os formatos 2, 3 e 4 gravam 1.

Tudo o que vem de fora passa por `normalizarDocumento`, registro a registro, sem relógio e sem olhar outras coleções: a mesma entrada dá o mesmo registro em qualquer aparelho. Uma pessoa com um campo ruim ganha o padrão nele; um pedido, proposta, aceite, ausência ou feriado malformado sai inteiro, porque um pedido remendado, se aceito, trocaria os dias errados (e o padrão de um `ativo` ruim ligaria ou desligaria o feriado de todos). O registro de feriado é válido com a chave num dia que existe, `ativo` booleano e `nome` em texto, aparado e cortado em 40 letras. As listas de dias saem em ordem e sem repetição. Um id que `Object.prototype` tem (`__proto__`, `constructor`) é recusado: ele é chave de mapa. Um documento do formato 1, 2 ou 3 vira formato 4 sem conversão à parte: as coleções novas ficam vazias, os dias do formato 1 passam a ser a escala aceita, e a semana modelo (`modelo`) dos formatos 1 e 2 cai como todo campo que o formato não conhece. Um `formato` maior que 4 lança `ErroDeFormato`.

### A leitura exigida

`formato` diz o que é preciso para **gravar** o documento: o PWA não grava um formato mais novo que o dele (a sincronia para e pede para atualizar). Quem só lê, como o widget, olha outra coisa: o campo `leitura`, a menor versão de leitor capaz de ler `pessoas`, `dias` e `ajustes`. Sem `leitura` vale o `formato` (a regra de antes), e sem os dois vale 1. Só conta um inteiro de 1 para cima (`leituraExigida` em `escala.js`, repetida em `Escala.java`).

O widget é a leitura 1. Um formato novo que só acrescenta coisas que o widget não lê grava `leitura: 1` e não pede APK novo: é o caso dos formatos 2, 3 e 4, em que pessoas, dias e ajustes significam o mesmo que no 1. A `leitura` só sobe quando pessoas, dias ou ajustes mudam de sentido.

**A troca de formato.** Quando o formato sobe, o arquivo só muda de formato na primeira gravação de um aparelho já atualizado: quem apenas abre o app e sincroniza não regrava (a rodada compara a mescla com o arquivo já normalizado, e os dois são do formato novo). Daí em diante, os aparelhos da versão anterior recusam o arquivo e param de sincronizar, sem gravar (`ErroDeFormato`, §5), até atualizar; o que eles editaram nesse meio tempo fica na cópia local e sobe depois da atualização.

### O dia de sobreaviso

O dia `D` vai de `D` na hora da passagem até `D + 1` na hora da passagem. Com passagem às 08:00, quem está escalado na sexta fica com o celular de sexta 08:00 a sábado 08:00. Antes das 08:00 de sábado, quem responde ainda é o da sexta. Passagem às 00:00 faz o dia coincidir com o do calendário.

Um dia está **encerrado** quando a passagem seguinte já aconteceu (`fimDoDia`, `diaEncerrado` em `plantao.js`), e não quando o calendário vira. Dia encerrado é história e nunca muda: a proposta copia o da escala aceita, a efetivação não o grava, o pedido com um dia encerrado vence, e uma ausência nele não é conflito. Quem diz o que está encerrado é o relógio do aparelho que lê.

### O construtor justo

"Montar a escala do mês" abre o construtor (`#/montar/AAAA-MM`; `#/modelo`, o endereço da tela que ele substituiu, continua como apelido): uma tela só, com o mês já sugerido. Ele grava uma proposta (§7), sem tocar em `dias`: a proposta só vira a escala aceita pelas regras do aceite. A conta mora em `dominio/justica.js`, pura (sem relógio nem sorteio), e o comentário do topo do arquivo é a descrição inteira, com as garantias e as medições. Aqui ficam só as decisões, para não repetir o que lá está.

- **O saldo.** Justiça é o total de dias, todo dia valendo igual. O saldo de uma pessoa é o que ela recebeu menos a parte justa, e a parte justa de cada dia se divide entre quem estava disponível nele: no revezamento e sem ausência. Férias não geram dívida, e cobrir um dia não gera crédito. O "antes" de um mês olha 12 meses para trás e só a escala aceita (`dias`): uma proposta pendente não conta. Os saldos são inteiros, em 1/L de dia, e nenhuma conta de vírgula flutuante decide um empate.
- **Os blocos e a emenda.** O fim de semana é um bloco de sexta a domingo, com a mesma pessoa. Um feriado na quinta ou na segunda emenda no bloco, e feriados seguidos encadeiam, até 5 dias. O bloco sem ninguém disponível em todos os dias se divide, com aviso, e, entre os dias que a sugestão preenche, só fica sem ninguém o dia em que todos estão ausentes. O resto são dias avulsos, um para cada pessoa.
- **Os feriados à parte.** Têm saldo próprio e pesam na sugestão antes do total, para se dividirem entre todos. O documento guarda só o que os usuários mudam (`feriados`, acima), e os embutidos vêm de `dominio/feriados.js`.
- **Os começos e as garantias.** A sugestão é um guloso com melhoria local, rodado de quatro começos (ordens diferentes do guloso), e fica com o de menor custo. O custo é uma tupla comparada em ordem: a coesão do bloco, o saldo de feriados e o saldo total, este com uma penalidade para a mesma pessoa em dias seguidos e em blocos seguidos. A garantia exata do ótimo local: num dia avulso sem feriado, quem ficou com ele passa de quem podia pegá-lo em no máximo 3 dias de saldo, e num avulso com feriado, em no máximo 1 feriado. Por isso o painel só avisa quando a diferença entre o maior e o menor saldo passa de 3 dias.
- **O que a sugestão respeita.** O dia encerrado fica como está na escala aceita, e quem está ausente ou fora do revezamento não recebe dia: o dia fixo que deixou de valer sai com aviso. No empate, fica com o dia quem teve o último dia (num bloco, o último bloco) há mais tempo; persistindo o empate, vale a `ordem` das pessoas e depois o id, em texto simples.

## 4. Mesclagem

Cada aparelho guarda uma cópia inteira. Mesclar duas cópias é, registro a registro (cada pessoa, cada dia, os ajustes, cada pedido, proposta, aceite, ausência e feriado), ficar com o maior numa ordem total; uma chave que só uma cópia tem fica como está. Em quase tudo a ordem é a do carimbo: vale o `t` maior, o empate em `t` desempata por `por`, e o empate nos dois, que só um defeito produz, desempata pelo conteúdo. `formato` e `leitura` saem como o maior dos dois. A operação é comutativa, associativa e idempotente: a ordem em que as cópias se encontram não muda o resultado.

**Nos pedidos, o estado vem antes do carimbo.** O estado só anda para a frente, e cada um tem um posto: pendente 0, recusado e cancelado 1, aceito 2. Vence o de posto maior; no mesmo posto, o carimbo. O caso que isso resolve: Bruno aceita uma troca, e os dias mudam no celular dele; antes de ver o aceite, Ana cancela o mesmo pedido no dela, com carimbo maior. Pelo carimbo valeria o cancelamento, e os dias trocados ficariam sem o pedido que os explica; pelo posto, vale o aceite. Aceitar e cancelar são decisões, e a segunda relê o arquivo e para (§5): o posto é a trava de quem só se encontra na mesclagem.

**Nos feriados, vale o carimbo.** Ligar, desligar e religar um feriado são edições do mesmo registro, sem um estado que só anda para a frente, como o do pedido: vale o carimbo maior, e o desligado fica como lápide (`ativo: false`), para a mesclagem não trazer o feriado de volta de uma cópia velha. Duas pessoas que ligam e desligam o mesmo dia ao mesmo tempo ficam com a edição de carimbo maior.

**O que é calculado na leitura fica fora da mesclagem.** Vencido e desatualizado, do pedido, e desatualizada, em conflito, quem aceitou, quem falta e pronta, da proposta, dependem do relógio ou de outras coleções. Uma regra assim deixaria de ser o máximo de cada chave, e a ordem das sincronias voltaria a mudar o resultado. Por isso são perguntas (`situacaoDoPedido`, `situacaoDaProposta`), nunca campos gravados. Pela mesma razão a mesclagem não aplica um pedido aceito aos dias nem efetiva uma proposta: isso é a decisão ou a efetivação, que carimbam o que muda e rodam depois de mesclar (§5).

O carimbo é `max(agora, maior carimbo já visto + 1)` (`proximoCarimbo`): um relógio de celular atrasado não faz uma edição nova perder para uma velha. Numa decisão, o maior carimbo já visto é o do documento recém-lido do GitHub (`estado.carimboPara`), e a decisão vence tudo o que a leitura trouxe.

Duas edições de registros diferentes nunca se perdem; de um mesmo registro (o cadastro de uma pessoa, a proposta do mês, um feriado), vale a de carimbo maior. Os dias da escala aceita não chegam a esse ponto: eles só mudam por decisão, que relê o arquivo antes de gravar.

## 5. Sincronia pelo GitHub

O arquivo no repositório é um envelope `{formato: 1, iv, dados}`: AES-256-GCM com uma chave aleatória de 32 bytes e dado adicional `sobreavisado/escala/1`. Sem a chave, o GitHub e quem lê o repositório veem só bytes. O `formato` do envelope é outro que o do documento, e não mudou nos formatos 2 e 3.

Uma rodada (`dados/sincronia.js`):

1. `GET /repos/{dono}/{repo}/contents/{caminho}` (sem cache), que traz o `sha` do arquivo.
2. Decifra e normaliza, mescla com a cópia local e passa a mescla por `aposMesclar`.
3. Se o resultado difere do que está lá, cifra e grava com `PUT` informando o `sha` lido. Se outro aparelho gravou no meio, o GitHub responde 409 e nada é sobrescrito: a rodada volta ao passo 1, até três tentativas ao todo.
4. Guarda o resultado e o `sha` novo na cópia local.

Se o arquivo não decifra com a chave deste aparelho, não é um envelope ou é de um formato mais novo, a rodada para antes de qualquer gravação e antes de `aposMesclar`: gravar ali seria trocar a escala de todos pela cópia de um aparelho só.

**`aposMesclar` roda em toda tentativa.** O que roda ali vale só para o documento recém-lido, e por isso é refeito sobre a mescla de cada leitura, nunca uma vez só antes do laço. Numa rodada comum, ele efetiva as propostas prontas (§7). Numa decisão, ele efetiva, aplica a decisão e efetiva de novo: a decisão não desfaz uma proposta que já valia, e o último aceite de uma proposta a faz valer na mesma rodada. Se ele lança, porque a decisão recusou, a rodada para sem gravar.

**A decisão é um compare-and-swap.** `estado.decidir(transformar)` é como a tela muda a escala aceita ou decide o destino de um pedido ou de uma proposta: aceitar, recusar ou cancelar um pedido, aceitar ou descartar a proposta do mês, ficar com um dia vazio e tirar alguém do revezamento. Ela espera a rodada que estiver no ar e faz a sua, com a transformação dentro de `aposMesclar` e o carimbo tirado do documento recém-lido. O 409 de um `sha` velho é o compare-and-swap: a tentativa seguinte aplica a decisão sobre o que o outro aparelho gravou, e a transformação revalida tudo ali (o pedido que o outro cancelou não se aceita). Só depois do PUT aceito a decisão é guardada e as telas são avisadas. A transformação devolve `{documento, motivo}`; com motivo, nada é gravado, e o motivo volta à tela.

**A trava.** `estado.editar` não muda `dias`: a transformação que devolve outros dias (comparados pelo conteúdo) lança `TypeError`, e nada é guardado. Uma edição sobe pela mesclagem, sem compare-and-swap, e um dia mudado por ela venceria, calado, o aceite ou o cancelamento que outro aparelho gravou ao mesmo tempo. Fora a entrada numa escala pelo convite, `dias` só muda numa rodada que termina num PUT aceito pelo `sha` (a decisão e a efetivação) ou numa decisão sem GitHub; os dias que chegam de outro aparelho chegam pela mesclagem, e lá também passaram pelo `sha`. Criar um pedido, marcar uma ausência, marcar um feriado, montar ou editar a proposta, cadastrar pessoas e mudar os ajustes são edições: funcionam sem rede e sobem na próxima rodada.

**Sem rede.** Uma decisão sem rede, ou com o conflito esgotado nas três tentativas, não muda nada neste aparelho, e o motivo é `sem-rede` ou `conflito`. `sem-rede` não garante que o GitHub não tenha a decisão: se o PUT foi aceito e só a resposta se perdeu, ela já vale lá, e a próxima sincronia a traz. Por isso a tela diz "Não deu para confirmar sem conexão. Tente de novo com rede.", e não que nada mudou; decidir de novo responde o motivo do domínio ("Este pedido já foi aceito."). Depois de uma decisão recusada, a tela pede uma sincronia: a cópia local não se atualiza sozinha.

**O limite de tempo.** Cada chamada ao GitHub tem 20 s (`TEMPO_LIMITE`, em `dados/github.js`) para chegar inteira, da ida ao fim do corpo da resposta. Estourado o limite, o pedido é abortado e a chamada falha como rede. Sem limite, uma conexão que não responde nem cai prenderia a rodada no ar e, com ela, toda decisão que espera atrás. Um PUT abortado pode ter chegado ao GitHub; a próxima leitura mostra.

**A fila das mudanças locais.** Toda mudança no documento, na conexão ou na sincronia passa por uma fila, uma por vez, na ordem de chegada: editar, decidir sem GitHub, guardar o resultado ou o erro de uma rodada, entrar numa escala, trocar o token e sair. Cada uma lê a cópia local, grava no armazém e só então troca a cópia: sem a fila, duas que se cruzassem partiriam da mesma cópia, e a que terminasse por último apagaria a outra. A rede fica fora da fila, e uma edição não espera a sincronia. A edição feita durante uma rodada entra por mesclagem no resultado dela e sobe numa rodada logo depois. Se a conexão mudou durante a rodada (outro convite, "Sair"), o resultado e o erro dela são de outra escala, e nada deles é guardado.

**Sem GitHub.** Não há com quem disputar: a decisão vale no aparelho, na fila, como uma edição. Também não há rodada, e a proposta que fica pronta por uma edição (quem monta sozinho o mês, a edição que deixa todos aceitos) precisa de uma decisão que não muda nada para valer: é o botão "Fazer a escala de janeiro valer".

O app sincroniza ao abrir, ao voltar para a frente, quando a rede volta, 1,5 s depois de uma edição (juntando toques seguidos) e a cada 5 minutos aberto. Sem rede, as edições ficam marcadas como pendentes e vão na próxima rodada.

**O tamanho.** Um ano de uso simulado, com três fotos, mede 170 kB no arquivo do repositório (medido em 2026-12-03; o método está no `CHANGELOG.md`, 0.2.0). A API de conteúdo do GitHub entrega pelo tipo de mídia padrão, o que o app usa, arquivos de até 1 MB (docs.github.com, consultado em 2026-12-03). As lápides não se podam, e o arquivo cresce com o uso. O formato 3 acrescenta um registro por feriado que os usuários mudam: 20 deles somam 2,4 kB no arquivo cifrado (medido em 2026-12-04, `CHANGELOG.md`, 0.3.0).

A mensagem de commit é sempre a mesma e não diz nada da escala: o que o git registra às claras é só quando o arquivo mudou.

## 6. O convite

Um link do PWA com tudo o que outro aparelho precisa no fragmento (a parte depois de `#`, que o navegador nunca envia ao servidor):

```text
https://<dono>.github.io/sobreavisado/#convite=<base64url de {v, dono, repo, caminho, token, chave, app, equipe?, pessoa?, pessoaNome?, somenteLeitura?, perms?, superAdmin?, ver?}>
```

O `token` é um token de acesso refinado do GitHub com permissão só de conteúdo, só naquele repositório. O código do convite aceita até 8.192 caracteres, podendo incluir até 10 equipes extras em `ver`, identidade pessoal travada (`pessoa`), conjunto de permissões (`perms`, limitado ao teto do aparelho que convida) ou perfil `superAdmin` global. **O convite é uma senha**: quem tem o link lê e edita a escala. Para revogar: gerar chave e token novos ("Trocar a chave") e mandar um convite novo; os aparelhos com o convite velho passam a dizer que a chave mudou.

O widget recebe o convite de todas as equipes conectadas no aparelho (`equipe` + `ver`, omitindo dados pessoais e permissões do PWA) por um toque no PWA ("Configurar o widget"), que abre o app Android por um link `intent://`.

O link de um pedido ou de uma proposta (`<app>#/pedido/<id>`, `<app>#/proposta/<mes>`), que vai nas mensagens do WhatsApp, não leva nada do convite: quem o abre já precisa estar na escala. Num aparelho fora dela, a tela pede para abrir o convite antes.

## 7. O aceite, os pedidos, as ausências e os feriados

As regras moram no domínio (`propostas.js`, `rascunho.js`, `pedidos.js`, `ausencias.js`, `feriados.js`, `edicao.js`), que confere tudo de novo a cada gravação; a tela só oferece a ação a quem pode e mostra o motivo de quem não pode. Toda ação é de quem usa o aparelho (Ajustes); sem isso, a tela pergunta ali mesmo.

### A proposta do mês

- **Montar.** "Propor a escala de janeiro", no construtor (§3), grava a proposta de um mês inteiro, sem tocar em `dias`. Os dias encerrados vêm da escala aceita, e a `base` é a escala aceita do mês naquele momento. Quem grava conta como tendo aceitado. Substituir uma proposta que ainda espera aceite pede confirmação.
- **O rascunho.** O construtor começa pela proposta pendente do mês, pela escala aceita dele ou pela sugestão, sem dia fixo. Tocar num dia escolhe quem fica com ele e o deixa fixo (o alfinete); "Sugerir de novo" refaz só os dias soltos, em volta dos fixos. O rascunho de cada mês vive só na memória da página, e só o Propor que grava e o Cancelar o descartam. Uma faixa avisa quando a proposta do mês anterior ainda espera aceite, porque a sugestão não a conta. O Propor confere o rascunho contra o documento de agora e recusa, sem gravar, o dia em que alguém ficou ausente ou saiu do revezamento depois que o mês foi montado, e o dia não encerrado cuja escala aceita mudou desde que o rascunho a viu (uma troca aceita em outro aparelho): gravar o rascunho com a base de agora desfaria a troca sem ninguém ver, o mesmo risco que fez da edição do mês inteiro uma operação à parte (abaixo). A frase da recusa manda tocar em Sugerir de novo, que refaz os dias soltos e renova o que o rascunho viu.
- **Quem aceita.** Os envolvidos: quem está no revezamento e tem algum dia no mês, na escala aceita ou na proposta pendente.
- **O aceite é por pessoa.** "Pedir aceite a Bruno" abre o WhatsApp com a mensagem e o link da proposta; Bruno aceita no app dele, e o aceite guarda os dias dele na versão aceita. Aceitar leva os dias que a tela mostrou: se a proposta mudou desde então, nada é gravado, e a tela diz "A proposta mudou desde que você abriu. Confira os seus dias de novo."
- **Até quando o aceite vale.** Enquanto valem as duas coisas:
  - os dias da pessoa na proposta são os que ela aceitou: editar um dia faz voltar a faltar só quem teve o dia mudado;
  - nenhum dia dela mudou na escala aceita depois do aceite: nenhum dia do mês que é dela, ou que está nos dias que ela aceitou, tem carimbo maior ou igual ao do aceite. Sem isso, o aceite dado antes de uma troca voltaria a valer para a versão que a desfaz, e a troca seria desfeita sem quem trocou ver. O empate também pede aceite (veja as escolhas conservadoras).

  Nada é apagado: o aceite velho continua gravado e só deixa de contar.
- **Editar é por dia; substituir o mês é do Propor e do Refazer.** Tocar num dia da proposta muda só aquele dia, sobre a versão pendente mais nova (`editarDiaDaProposta`), e funciona sem rede. Substituir o mês inteiro (`salvarProposta`) fica para o Propor do construtor e para o Refazer: o primeiro confere o rascunho no documento que vai gravar, e o segundo calcula o mês nele. São dois porque a tela que mandasse o mês inteiro para mudar um dia podia estar velha e, gravada com a base de agora, desfaria calada uma troca aceita depois.
- **Desatualizada.** Quando a escala aceita do mês muda depois da proposta (uma troca aceita, um dia vazio que alguém pegou), a base deixa de bater: a proposta não é efetivada, não se edita, e "Refazer a proposta" faz a fusão de três vias. O dia mudado só na escala leva a mudança; o mudado só na proposta fica; o mudado nas duas, para pessoas diferentes, fica com a escala e aparece como choque. Depois da fusão, o dia de quem não pode ficar com ele (ausente, ou fora do revezamento) vai para a sugestão do construtor (`sugerirEscala`, §3), com os outros dias não encerrados fixos: ele fica com quem está mais atrás no saldo. O dia que a saída do revezamento esvaziou na escala aceita conta como não mudado e também vai para a sugestão (ou fica com a pessoa a quem a proposta já o tinha dado).
- **Em conflito.** Um dia não encerrado com alguém ausente ou fora do revezamento. A folha do dia da proposta, a mesma do construtor, mostra essa pessoa desabilitada, com o motivo.
- **O painel.** A tela da proposta mostra o painel "Como fica o saldo" do construtor, só para ler, com os dias da proposta; a faixa só aparece quando a diferença passa de 3 dias e não manda soltar dias nem sugerir de novo, que ali não existem.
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
- A sugestão do construtor não dá dia a quem está ausente, e a ausência não conta contra ninguém no saldo (§3); a proposta com alguém ausente num dia não encerrado está em conflito e não é efetivada; e ninguém recebe por pedido um dia em que está ausente.

### Os feriados

- **São edição, e não decisão.** Qualquer pessoa da escala liga, desliga e marca feriados, sem aceite: o feriado muda a sugestão que o app faz, e não a escala aceita. O que se muda em Ajustes vale para todos.
- **Desligar o embutido** o deixa na lista, com o selo "Desligado", e a sugestão deixa de contá-lo. **Remover o marcado** o tira da lista.
- **A lista mostra um ano por vez**, o de agora ou o seguinte, e a folha de "Marcar feriado" só aceita dias desses dois anos: um feriado de outro ano ficaria fora da lista, sem como ser desligado ou removido.
- **No calendário** (Mês, o construtor e a proposta), o número do feriado ativo é sublinhado, e o nome vai no rótulo do dia e na folha dele.

### As escolhas conservadoras

Onde não dá para saber se alguém viu uma mudança, o app pede o aceite de novo:

- **Depois de efetivar**, uma proposta nova do mesmo mês pede aceite de novo a quem teve dia regravado pela efetivação: os dias efetivados levam um carimbo maior que o do aceite antigo. Quem não teve dia regravado e tem os mesmos dias na versão nova continua contando como aceito.
- **O empate de carimbo** entre um dia da escala aceita e o aceite também pede aceite. O empate só acontece entre aparelhos, e aí não dá para saber se o aceite viu a mudança.
- **O pedido desatualizado não volta**, mesmo que o dia volte ao dono: quem quer o mesmo pedido pede de novo.
- **A proposta desatualizada não se edita nem se efetiva**: o Refazer mostra os choques antes de gravar.

## 8. O widget

- Tamanho pequeno: a foto de quem está de sobreaviso, o nome, "até sex 08:00" e o próximo.
- Tamanho largo: o mesmo e a semana, com a foto de cada dia e o dia de hoje marcado.
- Múltiplas equipes (0.4.0+): no modo **Todas as equipes**, exibe foto/iniciais, nome da equipe e plantonista atual de cada equipe conectada; o botão **Trocar** no cabeçalho alterna entre todas e cada equipe individual (incluindo a semana no tamanho largo).
- Lê só a escala aceita (`dias`): uma proposta, um pedido, uma ausência ou um feriado não aparecem nele. O widget 0.1.1+ lê os formatos 2, 3 e 4 porque eles exigem só a leitura 1 (§3); o 0.1.0 recusa, mostra "Atualize o app do widget." e fica na escala de antes.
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

Contagens medidas em 2026-12-06, na versão **0.5.0**. `npm run portoes` roda 631 testes em 27 arquivos, todos passando, e o portão do Ângulo, sem achado.

| O quê | Como |
| --- | --- |
| Domínio: datas, dia de sobreaviso, edição, mesclagem, pedidos, propostas, ausências, mensagens, convite, número do WhatsApp | testes de unidade (`node --test`), escritos antes do código; os de mesclagem conferem as três propriedades com casos sorteados, feriados incluídos |
| O construtor justo | `tests/justica.test.mjs` (39 testes): 300 casos sorteados, com semente fixa, em que valem as invariantes (nenhum ausente nem fora do revezamento em dia aberto; fixos e dias encerrados intactos; o bloco com uma pessoa só quando dá; a mesma entrada dá a mesma sugestão, sem relógio nem sorteio; nenhum movimento da melhoria local baixa o custo); as garantias de justiça (a exata do ótimo local, a ausência neutra, a volta das férias, os 16 feriados de 2027 simulados mês a mês); e as histórias (as férias da Ana, o Carnaval, Corpus Christi, o 1/5 no sábado, o bloco sem ninguém disponível, todos ausentes, dez dias fixos, o fixo no sábado), com o Refazer da proposta em `tests/propostas.test.mjs`. Cada teste traz, no comentário, o controle negativo: a mutação do código que o faz falhar |
| Feriados | `tests/feriados.test.mjs` (22 testes): a Páscoa de 1583 a 2299 contra a conta de Gauss e as datas conhecidas, a lista de 2027 inteira, desligar, religar, acrescentar e remover, e que nada ali lê o relógio nem sorteia |
| O rascunho do construtor | `tests/rascunho.test.mjs` (30 testes): por onde o rascunho começa, escolher e soltar, Sugerir de novo, a recusa do Propor (a ausência, a saída do revezamento e a escala aceita que mudou) e as frases da tela |
| Cifra | ida e volta, chave errada, envelope adulterado e dado adicional trocado falham |
| Cliente do GitHub, rodada e decisões | um GitHub falso em memória, com `sha`, 409 e falhas provocadas: dois aparelhos que editam ao mesmo tempo convergem; um aceite gravado entre a leitura e o PUT efetiva a proposta; decidir sem rede não muda nada; dois aparelhos que aceitam juntos terminam iguais, com uma efetivação só; a trava recusa a edição que muda `dias`; o GitHub mudo estoura o limite de tempo; o arquivo gravado é do formato 3 e exige só a leitura 1 |
| A troca de formato | o formato 2 vira o 3 na normalização, sem conversão (`tests/escala.test.mjs`), e o formato mais novo para a sincronia sem gravar (`tests/sincronia.test.mjs`). Que a 0.3.0 só lendo não regrava o arquivo, e que a 0.2.0 para diante do formato 3 e sobe depois o que editou parada, foi conferido uma vez, em 2026-12-04, com o código das duas versões (`CHANGELOG.md`, 0.3.0): nenhum teste do repositório prende isso |
| Padrão Ângulo | `tools/check_angulo.mjs`, com teste por mutação |
| App inteiro | Playwright no Chromium, com o GitHub falso e dois aparelhos (e contextos adicionais de permissões/Super admin): 63 passos (`tests/e2e/fluxo.e2e.mjs`), da escala vazia ao construtor, proposta aceita, pedidos, ausências, feriados, múltiplas equipes, modo admin, permissões, responsividade e carrossel fluido sem saltos de semana/mês; além de 12 passos da prova isolada da passkey (`tests/e2e/prova.e2e.mjs`) |
| Widget | vetores do JavaScript conferidos no JVM (2.364 verificações, 0 falhas); APK `0.5.0` (`versionCode 94`) compilado e assinado com suporte a múltiplas equipes e revogação de convite; a tela no celular de verdade ainda depende de conferência manual |

## 11. Etapas

1. Domínio com testes; PWA local (pessoas, mês, semana, agora, WhatsApp). Feito.
2. Sincronia pelo GitHub e convite. Feito.
3. App Android do widget. Feito; o 0.1.1, que lê o formato 2, foi publicado em 2026-12-03.
4. Publicação: repositório do app com Pages e repositório de dados. Feito em 2026-12-03.
5. A escala por aceite (0.2.0): formato 2 no domínio, rodada com efetivação e decisões por compare-and-swap, telas de propostas, pedidos e ausências. Feito e publicado.
6. O construtor justo (0.3.0): formato 3 com a coleção `feriados`, os feriados por regra, o saldo e a sugestão da escala (`justica.js`), o construtor na tela e a proposta no mesmo calendário. Feito e publicado em 2026-12-04.
7. Múltiplas equipes, permissões, formato 4 e widget multi-equipe (0.4.0): gestão de múltiplas equipes (`equipes.js`), nova tela Agora, menu hambúrguer, permissões granulares e Super administrador global, modo administrador e hora de passagem (`formato 4`), prova isolada da passkey, widget Android 0.4.0 multi-equipe e licença MIT (`Ângelo Moisés Alves`). Feito e publicado em 2026-12-06.
