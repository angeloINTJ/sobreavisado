/**
 * textos.js — como datas, prazos, nomes e saldos aparecem na tela.
 *
 * Escrito à mão, e não com Intl.DateTimeFormat, por dois motivos: o formato
 * de "sex, 4 de dez" muda entre versões de navegador (com e sem ponto, com e
 * sem "de"), e a tela precisa dele igual em todo aparelho, porque cabe ou não
 * cabe numa célula do calendário; e o teste precisa de uma resposta só.
 *
 * Tudo em minúsculas, para entrar no meio de uma frase; `maiuscula` resolve o
 * começo de frase (ANGULO.md §7: caixa de sentença, nunca caixa alta).
 */
import { chaveDe, dataDe, diaDaSemana, diasEntre, somarDias } from './datas.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** Os dias da semana em três letras, como no cabeçalho do calendário (0 = domingo). */
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** As partes de uma chave, em números. */
function partes(chave) {
  const [ano, mes, dia] = chave.split('-').map(Number);
  return { ano, mes, dia };
}

/**
 * A primeira letra em maiúscula, para começar uma frase.
 * @param {string} texto
 * @returns {string}
 */
export function maiuscula(texto) {
  return texto ? texto[0].toLocaleUpperCase('pt-BR') + texto.slice(1) : texto;
}

/**
 * O título de um mês: "Dezembro de 2026".
 * @param {number} ano
 * @param {number} mes de 1 a 12
 * @returns {string}
 */
export function tituloDoMes(ano, mes) {
  return `${maiuscula(MESES[mes - 1])} de ${ano}`;
}

/**
 * "sex, 4 de dez".
 * @param {string} chave
 * @returns {string}
 */
export function diaCurto(chave) {
  const { mes, dia } = partes(chave);
  return `${DIAS_CURTOS[diaDaSemana(chave)]}, ${dia} de ${MESES_CURTOS[mes - 1]}`;
}

/**
 * "sexta, 4 de dezembro".
 * @param {string} chave
 * @returns {string}
 */
export function diaLongo(chave) {
  const { mes, dia } = partes(chave);
  return `${DIAS[diaDaSemana(chave)]}, ${dia} de ${MESES[mes - 1]}`;
}

/** "08:00". */
function hora(data) {
  return `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;
}

/**
 * Data e hora curtas e determinísticas: "06/12/2026 às 14:30".
 * @param {Date} data
 * @returns {string}
 */
export function dataHoraCurta(data) {
  return `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}/${data.getFullYear()} às ${hora(data)}`;
}

/**
 * Quando o celular muda de mão, do jeito que se fala: "hoje às 18:00",
 * "amanhã às 08:00", "segunda às 08:00" (na próxima semana) ou a data.
 * @param {Date} quando
 * @param {Date} agora
 * @returns {string}
 */
export function quandoMuda(quando, agora) {
  const chave = chaveDe(quando);
  const distancia = diasEntre(chaveDe(agora), chave);
  if (distancia === 0) return `hoje às ${hora(quando)}`;
  if (distancia === 1) return `amanhã às ${hora(quando)}`;
  if (distancia > 1 && distancia < 7) return `${DIAS[diaDaSemana(chave)]} às ${hora(quando)}`;
  return `${diaCurto(chave)}, às ${hora(quando)}`;
}

/** "1 dia", "2 dias". */
function contar(quantidade, singular, plural) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

/**
 * Daqui a quanto tempo, com as duas maiores unidades e sem unidade zerada:
 * "em 2 dias e 4 horas", "em 3 horas e 20 minutos", "em 15 minutos".
 * @param {Date} quando
 * @param {Date} agora
 * @returns {string}
 */
export function emQuantoTempo(quando, agora) {
  const minutos = Math.floor((quando.getTime() - agora.getTime()) / 60_000);
  if (minutos < 1) return 'em menos de 1 minuto';
  const [dias, horas, resto] = [Math.floor(minutos / 1440), Math.floor((minutos % 1440) / 60), minutos % 60];
  const pedacos = dias > 0
    ? [contar(dias, 'dia', 'dias'), horas > 0 && contar(horas, 'hora', 'horas')]
    : [horas > 0 && contar(horas, 'hora', 'horas'), resto > 0 && contar(resto, 'minuto', 'minutos')];
  return `em ${pedacos.filter(Boolean).join(' e ')}`;
}

/**
 * Um intervalo de dias: "sáb, 5 de dez", "sáb, 5 a seg, 7 de dez" ou
 * "qua, 30 de dez a sex, 1 de jan".
 * @param {string} inicio
 * @param {string} fim
 * @returns {string}
 */
export function intervaloDeDias(inicio, fim) {
  if (inicio === fim) return diaCurto(inicio);
  const [a, b] = [partes(inicio), partes(fim)];
  if (a.ano === b.ano && a.mes === b.mes) {
    return `${DIAS_CURTOS[diaDaSemana(inicio)]}, ${a.dia} a ${diaCurto(fim)}`;
  }
  return `${diaCurto(inicio)} a ${diaCurto(fim)}`;
}

/** Os tipos de ausência, escritos para o meio de uma frase. */
const NOMES_DOS_TIPOS = { ferias: 'férias', indisponivel: 'indisponível' };

/**
 * O tipo de uma ausência como se escreve no meio de uma frase: "férias",
 * "indisponível" (no começo dela, `maiuscula`). Um tipo que o app não conhece
 * volta como veio, em vez de sumir da tela.
 * @param {string} tipo
 * @returns {string}
 */
export function tipoDeAusencia(tipo) {
  return Object.hasOwn(NOMES_DOS_TIPOS, tipo) ? NOMES_DOS_TIPOS[tipo] : String(tipo);
}

/**
 * Junta dias seguidos em blocos, para listar "ter, 8 a qua, 9 de dez" em vez de
 * um dia por linha. A entrada pode vir fora de ordem e com repetidos; o dia 31
 * e o dia 1 do mês seguinte são seguidos.
 * @param {string[]} chaves
 * @returns {Array<{inicio: string, fim: string, dias: number}>} em ordem
 */
export function agruparDias(chaves) {
  const blocos = [];
  for (const chave of [...new Set(chaves)].sort()) {
    const ultimo = blocos.at(-1);
    if (ultimo && somarDias(ultimo.fim, 1) === chave) {
      ultimo.fim = chave;
      ultimo.dias += 1;
    } else {
      blocos.push({ inicio: chave, fim: chave, dias: 1 });
    }
  }
  return blocos;
}

/**
 * Partes numa frase: "a", "a e b". A partir de três, o ponto e vírgula separa
 * ("a; b e c"), porque cada dia já tem uma vírgula ("sex, 4 de dez").
 */
function juntarComPontoEVirgula(partes) {
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join('; ')} e ${partes.at(-1)}`;
}

/**
 * Os dias numa frase. Os seguidos viram um intervalo ("sex, 4 a dom, 6 de
 * dez"); o que não é seguido entra à parte: "sex, 4 de dez e dom, 6 de dez",
 * e de três partes em diante "sex, 4 de dez; dom, 6 de dez e ter, 8 de dez".
 * A ordem e os repetidos não contam (agruparDias). As mensagens do WhatsApp e
 * as frases da proposta listam dias por aqui.
 * @param {string[]} chaves
 * @returns {string} '' sem dia nenhum
 */
export function listarDias(chaves) {
  return juntarComPontoEVirgula(agruparDias(chaves).map((bloco) => intervaloDeDias(bloco.inicio, bloco.fim)));
}

/**
 * Nomes numa frase: "Carla", "Bruno e Carla", "Ana, Bruno e Carla".
 * @param {string[]} nomes
 * @returns {string} '' sem nome nenhum
 */
export function listarNomes(nomes) {
  if (nomes.length <= 1) return nomes[0] ?? '';
  return `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
}

/**
 * Quem ainda falta aceitar a escala de um mês, com o verbo no número certo:
 * "Falta Carla aceitar a escala de janeiro.", "Falta Bruno e Carla aceitarem
 * a escala de janeiro.".
 * @param {string[]} nomes um ou mais, como se escrevem na frase
 * @param {string} doMes o nome do mês no meio da frase: "janeiro"
 * @returns {string}
 */
export function fraseDeQuemFalta(nomes, doMes) {
  return `Falta ${listarNomes(nomes)} ${nomes.length === 1 ? 'aceitar' : 'aceitarem'} a escala de ${doMes}.`;
}

/**
 * A frase de quem tem sobreaviso em dia de ausência: "Você tem 2 dias de
 * sobreaviso durante as suas ausências." Com um dia só, tudo vai para o
 * singular: "Você tem 1 dia de sobreaviso durante a sua ausência."
 * @param {number} dias quantos dias de sobreaviso caem numa ausência (1 ou mais)
 * @returns {string}
 */
export function fraseDoConflito(dias) {
  return `Você tem ${contar(dias, 'dia', 'dias')} de sobreaviso durante ${dias === 1 ? 'a sua ausência' : 'as suas ausências'}.`;
}

/**
 * Quantos décimos de dia há num valor em 1/unidade de dia, sem o sinal,
 * arredondados à casa mais perto (a metade sobe). Só com inteiros: o valor e a
 * unidade são inteiros (justica.js), e a conta não passa por vírgula
 * flutuante, que poderia arredondar uma metade exata para baixo.
 */
function decimosDeDia(valor, unidade) {
  if (!Number.isInteger(valor) || !Number.isInteger(unidade) || unidade < 1) {
    throw new TypeError(`Saldo inválido: ${String(valor)} em 1/${String(unidade)} de dia`);
  }
  return Math.floor((20 * Math.abs(valor) + unidade) / (2 * unidade));
}

/**
 * Um número de dias, sem o sinal e com uma casa: "4 dias", "1 dia", "0,5
 * dia", "3,5 dias". O plural vale a partir de 2 e no zero ("0 dias"); de
 * 0,1 a 1,9 fica no singular ("1,5 dia"), como se fala.
 * @param {number} valor inteiro, em 1/unidade de dia
 * @param {number} unidade inteiro positivo: quantas partes tem um dia
 * @returns {string}
 * @throws {TypeError} se o valor ou a unidade não são inteiros, ou a unidade não é positiva
 */
export function quantosDias(valor, unidade) {
  const decimos = decimosDeDia(valor, unidade);
  const numero = decimos % 10 === 0 ? String(decimos / 10) : `${Math.floor(decimos / 10)},${decimos % 10}`;
  return `${numero} ${decimos === 0 || decimos >= 20 ? 'dias' : 'dia'}`;
}

/**
 * Um saldo da justiça da escala numa frase (o painel do construtor):
 * "em dia", "1,5 dia a mais", "2 dias a menos". O saldo positivo quer dizer
 * que a pessoa ficou com mais dias que a parte justa. Arredondado a uma casa,
 * o que dá zero é "em dia", dos dois lados.
 * @param {number} saldo inteiro, em 1/unidade de dia (justica.js, balancoDoMes)
 * @param {number} unidade inteiro positivo
 * @returns {string}
 * @throws {TypeError} se o saldo ou a unidade não são inteiros, ou a unidade não é positiva
 */
export function fraseDoSaldo(saldo, unidade) {
  if (decimosDeDia(saldo, unidade) === 0) return 'em dia';
  return `${quantosDias(saldo, unidade)} ${saldo > 0 ? 'a mais' : 'a menos'}`;
}

/**
 * Quando foi a última sincronia: "agora há pouco", "hoje às 09:05",
 * "ontem às 22:00" ou "28/11 às 07:00".
 * @param {Date} quando
 * @param {Date} agora
 * @returns {string}
 */
export function quandoSincronizou(quando, agora) {
  if (agora.getTime() - quando.getTime() < 60_000) return 'agora há pouco';
  const chave = chaveDe(quando);
  if (chave === chaveDe(agora)) return `hoje às ${hora(quando)}`;
  if (chave === somarDias(chaveDe(agora), -1)) return `ontem às ${hora(quando)}`;
  const data = dataDe(chave);
  return `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)} às ${hora(quando)}`;
}

/**
 * O primeiro nome, para onde o espaço é curto.
 * @param {string} nome
 * @returns {string}
 */
export function primeiroNome(nome) {
  return String(nome ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * As iniciais do primeiro e do último nome, para o avatar sem foto.
 * @param {string} nome
 * @returns {string} uma ou duas letras; "?" sem nome
 */
export function iniciais(nome) {
  const palavras = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return '?';
  const letras = palavras.length > 1 ? palavras[0][0] + palavras.at(-1)[0] : palavras[0][0];
  return letras.toLocaleUpperCase('pt-BR');
}
