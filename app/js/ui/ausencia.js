/**
 * ausencia.js — a ausência na tela, fora da tela própria dela
 * (telas/ausencias.js): quem usa este aparelho, quem está ausente num dia e o
 * aviso de sobreaviso em dia de ausência. O calendário, a folha do dia, a tela
 * Agora e Pessoas usam as mesmas peças, para dizerem a mesma coisa do mesmo
 * jeito.
 *
 * O domínio (dominio/ausencias.js) responde; aqui só se decide como mostrar.
 * Nada daqui grava: a ausência não muda a escala. O aviso de conflito diz o
 * que acontece (um dia de sobreaviso cai numa ausência de quem usa o
 * aparelho) e mostra os dias; o atalho para passá-los a outra pessoa ainda não
 * existe, e a troca fica para quem está escalado combinar.
 */
import { ausenciasEmOrdem, ausentesNoDia, conflitosComAceita } from '../dominio/ausencias.js';
import { ajustesDe, nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { diaDePlantao } from '../dominio/plantao.js';
import { agruparDias, fraseDoConflito, intervaloDeDias, maiuscula, tipoDeAusencia } from '../dominio/textos.js';
import { faixa } from './componentes.js';
import { h } from './dom.js';

/**
 * O cadastro de uma pessoa pelo id, ou null. O id pode vir de um registro de
 * outro aparelho, e "constructor" não pode achar o que o objeto herda.
 * @param {object} documento
 * @param {string|null} id
 * @returns {{nome: string, foto: string|null}|null}
 */
export function pessoaDe(documento, id) {
  return Object.hasOwn(documento.pessoas, id) ? documento.pessoas[id] : null;
}

/**
 * A pessoa que usa este aparelho (Ajustes), se ela ainda está no revezamento.
 * Quem saiu do revezamento conta como "ninguém": não marca ausência.
 * @param {{documento: object, aparelho: {eu: string|null}}} estado
 * @returns {{id: string, nome: string, foto: string|null}|null}
 */
export function pessoaDoAparelho(estado) {
  const { eu } = estado.aparelho;
  return pessoasAtivas(estado.documento).find((pessoa) => pessoa.id === eu) ?? null;
}

/**
 * O dia de plantão de agora: o "hoje" das listas de ausências, que só passam
 * para o dia seguinte na hora da passagem.
 * @param {object} ctx o contexto do app
 * @returns {string} a chave do dia
 */
export function hojeDePlantao(ctx) {
  return diaDePlantao(ctx.agora, ajustesDe(ctx.estado.documento).horaPassagem);
}

/**
 * As ausências da lista, só de quem está no revezamento: quem saiu não conta
 * no calendário (ausentesNoDia), e a lista diz o mesmo que ele.
 * @param {object} ctx
 * @returns {{proximas: object[], passadas: object[]}} cada uma é {id, pessoa, inicio, fim, tipo}
 */
export function ausenciasDoRevezamento(ctx) {
  const documento = ctx.estado.documento;
  const ativas = new Set(pessoasAtivas(documento).map((pessoa) => pessoa.id));
  const { proximas, passadas } = ausenciasEmOrdem(documento, hojeDePlantao(ctx));
  const dasAtivas = (ausencias) => ausencias.filter((ausencia) => ativas.has(ausencia.pessoa));
  return { proximas: dasAtivas(proximas), passadas: dasAtivas(passadas) };
}

/**
 * Quem está ausente num dia, escrito como se lê: "Ana Lima (férias)". É o
 * texto da folha do dia e do rótulo do dia no calendário.
 * @param {object} documento
 * @param {string} chave
 * @returns {string[]} por pessoa; vazio quando ninguém está ausente
 */
export function ausentesDoDia(documento, chave) {
  return ausentesNoDia(documento, chave).map(({ pessoa, tipo }) => `${nomeDe(documento, pessoa)} (${tipoDeAusencia(tipo)})`);
}

/**
 * O aviso de que quem usa este aparelho tem sobreaviso durante uma ausência
 * dele: a frase e os dias, em texto neutro (uma faixa sem cor de estado). Só
 * conta o dia que ainda não acabou.
 * @param {object} ctx
 * @returns {HTMLElement|null} null sem conflito, ou sem ninguém usando o aparelho
 */
export function avisoDeConflito(ctx) {
  const { estado, agora } = ctx;
  const eu = pessoaDoAparelho(estado);
  if (!eu) return null;
  const dias = conflitosComAceita(estado.documento, eu.id, agora);
  if (!dias.length) return null;
  return faixa([
    h('p', {}, fraseDoConflito(dias.length)),
    h('ul', { class: 'lista-simples' }, agruparDias(dias).map((bloco) => h('li', { class: 'linha-bloco' },
      h('span', {}, maiuscula(intervaloDeDias(bloco.inicio, bloco.fim))),
      h('span', {}, bloco.dias === 1 ? '1 dia' : `${bloco.dias} dias`)))),
  ]);
}
