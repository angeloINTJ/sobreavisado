/**
 * acessos.js — o acesso de cada convite numa equipe, que quem convida muda
 * depois de emitido (o pedido do dono do projeto, 2026-12-10).
 *
 * ONDE MORA
 * ---------
 * O link do convite leva as permissões de quando foi emitido, e o aparelho que
 * entra por ele as guarda (equipes.js). Para mudar depois, o acesso mora também
 * no documento de cada equipe, em `acessos[idDoConvite] = {somenteLeitura,
 * perms}` (escala.js, formato 8), e o aparelho segue o registro da equipe que
 * ele está usando: sem registro, vale o guardado na entrada. Cada equipe tem o
 * seu registro, no próprio arquivo, porque a equipe é o arquivo (o mesmo
 * convite pode dar edição numa e consulta noutra).
 *
 * O registro é edição, e não decisão: mudar um acesso não muda a escala, e a
 * mesclagem fica com o de carimbo maior (mesclagem.js), como num feriado. Ele
 * mora fora de `convites` porque lá o estado vence o carimbo, e a mudança
 * perderia, calada, para o uso do convite gravado ao mesmo tempo.
 *
 * QUEM GARANTE
 * ------------
 * A regra é das telas, como o aceite (docs/PLANO.md §9): quem tem a chave da
 * escala grava o arquivo inteiro, inclusive este registro. O que as telas
 * conferem antes de gravar está em ui/permissoes.js (podeEditarAcesso).
 *
 * O ACESSO DE AGORA DE UMA LICENÇA
 * --------------------------------
 * Licença é o convite emitido. O acesso dela numa equipe é o registrado; sem
 * registro, o que o link deu, que o registro do convite na equipe guarda (as
 * permissões, desde a 0.5.4). O registro do convite não diz se a equipe é a
 * principal do convite ou uma extra (as de `ver`); a pista é o nome, porque a
 * tela do convite registra a extra como "Ana Lima (consulta)" (MARCA_DA_EXTRA).
 * Na extra, o link dá só consulta e, do principal, o Modo administrador
 * (permissoesDaExtra, a regra da entrada em equipes.js); a extra registra esse
 * administrador desde a 0.6.0, e para a de antes ele vem do registro do
 * principal neste aparelho (permissoesDoPrincipal).
 *
 * Domínio puro: nada aqui lê relógio, rede ou armazém.
 */
import { PERMISSOES_DO_CONVITE } from './convite.js';
import { ehId } from './escala.js';

const CONJUNTO = new Set(PERMISSOES_DO_CONVITE);

/** O fim do nome com que a tela do convite registra a licença numa equipe extra: "Ana Lima (consulta)". */
export const MARCA_DA_EXTRA = ' (consulta)';

/**
 * As permissões com que um aparelho entra numa equipe extra do convite, sem
 * registro de acesso lá: do convite principal, só o Modo administrador; e a
 * equipe extra é só consulta (equipes.js, entrarComConvite).
 * @param {string[]|null|undefined} permsDoPrincipal
 * @returns {string[]|null} null quando o convite não diz as permissões (o de antes de elas irem no link), que é o acesso
 *   irrestrito
 */
export function permissoesDaExtra(permsDoPrincipal) {
  return Array.isArray(permsDoPrincipal) ? permsDoPrincipal.filter((perm) => perm === 'admin') : null;
}

/** O registro do convite no documento, ou null. */
function registroDoConvite(documento, conviteId) {
  return documento?.convites && Object.hasOwn(documento.convites, conviteId) ? documento.convites[conviteId] : null;
}

/** Diz se o registro do convite é o de uma equipe extra: o nome com a marca, e no máximo o Modo administrador. */
export function ehRegistroDeExtra(convite) {
  return typeof convite.nome === 'string' && convite.nome.endsWith(MARCA_DA_EXTRA)
    && (convite.perms === null || (Array.isArray(convite.perms) && convite.perms.every((perm) => perm === 'admin')));
}

/**
 * As permissões do convite principal de uma licença, pelo registro dela que não
 * é de equipe extra, numa das escalas dadas (veja O ACESSO DE AGORA).
 * @param {Array<object|null|undefined>} documentos as escalas deste aparelho
 * @param {string} conviteId
 * @returns {string[]|null} null sem o registro do principal, ou com ele sem as permissões (o de antes da 0.5.4)
 */
export function permissoesDoPrincipal(documentos, conviteId) {
  for (const documento of documentos) {
    const convite = registroDoConvite(documento, conviteId);
    if (convite && !convite.superAdmin && Array.isArray(convite.perms) && !ehRegistroDeExtra(convite)) return [...convite.perms];
  }
  return null;
}

/**
 * O acesso de agora de uma licença numa equipe (veja O ACESSO DE AGORA).
 * @param {object} documento a escala da equipe
 * @param {string} conviteId
 * @param {string[]|null} [permsDoPrincipal] as do convite principal (permissoesDoPrincipal), para a equipe extra
 * @returns {{somenteLeitura: boolean, perms: string[]|null, registrado: boolean}|null} `perms` null quando o convite é
 *   de antes de as permissões serem registradas; null para o convite que não está na equipe e para o de Super
 *   administrador, que não tem acesso por equipe
 */
export function acessoDaLicenca(documento, conviteId, permsDoPrincipal = null) {
  const convite = registroDoConvite(documento, conviteId);
  if (!convite || convite.superAdmin) return null;
  const registrado = acessoRegistrado(documento, conviteId);
  if (registrado) return { ...registrado, registrado: true };
  const perms = Array.isArray(convite.perms) ? convite.perms : null;
  if (!ehRegistroDeExtra(convite)) return { somenteLeitura: false, perms: perms && [...perms], registrado: false };
  const levadas = permissoesDaExtra(permsDoPrincipal) ?? [];
  return {
    somenteLeitura: true,
    perms: perms && PERMISSOES_DO_CONVITE.filter((perm) => perms.includes(perm) || levadas.includes(perm)),
    registrado: false,
  };
}

/**
 * O acesso registrado no documento para o convite, ou null sem registro.
 * @param {object} documento
 * @param {string|null|undefined} conviteId
 * @returns {{somenteLeitura: boolean, perms: string[]}|null}
 */
export function acessoRegistrado(documento, conviteId) {
  if (!ehId(conviteId) || !documento?.acessos || !Object.hasOwn(documento.acessos, conviteId)) return null;
  const { somenteLeitura, perms } = documento.acessos[conviteId];
  return { somenteLeitura, perms: [...perms] };
}

/**
 * O acesso que vale para o aparelho nesta equipe: o registrado no documento,
 * quando existe; senão, o que ele guardou ao entrar pelo convite (com
 * `permissoes` null para o acesso irrestrito, que é o da equipe que o próprio
 * aparelho criou).
 * @param {object} documento a escala da equipe
 * @param {string|null|undefined} conviteId o convite pelo qual o aparelho entrou nela
 * @param {{somenteLeitura: boolean, permissoes: string[]|null}} guardado
 * @returns {{somenteLeitura: boolean, permissoes: string[]|null}}
 */
export function acessoEfetivo(documento, conviteId, guardado) {
  const registro = acessoRegistrado(documento, conviteId);
  return registro ? { somenteLeitura: registro.somenteLeitura, permissoes: registro.perms } : guardado;
}

/**
 * Grava o acesso de um convite nesta equipe. As permissões saem na ordem de
 * PERMISSOES_DO_CONVITE e sem repetição, e o mesmo acesso de antes devolve o
 * mesmo documento: um registro carimbado sem ter mudado venceria, na
 * mesclagem, a mudança de verdade feita em outro aparelho.
 * @param {object} documento
 * @param {string} conviteId
 * @param {{somenteLeitura: boolean, perms: string[]}} acesso
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 * @throws {TypeError} se o id não é de convite, se `somenteLeitura` não é booleano, ou se alguma permissão não existe
 *   (a normalização tiraria o registro inteiro na leitura seguinte)
 */
export function definirAcesso(documento, conviteId, { somenteLeitura, perms } = {}, carimbo) {
  if (!ehId(conviteId)) throw new TypeError(`Id de convite inválido: ${conviteId}`);
  if (typeof somenteLeitura !== 'boolean') throw new TypeError('O acesso diz se é só consulta (somenteLeitura).');
  if (!Array.isArray(perms) || !perms.every((perm) => typeof perm === 'string' && CONJUNTO.has(perm))) {
    throw new TypeError(`Permissões inválidas: ${JSON.stringify(perms)}`);
  }
  const marcadas = new Set(perms);
  const ordenadas = PERMISSOES_DO_CONVITE.filter((perm) => marcadas.has(perm));
  const anterior = acessoRegistrado(documento, conviteId);
  if (anterior && anterior.somenteLeitura === somenteLeitura && anterior.perms.join() === ordenadas.join()) return documento;
  return {
    ...documento,
    acessos: { ...documento.acessos, [conviteId]: { somenteLeitura, perms: ordenadas, t: carimbo.t, por: carimbo.por } },
  };
}
