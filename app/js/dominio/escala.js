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
 *
 * O FORMATO 2
 * -----------
 * Ao que o formato 1 já tinha (pessoas, dias, ajustes e a semana modelo, que
 * o formato 3 tirou), o formato 2 soma quatro coleções:
 *   - pedidos: uma troca ou uma passagem de dias, que a outra pessoa aceita;
 *   - propostas: a escala de um mês, que só vale quando todos os envolvidos
 *     dão o aceite;
 *   - aceites: um por pessoa e mês, com os dias dela na versão que aceitou;
 *   - ausencias: férias e dias indisponíveis, que a própria pessoa marca.
 * `dias` continua sendo só a escala aceita, a que vale. Quem só lê a escala
 * (o widget) não precisa das coleções novas, e é isso que `leitura` diz: a
 * menor versão de quem só lê. Pessoas, dias e ajustes significam no formato 2
 * o mesmo que no 1, e o documento grava `leitura: 1`.
 *
 * Os registros novos são conferidos um a um, sem olhar outras coleções e sem
 * relógio: a mesma entrada dá o mesmo registro em qualquer aparelho, e a
 * mesclagem continua sendo escolher, chave a chave, o vencedor. Ao contrário
 * de uma pessoa, que ganha o padrão num campo ruim, um registro novo
 * malformado sai inteiro: um pedido remendado, se aceito, trocaria os dias
 * errados.
 *
 * O FORMATO 3
 * -----------
 * Soma a coleção `feriados`, um registro por dia ("AAAA-MM-DD"), com o nome
 * e se está `ativo`. Os feriados embutidos vêm de regras no código, e o
 * registro guarda só o que os usuários mudaram: `ativo: true` acrescenta um
 * feriado; `ativo: false` desliga o embutido ou remove o acrescentado. Os
 * feriados mudam a escala que o app sugere, não a escala aceita, e por isso
 * são edição, mesclada pelo carimbo. Pessoas, dias e ajustes continuam com o
 * mesmo sentido, e o documento continua gravando `leitura: 1`: o widget o lê
 * sem atualizar. O PWA anterior recusa o formato 3 e para de sincronizar, sem
 * gravar, até ser atualizado.
 *
 * O formato 3 também tira a semana modelo (`modelo`), que o construtor justo
 * substituiu (dominio/justica.js): ela não é mais registro do documento, nem
 * se mescla, nem conta no maior carimbo. Num documento antigo que ainda a
 * tenha, ela cai na normalização como todo campo desconhecido, e o resto fica
 * igual. O widget nunca a leu, e por isso a `leitura` continua 1.
 *
 * Um documento do formato 1 ou 2 vira o formato 3 sem conversão à parte: a
 * normalização monta tudo a partir do documento vazio, as coleções que ele
 * não tinha ficam vazias e, no formato 1, os dias dele passam a ser a escala
 * aceita.
 *
 * O FORMATO 4
 * -----------
 * Soma `propostaHora` (proposta de mudança na hora da passagem) e
 * `aceitesHora` (aceite por pessoa dessa proposta). Pessoas, dias e ajustes
 * continuam com o mesmo sentido, e o documento continua gravando `leitura: 1`:
 * o widget (0.1.1+) o lê sem precisar mudar a leitura exigida. O PWA 0.3.0
 * recusa o formato 4 e para de sincronizar, sem gravar, até ser atualizado.
 *
 * O FORMATO 5
 * -----------
 * Soma `convites`, um registro por id de convite emitido ({ pessoa, nome,
 * superAdmin, criadoEm, usadoPor, usadoEm, revogado, revogadoEm, t, por }).
 * Cada convite é de uso único (`usadoPor` grava o id do primeiro aparelho que
 * entrou com ele) e pode ser revogado (`revogado: true`), encerrando a sessão
 * local na próxima sincronia e bloqueando o link na entrada. Pessoas, dias e
 * ajustes continuam com o mesmo sentido, e `leitura` continua 1.
 *
 * O FORMATO 6
 * -----------
 * Soma `exportacao`, a configuração do modelo de exportação em PDF da equipe
 * (tipo, área, títulos, código, revisão, data do formulário, telefone e logo
 * em JPEG/base64, além de {t, por} para mesclagem). Pessoas, dias e ajustes
 * continuam com o mesmo sentido, e `leitura` continua 1 para o widget Android.
 *
 * O FORMATO 7
 * -----------
 * Em `convites`, soma `perms` (permissões concedidas), `equipesExtras` (nomes
 * das equipes extras liberadas para consulta) e `oculto` (tombstone para
 * excluir convites revogados do histórico mantendo o link bloqueado). Pessoas,
 * dias e ajustes continuam com o mesmo sentido, e `leitura` continua 1.
 *
 * O FORMATO 8
 * -----------
 * Soma duas coleções e a permissão `livre` (convite.js):
 *   - acessos: o acesso de cada convite NESTA equipe, um registro por id de
 *     convite ({ somenteLeitura, perms, t, por }). Quem convida pode mudá-lo
 *     depois de emitido, e o aparelho que entrou pelo convite passa a seguir o
 *     registro na rodada seguinte; sem registro, vale o que ele guardou na
 *     entrada. Ele mora fora de `convites` porque lá o estado vence o carimbo
 *     (mesclagem.js, venceNoConvite), e a mudança de acesso perderia, calada,
 *     para o uso do convite gravado ao mesmo tempo em outro aparelho. Aqui
 *     vale o carimbo, como num feriado.
 *   - vinculos: a marca de que uma pessoa daqui também está na escala de outra
 *     equipe. A chave é "<pessoa daqui>/<dono>/<repo>/<caminho>", a pessoa e o
 *     arquivo da outra equipe (o nome da equipe é de cada aparelho; o arquivo
 *     é o mesmo em todos), e o registro traz o nome que quem marcou dava à
 *     equipe, o id da pessoa LÁ (o mesmo, se ela veio de lá; outro, se dois
 *     cadastros feitos à mão foram vinculados) e se a marca vale (`ativo`). A
 *     marca desligada fica como lápide, como o feriado desligado. É ela que diz
 *     a um aparelho sem a outra equipe que precisa consultá-la antes de dar um
 *     dia à pessoa (dominio/vinculos.js).
 * Pessoas, dias e ajustes continuam com o mesmo sentido, e `leitura` continua
 * 1: o widget não lê nenhuma das duas. O PWA 0.5.x recusa o formato 8 e para
 * de sincronizar, sem gravar, até ser atualizado.
 *
 * O FORMATO 9
 * -----------
 * Soma `descricoes`: a descrição de cada convite emitido NESTA equipe, um
 * registro por id de convite ({ texto, t, por }), que quem convida escreve
 * para lembrar a quem o mandou. O texto sai aparado e com até
 * LIMITE_DA_DESCRICAO letras, e o vazio é a lápide de quem a apagou. Ela não
 * vai no link do convite. Mora fora de `convites` pelo motivo do acesso: lá o
 * estado vence o carimbo, e a descrição escrita depois perderia, calada, para o
 * uso do convite gravado ao mesmo tempo em outro aparelho. Pessoas, dias e
 * ajustes continuam com o mesmo sentido, e `leitura` continua 1. O PWA 0.6.x
 * recusa o formato 9 e para de sincronizar, sem gravar, até ser atualizado.
 *
 * O FORMATO 10
 * ------------
 * Soma `identidades`: quem usa o aparelho de cada convite (a licença), que
 * quem convida muda depois de emitido, um registro por id de convite
 * ({ pessoa, ninguem, t, por }), na escala principal da licença, onde a pessoa
 * existe (dominio/identidades.js). `pessoa` trava o aparelho nela; `ninguem`
 * o trava sem pessoa da escala ("Ninguém em especial"); os dois vazios deixam
 * quem usa o aparelho escolher o próprio nome. Mora fora de `convites` e de
 * `acessos`: com o registro de acesso, a mudança de pessoa num aparelho e a de
 * acesso noutro disputariam um carimbo só. O registro do convite ganha também
 * o `ninguem` da emissão, gravado só quando é verdadeiro (o registro de antes
 * fica igual). Pessoas, dias e ajustes continuam com o mesmo sentido, e
 * `leitura` continua 1. O PWA 0.7.x recusa o formato 10 e para de
 * sincronizar, sem gravar, até ser atualizado.
 */
import { PERMISSOES_DO_CONVITE, arquivoDaEquipe, lerArquivoDaEquipe } from './convite.js';
import { diasDoMes, diasEntre, ehChave, ehHora, ehMes } from './datas.js';

/** A versão do formato que este app lê e grava. */
export const FORMATO = 10;

const CONJUNTO_PERMISSOES_CONVITE = new Set(PERMISSOES_DO_CONVITE);

/**
 * A menor versão de quem só lê o documento (o widget, que lê pessoas, dias e
 * ajustes): do formato 2 ao 10, esses três não mudaram desde o formato 1.
 */
export const LEITURA = 1;

/** Mais dias numa ausência, contando o primeiro e o último: dois meses de 31. */
export const LIMITE_DA_AUSENCIA = 62;

/** Mais dias num pedido, somando os que vão (entrega) e os que vêm (recebe). */
export const LIMITE_DO_PEDIDO = 62;

/** Os ajustes que valem enquanto ninguém mudou nada. */
export const AJUSTES_PADRAO = Object.freeze({ horaPassagem: '08:00', primeiroDia: 1 });

/** Nome mais longo aceito (cabe na célula do mês e no widget). */
export const LIMITE_DO_NOME = 40;

/** Descrição de convite mais longa aceita, em letras (como LIMITE_DO_NOME): um lembrete curto. */
export const LIMITE_DA_DESCRICAO = 60;

/** Tamanho máximo da foto em data: (texto). Uma foto de 256 px em JPEG fica bem abaixo. */
export const LIMITE_DA_FOTO = 200_000;

/** O formato de um id de pessoa, de pedido ou de ausência. Quem decide se um texto é um id é `ehId`. */
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const LOGO_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

/** Configuração padrão do modelo de exportação em PDF da equipe. */
export const EXPORTACAO_PADRAO = Object.freeze({
  tipo: 'padrao',
  area: '',
  tituloLinha1: 'SISTEMA DE GESTÃO DA QUALIDADE',
  tituloLinha2: 'SOBREAVISO',
  codigo: '',
  revisao: '',
  dataFormulario: '',
  telefone: '',
  logo: null,
});

/** A chave de um aceite: "AAAA-MM/<id da pessoa>". As duas partes são conferidas à parte. */
const CHAVE_DO_ACEITE = /^([^/]*)\/([^/]*)$/;

/**
 * Os estados de um pedido. A mesclagem dá um posto a cada um
 * (mesclagem.js, venceNoPedido): um estado novo entra nos dois lugares.
 */
const ESTADOS_DO_PEDIDO = new Set(['pendente', 'aceito', 'recusado', 'cancelado']);
const ESTADOS_DA_PROPOSTA = new Set(['pendente', 'efetiva', 'descartada']);
/**
 * Os tipos de uma ausência. validarAusencia (ausencias.js) confere o tipo
 * contra esta lista antes de gravar, e a normalização tira a ausência de
 * tipo desconhecido.
 */
export const TIPOS_DE_AUSENCIA = new Set(['ferias', 'indisponivel']);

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
  return {
    formato: FORMATO, leitura: LEITURA, pessoas: {}, dias: {}, ajustes: null,
    pedidos: {}, propostas: {}, aceites: {}, ausencias: {}, feriados: {},
    propostaHora: null, aceitesHora: {}, convites: {}, exportacao: null, acessos: {}, vinculos: {}, descricoes: {},
    identidades: {},
  };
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

function textoLimpo(valor, limite) {
  return String(valor ?? '').trim().slice(0, limite).trim();
}

/**
 * A descrição de um convite como ela fica gravada: aparada e com até
 * LIMITE_DA_DESCRICAO letras. É a mesma regra na normalização e na gravação
 * (edicao.js, definirDescricao): uma gravação que a normalização mudasse
 * sumiria na leitura seguinte.
 * @param {string} valor
 * @returns {string}
 */
export function descricaoLimpa(valor) {
  return textoLimpo(valor, LIMITE_DA_DESCRICAO);
}

function normalizarExportacao(bruto) {
  if (!ehObjeto(bruto)) return null;
  return {
    tipo: bruto.tipo === 'empresa' ? 'empresa' : 'padrao',
    area: textoLimpo(bruto.area, 80),
    tituloLinha1: textoLimpo(bruto.tituloLinha1, 120),
    tituloLinha2: textoLimpo(bruto.tituloLinha2, 120),
    codigo: textoLimpo(bruto.codigo, 40),
    revisao: textoLimpo(bruto.revisao, 20),
    dataFormulario: textoLimpo(bruto.dataFormulario, 20),
    telefone: textoLimpo(bruto.telefone, 40),
    logo: typeof bruto.logo === 'string' && bruto.logo.length <= LIMITE_DA_FOTO && LOGO_JPEG.test(bruto.logo) ? bruto.logo : null,
    ...carimboDe(bruto),
  };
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
  if (bruto.p !== null && !ehId(bruto.p)) return null;
  return { p: bruto.p, ...carimboDe(bruto) };
}

function normalizarAjustes(bruto) {
  if (!ehObjeto(bruto) || !ehHora(bruto.horaPassagem) || ![0, 1].includes(bruto.primeiroDia)) return null;
  return { horaPassagem: bruto.horaPassagem, primeiroDia: bruto.primeiroDia, ...carimboDe(bruto) };
}

/**
 * Diz se um valor é um id (de pessoa, pedido ou ausência): o formato de ID e
 * um nome que Object.prototype não tem. Os que ele tem (`__proto__`,
 * `constructor`, `toString`, `hasOwnProperty`...) casam com o formato e são
 * recusados, porque o id é chave de mapa: `mapa["__proto__"] = registro` troca
 * o protótipo do mapa em vez de criar a chave, e `mapa["constructor"]`, sem
 * ninguém ter gravado essa chave, devolve a função que todo objeto herda.
 *
 * É exportada para quem cria um registro (pedidos.js) conferir o id novo com a
 * regra da normalização: um registro com id que ela recusa seria gravado e
 * sumiria na leitura seguinte.
 */
export function ehId(valor) {
  // O typeof vem antes porque ID.test converte o valor em texto: undefined viraria "undefined", que passa.
  return typeof valor === 'string' && ID.test(valor) && !(valor in Object.prototype);
}

/**
 * Uma lista de dias em ordem e sem repetição, ou null se não é lista ou tem
 * um dia que não existe. A ordem importa: canonico (mesclagem.js) compara
 * listas posição a posição, e a mesma lista em outra ordem viraria outro
 * registro na mesclagem.
 *
 * É exportada para quem recebe uma lista de dias de fora (o pedido novo, em
 * pedidos.js; os dias que a tela mostrou, em propostas.js) usar a regra da
 * normalização, e não uma cópia dela.
 * @param {unknown} bruto
 * @returns {string[]|null}
 */
export function listaDeDias(bruto) {
  if (!Array.isArray(bruto)) return null;
  // Array.from lê o buraco de uma lista esparsa como undefined, e o every o visita; sem ele o every pula o
  // buraco, a lista passa, e o undefined sai junto com os dias.
  const dias = Array.from(bruto);
  if (!dias.every((dia) => ehChave(dia))) return null;
  return [...new Set(dias)].sort();
}

/**
 * Um mapa dia -> id ou null com exatamente os dias do mês, ou null se falta
 * ou sobra um dia, ou se algum valor não é id nem null. Um dia que falta
 * chega como undefined e reprova no valor; com o mesmo número de chaves que
 * o mês, então, não sobra chave de fora.
 */
function mapaDoMes(bruto, mes) {
  if (!ehObjeto(bruto)) return null;
  const dias = diasDoMes(mes);
  if (Object.keys(bruto).length !== dias.length) return null;
  if (!dias.every((dia) => bruto[dia] === null || ehId(bruto[dia]))) return null;
  return Object.fromEntries(dias.map((dia) => [dia, bruto[dia]]));
}

/**
 * Um pedido: `de` entrega a `para` os dias de `entrega` e recebe dele os de
 * `recebe` (numa troca, um e um; ao passar dias, `recebe` fica vazio).
 */
function normalizarPedido(id, bruto) {
  if (!ehId(id) || !ehObjeto(bruto)) return null;
  const { de, para, estado } = bruto;
  if (!ehId(de) || !ehId(para) || de === para) return null;
  const entrega = listaDeDias(bruto.entrega);
  const recebe = listaDeDias(bruto.recebe);
  if (!entrega || !recebe || entrega.length === 0) return null;
  // Um dia não vai e volta no mesmo pedido.
  if (recebe.some((dia) => entrega.includes(dia))) return null;
  if (entrega.length + recebe.length > LIMITE_DO_PEDIDO) return null;
  if (!ESTADOS_DO_PEDIDO.has(estado)) return null;
  return { de, para, entrega, recebe, estado, ...carimboDe(bruto) };
}

/**
 * A proposta de um mês. `dias` é a escala proposta e `base` a escala aceita
 * do mês quando a proposta foi gravada; as duas cobrem o mês inteiro, para
 * comparar uma com a outra sem adivinhar o que um dia ausente quer dizer.
 */
function normalizarProposta(mes, bruto) {
  if (!ehMes(mes) || !ehObjeto(bruto) || !ehId(bruto.autor)) return null;
  const dias = mapaDoMes(bruto.dias, mes);
  const base = mapaDoMes(bruto.base, mes);
  if (!dias || !base || !ESTADOS_DA_PROPOSTA.has(bruto.estado)) return null;
  return { autor: bruto.autor, dias, base, estado: bruto.estado, ...carimboDe(bruto) };
}

/**
 * O aceite de uma pessoa à proposta de um mês. A chave traz o mês e a pessoa:
 * cada pessoa grava o seu registro, e dois aceites feitos ao mesmo tempo em
 * celulares diferentes não disputam a mesma chave na mesclagem.
 */
function normalizarAceite(chave, bruto) {
  const partes = CHAVE_DO_ACEITE.exec(chave);
  if (!partes || !ehMes(partes[1]) || !ehId(partes[2]) || !ehObjeto(bruto)) return null;
  const dias = listaDeDias(bruto.dias);
  if (!dias || !dias.every((dia) => dia.startsWith(`${partes[1]}-`))) return null;
  return { dias, ...carimboDe(bruto) };
}

/**
 * Uma ausência (férias ou indisponível), sem texto livre. `removida` é a
 * lápide: a ausência cancelada fica no documento para a mesclagem não a
 * trazer de volta de uma cópia velha.
 */
function normalizarAusencia(id, bruto) {
  if (!ehId(id) || !ehObjeto(bruto)) return null;
  const { pessoa, inicio, fim, tipo, removida } = bruto;
  if (!ehId(pessoa) || !ehChave(inicio) || !ehChave(fim)) return null;
  // Os dois extremos contam: de um dia a ele mesmo é um dia.
  if (fim < inicio || diasEntre(inicio, fim) + 1 > LIMITE_DA_AUSENCIA) return null;
  if (!TIPOS_DE_AUSENCIA.has(tipo) || typeof removida !== 'boolean') return null;
  return { pessoa, inicio, fim, tipo, removida, ...carimboDe(bruto) };
}

/**
 * O que os usuários mudaram num dia de feriado (formato 3): `ativo: true`
 * acrescenta, `ativo: false` desliga o embutido ou remove o acrescentado. O
 * nome sai limpo como o de uma pessoa, e pode ficar vazio: o registro fica,
 * porque é ele que liga, desliga ou serve de lápide, e quem lê decide (no dia
 * embutido o nome vem da regra, e feriadosEntre não conta o acrescentado sem
 * nome). Sem
 * `ativo` booleano ou com um nome que não é texto, o registro sai inteiro: o
 * padrão de um `ativo` ruim ligaria ou desligaria o feriado de todos.
 */
function normalizarFeriado(dia, bruto) {
  if (!ehChave(dia) || !ehObjeto(bruto)) return null;
  if (typeof bruto.ativo !== 'boolean' || typeof bruto.nome !== 'string') return null;
  return { nome: nomeLimpo(bruto.nome), ativo: bruto.ativo, ...carimboDe(bruto) };
}

/**
 * Proposta de alteração do horário de passagem (formato 4).
 */
function normalizarPropostaHora(bruto) {
  if (!ehObjeto(bruto) || !ehId(bruto.autor) || !ehHora(bruto.horaPassagem)) return null;
  if (!ESTADOS_DA_PROPOSTA.has(bruto.estado)) return null;
  return { autor: bruto.autor, horaPassagem: bruto.horaPassagem, estado: bruto.estado, ...carimboDe(bruto) };
}

/**
 * Aceite de uma pessoa à proposta de horário de passagem (formato 4).
 * Guarda `tProposta` para não reaproveitar um aceite de uma proposta antiga
 * com o mesmo horário.
 */
function normalizarAceiteHora(pessoa, bruto) {
  if (!ehId(pessoa) || !ehObjeto(bruto) || !ehHora(bruto.horaPassagem)) return null;
  if (!Number.isSafeInteger(bruto.tProposta) || bruto.tProposta < 0) return null;
  return { horaPassagem: bruto.horaPassagem, tProposta: bruto.tProposta, ...carimboDe(bruto) };
}

/**
 * Registro de um convite emitido (formato 5), com estado monotônico de
 * uso único e revogação: disponível -> usado -> revogado.
 */
function normalizarConvite(id, bruto) {
  if (!ehId(id) || !ehObjeto(bruto)) return null;
  const pessoa = bruto.pessoa === null ? null : (ehId(bruto.pessoa) ? bruto.pessoa : undefined);
  if (pessoa === undefined) return null;
  if (typeof bruto.nome !== 'string') return null;
  if (typeof bruto.superAdmin !== 'boolean') return null;
  if (!Number.isSafeInteger(bruto.criadoEm) || bruto.criadoEm < 0) return null;
  const usadoPor = bruto.usadoPor === null
    ? null
    : (typeof bruto.usadoPor === 'string' && bruto.usadoPor.length > 0 && bruto.usadoPor.length <= 64 ? bruto.usadoPor : undefined);
  if (usadoPor === undefined) return null;
  if (usadoPor !== null) {
    if (!Number.isSafeInteger(bruto.usadoEm) || bruto.usadoEm < 0) return null;
  } else if (bruto.usadoEm !== null) {
    return null;
  }
  if (typeof bruto.revogado !== 'boolean') return null;
  if (bruto.revogado) {
    if (!Number.isSafeInteger(bruto.revogadoEm) || bruto.revogadoEm < 0) return null;
  } else if (bruto.revogadoEm !== null) {
    return null;
  }

  let perms = null;
  if (bruto.perms !== undefined && bruto.perms !== null) {
    if (!Array.isArray(bruto.perms)) return null;
    if (!bruto.perms.every((p) => typeof p === 'string' && CONJUNTO_PERMISSOES_CONVITE.has(p))) return null;
    const marcadas = new Set(bruto.perms);
    perms = PERMISSOES_DO_CONVITE.filter((p) => marcadas.has(p));
  }

  let equipesExtras = [];
  if (bruto.equipesExtras !== undefined && bruto.equipesExtras !== null) {
    if (!Array.isArray(bruto.equipesExtras) || bruto.equipesExtras.length > 10) return null;
    if (!bruto.equipesExtras.every((e) => typeof e === 'string')) return null;
    const vistas = new Set();
    for (const nome of bruto.equipesExtras) {
      const limpo = nomeLimpo(nome);
      if (limpo && !vistas.has(limpo)) {
        vistas.add(limpo);
        equipesExtras.push(limpo);
      }
    }
  }

  const oculto = bruto.oculto === undefined ? false : bruto.oculto;
  if (typeof oculto !== 'boolean') return null;
  if (oculto && !bruto.revogado) return null;

  // O "Ninguém em especial" (formato 10): só sem pessoa e sem Super administrador. O falso não é gravado.
  const ninguem = bruto.ninguem === undefined ? false : bruto.ninguem;
  if (typeof ninguem !== 'boolean') return null;
  if (ninguem && (pessoa !== null || bruto.superAdmin)) return null;

  return {
    pessoa,
    nome: nomeLimpo(bruto.nome),
    superAdmin: bruto.superAdmin,
    perms,
    equipesExtras,
    criadoEm: bruto.criadoEm,
    usadoPor,
    usadoEm: usadoPor !== null ? bruto.usadoEm : null,
    revogado: bruto.revogado,
    revogadoEm: bruto.revogado ? bruto.revogadoEm : null,
    oculto,
    ...(ninguem ? { ninguem: true } : {}),
    ...carimboDe(bruto),
  };
}

/**
 * O acesso de um convite nesta equipe (formato 8). Sai inteiro se não diz se é
 * só consulta, ou se cita uma permissão que este app não conhece: aplicado sem
 * ela, o acesso daria menos (ou outra coisa) do que quem o gravou quis dar.
 * As permissões saem na ordem de PERMISSOES_DO_CONVITE e sem repetição.
 */
function normalizarAcesso(id, bruto) {
  if (!ehId(id) || !ehObjeto(bruto) || typeof bruto.somenteLeitura !== 'boolean') return null;
  if (!Array.isArray(bruto.perms) || !bruto.perms.every((p) => typeof p === 'string' && CONJUNTO_PERMISSOES_CONVITE.has(p))) {
    return null;
  }
  const marcadas = new Set(bruto.perms);
  return {
    somenteLeitura: bruto.somenteLeitura,
    perms: PERMISSOES_DO_CONVITE.filter((p) => marcadas.has(p)),
    ...carimboDe(bruto),
  };
}

/**
 * A chave de um vínculo: a pessoa daqui e o arquivo da outra equipe.
 * @param {string} pessoa o id da pessoa neste documento
 * @param {{dono: string, repo: string, caminho: string}} equipe a conexão da outra equipe
 * @returns {string|null} null se a pessoa não é id ou o arquivo não é válido
 */
export function chaveDoVinculo(pessoa, equipe) {
  const arquivo = arquivoDaEquipe(equipe);
  return ehId(pessoa) && arquivo ? `${pessoa}/${arquivo}` : null;
}

/**
 * Lê a chave de um vínculo. O id não tem barra, e o arquivo vem inteiro
 * depois da primeira (o caminho pode ter pastas).
 * @param {unknown} chave
 * @returns {{pessoa: string, equipe: string, dono: string, repo: string, caminho: string}|null}
 */
export function lerChaveDoVinculo(chave) {
  if (typeof chave !== 'string') return null;
  const barra = chave.indexOf('/');
  if (barra < 0) return null;
  const pessoa = chave.slice(0, barra);
  const equipe = chave.slice(barra + 1);
  const arquivo = lerArquivoDaEquipe(equipe);
  return ehId(pessoa) && arquivo ? { pessoa, equipe, ...arquivo } : null;
}

/**
 * Um vínculo (formato 8): a chave com as quatro partes válidas, o nome da
 * outra equipe em texto (aparado, até LIMITE_DO_NOME), o id da pessoa lá e
 * `ativo` booleano. Um registro fora disso sai inteiro: um `ativo` ruim que
 * ganhasse um padrão ligaria ou desligaria a conferência para todos.
 */
function normalizarVinculo(chave, bruto) {
  if (!lerChaveDoVinculo(chave) || !ehObjeto(bruto)) return null;
  if (typeof bruto.nome !== 'string' || !ehId(bruto.pessoa) || typeof bruto.ativo !== 'boolean') return null;
  return { nome: nomeLimpo(bruto.nome), pessoa: bruto.pessoa, ativo: bruto.ativo, ...carimboDe(bruto) };
}

/**
 * A descrição de um convite (formato 9): a chave é o id do convite, e o texto
 * sai limpo (descricaoLimpa). O texto vazio fica: é a lápide de quem apagou a
 * descrição. O texto que não é texto tira o registro inteiro, em vez de virar
 * "42" ou "null".
 */
function normalizarDescricao(id, bruto) {
  if (!ehId(id) || !ehObjeto(bruto) || typeof bruto.texto !== 'string') return null;
  return { texto: descricaoLimpa(bruto.texto), ...carimboDe(bruto) };
}

/**
 * Quem usa o aparelho de um convite (formato 10): `pessoa` é id ou null,
 * `ninguem` é booleano, e os dois juntos tiram o registro inteiro: o aparelho
 * não saberia qual vale. Uma pessoa que não é id também sai inteira, em vez de
 * virar "qualquer pessoa", que destravaria o aparelho.
 */
function normalizarIdentidade(id, bruto) {
  if (!ehId(id) || !ehObjeto(bruto) || typeof bruto.ninguem !== 'boolean') return null;
  if (bruto.pessoa !== null && !ehId(bruto.pessoa)) return null;
  if (bruto.pessoa !== null && bruto.ninguem) return null;
  return { pessoa: bruto.pessoa, ninguem: bruto.ninguem, ...carimboDe(bruto) };
}

/**
 * As coleções dos formatos 2 a 10 e quem confere cada registro, a chave junto:
 * na proposta e no aceite, ela diz o mês; no feriado, o dia; em aceitesHora, a pessoa;
 * em acessos, descricoes e identidades, o convite; no vínculo, a pessoa e o arquivo da outra equipe.
 */
const COLECOES_NOVAS = [
  ['pedidos', normalizarPedido],
  ['propostas', normalizarProposta],
  ['aceites', normalizarAceite],
  ['ausencias', normalizarAusencia],
  ['feriados', normalizarFeriado],
  ['aceitesHora', normalizarAceiteHora],
  ['convites', normalizarConvite],
  ['acessos', normalizarAcesso],
  ['vinculos', normalizarVinculo],
  ['descricoes', normalizarDescricao],
  ['identidades', normalizarIdentidade],
];

/**
 * Leva qualquer valor a um documento bem formado do formato atual: o que não
 * é documento vira o documento vazio; campos desconhecidos saem (também a
 * semana modelo dos formatos 1 e 2); registros malformados saem (pessoas,
 * dias e os das coleções novas) ou viram null (os ajustes); campos ruins de
 * uma pessoa ganham o padrão. Um documento do formato 1 ou 2 sai no formato
 * 3, com as coleções que ele não tinha vazias.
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
      const pessoa = ehId(id) ? normalizarPessoa(valor) : null;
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
  documento.propostaHora = normalizarPropostaHora(bruto.propostaHora);
  documento.exportacao = normalizarExportacao(bruto.exportacao);
  for (const [colecao, normalizar] of COLECOES_NOVAS) {
    if (!ehObjeto(bruto[colecao])) continue;
    for (const [chave, valor] of Object.entries(bruto[colecao])) {
      const registro = normalizar(chave, valor);
      if (registro) documento[colecao][chave] = registro;
    }
  }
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
 * Configuração de exportação em PDF da equipe (ou o padrão quando ainda não foi salva).
 * @param {object} documento
 * @returns {object}
 */
export function exportacaoDe(documento) {
  const exp = documento?.exportacao;
  if (!exp) return { ...EXPORTACAO_PADRAO };
  return {
    tipo: exp.tipo,
    area: exp.area,
    tituloLinha1: exp.tituloLinha1,
    tituloLinha2: exp.tituloLinha2,
    codigo: exp.codigo,
    revisao: exp.revisao,
    dataFormulario: exp.dataFormulario,
    telefone: exp.telefone,
    logo: exp.logo,
  };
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
 * Os ids das pessoas ativas, na ordem do rodízio (a de pessoasAtivas, a da
 * lista de Pessoas): quem está no revezamento, para dizer quem pode ficar
 * com um dia, e a ordem em que os envolvidos de uma proposta aparecem.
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
    ...Object.values(documento.pedidos).map((registro) => registro.t),
    ...Object.values(documento.propostas).map((registro) => registro.t),
    ...Object.values(documento.aceites).map((registro) => registro.t),
    ...Object.values(documento.ausencias).map((registro) => registro.t),
    ...Object.values(documento.feriados).map((registro) => registro.t),
    documento.propostaHora?.t ?? 0,
    ...Object.values(documento.aceitesHora).map((registro) => registro.t),
    ...Object.values(documento.convites).map((registro) => registro.t),
    documento.exportacao?.t ?? 0,
    ...Object.values(documento.acessos).map((registro) => registro.t),
    ...Object.values(documento.vinculos).map((registro) => registro.t),
    ...Object.values(documento.descricoes).map((registro) => registro.t),
    ...Object.values(documento.identidades).map((registro) => registro.t),
  ];
  return Math.max(0, ...carimbos);
}

/**
 * A descrição de um convite nesta equipe (formato 9), ou o texto vazio quando
 * não há: sem registro, na lápide e para um id que não é id.
 * @param {object} documento
 * @param {unknown} conviteId
 * @returns {string}
 */
export function descricaoDe(documento, conviteId) {
  if (!ehId(conviteId) || !ehObjeto(documento?.descricoes) || !Object.hasOwn(documento.descricoes, conviteId)) return '';
  const texto = documento.descricoes[conviteId]?.texto;
  return typeof texto === 'string' ? texto : '';
}

/** Diz se o convite informado está marcado como revogado no documento. */
export function conviteRevogado(documento, id) {
  return ehId(id) && Boolean(documento?.convites && Object.hasOwn(documento.convites, id) && documento.convites[id]?.revogado === true);
}

/** Diz se o convite informado já foi consumido por algum aparelho. */
export function conviteUsado(documento, id) {
  return ehId(id) && Boolean(documento?.convites && Object.hasOwn(documento.convites, id) && documento.convites[id]?.usadoPor !== null);
}

/** Diz se o convite informado já foi consumido por um aparelho diferente. */
export function conviteUsadoPorOutro(documento, id, aparelhoId) {
  return ehId(id) && Boolean(
    documento?.convites
    && Object.hasOwn(documento.convites, id)
    && documento.convites[id]?.usadoPor !== null
    && documento.convites[id]?.usadoPor !== aparelhoId,
  );
}

/** Lista os convites do documento: ativos primeiro, depois mais recentes e desempate por id. */
export function convitesDoDocumento(documento, { incluirOcultos = false } = {}) {
  return Object.entries(documento?.convites ?? {})
    .filter(([, registro]) => incluirOcultos || !registro.oculto)
    .map(([id, registro]) => ({ id, ...registro }))
    .sort((a, b) => (a.revogado !== b.revogado ? (a.revogado ? 1 : -1) : 0)
      || b.criadoEm - a.criadoEm
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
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
