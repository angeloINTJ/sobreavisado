/**
 * pedidos.js — pedidos de troca e de passar dias entre colegas: criar, aceitar,
 * recusar e cancelar, e perguntar a situação de um pedido e as listas de quem
 * pede e de quem recebe.
 *
 * O QUE É UM PEDIDO
 * -----------------
 * Um registro `{de, para, entrega, recebe, estado, t, por}` em
 * `documento.pedidos` (o formato está em escala.js). `de` entrega a `para` os
 * dias de `entrega` e recebe dele os de `recebe`: numa troca, um e um; ao
 * passar dias, `recebe` fica vazio. Fora o estado, o pedido não muda: para
 * mudar, cancela e pede de novo. Quem pede tem de ser o dono dos dias que
 * entrega, só quem recebe aceita ou recusa e só quem pediu cancela. A tela só
 * oferece a ação no "eu" do aparelho, e as funções daqui conferem de novo.
 *
 * O ACEITE REVALIDA
 * -----------------
 * O pedido foi feito sobre a escala de antes. Aceitar confere tudo de novo no
 * documento que recebe e só então grava em `dias`: o dono de cada dia, que
 * nenhum dia terminou (diaEncerrado, com a hora de passagem dos ajustes), que
 * as duas pessoas estão no revezamento e que ninguém recebe um dia em que está
 * ausente. Se algo falhar, nada é gravado e o motivo diz o quê. Criar confere
 * as mesmas regras sobre o pedido que vai nascer, e mais uma: o dia não pode
 * estar em outro pedido que espera resposta.
 *
 * Quem entrega pode estar ausente no dia que entrega: passar o dia das férias é
 * o jeito de resolver o conflito que conflitosComAceita (ausencias.js) acusa.
 *
 * VENCIDO E DESATUALIZADO
 * -----------------------
 * São calculados na leitura (situacaoDoPedido), nunca gravados. Um pedido com
 * um dia encerrado está vencido. Um pedido pendente está desatualizado quando
 * o dono de algum dia não é mais o que ele espera (alguém ficou com o dia, a
 * pessoa saiu do revezamento) ou quando algum dia dele foi gravado depois dele
 * (o carimbo do dia é maior que o do pedido). A segunda regra fecha a
 * "ressurreição": o dia vai para outra pessoa e volta ao dono, e sem ela o
 * pedido voltaria a esperar resposta e o link velho valeria de novo. Por ela,
 * desatualizado é para sempre. Só o pedido que espera resposta vence ou
 * desatualiza: o decidido (aceito, recusado ou cancelado) fica como foi, porque
 * foi o que valeu. Recusar e cancelar só mudam o estado e não olham os dias, e
 * por isso o pedido vencido ou desatualizado ainda se encerra por quem o
 * recebeu ou o fez; só aceitar revalida.
 *
 * PENDENTE COM MOTIVO
 * -------------------
 * O pedido pendente que o aceite recusaria agora (quem recebe saiu do
 * revezamento ou está ausente num dia de entrega, quem pediu está ausente num
 * dia de recebe, ou quem recebe um dia tem plantão que cruza em outra equipe)
 * continua pendente, porque pode voltar a valer (a ausência é cancelada, ou a
 * outra equipe muda o plantão dela), mas a situação traz o motivo, o mesmo do
 * aceite: a tela esconde "Aceitar" e mostra a frase. Ele continua ocupando os
 * dias dele na criação de outro pedido; quem quer pedir o mesmo dia a outra
 * pessoa cancela este antes.
 *
 * AS OUTRAS EQUIPES
 * -----------------
 * Ninguém fica de sobreaviso em duas equipes ao mesmo tempo (vinculos.js). Quem
 * recebe um dia do pedido tem de estar livre nele nas outras equipes deste
 * aparelho: `para` recebe os dias de entrega, e `de`, os de recebe. Quem só
 * entrega não ganha nada e não é conferido. Criar, a situação e o aceite
 * recebem `escalas`, as escalas das outras equipes (vinculos.js, motivoDeFora);
 * sem elas, e sem marca de vínculo no documento, nada muda. Criar confere por
 * último, depois de todas as regras de antes; a situação, depois do
 * revezamento e da ausência; e o aceite, que passa pela situação, recusa pelo
 * mesmo motivo que a tela mostra.
 *
 * A FRASE NA PESSOA CERTA
 * -----------------------
 * Quando quem age ou lê é o ausente, a frase fala com ele e diz o que fazer
 * ("Você marcou férias em sex, 4 de dez. Cancele a ausência ou recuse o
 * pedido."); quando é a outra pessoa, fica na 3ª pessoa ("Bruno marcou férias
 * em sex, 4 de dez."). Por isso a situação recebe quem lê, e as listas passam
 * a pessoa delas. Na criação, quem lê é quem pede (`de`, o "eu" do aparelho),
 * e o fato sobre a outra pessoa ou sobre um dia leva o que fazer: "Escolha
 * outra pessoa ou outro dia." (ANGULO.md §7: o erro diz como resolver).
 *
 * O QUE SE CARIMBA
 * ----------------
 * Como em edicao.js, só o que mudou, porque um registro carimbado sem ter
 * mudado venceria, na mesclagem, a edição de verdade de outro aparelho: criar
 * carimba o pedido; aceitar, o pedido e os dias dele; recusar e cancelar, só o
 * pedido.
 *
 * RECUSA, MOTIVO E ID DE FORA
 * ---------------------------
 * Criar e as três decisões devolvem `{documento, motivo}`. Com `motivo` null,
 * `documento` é o novo. Com uma frase da tela (ANGULO.md §7: diz o que
 * aconteceu, sem pedir desculpas), nada foi gravado e `documento` é o mesmo que
 * entrou, para quem chama poder comparar referências. O id de um pedido vem da
 * barra de endereço (#/pedido/<id>): pedidoGravado lê o mapa só por chave
 * própria, e "constructor" ou "__proto__" não acham um pedido que ninguém
 * gravou.
 *
 * Domínio puro: o "agora" chega por parâmetro e o carimbo chega pronto
 * (edicao.js, proximoCarimbo).
 */
import { motivoDaAusencia } from './ausencias.js';
import { LIMITE_DO_PEDIDO, ajustesDe, ehId, listaDeDias, nomeDe, pessoasAtivas } from './escala.js';
import { diaEncerrado, pessoaDoDia } from './plantao.js';
import { diaCurto, maiuscula } from './textos.js';
import { motivoDeFora } from './vinculos.js';

/** O que a tela diz de um pedido que não está neste aparelho: o link chegou antes do pedido, ou o id é inventado. */
const SEM_PEDIDO = 'Este pedido ainda não chegou a este aparelho. Sincronize e tente de novo.';

/**
 * O que fazer, dito a quem está ausente num dia do pedido, conforme o que essa
 * pessoa faz com ele: quem cria, quem recebe (ao aceitar ou ao ler) e quem
 * pediu (ao ler o próprio pedido).
 */
const CONSERTO = {
  criar: 'Cancele a ausência ou escolha outro dia.',
  para: 'Cancele a ausência ou recuse o pedido.',
  de: 'Cancele a ausência ou o pedido.',
};

/** O que fazer, dito a quem cria o pedido, quando o impedimento é da outra pessoa ou de um dia. */
const OUTRA_ESCOLHA = 'Escolha outra pessoa ou outro dia.';

/** Ordem de texto simples, igual em todo aparelho (localeCompare muda com o idioma). */
function comparar(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * O pedido gravado sob um id, ou undefined. O id pode vir da barra de endereço
 * (#/pedido/<id>), e "constructor" ou "__proto__" não podem achar um pedido que
 * não foi gravado.
 * @param {object} documento
 * @param {string} id
 * @returns {object|undefined}
 */
export function pedidoGravado(documento, id) {
  return Object.hasOwn(documento.pedidos, id) ? documento.pedidos[id] : undefined;
}

/** Uma recusa: nada é gravado, o documento volta o mesmo e o motivo diz o que aconteceu. */
function semMudar(documento, motivo) {
  return { documento, motivo };
}

/** Diz se o id é de alguém que está no revezamento. */
function estaNoRevezamento(documento, id) {
  return pessoasAtivas(documento).some((pessoa) => pessoa.id === id);
}

/**
 * Os dias de um pedido, em ordem, cada um com quem tem de ser o dono dele para
 * o pedido valer: `de` nos de entrega e `para` nos de recebe.
 */
function diasDoPedido({ de, para, entrega, recebe }) {
  return [...entrega.map((dia) => ({ dia, dono: de })), ...recebe.map((dia) => ({ dia, dono: para }))]
    .sort((a, b) => comparar(a.dia, b.dia));
}

/**
 * Quem recebe cada dia do pedido, para conferir o plantão em outras equipes
 * (vinculos.js, motivoDeFora): `para` recebe os dias de entrega, e `de`, os de
 * recebe. Quem só entrega um dia não ganha nada e não entra. Quem chama já
 * conferiu o dono de cada dia, e por isso nenhum dia está nos dois lados.
 */
function atribuicoesDoPedido({ de, para, entrega, recebe }) {
  return Object.fromEntries([...entrega.map((dia) => [dia, para]), ...recebe.map((dia) => [dia, de])]);
}

/** O primeiro dia do pedido que já acabou, ou undefined. */
function primeiroEncerrado(documento, pedido, agora) {
  const { horaPassagem } = ajustesDe(documento);
  return diasDoPedido(pedido).find(({ dia }) => diaEncerrado(dia, agora, horaPassagem))?.dia;
}

/** O primeiro dia do pedido cujo dono não é o que o pedido espera, ou undefined. */
function primeiroForaDoDono(documento, pedido) {
  return diasDoPedido(pedido).find(({ dia, dono }) => pessoaDoDia(documento, dia) !== dono)?.dia;
}

/**
 * O primeiro dia do pedido gravado na escala depois dele, ou undefined. O
 * carimbo é o relógio lógico (edicao.proximoCarimbo): quem grava o dia depois
 * de ver o pedido carimba acima dele, e o igual é do mesmo instante.
 */
function primeiroMexidoDepois(documento, pedido) {
  return diasDoPedido(pedido).find(({ dia }) => (documento.dias[dia]?.t ?? 0) > pedido.t)?.dia;
}

/** A frase que diz de quem o dia é agora. */
function fraseDoDono(documento, dia) {
  const dono = pessoaDoDia(documento, dia);
  return `${maiuscula(diaCurto(dia))} agora ${dono === null ? 'está sem ninguém' : `é de ${nomeDe(documento, dono)}`}.`;
}

/** A frase de quem do pedido não está no revezamento, ou null se as duas estão. */
function motivoDePessoas(documento, { de, para }) {
  for (const id of [de, para]) {
    if (!estaNoRevezamento(documento, id)) return `${nomeDe(documento, id)} não está no revezamento.`;
  }
  return null;
}

/**
 * A frase de quem receberia um dia em que está ausente, ou null. Ninguém
 * recebe um dia em que está ausente: `para` recebe os de entrega, e `de`, os de
 * recebe. Quem entrega pode estar ausente no dia que entrega.
 *
 * Se o ausente é `quem` (quem age ou lê), a frase fala com ele e termina no
 * que fazer (`conserto`, de CONSERTO); a ausência do outro fica na 3ª pessoa,
 * com `consertoDoOutro` no fim quando vem (o da criação; na leitura e no
 * aceite, a tela diz o resto).
 */
function motivoDeAusencias(documento, { de, para, entrega, recebe }, quem, conserto, consertoDoOutro) {
  for (const [ausente, dias] of [[para, entrega], [de, recebe]]) {
    for (const dia of dias) {
      const motivo = motivoDaAusencia(documento, ausente, dia, quem);
      if (!motivo) continue;
      if (ausente === quem) return `${motivo} ${conserto}`;
      return consertoDoOutro ? `${motivo} ${consertoDoOutro}` : motivo;
    }
  }
  return null;
}

/**
 * A primeira regra de forma do formato 2 que o pedido quebra, como frase da
 * tela, ou null: um dia que vai, até LIMITE_DO_PEDIDO dias no total (os dois
 * lados somam) e duas pessoas diferentes. Quem chama já conferiu que as listas
 * são de dias que existem.
 */
function motivoDeForma({ de, para, entrega, recebe }) {
  if (entrega.length === 0) return 'Escolha pelo menos um dia seu para passar.';
  if (entrega.length + recebe.length > LIMITE_DO_PEDIDO) return `Um pedido leva até ${LIMITE_DO_PEDIDO} dias. Divida em mais de um pedido.`;
  if (de === para) return 'Escolha outra pessoa para receber o pedido.';
  return null;
}

/**
 * O primeiro dia (em ordem) do pedido novo que já está num pedido que espera
 * resposta, ou undefined. Conta só o pedido pendente: o decidido, o vencido e o
 * desatualizado não ocupam o dia, porque nunca mais vão ser aceitos e não
 * podem travar quem precisa pedir o mesmo dia. O pendente com motivo ocupa:
 * ele volta a valer quando o motivo some (a ausência é cancelada).
 */
function primeiroDiaOcupado(documento, novo, agora) {
  const dias = new Set(diasDoPedido(novo).map(({ dia }) => dia));
  const ocupados = [];
  for (const id of Object.keys(documento.pedidos)) {
    const { estado, pedido } = situacaoDoPedido(documento, id, agora);
    if (estado === 'pendente') ocupados.push(...diasDoPedido(pedido).map(({ dia }) => dia).filter((dia) => dias.has(dia)));
  }
  return ocupados.sort()[0];
}

/**
 * Cria um pedido pendente, se ele vale agora. Só o pedido é carimbado, e a
 * escala não muda: quem muda os dias é o aceite.
 *
 * As listas de dias entram em qualquer ordem e saem em ordem e sem repetição,
 * como a normalização as deixaria. `recebe` pode faltar (passar dias).
 *
 * A última conferência é o plantão de quem recebe cada dia em outras equipes
 * (`escalas`): a frase fala com `de`, o "eu" do aparelho, quando é dele.
 * @param {object} documento
 * @param {string} id o id novo do pedido (a tela o gera)
 * @param {{de: string, para: string, entrega: string[], recebe?: string[]}} dados
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as escalas das outras equipes deste aparelho
 * @returns {{documento: object, motivo: string|null}}
 */
export function criarPedido(documento, id, dados, agora, carimbo, escalas = []) {
  const { de, para } = dados;
  const entrega = listaDeDias(dados.entrega);
  const recebe = listaDeDias(dados.recebe ?? []);
  if (!ehId(id) || pedidoGravado(documento, id) || typeof de !== 'string' || typeof para !== 'string') {
    return semMudar(documento, 'Este pedido não pôde ser criado. Tente de novo.');
  }
  if (!entrega || !recebe) return semMudar(documento, 'Escolha dias que existam no calendário.');
  const novo = { de, para, entrega, recebe };
  const forma = motivoDeForma(novo);
  if (forma) return semMudar(documento, forma);
  // Quem cria é `de`, o "eu" do aparelho: fora do revezamento, ele não pode pedir em nome de ninguém.
  if (!estaNoRevezamento(documento, de)) return semMudar(documento, 'Você não está no revezamento. Escolha quem usa este aparelho.');
  if (!estaNoRevezamento(documento, para)) return semMudar(documento, `${nomeDe(documento, para)} não está no revezamento. ${OUTRA_ESCOLHA}`);
  const encerrado = primeiroEncerrado(documento, novo, agora);
  if (encerrado) return semMudar(documento, `${maiuscula(diaCurto(encerrado))} já passou.`);
  const trocado = primeiroForaDoDono(documento, novo);
  if (trocado) return semMudar(documento, `${fraseDoDono(documento, trocado)} ${OUTRA_ESCOLHA}`);
  // A ausência de quem cria num dia de recebe fala com ele; a da outra pessoa, na 3ª pessoa, diz o que escolher.
  const ausencia = motivoDeAusencias(documento, novo, de, CONSERTO.criar, OUTRA_ESCOLHA);
  if (ausencia) return semMudar(documento, ausencia);
  const ocupado = primeiroDiaOcupado(documento, novo, agora);
  if (ocupado) return semMudar(documento, `${maiuscula(diaCurto(ocupado))} já tem um pedido esperando resposta.`);
  // Por último: quem recebe um dia não pode estar de plantão, em outra equipe, num horário que cruza com ele.
  const fora = motivoDeFora(documento, atribuicoesDoPedido(novo), escalas, de);
  if (fora) return semMudar(documento, fora);

  const registro = { ...novo, estado: 'pendente', t: carimbo.t, por: carimbo.por };
  return { documento: { ...documento, pedidos: { ...documento.pedidos, [id]: registro } }, motivo: null };
}

/**
 * A situação de um pedido neste instante: o estado gravado, ou vencido e
 * desatualizado, que só se calculam na leitura (e só para o pedido pendente).
 * Vencido vem antes de desatualizado, e o dono mudado antes do dia gravado
 * depois do pedido, porque diz mais.
 *
 * O pendente que o aceite recusaria agora vem com o motivo do aceite (pessoa
 * fora do revezamento, ausência, plantão que cruza em outra equipe, nesta
 * ordem), e o estado continua pendente. A frase da ausência e a do plantão
 * falam com `quemLe` quando são dele.
 * @param {object} documento
 * @param {string} id
 * @param {Date} agora
 * @param {string} [quemLe] o "eu" do aparelho
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as escalas das outras equipes deste aparelho
 * @returns {{estado: 'inexistente'|'pendente'|'aceito'|'recusado'|'cancelado'|'vencido'|'desatualizado', pedido: object|null, motivo: string|null}}
 *   `pedido`: o registro gravado (null se não existe); `motivo`: a frase da tela, nos estados vencido e desatualizado e
 *   no pendente que não pode ser aceito
 */
export function situacaoDoPedido(documento, id, agora, quemLe, escalas = []) {
  const pedido = pedidoGravado(documento, id);
  if (!pedido) return { estado: 'inexistente', pedido: null, motivo: null };
  if (pedido.estado !== 'pendente') return { estado: pedido.estado, pedido, motivo: null };
  const encerrado = primeiroEncerrado(documento, pedido, agora);
  if (encerrado) return { estado: 'vencido', pedido, motivo: `Este pedido venceu: ${diaCurto(encerrado)} já passou.` };
  const trocado = primeiroForaDoDono(documento, pedido);
  if (trocado) return { estado: 'desatualizado', pedido, motivo: fraseDoDono(documento, trocado) };
  const mexido = primeiroMexidoDepois(documento, pedido);
  if (mexido) return { estado: 'desatualizado', pedido, motivo: `${maiuscula(diaCurto(mexido))} mudou depois deste pedido.` };
  const conserto = quemLe === pedido.para ? CONSERTO.para : CONSERTO.de;
  const impedimento = motivoDePessoas(documento, pedido)
    ?? motivoDeAusencias(documento, pedido, quemLe, conserto)
    ?? motivoDeFora(documento, atribuicoesDoPedido(pedido), escalas, quemLe);
  return { estado: 'pendente', pedido, motivo: impedimento };
}

/**
 * O que aceitar, recusar e cancelar pedem antes de tudo: o pedido existe, quem
 * age é quem pode e o pedido ainda espera resposta (o estado gravado: vencido e
 * desatualizado são só do aceite).
 * @param {'aceitar'|'recusar'|'cancelar'} acao
 * @returns {{pedido: object}|{motivo: string}}
 */
function podeDecidir(documento, id, pessoa, acao) {
  const pedido = pedidoGravado(documento, id);
  if (!pedido) return { motivo: SEM_PEDIDO };
  if (acao === 'cancelar') {
    if (pessoa !== pedido.de) return { motivo: `Só ${nomeDe(documento, pedido.de)} pode cancelar este pedido.` };
  } else if (pessoa !== pedido.para) {
    const aparelho = typeof pessoa === 'string' && Object.hasOwn(documento.pessoas, pessoa)
      ? `Neste aparelho está ${nomeDe(documento, pessoa)}.`
      : 'Escolha quem usa este aparelho.';
    return { motivo: `Este pedido é para ${nomeDe(documento, pedido.para)}. ${aparelho}` };
  }
  if (pedido.estado !== 'pendente') {
    // Cancelar o que já foi aceito é o caso em que a pessoa precisa saber que os dias já trocaram.
    if (acao === 'cancelar' && pedido.estado === 'aceito') {
      return { motivo: `${nomeDe(documento, pedido.para)} já tinha aceitado: a troca está feita.` };
    }
    return { motivo: `Este pedido já foi ${pedido.estado}.` };
  }
  return { pedido };
}

/**
 * Aceita um pedido: revalida tudo no documento recebido e, se vale, põe os dias
 * de entrega com `para` e os de recebe com `de`. Só o pedido e esses dias são
 * carimbados. A revalidação é a de situacaoDoPedido, lida por quem aceita: o
 * pedido tem de estar pendente e sem motivo.
 * @param {object} documento
 * @param {string} id
 * @param {string} pessoa quem aceita: tem de ser `para`
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as escalas das outras equipes deste aparelho
 * @returns {{documento: object, motivo: string|null}}
 */
export function aceitarPedido(documento, id, pessoa, agora, carimbo, escalas = []) {
  const { pedido, motivo } = podeDecidir(documento, id, pessoa, 'aceitar');
  if (motivo) return semMudar(documento, motivo);
  // Um pedido gravado já passou pela normalização, que não deixa passar o que quebra a forma: isto é a segunda trava.
  if (motivoDeForma(pedido)) return semMudar(documento, 'Este pedido não está completo. Peça a quem o fez que crie outro.');
  const situacao = situacaoDoPedido(documento, id, agora, pessoa, escalas);
  if (situacao.estado !== 'pendente' || situacao.motivo) return semMudar(documento, situacao.motivo);

  const dias = { ...documento.dias };
  for (const dia of pedido.entrega) dias[dia] = { p: pedido.para, t: carimbo.t, por: carimbo.por };
  for (const dia of pedido.recebe) dias[dia] = { p: pedido.de, t: carimbo.t, por: carimbo.por };
  const aceito = { ...pedido, estado: 'aceito', t: carimbo.t, por: carimbo.por };
  return { documento: { ...documento, dias, pedidos: { ...documento.pedidos, [id]: aceito } }, motivo: null };
}

/** Muda só o estado de um pedido pendente, se quem age pode. Só o pedido é carimbado. */
function mudarEstado(documento, id, pessoa, acao, estado, carimbo) {
  const { pedido, motivo } = podeDecidir(documento, id, pessoa, acao);
  if (motivo) return semMudar(documento, motivo);
  const registro = { ...pedido, estado, t: carimbo.t, por: carimbo.por };
  return { documento: { ...documento, pedidos: { ...documento.pedidos, [id]: registro } }, motivo: null };
}

/**
 * Recusa um pedido pendente. Só `para` recusa. Não olha os dias: um pedido
 * vencido ou desatualizado ainda se recusa. `agora` fica na assinatura para as
 * três decisões serem chamadas do mesmo jeito.
 * @param {object} documento
 * @param {string} id
 * @param {string} pessoa quem recusa: tem de ser `para`
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function recusarPedido(documento, id, pessoa, agora, carimbo) {
  return mudarEstado(documento, id, pessoa, 'recusar', 'recusado', carimbo);
}

/**
 * Cancela um pedido pendente. Só `de` cancela. Não olha os dias, como
 * recusarPedido. Um pedido já aceito não se cancela: os dias já trocaram.
 * @param {object} documento
 * @param {string} id
 * @param {string} pessoa quem cancela: tem de ser `de`
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function cancelarPedido(documento, id, pessoa, agora, carimbo) {
  return mudarEstado(documento, id, pessoa, 'cancelar', 'cancelado', carimbo);
}

/** Os pedidos em que a pessoa ocupa o lado `lado` ('de' ou 'para'), cada um com a sua situação, lida por ela, e o id. */
function pedidosDaPessoa(documento, lado, pessoa, agora, escalas) {
  const primeiroDia = (pedido) => diasDoPedido(pedido)[0].dia;
  return Object.keys(documento.pedidos)
    .filter((id) => documento.pedidos[id][lado] === pessoa)
    .map((id) => ({ id, ...situacaoDoPedido(documento, id, agora, pessoa, escalas) }))
    .sort((a, b) => {
      const [esperaA, esperaB] = [a.estado === 'pendente', b.estado === 'pendente'];
      if (esperaA !== esperaB) return esperaA ? -1 : 1;
      // Os que esperam resposta, o de dia mais próximo primeiro; os demais, o mais recente primeiro.
      const ordem = esperaA ? comparar(primeiroDia(a.pedido), primeiroDia(b.pedido)) : b.pedido.t - a.pedido.t;
      return ordem || comparar(a.id, b.id);
    });
}

/**
 * Os pedidos que a pessoa recebeu, com a situação de cada um: os pendentes
 * primeiro, o de dia mais próximo antes; depois os demais, o mais recente antes.
 * O pendente que ela não pode aceitar agora vem com o motivo, dito a ela,
 * inclusive o de outra equipe (`escalas`, como em situacaoDoPedido).
 * @param {object} documento
 * @param {string} pessoa
 * @param {Date} agora
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {Array<{id: string, estado: string, pedido: object, motivo: string|null}>}
 */
export function pedidosPara(documento, pessoa, agora, escalas = []) {
  return pedidosDaPessoa(documento, 'para', pessoa, agora, escalas);
}

/**
 * Os pedidos que a pessoa fez, na mesma ordem e com o mesmo formato de pedidosPara.
 * @param {object} documento
 * @param {string} pessoa
 * @param {Date} agora
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {Array<{id: string, estado: string, pedido: object, motivo: string|null}>}
 */
export function pedidosDe(documento, pessoa, agora, escalas = []) {
  return pedidosDaPessoa(documento, 'de', pessoa, agora, escalas);
}

/**
 * Os dias da pessoa na escala aceita (`dias`) que ainda não acabaram, dentro do
 * intervalo (os dois extremos entram): os que ela pode passar a outra pessoa.
 * Não olha ausência nem pedido pendente: quem cria o pedido é que confere.
 * @param {object} documento
 * @param {string} pessoa
 * @param {string} inicio primeiro dia, inclusive
 * @param {string} fim último dia, inclusive
 * @param {Date} agora
 * @returns {string[]} as chaves dos dias, em ordem
 */
export function diasDaPessoa(documento, pessoa, inicio, fim, agora) {
  const { horaPassagem } = ajustesDe(documento);
  return Object.entries(documento.dias)
    .filter(([dia, registro]) => registro.p === pessoa && inicio <= dia && dia <= fim && !diaEncerrado(dia, agora, horaPassagem))
    .map(([dia]) => dia)
    .sort();
}
