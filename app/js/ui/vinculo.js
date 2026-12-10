/**
 * vinculo.js (ui) — as outras equipes na tela: as escalas delas para as regras
 * que conferem o plantão que cruza (dominio/vinculos.js), a sincronia antes de
 * uma decisão, a frase do mês que este aparelho não pode montar, a faixa do
 * conflito entre equipes (Mês e Agora) e quem se traz de outra equipe ou se
 * vincula a um cadastro de lá (telas/pessoas.js).
 *
 * AS ESCALAS DE FORA
 * ------------------
 * As regras do domínio que dão um dia a alguém recebem, por último, as cópias
 * das outras equipes deste aparelho (equipes.escalasDeFora). Numa decisão ou
 * numa edição, elas são lidas DENTRO da transformação de estado.decidir ou
 * estado.editar, porque cada tentativa relê; para desenhar (a opção
 * desabilitada, a frase no lugar do botão), na hora do desenho. Antes de toda
 * decisão que dá um dia a alguém, a tela sincroniza as outras equipes
 * (equipes.sincronizarOutras): a janela da corrida entre dois arquivos fica
 * menor. O aparelho de uma equipe só não tem escala de fora.
 *
 * O CONFLITO QUE PASSOU
 * ---------------------
 * Não há compare-and-swap entre dois arquivos: duas equipes que dão o mesmo
 * horário à mesma pessoa ao mesmo tempo gravam as duas, e a efetivação de uma
 * proposta não confere as outras equipes. O que passou aparece numa faixa,
 * para quem lê as duas escalas (conflitosEntreEquipes): em Mês, os da equipe
 * ativa; em Agora, os de todas, e o cruzamento visto dos dois lados aparece
 * uma vez. As duas equipes vêm sempre na ordem da lista do aparelho, e a frase
 * diz quem, os dias de cada uma e o que fazer: passar ou trocar um dos dias.
 *
 * Nada aqui toca o DOM ao carregar: tests/vinculo.test.mjs importa o módulo no
 * Node.
 */
import { arquivoDaEquipe } from '../dominio/convite.js';
import { nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { listarDias } from '../dominio/textos.js';
import { bloqueioDoMes, conflitosEntreEquipes, outrasEquipesDe, pessoaCorrespondente } from '../dominio/vinculos.js';
import { faixa } from './componentes.js';
import { h } from './dom.js';
import { pessoaDoAparelho } from './pessoa.js';

/** Ordem de texto simples, a mesma em qualquer aparelho. */
function comparar(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * As escalas das outras equipes deste aparelho, como as regras do domínio as
 * pedem: [{equipe, nome, documento}] (equipes.escalasDeFora).
 * @param {object} ctx o contexto do app
 * @param {string} [equipeId] a equipe daqui: a ativa, por padrão
 * @returns {Array<{equipe: string, nome: string, documento: object|null}>} vazia sem outras equipes
 */
export function escalasDeFora(ctx, equipeId = ctx.equipes?.ativa?.id) {
  return ctx.equipes?.escalasDeFora?.(equipeId) ?? [];
}

/**
 * Sincroniza as outras equipes antes de uma decisão que dá um dia a alguém
 * (equipes.sincronizarOutras). Uma falha não impede a decisão: a escala que
 * não se leu chega sem documento, e quem está nela não recebe dia.
 * @param {object} ctx
 * @param {string} [equipeId] a equipe daqui
 * @returns {Promise<void>}
 */
export async function sincronizarOutras(ctx, equipeId = ctx.equipes?.ativa?.id) {
  await ctx.equipes?.sincronizarOutras?.(equipeId);
}

/**
 * O arquivo da escala de uma equipe ("dono/repo/caminho"), a identidade dela
 * entre aparelhos (convite.js, arquivoDaEquipe).
 * @param {{ligada: boolean, conexao: object|null}} estado
 * @returns {string|null} null na equipe sem GitHub
 */
export function arquivoDe(estado) {
  return estado?.ligada ? arquivoDaEquipe(estado.conexao) : null;
}

/**
 * Por que este aparelho não monta nem publica o mês da equipe ativa
 * (vinculos.js, bloqueioDoMes), na voz de quem usa o aparelho: alguém do
 * revezamento está numa equipe que ele não lê.
 * @param {object} ctx
 * @returns {string|null} null quando nada trava
 */
export function bloqueioDaEquipe(ctx) {
  return bloqueioDoMes(ctx.estado.documento, escalasDeFora(ctx), pessoaDoAparelho(ctx.estado)?.id ?? null);
}

/**
 * Os conflitos entre equipes que a faixa mostra (veja O CONFLITO QUE PASSOU,
 * no começo do arquivo): os da equipe ativa, ou os de todas. Cada um com as
 * duas equipes na ordem da lista do aparelho, o nome delas neste aparelho, o
 * arquivo e o dia de cada lado, e quem, como a equipe de onde ele foi visto o
 * chama.
 * @param {object} ctx o contexto do app (o relógio é ctx.agora)
 * @param {{todas?: boolean}} [opcoes] `todas`: os de todas as equipes (Agora)
 * @returns {Array<{quem: string, equipes: [string, string], arquivos: [string, string], dias: [string, string]}>}
 */
export function conflitosParaAFaixa(ctx, { todas = false } = {}) {
  const lista = ctx.equipes?.todas ?? [];
  const posicao = new Map(lista.map((entrada, indice) => [arquivoDe(entrada.estado), indice]));
  const ordem = (lado) => posicao.get(lado.arquivo) ?? lista.length;
  const fontes = todas ? lista : lista.filter((entrada) => entrada.id === ctx.equipes?.ativa?.id);
  const vistos = new Set();
  const itens = [];
  for (const entrada of fontes) {
    const arquivo = arquivoDe(entrada.estado);
    if (!arquivo) continue;
    const { documento } = entrada.estado;
    for (const conflito of conflitosEntreEquipes(documento, escalasDeFora(ctx, entrada.id), ctx.agora)) {
      const lados = [
        { arquivo, nome: entrada.nome, dia: conflito.dia },
        { arquivo: conflito.equipe, nome: conflito.nome, dia: conflito.diaLa },
      ].sort((a, b) => ordem(a) - ordem(b) || comparar(a.arquivo, b.arquivo));
      // O mesmo cruzamento visto da outra equipe tem os mesmos dois plantões: cada equipe tem uma pessoa por dia.
      const chave = lados.map((lado) => `${lado.arquivo} ${lado.dia}`).join('\n');
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      itens.push({
        quem: nomeDe(documento, conflito.pessoa),
        equipes: lados.map((lado) => lado.nome),
        arquivos: lados.map((lado) => lado.arquivo),
        dias: lados.map((lado) => lado.dia),
      });
    }
  }
  return itens;
}

/**
 * As frases da faixa do conflito entre equipes, uma por pessoa e par de
 * equipes, com os dias de cada lado juntos: "Ana Lima está de sobreaviso em
 * duas equipes em horários que se cruzam: na equipe Eletrônica em qua, 10 de
 * mar, e na equipe Predial em qua, 10 de mar. Passe ou troque um desses dias
 * com um colega."
 * @param {Array<{quem: string, equipes: [string, string], arquivos: [string, string], dias: [string, string]}>} itens
 *   os de conflitosParaAFaixa
 * @returns {string[]}
 */
export function frasesDosConflitosEntreEquipes(itens) {
  const grupos = new Map();
  for (const item of itens) {
    const chave = [item.quem, ...item.arquivos].join('\n');
    if (!grupos.has(chave)) grupos.set(chave, { item, dias: [[], []] });
    item.dias.forEach((dia, lado) => grupos.get(chave).dias[lado].push(dia));
  }
  return [...grupos.values()].map(({ item, dias }) => {
    const [primeira, segunda] = item.equipes;
    const [naPrimeira, naSegunda] = dias.map(listarDias);
    return `${item.quem} está de sobreaviso em duas equipes em horários que se cruzam: na equipe ${primeira} em ${naPrimeira}, `
      + `e na equipe ${segunda} em ${naSegunda}. Passe ou troque um desses dias com um colega.`;
  });
}

/**
 * A faixa do conflito entre equipes, no tom de alerta: uma frase, ou a lista
 * delas. Não é região viva: ela entra com o desenho da tela.
 * @param {object} ctx
 * @param {{todas?: boolean}} [opcoes] os de todas as equipes (Agora), ou os da ativa (Mês)
 * @returns {HTMLElement|null} null sem conflito
 */
export function faixaDosConflitos(ctx, opcoes = {}) {
  const frases = frasesDosConflitosEntreEquipes(conflitosParaAFaixa(ctx, opcoes));
  if (!frases.length) return null;
  return faixa(frases.length === 1
    ? frases[0]
    : h('ul', { class: 'lista-simples' }, frases.map((frase) => h('li', { class: 'linha-bloco' }, frase))), 'alerta');
}

/**
 * Quem se traz de cada outra equipe para esta ("Adicionar de outra
 * equipe"): as pessoas ativas de lá que ainda não estão aqui, nem com o mesmo
 * id, nem por uma marca ativa de um dos dois lados (vinculos.js,
 * pessoaCorrespondente). Quem saiu daqui volta com o cadastro de lá. A escala
 * que o aparelho não conseguiu ler vem sem ninguém.
 * @param {{equipe: string|null, documento: object}} aqui o arquivo e a escala desta equipe
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas as de fora
 * @returns {Array<{equipe: string, nome: string, legivel: boolean, pessoas: object[]}>} na ordem de `escalas`; as
 *   pessoas como pessoasAtivas as dá, na ordem do rodízio de lá
 */
export function quemTrazerDeOutraEquipe(aqui, escalas) {
  return escalas.map(({ equipe, nome, documento }) => ({
    equipe,
    nome,
    legivel: documento !== null,
    pessoas: documento === null ? [] : pessoasAtivas(documento)
      .filter((pessoa) => pessoaCorrespondente(aqui, { equipe, documento }, pessoa.id) === null),
  }));
}

/**
 * Com quem uma pessoa daqui se vincula ("Vincular a um cadastro de outra
 * equipe"): as equipes lidas em que ela ainda não está (outrasEquipesDe), com
 * as pessoas ativas de lá que ainda não são ninguém daqui.
 * @param {{equipe: string|null, documento: object}} aqui
 * @param {string} pessoa o id daqui
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas as de fora
 * @returns {Array<{equipe: string, nome: string, documento: object, pessoas: object[]}>} só as equipes com alguém a oferecer
 */
export function cadastrosParaVincular(aqui, pessoa, escalas) {
  const ja = new Set(outrasEquipesDe(aqui.documento, pessoa, escalas).map((outra) => outra.equipe));
  return escalas
    .filter(({ equipe, documento }) => documento !== null && !ja.has(equipe))
    .map(({ equipe, nome, documento }) => ({
      equipe,
      nome,
      documento,
      pessoas: pessoasAtivas(documento).filter((cadastro) => pessoaCorrespondente(aqui, { equipe, documento }, cadastro.id) === null),
    }))
    .filter((oferta) => oferta.pessoas.length > 0);
}
