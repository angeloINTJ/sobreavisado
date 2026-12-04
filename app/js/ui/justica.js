/**
 * justica.js (ui) — o painel "Como fica o saldo" do construtor da escala
 * (telas/construtor.js): por pessoa do revezamento, os dias e os feriados dela
 * no mês do rascunho e os saldos antes e depois dele, e a faixa de quando a
 * diferença entre o maior e o menor saldo "depois" passa do limite.
 *
 * O domínio conta e escreve: balancoDoMes (dominio/justica.js) dá os saldos,
 * em inteiros de 1/unidade de dia, fraseDoSaldo (dominio/textos.js) os põe em
 * palavras, e alertaDoSaldo (dominio/rascunho.js) diz a faixa. O "antes" é a
 * janela de 12 meses até a véspera do mês, e o "depois" soma o mês do
 * rascunho: é a mesma conta que a sugestão minimiza, e o painel mostra o que
 * ela otimizou.
 *
 * O painel é montado uma vez por desenho da tela, e `atualizar` refaz a lista
 * e a faixa a cada escolha, sem esperar Sugerir de novo. A faixa mora numa
 * região viva própria, que existe desde o desenho (a região que entra junto
 * com o texto não é anunciada) e só muda quando a frase muda: a mesma frase
 * escrita de novo seria lida de novo. A lista não é viva: o mês inteiro lido a
 * cada toque seria ruído, e o aviso da escolha já diz o que mudou.
 */
import { balancoDoMes } from '../dominio/justica.js';
import { alertaDoSaldo } from '../dominio/rascunho.js';
import { fraseDoSaldo } from '../dominio/textos.js';
import { faixa, secao } from './componentes.js';
import { h, preencher } from './dom.js';
import { avatar } from './pessoa.js';

/** A nota do painel: o que o saldo compara. */
export const NOTA_DO_SALDO = 'O saldo compara os dias de cada um nos últimos 12 meses com a parte justa: cada dia se divide entre quem estava disponível nele. Férias e dias indisponíveis não contam contra ninguém.';

/** O id da região viva da faixa do saldo. */
export const ID_DA_FAIXA_DO_SALDO = 'construtor-saldo-alerta';

/**
 * "11 dias em janeiro, 1 feriado": os dias da pessoa no mês e, quando há,
 * os feriados entre eles.
 * @param {number} dias
 * @param {number} feriados
 * @param {string} doMes o nome do mês no meio da frase
 * @returns {string}
 */
export function diasNoMes(dias, feriados, doMes) {
  const nosDias = dias === 0 ? `Nenhum dia em ${doMes}` : `${dias === 1 ? '1 dia' : `${dias} dias`} em ${doMes}`;
  if (feriados === 0) return nosDias;
  return `${nosDias}, ${feriados === 1 ? '1 feriado' : `${feriados} feriados`}`;
}

/** A linha de uma pessoa: a foto, o nome, os dias do mês e os saldos. */
function linhaDoSaldo(documento, { pessoa, dias, feriados, antes, depois }, unidade, doMes) {
  const cadastro = Object.hasOwn(documento.pessoas, pessoa) ? documento.pessoas[pessoa] : null;
  return h('li', { class: 'linha-saldo', dataset: { pessoa } },
    avatar(cadastro, 32),
    h('div', { class: 'linha-saldo-texto' },
      h('span', { class: 'linha-saldo-nome' }, cadastro?.nome ?? ''),
      h('span', { class: 'apoio-texto linha-saldo-dias' }, diasNoMes(dias, feriados, doMes)),
      h('span', { class: 'apoio-texto linha-saldo-total' },
        `Saldo antes: ${fraseDoSaldo(antes.total, unidade)}. Depois: ${fraseDoSaldo(depois.total, unidade)}.`),
      h('span', { class: 'apoio-texto linha-saldo-feriados' }, `Feriados: ${fraseDoSaldo(depois.feriados, unidade)}.`)));
}

/**
 * O painel "Como fica o saldo" de um mês.
 * @param {object} ctx o contexto do app
 * @param {string} mes "AAAA-MM"
 * @param {string} doMes o nome do mês no meio da frase
 * @returns {{elemento: HTMLElement, atualizar: (rascunho: object) => void}} `atualizar` lê o documento de agora
 */
export function painelDoSaldo(ctx, mes, doMes) {
  const lista = h('ul', { class: 'lista-simples', 'aria-label': `Saldo de cada um com a escala de ${doMes}` });
  const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite', id: ID_DA_FAIXA_DO_SALDO });
  let fraseMostrada = null;
  const elemento = secao('Como fica o saldo',
    lista,
    // A faixa e a nota são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, regiao, h('p', { class: 'apoio-texto' }, NOTA_DO_SALDO)));

  const atualizar = (rascunho) => {
    const documento = ctx.estado.documento;
    const balanco = balancoDoMes(documento, mes, rascunho.dias);
    preencher(lista, balanco.pessoas.map((linha) => linhaDoSaldo(documento, linha, balanco.unidade, doMes)));
    const frase = alertaDoSaldo(documento, balanco, rascunho);
    if (frase === fraseMostrada) return;
    fraseMostrada = frase;
    // Sem `role`: a faixa entra numa região viva, e uma região dentro de outra seria lida duas vezes.
    preencher(regiao, frase && faixa(frase, 'alerta'));
  };
  return { elemento, atualizar };
}
