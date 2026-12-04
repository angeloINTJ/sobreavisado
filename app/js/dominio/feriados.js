/**
 * feriados.js — os feriados da escala: os que o código sabe por regra e os
 * que os usuários ligam, desligam e acrescentam.
 *
 * POR REGRA, E NÃO POR LISTA
 * --------------------------
 * Os feriados nacionais, o do Rio Grande do Sul e os de Montenegro valem para
 * qualquer ano: uns têm data fixa, e Carnaval, Paixão de Cristo e Corpus
 * Christi andam com a Páscoa (`pascoa`). O documento não guarda uma lista por
 * ano: guarda só o que os usuários mudam, em `documento.feriados`, um
 * registro por dia,
 *
 *   {"AAAA-MM-DD": {nome, ativo, t, por}}
 *
 * e `feriadosEntre` monta a lista de um intervalo juntando a regra e os
 * registros:
 *   - `ativo: true` acrescenta um feriado (tipo "marcado") num dia que
 *     nenhuma regra cobre, ou religa o embutido do dia;
 *   - `ativo: false` desliga o embutido do dia, ou remove o acrescentado. O
 *     registro fica, como lápide: sem ele a mesclagem traria o feriado de
 *     volta de uma cópia velha (como em pessoas e em ausências);
 *   - num dia embutido o registro só liga e desliga: o nome e o tipo vêm da
 *     regra, e o nome do registro não conta.
 * Sem registro, o embutido está ligado. Um acrescentado sem nome não conta:
 * gravarFeriado não o grava, mas a normalização guarda o registro de um
 * documento de fora com o nome vazio.
 *
 * Um documento sem a coleção (o formato 2) vale como sem registro nenhum:
 * tudo aqui lê `documento.feriados ?? {}`. A chave de um registro só conta se
 * é um dia que existe (ehChave) e se o documento a tem como própria
 * (Object.hasOwn): um id vindo de fora, como "constructor", não acha o que
 * todo objeto herda.
 *
 * DUAS REGRAS NO MESMO DIA
 * ------------------------
 * Viram um feriado só, com os nomes juntos (na ordem da tabela REGRAS) e o
 * tipo mais amplo (nacional, depois estadual, depois municipal): um dia, uma
 * linha na lista, um registro que o liga e desliga. Só se encontram a Paixão
 * de Cristo e Tiradentes (21/4, quando a Páscoa cai em 23/4, como em 2000) e
 * Corpus Christi e São João Batista (24/6, quando a Páscoa cai em 25/4, como
 * em 2038); os testes conferem, de 1583 a 2299, que não há outro encontro.
 *
 * AS FONTES
 * ---------
 * Nacionais: as leis federais 662/1949 (na redação da Lei 10.607/2002),
 * 6.802/1980 (12/10), 9.093/1995 (os feriados religiosos e a Paixão de Cristo)
 * e 14.759/2023 (20/11).
 *
 * Estadual: o 20/9 é feriado estadual do Rio Grande do Sul. A lei estadual
 * não foi conferida, e por isso não está citada.
 *
 * Municipais de Montenegro: o calendário oficial de eventos de 2026 da
 * prefeitura (Decreto municipal nº 10.884/2025) celebra os 153 anos de
 * emancipação em 5/5 e chama São João Batista de padroeiro do município.
 * Carnaval, Corpus Christi e 24/6 foram confirmados pelos usuários em
 * 2026-12-03 como feriados para o sobreaviso; a lei municipal de cada um não
 * foi conferida.
 *
 * Domínio puro: sem relógio. A edição recebe o carimbo pronto (edicao.js,
 * proximoCarimbo) e, como lá, só o registro que mudou é carimbado: um
 * registro carimbado sem ter mudado venceria, na mesclagem, a edição de
 * verdade de outro aparelho.
 */
import { ehChave, somarDias } from './datas.js';
import { LIMITE_DO_NOME } from './escala.js';
import { diaCurto, listarNomes, maiuscula } from './textos.js';

/**
 * Um feriado da lista.
 * @typedef {object} Feriado
 * @property {string} dia a chave "AAAA-MM-DD"
 * @property {string} nome
 * @property {'nacional'|'estadual'|'municipal'|'marcado'} tipo "marcado" é o que os usuários acrescentaram
 * @property {boolean} embutido vem de uma regra do código, e não de um registro
 * @property {boolean} ativo conta como feriado (um embutido pode estar desligado)
 */

/**
 * As regras embutidas, todas ligadas por padrão. `mes` e `dia` dão uma data
 * fixa; `depoisDaPascoa` dá os dias a contar da Páscoa (negativo, antes dela):
 * -2 é a Sexta-feira da Paixão, -48 e -47 são a segunda e a terça de Carnaval
 * e 60 é Corpus Christi, a quinta-feira depois do domingo da Santíssima
 * Trindade. Quando duas regras caem no mesmo dia, os nomes se juntam na ordem
 * desta tabela: os nacionais, o estadual e os municipais, e em cada grupo a
 * ordem do calendário de um ano comum.
 */
const REGRAS = [
  { nome: 'Confraternização Universal', tipo: 'nacional', mes: 1, dia: 1 },
  { nome: 'Paixão de Cristo', tipo: 'nacional', depoisDaPascoa: -2 },
  { nome: 'Tiradentes', tipo: 'nacional', mes: 4, dia: 21 },
  { nome: 'Dia do Trabalho', tipo: 'nacional', mes: 5, dia: 1 },
  { nome: 'Independência do Brasil', tipo: 'nacional', mes: 9, dia: 7 },
  { nome: 'Nossa Senhora Aparecida', tipo: 'nacional', mes: 10, dia: 12 },
  { nome: 'Finados', tipo: 'nacional', mes: 11, dia: 2 },
  { nome: 'Proclamação da República', tipo: 'nacional', mes: 11, dia: 15 },
  { nome: 'Consciência Negra', tipo: 'nacional', mes: 11, dia: 20 },
  { nome: 'Natal', tipo: 'nacional', mes: 12, dia: 25 },
  { nome: 'Revolução Farroupilha', tipo: 'estadual', mes: 9, dia: 20 },
  { nome: 'Carnaval', tipo: 'municipal', depoisDaPascoa: -48 },
  { nome: 'Carnaval', tipo: 'municipal', depoisDaPascoa: -47 },
  { nome: 'Emancipação de Montenegro', tipo: 'municipal', mes: 5, dia: 5 },
  { nome: 'Corpus Christi', tipo: 'municipal', depoisDaPascoa: 60 },
  { nome: 'São João Batista', tipo: 'municipal', mes: 6, dia: 24 },
];

/** O quanto cada tipo é amplo ao juntar duas regras: o menor número é o tipo mais amplo. */
const AMPLITUDE = { nacional: 0, estadual: 1, municipal: 2 };

/** Ordem de texto simples, igual em todo aparelho (localeCompare muda com o idioma). */
function comparar(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** A chave "AAAA-MM-DD" de um dia, com o ano em quatro dígitos. */
function chaveDoDia(ano, mes, dia) {
  return `${String(ano).padStart(4, '0')}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
}

/** O ano de uma chave que passou em ehChave. */
function anoDe(chave) {
  return Number(chave.slice(0, 4));
}

/**
 * O domingo de Páscoa de um ano, pelo algoritmo de Meeus, Jones e Butcher, que
 * vale para o calendário gregoriano: o primeiro domingo depois da primeira lua
 * cheia eclesiástica que cai em 21 de março ou depois dele. A conta é só de
 * inteiros, e o resultado cai entre 22/3 e 25/4 (os testes conferem de 1583 a
 * 2299, contra as datas conhecidas e contra a conta de Gauss).
 * @param {number} ano
 * @returns {string} "AAAA-MM-DD"
 * @throws {TypeError} se `ano` não é um inteiro cuja Páscoa cabe numa chave de dia: sem a conferência, NaN daria "NaN-NaN-NaN"
 */
export function pascoa(ano) {
  if (!Number.isInteger(ano)) throw new TypeError(`Ano inválido: ${String(ano)}`);
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const soma = h + l - 7 * m + 114;
  const chave = chaveDoDia(ano, Math.floor(soma / 31), (soma % 31) + 1);
  if (!ehChave(chave)) throw new TypeError(`Ano inválido: ${ano}`);
  return chave;
}

/**
 * Junta num feriado só as regras que caem no mesmo dia: os nomes ficam juntos,
 * na ordem em que as regras vieram e sem repetir, e o tipo é o mais amplo
 * (nacional, estadual, municipal). Está exportada para o teste prender a
 * precedência dos tipos, que nenhum ano real exercita com tipos diferentes.
 * @param {Array<{dia: string, nome: string, tipo: string}>} regras
 * @returns {Array<{dia: string, nome: string, tipo: string}>} um por dia, em ordem de dia
 */
export function juntarRegras(regras) {
  const porDia = new Map();
  for (const { dia, nome, tipo } of regras) {
    const junto = porDia.get(dia);
    if (!junto) {
      porDia.set(dia, { nomes: [nome], tipo });
      continue;
    }
    if (!junto.nomes.includes(nome)) junto.nomes.push(nome);
    if (AMPLITUDE[tipo] < AMPLITUDE[junto.tipo]) junto.tipo = tipo;
  }
  return [...porDia]
    .map(([dia, { nomes, tipo }]) => ({ dia, nome: listarNomes(nomes), tipo }))
    .sort((a, b) => comparar(a.dia, b.dia));
}

/** Os feriados embutidos de um ano, um por dia e em ordem de dia, sem olhar o documento. */
function embutidosDoAno(ano) {
  const domingoDePascoa = pascoa(ano);
  return juntarRegras(REGRAS.map(({ nome, tipo, mes, dia, depoisDaPascoa }) => ({
    dia: depoisDaPascoa === undefined ? chaveDoDia(ano, mes, dia) : somarDias(domingoDePascoa, depoisDaPascoa),
    nome,
    tipo,
  })));
}

/** O feriado embutido de um dia (uma chave que passou em ehChave), ou undefined. */
function embutidoDe(dia) {
  return embutidosDoAno(anoDe(dia)).find((regra) => regra.dia === dia);
}

/** A coleção de registros do documento: vazia no documento que ainda não a tem. */
function registrosDe(documento) {
  return documento.feriados ?? {};
}

/** O registro de um dia, ou undefined: só o que o documento tem como próprio. */
function registroDe(documento, dia) {
  const registros = registrosDe(documento);
  return Object.hasOwn(registros, dia) ? registros[dia] : undefined;
}

/** O nome como o registro o guarda: aparado, cortado em LIMITE_DO_NOME e aparado de novo (a regra do nome de uma pessoa, em escala.js). */
function nomeLimpo(valor) {
  return String(valor ?? '').trim().slice(0, LIMITE_DO_NOME).trim();
}

/**
 * Os feriados de um intervalo, em ordem de dia: os embutidos, ligados ou não
 * (`ativo` reflete o registro do dia, se houver), e os acrescentados que estão
 * ativos e têm nome. O acrescentado removido não aparece. As duas pontas entram, e o
 * intervalo pode atravessar anos. Uma ponta que não é um dia que existe, ou um
 * intervalo ao contrário, dá lista vazia.
 * @param {object} documento
 * @param {string} inicio a chave do primeiro dia
 * @param {string} fim a chave do último dia
 * @returns {Feriado[]}
 */
export function feriadosEntre(documento, inicio, fim) {
  if (!ehChave(inicio) || !ehChave(fim) || fim < inicio) return [];
  const feriados = [];
  for (let ano = anoDe(inicio); ano <= anoDe(fim); ano += 1) {
    for (const { dia, nome, tipo } of embutidosDoAno(ano)) {
      if (dia < inicio || dia > fim) continue;
      feriados.push({ dia, nome, tipo, embutido: true, ativo: registroDe(documento, dia)?.ativo !== false });
    }
  }
  const embutidos = new Set(feriados.map((feriado) => feriado.dia));
  for (const [dia, registro] of Object.entries(registrosDe(documento))) {
    if (!ehChave(dia) || dia < inicio || dia > fim || embutidos.has(dia) || registro?.ativo !== true || !registro.nome) continue;
    feriados.push({ dia, nome: String(registro.nome ?? ''), tipo: 'marcado', embutido: false, ativo: true });
  }
  return feriados.sort((a, b) => comparar(a.dia, b.dia));
}

/**
 * Os feriados de um ano, de 1/1 a 31/12 (feriadosEntre).
 * @param {object} documento
 * @param {number} ano
 * @returns {Feriado[]} vazia se `ano` não é um ano que as chaves de dia comportam
 */
export function feriadosDoAno(documento, ano) {
  const quatroDigitos = String(ano).padStart(4, '0');
  return feriadosEntre(documento, `${quatroDigitos}-01-01`, `${quatroDigitos}-12-31`);
}

/**
 * Diz se o dia é feriado: só contam os ativos.
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @returns {boolean} false para o que não é um dia que existe
 */
export function ehFeriado(documento, dia) {
  return ehChave(dia) && feriadosEntre(documento, dia, dia).some((feriado) => feriado.ativo);
}

/**
 * Confere os dados de um feriado antes de gravar. Cada campo recebe no máximo
 * uma frase.
 * @param {object} documento
 * @param {{dia: string, nome: string}} dados
 * @returns {Record<string, string>} campo -> o que fazer; vazio quando está tudo certo
 */
export function validarFeriado(documento, { dia, nome }) {
  const erros = {};
  if (!ehChave(dia)) {
    erros.dia = 'Escolha o dia do feriado.';
  } else {
    const feriado = feriadosEntre(documento, dia, dia)[0];
    const doDia = maiuscula(diaCurto(dia));
    if (feriado?.ativo) erros.dia = `${doDia} já é feriado: ${feriado.nome}.`;
    else if (feriado) erros.dia = `${doDia} já tem o feriado ${feriado.nome}, que está desligado. Ligue-o na lista.`;
  }
  const limpo = String(nome ?? '').trim();
  if (!limpo) erros.nome = 'Escreva o nome do feriado.';
  else if (limpo.length > LIMITE_DO_NOME) erros.nome = `Use até ${LIMITE_DO_NOME} letras no nome.`;
  return erros;
}

/**
 * Grava um feriado: acrescenta (`ativo: true`, num dia que nenhuma regra
 * cobre), remove o acrescentado (`ativo: false`), ou liga e desliga o embutido
 * do dia. Só o dia gravado é carimbado.
 *
 * Sem mudança de conteúdo devolve o próprio documento: nada é carimbado, e
 * quem chama pode comparar referências para saber se houve edição. Num dia
 * embutido a mudança é só ligar ou desligar, e o registro leva o nome da
 * regra (o nome recebido não conta); o acrescentado leva o nome recebido,
 * aparado e cortado em 40 letras, e a lápide do removido leva o nome dele.
 *
 * Também devolve o próprio documento, sem lançar, quando não há o que gravar:
 * um dia que não existe, um `ativo` que não é booleano ou um feriado
 * acrescentado sem nome. Quem chama confere antes, com validarFeriado, que
 * diz o porquê; um registro fora do formato seria descartado pela
 * normalização na próxima leitura.
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @param {{nome: string, ativo: boolean}} dados
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo, ou o recebido quando nada muda
 */
export function gravarFeriado(documento, dia, { nome, ativo }, carimbo) {
  if (!ehChave(dia) || typeof ativo !== 'boolean') return documento;
  const anterior = registroDe(documento, dia);
  const regra = embutidoDe(dia);
  let gravado;
  if (regra) {
    if ((anterior?.ativo !== false) === ativo) return documento;
    gravado = regra.nome;
  } else if (ativo) {
    gravado = nomeLimpo(nome);
    if (!gravado || (anterior?.ativo === true && anterior.nome === gravado)) return documento;
  } else {
    if (anterior?.ativo !== true) return documento;
    gravado = String(anterior.nome ?? '');
  }
  const registro = { nome: gravado, ativo, t: carimbo.t, por: carimbo.por };
  return { ...documento, feriados: { ...registrosDe(documento), [dia]: registro } };
}
