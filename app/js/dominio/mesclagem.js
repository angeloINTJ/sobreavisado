/**
 * mesclagem.js — juntar duas cópias da escala numa só.
 *
 * Cada aparelho guarda a escala inteira e edita sem pedir licença a ninguém.
 * Quando duas cópias se encontram (na sincronia), o resultado é, registro a
 * registro (cada pessoa, cada dia, os ajustes, cada pedido, proposta,
 * aceite, ausência e feriado), o maior numa ordem total; uma chave
 * que só uma cópia tem fica como está. Em quase tudo a ordem é a do carimbo:
 * vale o de `t` maior, empate em `t` desempata pelo aparelho `por`, e um
 * empate nos dois (que só um defeito produziria) desempata pelo conteúdo,
 * para a resposta nunca depender de qual cópia veio primeiro.
 *
 * Com isso a mesclagem é comutativa, associativa e idempotente: os três
 * celulares podem sincronizar em qualquer ordem e terminam iguais. É o que
 * tests/mesclagem.test.mjs confere, com casos sorteados.
 *
 * PEDIDOS: O ESTADO ANTES DO CARIMBO
 * ----------------------------------
 * Um pedido nunca muda, fora o estado, e o estado só anda para a frente:
 * pendente vira recusado, cancelado ou aceito, e aceito é o fim. Nos pedidos,
 * então, o posto do estado vem antes do carimbo (venceNoPedido). O caso que
 * isso resolve: Bruno aceita uma troca, e a escala aceita muda no celular
 * dele; antes de ver o aceite, Ana cancela o mesmo pedido no dela, com
 * carimbo maior. Pelo carimbo valeria o cancelamento, e os dias trocados
 * ficariam sem o pedido que os explica. Pelo posto, vale o aceite. A ordem
 * continua total (o carimbo desempata dentro do posto), e com ela as três
 * propriedades.
 *
 * O que ela NÃO faz: juntar duas edições do MESMO dia. Se duas pessoas trocam
 * o mesmo dia ao mesmo tempo, vale a última. Para uma escala de três pessoas
 * isso é o esperado, e a tela mostra quem mudou o dia. Também não olha o
 * relógio nem cruza coleções (aplicar um pedido aceito aos dias é edição, que
 * carimba o que muda): uma regra assim deixaria de ser o máximo de cada
 * chave, e a ordem das sincronias voltaria a mudar o resultado.
 */

/**
 * O texto JSON de um valor com as chaves em ordem: dois objetos com o mesmo
 * conteúdo têm o mesmo texto, seja qual for a ordem em que foram montados.
 * @param {unknown} valor
 * @returns {string}
 */
export function canonico(valor) {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    const pares = Object.keys(valor).sort().map((chave) => `${JSON.stringify(chave)}:${canonico(valor[chave])}`);
    return `{${pares.join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}

/**
 * Diz se dois valores têm o mesmo conteúdo.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function mesmoConteudo(a, b) {
  return canonico(a) === canonico(b);
}

/**
 * Diz se o registro `x` vence o registro `y`.
 * @param {{t: number, por: string}} x
 * @param {{t: number, por: string}} y
 * @returns {boolean}
 */
export function vence(x, y) {
  if (x.t !== y.t) return x.t > y.t;
  if (x.por !== y.por) return x.por > y.por;
  return canonico(x) > canonico(y);
}

/**
 * O posto de cada estado de pedido: um pedido só anda para um posto maior.
 * Os estados válidos são os de escala.js (normalizarPedido): um estado novo
 * entra nos dois lugares.
 */
const POSTO_DO_PEDIDO = Object.freeze({ pendente: 0, recusado: 1, cancelado: 1, aceito: 2 });

/**
 * O valor de uma chave própria do mapa, ou undefined. Os mapas daqui são lidos
 * por chaves que vêm dos dados (id de pessoa, id de pedido, estado), e uma
 * chave que ninguém gravou, como "constructor", não pode achar o que todo
 * objeto herda: a função de `mapa.constructor` não é um registro, e o
 * structuredClone dela lança.
 */
function valorProprio(mapa, chave) {
  return Object.hasOwn(mapa, chave) ? mapa[chave] : undefined;
}

/**
 * Diz se o pedido `x` vence o pedido `y`: vence o estado de posto maior
 * (pendente < recusado = cancelado < aceito); no mesmo posto, vale `vence`.
 * Um estado sem posto (desconhecido) fica sem posto, seja qual for o nome.
 * @param {{estado: string, t: number, por: string}} x
 * @param {{estado: string, t: number, por: string}} y
 * @returns {boolean}
 */
export function venceNoPedido(x, y) {
  const [postoX, postoY] = [valorProprio(POSTO_DO_PEDIDO, x.estado), valorProprio(POSTO_DO_PEDIDO, y.estado)];
  if (postoX !== postoY) return postoX > postoY;
  return vence(x, y);
}

function postoDoConvite(registro) {
  if (registro.revogado && registro.oculto) return 3;
  if (registro.revogado) return 2;
  if (registro.usadoPor !== null) return 1;
  return 0;
}

/**
 * Diz se o convite `x` vence o convite `y`: disponível (0) < usado (1) < revogado (2) < revogado e oculto (3);
 * no mesmo posto, vale `vence`.
 * @param {{revogado: boolean, oculto?: boolean, usadoPor: string|null, t: number, por: string}} x
 * @param {{revogado: boolean, oculto?: boolean, usadoPor: string|null, t: number, por: string}} y
 * @returns {boolean}
 */
export function venceNoConvite(x, y) {
  const postoX = postoDoConvite(x);
  const postoY = postoDoConvite(y);
  if (postoX !== postoY) return postoX > postoY;
  return vence(x, y);
}

/** O vencedor entre dois registros pela ordem `ganha`, qualquer um deles podendo faltar (null). */
function vencedor(x, y, ganha = vence) {
  if (!x) return y ? structuredClone(y) : null;
  if (!y) return structuredClone(x);
  return structuredClone(ganha(y, x) ? y : x);
}

/** Mescla dois mapas de registros (pessoas, dias, pedidos...), chave a chave, pela ordem `ganha`. */
function mesclarMapa(a, b, ganha = vence) {
  const resultado = {};
  for (const chave of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    resultado[chave] = vencedor(valorProprio(a, chave), valorProprio(b, chave), ganha);
  }
  return resultado;
}

/**
 * Junta duas cópias da escala. Não altera nenhuma delas.
 * @param {object} a documento normalizado
 * @param {object} b documento normalizado
 * @returns {object} documento novo
 */
export function mesclar(a, b) {
  return {
    formato: Math.max(a.formato, b.formato),
    leitura: Math.max(a.leitura, b.leitura),
    pessoas: mesclarMapa(a.pessoas, b.pessoas),
    dias: mesclarMapa(a.dias, b.dias),
    ajustes: vencedor(a.ajustes, b.ajustes),
    pedidos: mesclarMapa(a.pedidos, b.pedidos, venceNoPedido),
    propostas: mesclarMapa(a.propostas, b.propostas),
    aceites: mesclarMapa(a.aceites, b.aceites),
    ausencias: mesclarMapa(a.ausencias, b.ausencias),
    // Desligar e religar um feriado são edições do mesmo registro, sem um
    // estado que só anda para a frente: vale o carimbo.
    feriados: mesclarMapa(a.feriados, b.feriados),
    propostaHora: vencedor(a.propostaHora, b.propostaHora),
    aceitesHora: mesclarMapa(a.aceitesHora, b.aceitesHora),
    convites: mesclarMapa(a.convites, b.convites, venceNoConvite),
    exportacao: vencedor(a.exportacao, b.exportacao),
    // O acesso de um convite e a marca de vínculo são edições do mesmo registro, sem um estado que só anda para a
    // frente: vale o carimbo, como no feriado. O acesso mora fora de `convites` por isso (escala.js, formato 8).
    acessos: mesclarMapa(a.acessos, b.acessos),
    vinculos: mesclarMapa(a.vinculos, b.vinculos),
    // A descrição de um convite também vale pelo carimbo, e mora fora de `convites` pelo mesmo motivo (escala.js, formato 9).
    descricoes: mesclarMapa(a.descricoes, b.descricoes),
    // Quem usa o aparelho de um convite também vale pelo carimbo, fora de `convites` e de `acessos` (escala.js, formato 10).
    identidades: mesclarMapa(a.identidades, b.identidades),
  };
}
