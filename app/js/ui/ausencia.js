/**
 * ausencia.js — a ausência na tela, fora da tela própria dela
 * (telas/ausencias.js): quem está ausente num dia e o aviso de sobreaviso em
 * dia de ausência. O calendário, a folha do dia, a tela Agora e Pessoas usam
 * as mesmas peças, para dizerem a mesma coisa do mesmo jeito. Quem usa este
 * aparelho fica em ui/pessoa.js, porque a proposta do mês também pergunta.
 *
 * O domínio (dominio/ausencias.js) responde; aqui só se decide como mostrar.
 * Nada daqui grava: a ausência não muda a escala. O aviso de conflito diz o
 * que acontece (um dia de sobreaviso cai numa ausência de quem usa o
 * aparelho), mostra os dias e leva a Passar dias já com eles: o pedido vai
 * para outra pessoa, que aceita no app dela.
 */
import { ausenciasEmOrdem, ausentesNoDia, conflitosComAceita } from '../dominio/ausencias.js';
import { ajustesDe, nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { diaDePlantao } from '../dominio/plantao.js';
import { agruparDias, fraseDoConflito, intervaloDeDias, maiuscula, tipoDeAusencia } from '../dominio/textos.js';
import { faixa } from './componentes.js';
import { h } from './dom.js';
import { rotaDePassar } from './pedido.js';
import { pessoaDoAparelho } from './pessoa.js';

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
 * dele: a frase, os dias, em texto neutro (uma faixa sem cor de estado), e o
 * atalho para pedir que outra pessoa fique com eles. Só conta o dia que ainda
 * não acabou.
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
    h('p', {}, h('a', { href: rotaDePassar(dias) }, dias.length === 1 ? 'Pedir para passar esse dia' : 'Pedir para passar esses dias')),
  ]);
}
