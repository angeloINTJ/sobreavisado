/**
 * emitidos.js — o que a lista "Convites emitidos" (telas/conexao.js) escreve
 * em cada item. Só lê e calcula.
 *
 * A lista fica retraída: o item fechado mostra só a descrição que quem
 * convidou escreveu para lembrar a quem o mandou (formato 9, escala.js). Sem
 * descrição, ele mostra o título do convite e a data em que foi criado: só o
 * título deixaria iguais dois convites mandados à mesma pessoa, e a lista
 * serve justamente para distingui-los.
 *
 * A folha "Editar descrição" decide ao salvar (decisaoDaDescricao) olhando as
 * descrições de agora em todas as escalas do convite, e não só na da lista:
 * depois de uma falha no meio, a nova tentativa grava na equipe que ficou sem.
 */
import { nomeDe } from '../dominio/escala.js';
import { dataHoraCurta } from '../dominio/textos.js';
import { semMarcaDaExtra } from './acesso.js';

/**
 * O título de um convite emitido: "Super administrador", a pessoa para quem
 * ele foi feito, ou o nome gravado nele ("Convite aberto"), sem a marca que o
 * registro de uma equipe extra leva.
 * @param {object} documento a escala da equipe da lista
 * @param {{superAdmin: boolean, pessoa: string|null, nome: string}} item
 * @returns {string}
 */
export function tituloDoConvite(documento, item) {
  if (item.superAdmin) return 'Super administrador';
  if (item.pessoa) return nomeDe(documento, item.pessoa);
  return semMarcaDaExtra(item.nome || 'Convite aberto');
}

/**
 * O texto do item fechado: a descrição; sem ela, o título e a data de criação.
 * @param {{descricao: string, titulo: string, criadoEm: number}} item
 * @returns {string}
 */
export function resumoDoConvite({ descricao, titulo, criadoEm }) {
  return descricao !== '' ? descricao : `${titulo} · ${dataHoraCurta(new Date(criadoEm))}`;
}

/**
 * O que a folha "Editar descrição" faz ao salvar:
 *   'igual'  todas as escalas do convite já têm o texto: nada a gravar;
 *   'mudou'  a descrição da equipe da lista mudou noutro aparelho desde que a
 *            folha abriu: salvar a desfaria sem ninguém ver, então não grava;
 *   'gravar' alguma escala ainda não tem o texto. As que já o têm não mudam,
 *            porque definirDescricao devolve o mesmo documento.
 * @param {object} situacao
 * @param {string} situacao.nova o texto da folha, limpo (descricaoLimpa)
 * @param {string} situacao.deAbertura a descrição da equipe da lista quando a folha abriu, ou a que a folha gravou nela
 * @param {string[]} situacao.agora as descrições de agora, a da equipe da lista primeiro
 * @returns {'igual'|'mudou'|'gravar'}
 */
export function decisaoDaDescricao({ nova, deAbertura, agora }) {
  if (agora.every((texto) => texto === nova)) return 'igual';
  if (agora[0] !== deAbertura) return 'mudou';
  return 'gravar';
}
