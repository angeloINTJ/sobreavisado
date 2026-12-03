/**
 * edicao.js — as edições da escala: atribuir e trocar dias, passar dias de
 * uma pessoa para outra, ficar com um dia vazio, cadastrar, remover, tirar do
 * revezamento e reordenar pessoas, e gravar os ajustes e o modelo.
 *
 * TRÊS REGRAS
 * -----------
 *   1. Toda edição devolve um documento novo; o recebido nunca muda.
 *   2. Só o registro que mudou recebe o carimbo {t, por}. Um registro
 *      carimbado sem ter mudado venceria, na mesclagem, a edição de verdade
 *      que outro aparelho fez ao mesmo tempo.
 *   3. O carimbo vem pronto de quem chama (o relógio não entra no domínio);
 *      proximoCarimbo diz como montá-lo para ele nunca andar para trás.
 *
 * O DIA ACABA NA PASSAGEM
 * -----------------------
 * ficarComDia e tirarDoRevezamento olham o fim do dia de plantão
 * (plantao.js, diaEncerrado), e não a virada do calendário: com a passagem às
 * 08:00, às 03:00 de sexta o dia de quinta ainda está em curso. As duas são
 * decisões, como as de pedidos.js, e devolvem `{documento, motivo}`: com
 * `motivo` null o documento é o novo (ou o mesmo, se nada mudou); com uma
 * frase da tela, nada foi gravado e o documento é o mesmo que entrou.
 * tirarDoRevezamento nunca recusa, e o motivo dela é sempre null: o formato é
 * o mesmo para a tela tratar as decisões de um jeito só.
 */
import { motivoDaAusencia } from './ausencias.js';
import { ehChave, somarDias } from './datas.js';
import { ajustesDe, nomeDe, pessoasAtivas } from './escala.js';
import { diaEncerrado } from './plantao.js';
import { diaCurto, maiuscula } from './textos.js';

/**
 * O carimbo da próxima gravação: o relógio do aparelho, mas nunca menor que
 * o maior carimbo já visto mais um. Um celular com a hora atrasada não faz
 * uma edição nova perder para uma velha.
 * @param {number} ultimo o maior carimbo conhecido (escala.maiorCarimbo)
 * @param {number} agoraMs o relógio do aparelho, em milissegundos
 * @param {string} por o identificador do aparelho
 * @returns {{t: number, por: string}}
 */
export function proximoCarimbo(ultimo, agoraMs, por) {
  return { t: Math.max(agoraMs, ultimo + 1), por };
}

/** A pessoa de um dia, com dia sem registro valendo null. */
function pessoaDe(documento, chave) {
  return documento.dias[chave]?.p ?? null;
}

/**
 * Põe uma pessoa (ou ninguém) em cada dia da lista.
 * @param {object} documento
 * @param {string[]} chaves
 * @param {string|null} pessoa
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 * @throws {TypeError} se alguma chave não é um dia que existe
 */
export function atribuirDias(documento, chaves, pessoa, carimbo) {
  const dias = { ...documento.dias };
  for (const chave of chaves) {
    if (!ehChave(chave)) throw new TypeError(`Dia inválido: ${chave}`);
    dias[chave] = { p: pessoa, t: carimbo.t, por: carimbo.por };
  }
  return { ...documento, dias };
}

/**
 * Troca as pessoas de dois dias. Sem diferença entre eles, nada é carimbado.
 * @param {object} documento
 * @param {string} a
 * @param {string} b
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 */
export function trocarDias(documento, a, b, carimbo) {
  const [pessoaA, pessoaB] = [pessoaDe(documento, a), pessoaDe(documento, b)];
  if (a === b || pessoaA === pessoaB) return { ...documento };
  return {
    ...documento,
    dias: {
      ...documento.dias,
      [a]: { p: pessoaB, t: carimbo.t, por: carimbo.por },
      [b]: { p: pessoaA, t: carimbo.t, por: carimbo.por },
    },
  };
}

/**
 * Passa os dias de uma pessoa para outra num intervalo (férias, cobertura).
 * @param {object} documento
 * @param {string} de
 * @param {string|null} para
 * @param {string} inicio primeiro dia, inclusive
 * @param {string} fim último dia, inclusive
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, quantos: number}}
 */
export function passarDias(documento, de, para, inicio, fim, carimbo) {
  if (de === para) return { documento: { ...documento }, quantos: 0 };
  const dias = { ...documento.dias };
  let quantos = 0;
  for (let chave = inicio; chave <= fim; chave = somarDias(chave, 1)) {
    if (pessoaDe(documento, chave) === de) {
      dias[chave] = { p: para, t: carimbo.t, por: carimbo.por };
      quantos += 1;
    }
  }
  return { documento: { ...documento, dias }, quantos };
}

/** A posição seguinte à última pessoa ativa, sem contar `id`. */
function proximaOrdem(documento, id) {
  const ordens = Object.entries(documento.pessoas)
    .filter(([outro, pessoa]) => outro !== id && !pessoa.removida)
    .map(([, pessoa]) => pessoa.ordem);
  return ordens.length ? Math.max(...ordens) + 1 : 0;
}

/**
 * Cadastra ou atualiza uma pessoa. O que não vier em `dados` fica como estava;
 * `foto: null` apaga a foto. Uma pessoa nova, ou removida que volta, entra no
 * fim da ordem do rodízio.
 * @param {object} documento
 * @param {string} id
 * @param {{nome?: string, telefone?: string, foto?: string|null}} dados
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 */
export function salvarPessoa(documento, id, dados, carimbo) {
  // Object.hasOwn: um id vindo da URL, como "constructor", não acha o que todo objeto herda.
  const anterior = Object.hasOwn(documento.pessoas, id) ? documento.pessoas[id] : undefined;
  const pessoa = {
    nome: dados.nome ?? anterior?.nome ?? '',
    telefone: dados.telefone ?? anterior?.telefone ?? '',
    foto: dados.foto !== undefined ? dados.foto : (anterior?.foto ?? null),
    ordem: anterior && !anterior.removida ? anterior.ordem : proximaOrdem(documento, id),
    removida: false,
    t: carimbo.t,
    por: carimbo.por,
  };
  return { ...documento, pessoas: { ...documento.pessoas, [id]: pessoa } };
}

/**
 * Tira uma pessoa do revezamento. Ela continua no documento, marcada como
 * removida e sem foto nem telefone, para a mesclagem não a trazer de volta e
 * para os dias passados ainda mostrarem o nome. Os dias não mudam: quem chama
 * decide o que fazer com os dias futuros dela.
 * @param {object} documento
 * @param {string} id
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 */
export function removerPessoa(documento, id, carimbo) {
  const anterior = Object.hasOwn(documento.pessoas, id) ? documento.pessoas[id] : undefined;
  if (!anterior) return { ...documento };
  const pessoa = { ...anterior, telefone: '', foto: null, removida: true, t: carimbo.t, por: carimbo.por };
  return { ...documento, pessoas: { ...documento.pessoas, [id]: pessoa } };
}

/**
 * Grava a ordem do rodízio. Só quem muda de posição recebe o carimbo.
 * @param {object} documento
 * @param {string[]} ids na ordem nova
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 */
export function reordenarPessoas(documento, ids, carimbo) {
  const pessoas = { ...documento.pessoas };
  ids.forEach((id, posicao) => {
    const pessoa = pessoas[id];
    if (pessoa && pessoa.ordem !== posicao) pessoas[id] = { ...pessoa, ordem: posicao, t: carimbo.t, por: carimbo.por };
  });
  return { ...documento, pessoas };
}

/**
 * Grava os ajustes da escala.
 * @param {object} documento
 * @param {{horaPassagem: string, primeiroDia: 0|1}} ajustes
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 */
export function salvarAjustes(documento, { horaPassagem, primeiroDia }, carimbo) {
  return { ...documento, ajustes: { horaPassagem, primeiroDia, t: carimbo.t, por: carimbo.por } };
}

/**
 * Grava o modelo de semana (sem aplicá-lo: isso é modelo.aplicarModelo).
 * @param {object} documento
 * @param {{semana: Array<string|null>, girar: boolean, ancora: string}} modelo
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo
 */
export function salvarModelo(documento, { semana, girar, ancora }, carimbo) {
  return { ...documento, modelo: { semana: [...semana], girar, ancora, t: carimbo.t, por: carimbo.por } };
}

/**
 * A pessoa fica com um dia vazio (sem registro, ou com o registro de ninguém).
 * Só em dia que não acabou, para quem está no revezamento e não está ausente
 * nesse dia. Só esse dia é carimbado. Quem pede o dia é quem está ausente, e a
 * recusa fala com ele: "Você marcou férias em dom, 6 de dez. Cancele a
 * ausência para ficar com o dia."
 * @param {object} documento
 * @param {string} pessoa quem fica com o dia: o "eu" do aparelho
 * @param {string} dia a chave do dia
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function ficarComDia(documento, pessoa, dia, agora, carimbo) {
  const recusa = (motivo) => ({ documento, motivo });
  if (!ehChave(dia)) return recusa('Escolha um dia do calendário.');
  if (!pessoasAtivas(documento).some((ativa) => ativa.id === pessoa)) return recusa('Escolha quem usa este aparelho.');
  const doDia = maiuscula(diaCurto(dia));
  if (diaEncerrado(dia, agora, ajustesDe(documento).horaPassagem)) return recusa(`${doDia} já passou.`);
  const dono = pessoaDe(documento, dia);
  if (dono !== null) return recusa(`${doDia} já é de ${nomeDe(documento, dono)}.`);
  const ausencia = motivoDaAusencia(documento, pessoa, dia, pessoa);
  if (ausencia) return recusa(`${ausencia} Cancele a ausência para ficar com o dia.`);
  return { documento: atribuirDias(documento, [dia], pessoa, carimbo), motivo: null };
}

/**
 * Tira uma pessoa do revezamento: esvazia os dias dela que ainda não acabaram
 * e a marca como removida (removerPessoa). O dia que já acabou fica com o
 * nome dela, como a história. Quem não existe, ou já saiu e não tem dia a
 * esvaziar, devolve o próprio documento. O id pode vir da barra de endereço
 * (#/pessoas/<id>), e "constructor" ou "__proto__" não são pessoas.
 * @param {object} documento
 * @param {string} id
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: null}} documento novo, ou o recebido quando nada muda; nunca recusa
 */
export function tirarDoRevezamento(documento, id, agora, carimbo) {
  if (!Object.hasOwn(documento.pessoas, id)) return { documento, motivo: null };
  const { horaPassagem } = ajustesDe(documento);
  const futuros = Object.entries(documento.dias)
    .filter(([dia, registro]) => registro.p === id && !diaEncerrado(dia, agora, horaPassagem))
    .map(([dia]) => dia);
  const esvaziado = futuros.length ? atribuirDias(documento, futuros, null, carimbo) : documento;
  // Quem já tinha saído não é carimbado de novo: o cadastro não mudou, e sem dia a esvaziar nada muda.
  return { documento: documento.pessoas[id].removida ? esvaziado : removerPessoa(esvaziado, id, carimbo), motivo: null };
}
