/**
 * pedido.js (ui) — o pedido de troca ou de passar dias fora da tela dele
 * (telas/pedido.js): o resumo de uma linha, a linha das listas, o acesso em
 * Mês, a seção "Esperando você" da tela Agora e os pedidos que esperam
 * resposta num dia, que a folha do dia mostra.
 *
 * A REGRA (dominio/pedidos.js)
 * ----------------------------
 * Só quem tem o dia pede, a outra pessoa aceita no app dela, e só então a
 * escala muda (estado.decidir). O domínio responde a situação de cada pedido
 * (pendente, aceito, recusado, cancelado, vencido, desatualizado) e se o
 * pendente pode ser aceito agora (o motivo); aqui só se decide como mostrar.
 *
 * O RESUMO
 * --------
 * Fala de quem lê: "Troca com Bruno: sex, 4 de dez por sáb, 5 de dez" é o
 * que quem lê entrega e o que recebe; "Ana passa sex, 4 de dez para você" é o
 * que chega a quem lê. Quem não é nenhum dos dois lê os dois nomes.
 */
import { nomeDe } from '../dominio/escala.js';
import { pedidosPara, situacaoDoPedido } from '../dominio/pedidos.js';
import { listarDias, primeiroNome } from '../dominio/textos.js';
import { secao, selo } from './componentes.js';
import { h, icone } from './dom.js';
import { pessoaDoAparelho } from './pessoa.js';

/** O rótulo e o tom de cada situação, para o selo e as listas (ANGULO.md §4.3). */
const SITUACOES = {
  pendente: ['Esperando resposta', 'alerta'],
  aceito: ['Aceito', 'positivo'],
  recusado: ['Recusado', 'neutro'],
  cancelado: ['Cancelado', 'neutro'],
  vencido: ['Vencido', 'perigo'],
  desatualizado: ['Desatualizado', 'perigo'],
};

/**
 * A rota da tela de um pedido.
 * @param {string} id
 * @returns {string}
 */
export function rotaDoPedido(id) {
  return `#/pedido/${encodeURIComponent(id)}`;
}

/**
 * A rota de Passar dias já com os dias escolhidos (o atalho do conflito com
 * uma ausência, "Passar este dia" na folha do dia).
 * @param {string[]} dias
 * @returns {string}
 */
export function rotaDePassar(dias) {
  return `#/passar?dias=${dias.join(',')}`;
}

/**
 * O selo da situação de um pedido.
 * @param {string} estado o de situacaoDoPedido
 * @returns {HTMLElement}
 */
export function seloDoPedido(estado) {
  const [rotulo, tom] = SITUACOES[estado] ?? [estado, 'neutro'];
  return selo(rotulo, tom);
}

/**
 * O pedido numa linha, do ponto de vista de quem lê.
 * @param {object} documento
 * @param {{de: string, para: string, entrega: string[], recebe: string[]}} pedido
 * @param {string|null} eu quem usa o aparelho
 * @returns {string}
 */
export function resumoDoPedido(documento, pedido, eu) {
  const nome = (id) => primeiroNome(nomeDe(documento, id));
  const { de, para, entrega, recebe } = pedido;
  const [entregues, recebidos] = [listarDias(entrega), listarDias(recebe)];
  if (recebe.length) {
    if (eu === de) return `Troca com ${nome(para)}: ${entregues} por ${recebidos}`;
    if (eu === para) return `Troca com ${nome(de)}: ${recebidos} por ${entregues}`;
    return `Troca de ${nome(de)} com ${nome(para)}: ${entregues} por ${recebidos}`;
  }
  if (eu === de) return `Passar ${entregues} para ${nome(para)}`;
  if (eu === para) return `${nome(de)} passa ${entregues} para você`;
  return `${nome(de)} passa ${entregues} para ${nome(para)}`;
}

/**
 * Uma linha de lista que abre o pedido: o resumo e a situação.
 * @param {object} documento
 * @param {{id: string, estado: string, pedido: object}} item um de pedidosPara ou pedidosDe
 * @param {string|null} eu
 * @returns {HTMLElement}
 */
export function linhaDoPedido(documento, { id, estado, pedido }, eu) {
  return h('li', {},
    h('a', { class: 'item', href: rotaDoPedido(id) },
      h('span', { class: 'item-texto' },
        h('span', { class: 'item-titulo' }, resumoDoPedido(documento, pedido, eu)),
        h('span', { class: 'item-apoio' }, (SITUACOES[estado] ?? [estado])[0])),
      icone('avancar')));
}

/**
 * Os pedidos para quem usa o aparelho que ele pode aceitar agora: os
 * pendentes sem motivo.
 * @param {object} ctx
 * @returns {Array<{id: string, estado: string, pedido: object, motivo: null}>} vazio sem ninguém usando o aparelho
 */
function esperandoResposta(ctx) {
  const { estado, agora } = ctx;
  const eu = pessoaDoAparelho(estado);
  if (!eu) return [];
  return pedidosPara(estado.documento, eu.id, agora).filter((item) => item.estado === 'pendente' && !item.motivo);
}

/**
 * A seção "Esperando você" da tela Agora: os pedidos que quem usa o aparelho
 * pode aceitar agora.
 * @param {object} ctx
 * @returns {HTMLElement|null} null quando não há nenhum
 */
export function esperandoVoce(ctx) {
  const itens = esperandoResposta(ctx);
  if (!itens.length) return null;
  const { documento, aparelho } = ctx.estado;
  return secao('Esperando você', h('ul', { class: 'lista' }, itens.map((item) => linhaDoPedido(documento, item, aparelho.eu))));
}

/**
 * O acesso à lista de pedidos, em Mês, com quantos esperam quem usa o aparelho.
 * @param {object} ctx
 * @returns {HTMLElement}
 */
export function acessoAosPedidos(ctx) {
  const quantos = esperandoResposta(ctx).length;
  let apoio = `${quantos} esperando você`;
  if (!pessoaDoAparelho(ctx.estado)) apoio = 'Trocas e dias passados entre colegas';
  else if (quantos === 0) apoio = 'Nenhum esperando você';
  return h('a', { class: 'item', href: '#/pedidos' },
    h('span', { class: 'item-marca' }, icone('trocar', 24),
      h('span', { class: 'item-texto' }, h('span', { class: 'item-titulo' }, 'Pedidos de troca'), h('span', { class: 'item-apoio' }, apoio))),
    icone('avancar'));
}

/**
 * Os pedidos que esperam resposta e têm o dia, em ordem de id: o dia está
 * ocupado por eles, e o domínio recusaria outro pedido com ele. O pendente que
 * ainda não pode ser aceito (situacaoDoPedido, com o motivo) também ocupa.
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @param {Date} agora
 * @param {string|null} [quemLe] o "eu" do aparelho
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as das outras equipes (ui/vinculo.js)
 * @returns {Array<{id: string, pedido: object}>}
 */
export function pedidosDoDia(documento, dia, agora, quemLe = null, escalas = []) {
  return Object.keys(documento.pedidos).sort()
    .map((id) => ({ id, ...situacaoDoPedido(documento, id, agora, quemLe ?? undefined, escalas) }))
    .filter(({ estado, pedido }) => estado === 'pendente' && (pedido.entrega.includes(dia) || pedido.recebe.includes(dia)))
    .map(({ id, pedido }) => ({ id, pedido }));
}
