/**
 * datas.js — o dia como texto "AAAA-MM-DD" e as contas com ele.
 *
 * POR QUE UM TEXTO E NÃO UM Date
 * ------------------------------
 * A escala é de dias, não de instantes. Um Date carrega fuso e horário de
 * verão, e "somar um dia" com ele erra uma hora sempre que o relógio muda.
 * Aqui o dia é a chave do documento ("2026-12-03"), e as contas usam o
 * calendário em UTC só como régua: nenhum fuso entra nelas. O fuso local só
 * aparece nas pontas, em `chaveDe` (que dia é agora, neste aparelho) e em
 * `instante` (quando, neste aparelho, é a passagem do celular).
 *
 * Os meses aqui são de 1 a 12, como nas chaves; nunca de 0 a 11.
 *
 * Domínio puro: não toca em DOM, banco nem relógio. Quem precisa de "agora"
 * passa um Date.
 */

const UM_DIA = 86_400_000;
const FORMATO_DA_CHAVE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMATO_DO_MES = /^\d{4}-\d{2}$/;
const FORMATO_DA_HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Completa com zero à esquerda até dois dígitos. */
function doisDigitos(numero) {
  return String(numero).padStart(2, '0');
}

/** Os milissegundos UTC da meia-noite do dia da chave (a régua das contas). */
function reguaDe(chave) {
  const [, ano, mes, dia] = FORMATO_DA_CHAVE.exec(chave);
  return Date.UTC(Number(ano), Number(mes) - 1, Number(dia));
}

/** A chave do dia que a régua marca. */
function chaveDaRegua(milissegundos) {
  const data = new Date(milissegundos);
  return `${data.getUTCFullYear()}-${doisDigitos(data.getUTCMonth() + 1)}-${doisDigitos(data.getUTCDate())}`;
}

/**
 * A chave do dia de um Date, no fuso deste aparelho.
 * @param {Date} data
 * @returns {string} "AAAA-MM-DD"
 */
export function chaveDe(data) {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

/**
 * A meia-noite local do dia da chave.
 * @param {string} chave
 * @returns {Date}
 */
export function dataDe(chave) {
  const [, ano, mes, dia] = FORMATO_DA_CHAVE.exec(chave);
  return new Date(Number(ano), Number(mes) - 1, Number(dia));
}

/**
 * Diz se um valor é uma chave de um dia que existe ("2026-02-30" não é).
 * @param {unknown} valor
 * @returns {boolean}
 */
export function ehChave(valor) {
  if (typeof valor !== 'string' || !FORMATO_DA_CHAVE.test(valor)) return false;
  return chaveDaRegua(reguaDe(valor)) === valor;
}

/**
 * Diz se um valor é a chave de um mês que existe ("AAAA-MM"; "2026-13" não
 * é). O mês da barra de endereço (#/proposta/AAAA-MM) passa por aqui antes de
 * virar chave de mapa.
 * @param {unknown} valor
 * @returns {boolean}
 */
export function ehMes(valor) {
  // O typeof vem antes porque FORMATO_DO_MES.test converte o valor em texto: a lista ['2027-01'] viraria "2027-01" e passaria.
  return typeof valor === 'string' && FORMATO_DO_MES.test(valor) && ehChave(`${valor}-01`);
}

/**
 * Os dias de um mês, em ordem.
 * @param {string} mes "AAAA-MM"
 * @returns {string[]}
 * @throws {TypeError} se `mes` não é um mês que existe: sem a conferência,
 *   "2027-13" daria ["2027-13-01"], um dia que não existe
 */
export function diasDoMes(mes) {
  if (!ehMes(mes)) throw new TypeError(`Mês inválido: ${String(mes)}`);
  const dias = [];
  for (let dia = `${mes}-01`; dia.startsWith(mes); dia = somarDias(dia, 1)) dias.push(dia);
  return dias;
}

/**
 * Soma dias a uma chave; `dias` pode ser negativo.
 * @param {string} chave
 * @param {number} dias
 * @returns {string}
 */
export function somarDias(chave, dias) {
  return chaveDaRegua(reguaDe(chave) + dias * UM_DIA);
}

/**
 * Quantos dias vão de `a` até `b` (negativo se `b` vem antes).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function diasEntre(a, b) {
  return Math.round((reguaDe(b) - reguaDe(a)) / UM_DIA);
}

/**
 * O número do dia: quantos dias vão de 1970-01-01 até a chave (negativo
 * antes). É a régua do cruzamento entre equipes (dominio/vinculos.js), que
 * conta o intervalo de cada dia em minutos sem passar por um Date local.
 * @param {string} chave
 * @returns {number}
 */
export function numeroDoDia(chave) {
  return Math.round(reguaDe(chave) / UM_DIA);
}

/**
 * Os minutos de uma hora "HH:MM" desde a meia-noite.
 * @param {string} hora
 * @returns {number}
 */
export function minutosDaHora(hora) {
  const [, horas, minutos] = FORMATO_DA_HORA.exec(hora);
  return Number(horas) * 60 + Number(minutos);
}

/**
 * O dia da semana da chave: 0 = domingo, 1 = segunda ... 6 = sábado.
 * @param {string} chave
 * @returns {number}
 */
export function diaDaSemana(chave) {
  return new Date(reguaDe(chave)).getUTCDay();
}

/**
 * O primeiro dia da semana que contém a chave.
 * @param {string} chave
 * @param {0|1} [primeiroDia] 1 = a semana começa na segunda (padrão); 0 = no domingo
 * @returns {string}
 */
export function inicioDaSemana(chave, primeiroDia = 1) {
  const recuo = (diaDaSemana(chave) - primeiroDia + 7) % 7;
  return somarDias(chave, -recuo);
}

/**
 * Os sete dias da semana que contém a chave, em ordem.
 * @param {string} chave
 * @param {0|1} [primeiroDia]
 * @returns {string[]}
 */
export function diasDaSemana(chave, primeiroDia = 1) {
  const inicio = inicioDaSemana(chave, primeiroDia);
  return Array.from({ length: 7 }, (_, indice) => somarDias(inicio, indice));
}

/**
 * Sete dias seguidos com `chave` exatamente no meio (3 dias antes e 3 depois).
 * @param {string} chave
 * @returns {string[]}
 */
export function diasCentrados(chave) {
  return Array.from({ length: 7 }, (_, indice) => somarDias(chave, indice - 3));
}

/**
 * O primeiro dia do mês.
 * @param {number} ano
 * @param {number} mes de 1 a 12
 * @returns {string}
 */
export function primeiroDiaDoMes(ano, mes) {
  return chaveDaRegua(Date.UTC(ano, mes - 1, 1));
}

/**
 * O último dia do mês.
 * @param {number} ano
 * @param {number} mes de 1 a 12
 * @returns {string}
 */
export function ultimoDiaDoMes(ano, mes) {
  // O dia 0 do mês seguinte é o último deste.
  return chaveDaRegua(Date.UTC(ano, mes, 0));
}

/**
 * A grade do mês para um calendário: as semanas inteiras que vão da semana
 * do dia 1 à semana do último dia (4 a 6 semanas de 7 chaves). Os dias dos
 * meses vizinhos que completam as semanas entram também.
 * @param {number} ano
 * @param {number} mes de 1 a 12
 * @param {0|1} [primeiroDia]
 * @returns {string[][]}
 */
export function gradeDoMes(ano, mes, primeiroDia = 1) {
  const fim = ultimoDiaDoMes(ano, mes);
  const semanas = [];
  for (let inicio = inicioDaSemana(primeiroDiaDoMes(ano, mes), primeiroDia); inicio <= fim; inicio = somarDias(inicio, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, indice) => somarDias(inicio, indice)));
  }
  return semanas;
}

/**
 * Diz se um valor é uma hora "HH:MM" entre 00:00 e 23:59.
 * @param {unknown} valor
 * @returns {boolean}
 */
export function ehHora(valor) {
  return typeof valor === 'string' && FORMATO_DA_HORA.test(valor);
}

/**
 * O instante local do dia `chave` na hora `hora`.
 * @param {string} chave
 * @param {string} hora "HH:MM"
 * @returns {Date}
 */
export function instante(chave, hora) {
  const [, horas, minutos] = FORMATO_DA_HORA.exec(hora);
  const data = dataDe(chave);
  data.setHours(Number(horas), Number(minutos), 0, 0);
  return data;
}
