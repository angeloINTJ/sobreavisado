/**
 * justica.js (ui) — o painel "Como fica o saldo" do construtor da escala
 * (telas/construtor.js) e da proposta do mês (telas/proposta.js): por pessoa
 * do revezamento, os dias e os feriados dela no mês e os saldos antes e
 * depois dele, e a faixa de quando a diferença entre o maior e o menor saldo
 * "depois" passa do limite.
 *
 * O domínio conta e escreve: balancoDoMes (dominio/justica.js) dá os saldos,
 * em inteiros de 1/unidade de dia, fraseDoSaldo (dominio/textos.js) os põe em
 * palavras, e alertaDoSaldo e alertaDoSaldoDaProposta (dominio/rascunho.js)
 * dizem a faixa. O "antes" é a janela de 12 meses até a véspera do mês, e o
 * "depois" soma o mês do rascunho ou da proposta: é a mesma conta que a
 * sugestão minimiza, e o painel mostra o que ela otimizou.
 *
 * NO CONSTRUTOR (painelDoSaldo)
 * -----------------------------
 * O painel é montado uma vez por desenho da tela, e `atualizar` refaz a lista
 * e a faixa a cada escolha, sem esperar Sugerir de novo. A faixa mora numa
 * região viva própria, que existe desde o desenho (a região que entra junto
 * com o texto não é anunciada) e só muda quando a frase muda: a mesma frase
 * escrita de novo seria lida de novo. A lista não é viva: o mês inteiro lido a
 * cada toque seria ruído, e o aviso da escolha já diz o que mudou.
 *
 * NA PROPOSTA (painelDaProposta)
 * ------------------------------
 * O mesmo painel, com os dias da proposta, só para ler: a faixa não manda
 * soltar dias nem sugerir de novo, que a tela da proposta não tem. Ele não
 * tem região viva: a tela da proposta se redesenha inteira a cada mudança (a
 * edição de um dia, uma sincronia), uma região montada de novo junto com o
 * texto não seria anunciada, e a tela tem uma região viva só, a do resultado
 * das ações. O que muda o saldo ali (a edição de um dia) já tem o seu aviso.
 *
 * AS OUTRAS EQUIPES
 * -----------------
 * O plantão de alguém em outra equipe conta como indisponível na justiça
 * (dominio/justica.js): o balanço recebe as escalas de fora deste aparelho
 * (ui/vinculo.js), lidas a cada conta. Quando alguém do revezamento está numa
 * equipe que o aparelho não lê, o saldo dele sairia errado no mês inteiro: o
 * painel diz isso numa faixa, no alto, com a frase de bloqueioDoMes, a mesma
 * que trava o Propor, o Publicar e o Refazer. A faixa não é região viva: ela
 * acompanha o desenho, e o botão travado já diz o mesmo.
 */
import { balancoDoMes } from '../dominio/justica.js';
import { alertaDoSaldo, alertaDoSaldoDaProposta } from '../dominio/rascunho.js';
import { fraseDoSaldo } from '../dominio/textos.js';
import { faixa, secao } from './componentes.js';
import { h, preencher } from './dom.js';
import { avatar } from './pessoa.js';
import { bloqueioDaEquipe, escalasDeFora } from './vinculo.js';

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

/** As linhas do painel: uma por pessoa do revezamento, na ordem do balanço. */
function linhasDoSaldo(documento, balanco, doMes) {
  return balanco.pessoas.map((linha) => linhaDoSaldo(documento, linha, balanco.unidade, doMes));
}

/** A lista do painel, com o nome que o leitor de tela diz. */
function listaDoSaldo(doMes, linhas = []) {
  return h('ul', { class: 'lista-simples', 'aria-label': `Saldo de cada um com a escala de ${doMes}` }, linhas);
}

/**
 * O painel "Como fica o saldo" do construtor (veja NO CONSTRUTOR, no começo do arquivo).
 * @param {object} ctx o contexto do app
 * @param {string} mes "AAAA-MM"
 * @param {string} doMes o nome do mês no meio da frase
 * @returns {{elemento: HTMLElement, atualizar: (rascunho: object) => void}} `atualizar` lê o documento de agora
 */
export function painelDoSaldo(ctx, mes, doMes) {
  const lista = listaDoSaldo(doMes);
  const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite', id: ID_DA_FAIXA_DO_SALDO });
  // A faixa do mês travado (veja AS OUTRAS EQUIPES): vazio, o lugar sai da grade e não abre folga.
  const travado = h('div', { class: 'faixas-do-mes' });
  let fraseMostrada = null;
  const elemento = secao('Como fica o saldo',
    travado,
    lista,
    // A faixa e a nota são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, regiao, h('p', { class: 'apoio-texto' }, NOTA_DO_SALDO)));

  const atualizar = (rascunho) => {
    const documento = ctx.estado.documento;
    const bloqueio = bloqueioDaEquipe(ctx);
    preencher(travado, bloqueio && faixa(bloqueio, 'alerta'));
    const balanco = balancoDoMes(documento, mes, rascunho.dias, escalasDeFora(ctx));
    preencher(lista, linhasDoSaldo(documento, balanco, doMes));
    const frase = alertaDoSaldo(documento, balanco, rascunho);
    if (frase === fraseMostrada) return;
    fraseMostrada = frase;
    // Sem `role`: a faixa entra numa região viva, e uma região dentro de outra seria lida duas vezes.
    preencher(regiao, frase && faixa(frase, 'alerta'));
  };
  return { elemento, atualizar };
}

/**
 * O painel "Como fica o saldo" da proposta do mês, só para ler (veja NA
 * PROPOSTA, no começo do arquivo). A faixa e a nota são um item da grade,
 * como no construtor, e entre as duas fica a mesma folga de lá (a da pilha).
 * @param {object} ctx o contexto do app
 * @param {string} mes "AAAA-MM"
 * @param {string} doMes o nome do mês no meio da frase
 * @param {Record<string, string|null>} dias os dias da proposta
 * @returns {HTMLElement}
 */
export function painelDaProposta(ctx, mes, doMes, dias) {
  const documento = ctx.estado.documento;
  const balanco = balancoDoMes(documento, mes, dias, escalasDeFora(ctx));
  const frase = alertaDoSaldoDaProposta(documento, balanco);
  const bloqueio = bloqueioDaEquipe(ctx);
  return secao('Como fica o saldo',
    bloqueio && faixa(bloqueio, 'alerta'),
    listaDoSaldo(doMes, linhasDoSaldo(documento, balanco, doMes)),
    h('div', { class: 'pilha' }, frase && faixa(frase, 'alerta'), h('p', { class: 'apoio-texto' }, NOTA_DO_SALDO)));
}
