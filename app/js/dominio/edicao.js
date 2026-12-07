/**
 * edicao.js — as edições da escala: atribuir dias, ficar com um dia vazio,
 * cadastrar, remover, tirar do revezamento e reordenar pessoas, e gravar os
 * ajustes.
 *
 * A escala aceita (`dias`) só muda por decisão (estado.decidir): ficarComDia
 * e tirarDoRevezamento são decisões, e atribuirDias é a peça delas. Trocar e
 * passar dias entre pessoas são pedidos (pedidos.js), que só mudam a escala
 * quando a outra pessoa aceita.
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
import { PERMISSOES_DO_CONVITE } from './convite.js';
import { ehChave } from './datas.js';
import {
  EXPORTACAO_PADRAO, LIMITE_DA_FOTO, LIMITE_DO_NOME, ajustesDe, ehId, nomeDe, pessoasAtivas,
} from './escala.js';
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

/**
 * Edição direta de dias pelo modo administrador (inclusive meses passados).
 * Só carimba os dias cujo valor efetivamente mudou.
 * @param {object} documento
 * @param {Record<string, string|null>} mudancas mapa dia -> id da pessoa (ou null)
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function definirDias(documento, mudancas, carimbo) {
  const recusa = (motivo) => ({ documento, motivo });
  if (!mudancas || typeof mudancas !== 'object') return recusa('Nenhuma alteração para gravar.');
  const alterados = [];
  for (const [chave, pessoa] of Object.entries(mudancas)) {
    if (!ehChave(chave)) return recusa('Escolha dias que existam no calendário.');
    if (pessoa !== null && (typeof pessoa !== 'string' || !Object.hasOwn(documento.pessoas, pessoa))) {
      return recusa('Escolha uma pessoa cadastrada na escala.');
    }
    if (pessoaDe(documento, chave) !== pessoa) alterados.push([chave, pessoa]);
  }
  if (!alterados.length) return { documento, motivo: null };
  const dias = { ...documento.dias };
  for (const [chave, pessoa] of alterados) {
    dias[chave] = { p: pessoa, t: carimbo.t, por: carimbo.por };
  }
  return { documento: { ...documento, dias }, motivo: null };
}

function normalizarPermsConvite(perms) {
  if (!Array.isArray(perms)) return null;
  const marcadas = new Set(perms);
  return PERMISSOES_DO_CONVITE.filter((id) => marcadas.has(id));
}

function normalizarEquipesExtras(lista) {
  if (!Array.isArray(lista)) return [];
  const vistas = new Set();
  const saida = [];
  for (const item of lista.slice(0, 10)) {
    const limpo = String(item ?? '').trim().slice(0, LIMITE_DO_NOME).trim();
    if (limpo && !vistas.has(limpo)) {
      vistas.add(limpo);
      saida.push(limpo);
    }
  }
  return saida;
}

/**
 * Registra um convite emitido no documento. Se o mesmo id já constar como
 * usado ou revogado, nunca volta atrás.
 * @param {object} documento
 * @param {string} id
 * @param {{pessoa?: string|null, nome?: string, superAdmin?: boolean, perms?: string[]|null, equipesExtras?: string[], criadoEm?: number}} [dados]
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function registrarConvite(documento, id, { pessoa = null, nome = '', superAdmin = false, perms = null, equipesExtras = [], criadoEm } = {}, carimbo) {
  if (!ehId(id)) throw new TypeError(`Id de convite inválido: ${id}`);
  const existente = Object.hasOwn(documento.convites, id) ? documento.convites[id] : null;
  if (existente?.revogado || (existente?.usadoPor !== null && existente?.usadoPor !== undefined)) return documento;
  const ehSuper = superAdmin === true;
  const registro = {
    pessoa: pessoa !== null && ehId(pessoa) ? pessoa : null,
    nome: String(nome ?? '').trim().slice(0, LIMITE_DO_NOME).trim(),
    superAdmin: ehSuper,
    perms: ehSuper ? null : normalizarPermsConvite(perms),
    equipesExtras: normalizarEquipesExtras(equipesExtras),
    criadoEm: Number.isSafeInteger(criadoEm) && criadoEm >= 0 ? criadoEm : carimbo.t,
    usadoPor: null,
    usadoEm: null,
    revogado: false,
    revogadoEm: null,
    oculto: false,
    t: carimbo.t,
    por: carimbo.por,
  };
  return { ...documento, convites: { ...documento.convites, [id]: registro } };
}

/**
 * Consome um convite de uso único pelo aparelho `usadoPor`. Recusa se já
 * estiver revogado ou já usado.
 * @param {object} documento
 * @param {string} id
 * @param {{pessoa?: string|null, nome?: string, superAdmin?: boolean, perms?: string[]|null, equipesExtras?: string[], usadoPor: string, usadoEm?: number}} dados
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: null|'revogado'|'usado'}}
 */
export function consumirConvite(documento, id, { pessoa = null, nome = '', superAdmin = false, perms = null, equipesExtras = [], usadoPor, usadoEm } = {}, carimbo) {
  if (!ehId(id)) throw new TypeError(`Id de convite inválido: ${id}`);
  if (typeof usadoPor !== 'string' || !usadoPor || usadoPor.length > 64) {
    throw new TypeError(`Id de aparelho inválido: ${usadoPor}`);
  }
  const anterior = Object.hasOwn(documento.convites, id) ? documento.convites[id] : null;
  if (anterior?.revogado) return { documento, motivo: 'revogado' };
  if (anterior?.usadoPor !== null && anterior?.usadoPor !== undefined) return { documento, motivo: 'usado' };
  const quando = Number.isSafeInteger(usadoEm) && usadoEm >= 0 ? usadoEm : carimbo.t;
  const ehSuper = superAdmin === true;
  const permsNorm = ehSuper ? null : normalizarPermsConvite(perms);
  const extrasNorm = normalizarEquipesExtras(equipesExtras);
  const registro = anterior
    ? {
      ...anterior,
      perms: anterior.perms !== null && anterior.perms !== undefined ? anterior.perms : (anterior.superAdmin ? null : permsNorm),
      equipesExtras: anterior.equipesExtras?.length ? anterior.equipesExtras : extrasNorm,
      oculto: anterior.oculto === true,
      usadoPor,
      usadoEm: quando,
      t: carimbo.t,
      por: carimbo.por,
    }
    : {
      pessoa: pessoa !== null && ehId(pessoa) ? pessoa : null,
      nome: String(nome ?? '').trim().slice(0, LIMITE_DO_NOME).trim(),
      superAdmin: ehSuper,
      perms: permsNorm,
      equipesExtras: extrasNorm,
      criadoEm: quando,
      usadoPor,
      usadoEm: quando,
      revogado: false,
      revogadoEm: null,
      oculto: false,
      t: carimbo.t,
      por: carimbo.por,
    };
  return { documento: { ...documento, convites: { ...documento.convites, [id]: registro } }, motivo: null };
}

/**
 * Marca um convite como revogado no documento. Se já estiver revogado ou
 * tiver id inválido, devolve o documento sem alterações.
 * @param {object} documento
 * @param {string} id
 * @param {number} revogadoEm
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function revogarConvite(documento, id, revogadoEm, carimbo) {
  if (!ehId(id)) return documento;
  const anterior = Object.hasOwn(documento.convites, id) ? documento.convites[id] : null;
  if (anterior?.revogado) return documento;
  const quando = Number.isSafeInteger(revogadoEm) && revogadoEm >= 0 ? revogadoEm : carimbo.t;
  const registro = anterior
    ? { ...anterior, revogado: true, revogadoEm: quando, oculto: anterior.oculto === true, t: carimbo.t, por: carimbo.por }
    : {
      pessoa: null, nome: '', superAdmin: false, perms: null, equipesExtras: [], criadoEm: quando,
      usadoPor: null, usadoEm: null, revogado: true, revogadoEm: quando, oculto: false, t: carimbo.t, por: carimbo.por,
    };
  return { ...documento, convites: { ...documento.convites, [id]: registro } };
}

/**
 * Marca todos os convites ainda ativos como revogados.
 * @param {object} documento
 * @param {number} revogadoEm
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function revogarTodosConvitesAtivos(documento, revogadoEm, carimbo) {
  const ativos = Object.entries(documento.convites ?? {}).filter(([, item]) => !item.revogado);
  if (ativos.length === 0) return documento;
  const quando = Number.isSafeInteger(revogadoEm) && revogadoEm >= 0 ? revogadoEm : carimbo.t;
  const convites = { ...documento.convites };
  for (const [id, item] of ativos) {
    convites[id] = { ...item, revogado: true, revogadoEm: quando, oculto: item.oculto === true, t: carimbo.t, por: carimbo.por };
  }
  return { ...documento, convites };
}

/**
 * Remove um convite já revogado da lista visível (`oculto: true`), mantendo-o
 * no documento para bloquear o link permanentemente.
 * @param {object} documento
 * @param {string} id
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function ocultarConviteRevogado(documento, id, carimbo) {
  if (!ehId(id) || !Object.hasOwn(documento.convites, id)) return documento;
  const anterior = documento.convites[id];
  if (!anterior.revogado || anterior.oculto) return documento;
  return {
    ...documento,
    convites: {
      ...documento.convites,
      [id]: { ...anterior, oculto: true, t: carimbo.t, por: carimbo.por },
    },
  };
}

/**
 * Remove todos os convites revogados da lista visível (`oculto: true`),
 * mantendo o bloqueio permanente de seus links.
 * @param {object} documento
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function ocultarConvitesRevogados(documento, carimbo) {
  const visiveis = Object.entries(documento.convites ?? {}).filter(([, item]) => item.revogado && !item.oculto);
  if (visiveis.length === 0) return documento;
  const convites = { ...documento.convites };
  for (const [id, item] of visiveis) {
    convites[id] = { ...item, oculto: true, t: carimbo.t, por: carimbo.por };
  }
  return { ...documento, convites };
}

const LOGO_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const CAMPOS_EXPORTACAO = [
  'tipo', 'area', 'tituloLinha1', 'tituloLinha2', 'codigo', 'revisao', 'dataFormulario', 'telefone', 'logo',
];

function textoExportacao(valor, limite) {
  return String(valor ?? '').trim().slice(0, limite).trim();
}

/**
 * Grava a configuração do modelo de exportação em PDF no documento da equipe.
 * Só carimba se algum campo tiver mudado em relação ao valor salvo.
 * @param {object} documento
 * @param {object} dados
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function salvarExportacao(documento, dados = {}, carimbo) {
  const atual = documento.exportacao;
  const limpo = {
    tipo: dados.tipo === 'empresa' ? 'empresa' : EXPORTACAO_PADRAO.tipo,
    area: textoExportacao(dados.area, 80),
    tituloLinha1: textoExportacao(dados.tituloLinha1, 120),
    tituloLinha2: textoExportacao(dados.tituloLinha2, 120),
    codigo: textoExportacao(dados.codigo, 40),
    revisao: textoExportacao(dados.revisao, 20),
    dataFormulario: textoExportacao(dados.dataFormulario, 20),
    telefone: textoExportacao(dados.telefone, 40),
    logo: typeof dados.logo === 'string' && dados.logo.length <= LIMITE_DA_FOTO && LOGO_JPEG.test(dados.logo) ? dados.logo : null,
  };
  if (atual && CAMPOS_EXPORTACAO.every((chave) => atual[chave] === limpo[chave])) {
    return documento;
  }
  return { ...documento, exportacao: { ...limpo, t: carimbo.t, por: carimbo.por } };
}
