/**
 * escala.js — o formato do documento da escala e a porta de entrada dele.
 *
 * O documento inteiro está descrito em docs/PLANO.md §3. Aqui moram:
 *   - o documento vazio e os ajustes padrão;
 *   - normalizarDocumento, por onde passa TODO documento que vem de fora (o
 *     arquivo do GitHub, a cópia local gravada por uma versão anterior). Ele
 *     descarta o que não conhece e o que está fora do formato, campo a campo,
 *     em vez de recusar o documento inteiro: um dia malformado não pode
 *     esconder o mês;
 *   - as perguntas que toda tela faz (quem está ativo, em que ordem, o nome).
 *
 * UM FORMATO MAIS NOVO É RECUSADO
 * -------------------------------
 * Um app antigo que lesse um documento de uma versão mais nova jogaria fora
 * os campos que não conhece e, ao sincronizar, gravaria de volta a versão
 * mutilada para todos. Por isso um `formato` maior que o deste app lança
 * ErroDeFormato, e a sincronia para sem gravar.
 */
import { ehChave, ehHora } from './datas.js';

/** A versão do formato que este app lê e grava. */
export const FORMATO = 1;

/** Os ajustes que valem enquanto ninguém mudou nada. */
export const AJUSTES_PADRAO = Object.freeze({ horaPassagem: '08:00', primeiroDia: 1 });

/** Nome mais longo aceito (cabe na célula do mês e no widget). */
export const LIMITE_DO_NOME = 40;

/** Tamanho máximo da foto em data: (texto). Uma foto de 256 px em JPEG fica bem abaixo. */
export const LIMITE_DA_FOTO = 200_000;

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/** O erro de um documento gravado por uma versão mais nova do app. */
export class ErroDeFormato extends Error {
  constructor() {
    super('A escala foi gravada por uma versão mais nova do app. Atualize o app para ver e editar a escala.');
    this.name = 'ErroDeFormato';
  }
}

/**
 * Um documento sem ninguém e sem dia nenhum.
 * @returns {object}
 */
export function documentoVazio() {
  return { formato: FORMATO, pessoas: {}, dias: {}, ajustes: null, modelo: null };
}

/** Diz se um valor é um objeto comum (não null, não lista). */
function ehObjeto(valor) {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** O carimbo de um registro: t inteiro não negativo, por texto curto. */
function carimboDe(bruto) {
  return {
    t: Number.isSafeInteger(bruto.t) && bruto.t >= 0 ? bruto.t : 0,
    por: typeof bruto.por === 'string' && bruto.por.length <= 64 ? bruto.por : '',
  };
}

/** Um nome limpo: sem espaços nas pontas e no máximo LIMITE_DO_NOME caracteres. */
function nomeLimpo(valor) {
  return String(valor ?? '').trim().slice(0, LIMITE_DO_NOME).trim();
}

function normalizarPessoa(bruto) {
  if (!ehObjeto(bruto)) return null;
  const telefone = typeof bruto.telefone === 'string' ? bruto.telefone.replace(/\D/g, '').slice(0, 15) : '';
  const foto = typeof bruto.foto === 'string' && bruto.foto.length <= LIMITE_DA_FOTO && FOTO.test(bruto.foto) ? bruto.foto : null;
  return {
    nome: nomeLimpo(bruto.nome),
    telefone,
    foto,
    ordem: Number.isFinite(bruto.ordem) ? bruto.ordem : 0,
    removida: bruto.removida === true,
    ...carimboDe(bruto),
  };
}

function normalizarDia(bruto) {
  if (!ehObjeto(bruto)) return null;
  if (bruto.p !== null && !(typeof bruto.p === 'string' && ID.test(bruto.p))) return null;
  return { p: bruto.p, ...carimboDe(bruto) };
}

function normalizarAjustes(bruto) {
  if (!ehObjeto(bruto) || !ehHora(bruto.horaPassagem) || ![0, 1].includes(bruto.primeiroDia)) return null;
  return { horaPassagem: bruto.horaPassagem, primeiroDia: bruto.primeiroDia, ...carimboDe(bruto) };
}

function normalizarModelo(bruto) {
  if (!ehObjeto(bruto) || !Array.isArray(bruto.semana) || bruto.semana.length !== 7) return null;
  if (!bruto.semana.every((id) => id === null || (typeof id === 'string' && ID.test(id)))) return null;
  if (typeof bruto.girar !== 'boolean' || !ehChave(bruto.ancora)) return null;
  return { semana: [...bruto.semana], girar: bruto.girar, ancora: bruto.ancora, ...carimboDe(bruto) };
}

/**
 * Leva qualquer valor a um documento bem formado: o que não é documento vira
 * o documento vazio; campos desconhecidos saem; registros malformados saem
 * (dias e pessoas) ou viram null (ajustes e modelo); campos ruins de uma
 * pessoa ganham o padrão.
 * @param {unknown} bruto
 * @returns {object}
 * @throws {ErroDeFormato} se o documento é de um formato mais novo que FORMATO
 */
export function normalizarDocumento(bruto) {
  if (!ehObjeto(bruto)) return documentoVazio();
  const formato = Number.isSafeInteger(bruto.formato) ? bruto.formato : FORMATO;
  if (formato > FORMATO) throw new ErroDeFormato();

  const documento = documentoVazio();
  if (ehObjeto(bruto.pessoas)) {
    for (const [id, valor] of Object.entries(bruto.pessoas)) {
      const pessoa = ID.test(id) ? normalizarPessoa(valor) : null;
      if (pessoa) documento.pessoas[id] = pessoa;
    }
  }
  if (ehObjeto(bruto.dias)) {
    for (const [chave, valor] of Object.entries(bruto.dias)) {
      const dia = ehChave(chave) ? normalizarDia(valor) : null;
      if (dia) documento.dias[chave] = dia;
    }
  }
  documento.ajustes = normalizarAjustes(bruto.ajustes);
  documento.modelo = normalizarModelo(bruto.modelo);
  return documento;
}

/**
 * A menor versão de leitor capaz de ler as pessoas, os dias e os ajustes do
 * documento. É a pergunta do widget, que só lê essas três partes: um formato
 * novo que acrescenta outras coleções não o impede de ler, desde que o
 * documento diga `leitura: 1`.
 *
 * Vale o campo `leitura`, se for um inteiro seguro de 1 para cima; sem ele, o
 * `formato` (a regra de antes: quem não conhece o formato não o lê); sem
 * nenhum dos dois, 1. Texto ("1"), número quebrado (1.5), 0 e negativo não
 * contam. O 1 do
 * fim não é FORMATO: um documento sem os dois campos é anterior a eles e pede
 * a leitura 1, mesmo depois que FORMATO subir. Nenhum valor lança exceção.
 *
 * O widget (Escala.java) repete esta regra, e tests/vetores/leitura.json,
 * gerado por tools/gen_vetores.mjs, confere os dois. O PWA segue recusando
 * pelo `formato` (normalizarDocumento).
 * @param {unknown} bruto
 * @returns {number}
 */
export function leituraExigida(bruto) {
  if (!ehObjeto(bruto)) return 1;
  // Nenhuma versão é 0 ou negativa: um valor assim não conta, para um
  // documento corrompido não destravar um formato que o leitor não conhece.
  const versao = (valor) => Number.isSafeInteger(valor) && valor >= 1;
  if (versao(bruto.leitura)) return bruto.leitura;
  if (versao(bruto.formato)) return bruto.formato;
  return 1;
}

/**
 * Os ajustes em vigor: os gravados ou, sem eles, o padrão.
 * @param {object} documento
 * @returns {{horaPassagem: string, primeiroDia: 0|1}}
 */
export function ajustesDe(documento) {
  const { ajustes } = documento;
  return ajustes ? { horaPassagem: ajustes.horaPassagem, primeiroDia: ajustes.primeiroDia } : { ...AJUSTES_PADRAO };
}

/**
 * As pessoas que não foram removidas, na ordem do rodízio (ordem, depois nome,
 * depois id, para o empate ter uma resposta só).
 * @param {object} documento
 * @returns {Array<{id: string, nome: string, telefone: string, foto: string|null, ordem: number}>}
 */
export function pessoasAtivas(documento) {
  return Object.entries(documento.pessoas)
    .filter(([, pessoa]) => !pessoa.removida)
    .map(([id, pessoa]) => ({ id, ...pessoa }))
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR') || (a.id < b.id ? -1 : 1));
}

/**
 * Os ids das pessoas ativas, na ordem do rodízio: a `ordem` que o modelo gira.
 * @param {object} documento
 * @returns {string[]}
 */
export function ordemDoRodizio(documento) {
  return pessoasAtivas(documento).map((pessoa) => pessoa.id);
}

/**
 * O nome de uma pessoa para a tela, inclusive de quem já saiu.
 * @param {object} documento
 * @param {string|null} id
 * @returns {string}
 */
export function nomeDe(documento, id) {
  if (id === null || id === undefined) return 'Ninguém';
  return documento.pessoas[id]?.nome || 'Pessoa desconhecida';
}

/**
 * O maior carimbo do documento: o relógio lógico do aparelho começa dele.
 * @param {object} documento
 * @returns {number}
 */
export function maiorCarimbo(documento) {
  const carimbos = [
    ...Object.values(documento.pessoas).map((registro) => registro.t),
    ...Object.values(documento.dias).map((registro) => registro.t),
    documento.ajustes?.t ?? 0,
    documento.modelo?.t ?? 0,
  ];
  return Math.max(0, ...carimbos);
}

/**
 * Confere os dados de uma pessoa antes de gravar. O telefone é conferido à
 * parte, por dominio/contatos.js.
 * @param {{nome?: string}} dados
 * @returns {Record<string, string>} campo -> o que fazer; vazio quando está tudo certo
 */
export function validarPessoa({ nome }) {
  const limpo = String(nome ?? '').trim();
  if (!limpo) return { nome: 'Escreva o nome da pessoa.' };
  if (limpo.length > LIMITE_DO_NOME) return { nome: `Use até ${LIMITE_DO_NOME} letras no nome.` };
  return {};
}
