/**
 * plantao.js — as perguntas que a tela e o widget fazem à escala: quem está
 * de sobreaviso agora, desde quando, até quando, quem vem depois; a semana e o
 * mês para desenhar; quantos dias cada um tem no mês; os próximos plantões de
 * uma pessoa.
 *
 * O DIA DE SOBREAVISO
 * -------------------
 * O dia D vai de D na hora da passagem até D + 1 na mesma hora. Com passagem
 * às 08:00, às 07:59 de sábado quem responde ainda é o escalado da sexta.
 * Dia sem registro é dia sem ninguém, e "ninguém" também forma bloco: a
 * pergunta "até quando" vale para ele do mesmo jeito.
 *
 * Um dia acaba na passagem do dia seguinte (fimDoDia), e não à meia-noite:
 * diaEncerrado pergunta se esse instante já chegou. Só o app pergunta isso; o
 * widget não, e por isso não há vetor nem Java para ele.
 *
 * BLOCO E LIMITE
 * --------------
 * Um bloco é a sequência de dias seguidos com a mesma pessoa. As procuras
 * para trás e para a frente param em `limite` dias (62, dois meses): uma
 * escala vazia no futuro não faz a tela percorrer anos.
 *
 * O widget Android repete estas regras em Java (android/, Plantao.java); os
 * vetores de tools/gen_vetores.mjs conferem que as duas respondem igual.
 *
 * Domínio puro: o "agora" chega por parâmetro.
 */
import { chaveDe, diasCentrados, diasDaSemana, gradeDoMes, instante, primeiroDiaDoMes, somarDias, ultimoDiaDoMes } from './datas.js';

/** Quantos dias as procuras andam, para trás e para a frente, no máximo. */
export const LIMITE_PADRAO = 62;

/**
 * A pessoa escalada num dia, ou null.
 * @param {object} documento
 * @param {string} chave
 * @returns {string|null}
 */
export function pessoaDoDia(documento, chave) {
  return documento.dias[chave]?.p ?? null;
}

/**
 * O dia de sobreaviso que contém o instante.
 * @param {Date} agora
 * @param {string} horaPassagem "HH:MM"
 * @returns {string} a chave do dia
 */
export function diaDePlantao(agora, horaPassagem) {
  const hoje = chaveDe(agora);
  return agora < instante(hoje, horaPassagem) ? somarDias(hoje, -1) : hoje;
}

/**
 * O instante em que o dia de sobreaviso acaba: a passagem do dia seguinte.
 * @param {string} dia a chave do dia
 * @param {string} horaPassagem "HH:MM"
 * @returns {Date}
 */
export function fimDoDia(dia, horaPassagem) {
  return instante(somarDias(dia, 1), horaPassagem);
}

/**
 * Diz se o dia de sobreaviso já acabou. Conta o dia de plantão, e não o do
 * calendário: com a passagem às 08:00, o dia 3 só se encerra às 08:00 do dia 4,
 * e às 03:00 do dia 4 quem responde ainda é o escalado do dia 3.
 * @param {string} dia a chave do dia
 * @param {Date} agora
 * @param {string} horaPassagem "HH:MM"
 * @returns {boolean}
 */
export function diaEncerrado(dia, agora, horaPassagem) {
  return agora >= fimDoDia(dia, horaPassagem);
}

/**
 * Quem está de sobreaviso no instante, e o bloco em que ele está.
 *
 * @param {object} documento
 * @param {Date} agora
 * @param {{horaPassagem: string, limite?: number}} opcoes
 * @returns {{dia: string, pessoa: string|null, desde: string, ate: string|null, fimEm: Date|null, proxima: string|null}}
 *   `desde`: o primeiro dia do bloco (no máximo `limite` dias para trás);
 *   `ate`: o primeiro dia depois do bloco, quando o celular muda de mão
 *   (null se não muda nos próximos `limite` dias); `fimEm`: o instante dessa
 *   passagem; `proxima`: quem recebe o celular nela.
 */
export function plantaoAgora(documento, agora, { horaPassagem, limite = LIMITE_PADRAO }) {
  const dia = diaDePlantao(agora, horaPassagem);
  const pessoa = pessoaDoDia(documento, dia);

  let desde = dia;
  for (let passo = 1; passo <= limite; passo += 1) {
    const anterior = somarDias(dia, -passo);
    if (pessoaDoDia(documento, anterior) !== pessoa) break;
    desde = anterior;
  }

  let ate = null;
  for (let passo = 1; passo <= limite; passo += 1) {
    const seguinte = somarDias(dia, passo);
    if (pessoaDoDia(documento, seguinte) !== pessoa) {
      ate = seguinte;
      break;
    }
  }

  return {
    dia,
    pessoa,
    desde,
    ate,
    fimEm: ate ? instante(ate, horaPassagem) : null,
    proxima: ate ? pessoaDoDia(documento, ate) : null,
  };
}

/** Diz se o celular muda de mão no começo do dia: alguém novo assume. */
function haTroca(documento, chave, pessoa) {
  return pessoa !== null && pessoa !== pessoaDoDia(documento, somarDias(chave, -1));
}

/**
 * Os sete dias da semana que contém `chave`, para desenhar.
 * @param {object} documento
 * @param {string} chave um dia da semana pedida
 * @param {string} hoje a chave de hoje (dia de calendário), para o destaque
 * @param {0|1} [primeiroDia]
 * @returns {Array<{chave: string, pessoa: string|null, hoje: boolean, troca: boolean}>}
 */
export function semana(documento, chave, hoje, primeiroDia = 1) {
  return diasDaSemana(chave, primeiroDia).map((dia) => {
    const pessoa = pessoaDoDia(documento, dia);
    return { chave: dia, pessoa, hoje: dia === hoje, troca: haTroca(documento, dia, pessoa) };
  });
}

/**
 * Sete dias seguidos com `centro` no meio, para a faixa da tela inicial.
 * @param {object} documento
 * @param {string} centro a chave do dia central
 * @param {string} hoje a chave de hoje (dia de calendário), para o destaque
 * @returns {Array<{chave: string, pessoa: string|null, hoje: boolean, troca: boolean}>}
 */
export function semanaCentrada(documento, centro, hoje) {
  return diasCentrados(centro).map((dia) => {
    const pessoa = pessoaDoDia(documento, dia);
    return { chave: dia, pessoa, hoje: dia === hoje, troca: haTroca(documento, dia, pessoa) };
  });
}

/**
 * A grade do mês para o calendário: semanas inteiras, com os dias dos meses
 * vizinhos marcados como de fora.
 * @param {object} documento
 * @param {number} ano
 * @param {number} mes de 1 a 12
 * @param {string} hoje
 * @param {0|1} [primeiroDia]
 * @returns {Array<Array<{chave: string, pessoa: string|null, doMes: boolean, hoje: boolean, troca: boolean}>>}
 */
export function mes(documento, ano, mes, hoje, primeiroDia = 1) {
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}-`;
  return gradeDoMes(ano, mes, primeiroDia).map((dias) => dias.map((dia) => {
    const pessoa = pessoaDoDia(documento, dia);
    return { chave: dia, pessoa, doMes: dia.startsWith(prefixo), hoje: dia === hoje, troca: haTroca(documento, dia, pessoa) };
  }));
}

/**
 * Quantos dias do mês cada pessoa tem, e quantos ficaram sem ninguém.
 * Pessoa sem dia nenhum não aparece.
 * @param {object} documento
 * @param {number} ano
 * @param {number} mes de 1 a 12
 * @returns {{porPessoa: Record<string, number>, semNinguem: number}}
 */
export function contagemDoMes(documento, ano, mes) {
  const porPessoa = {};
  let semNinguem = 0;
  const fim = ultimoDiaDoMes(ano, mes);
  for (let dia = primeiroDiaDoMes(ano, mes); dia <= fim; dia = somarDias(dia, 1)) {
    const pessoa = pessoaDoDia(documento, dia);
    if (pessoa === null) semNinguem += 1;
    else porPessoa[pessoa] = (porPessoa[pessoa] ?? 0) + 1;
  }
  return { porPessoa, semNinguem };
}

/**
 * Os próximos blocos de uma pessoa numa janela que começa em `desde`. Um bloco
 * que começou antes da janela conta a partir de `desde`; um que passa do fim
 * dela termina no fim dela.
 * @param {object} documento
 * @param {string} pessoa
 * @param {string} desde
 * @param {{limite?: number, maximo?: number}} [opcoes] `limite`: tamanho da
 *   janela em dias; `maximo`: quantos blocos devolver
 * @returns {Array<{inicio: string, fim: string, dias: number}>}
 */
export function proximosPlantoes(documento, pessoa, desde, { limite = LIMITE_PADRAO, maximo = 3 } = {}) {
  const blocos = [];
  let atual = null;
  for (let passo = 0; passo < limite; passo += 1) {
    const dia = somarDias(desde, passo);
    if (pessoaDoDia(documento, dia) === pessoa) {
      if (atual) {
        atual.fim = dia;
        atual.dias += 1;
      } else {
        if (blocos.length === maximo) break;
        atual = { inicio: dia, fim: dia, dias: 1 };
        blocos.push(atual);
      }
    } else {
      atual = null;
    }
  }
  return blocos;
}
