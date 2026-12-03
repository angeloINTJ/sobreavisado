/**
 * mensagens.js — as mensagens que a pessoa manda pelo WhatsApp: o pedido de
 * troca ou de passar dias, a resposta a ele e o pedido de aceite da escala do
 * mês. Quem monta o link do WhatsApp com o texto é contatos.js
 * (linkDoWhatsApp); aqui só se escreve a frase.
 *
 * O LINK
 * ------
 * Cada mensagem recebe só o endereço do app (`app`, terminado em "/") e leva
 * `${app}#/pedido/${id}` ou `${app}#/proposta/${mes}`: o link abre a tela do
 * pedido ou da proposta, e mais nada. O convite da escala é uma senha, e uma
 * mensagem de WhatsApp fica guardada em outro celular: por isso o endereço
 * perde tudo o que vem depois de um "#", e um `app` que fosse a barra de
 * endereço inteira, com o convite, não o levaria para a mensagem.
 *
 * A VOZ
 * -----
 * A mensagem sai do celular de quem fala e começa pelo primeiro nome de quem
 * escuta (primeiroNome). O pedido fala de "meu" e "seu": o dia que `de` entrega
 * é "meu", e o que recebe é "seu". A resposta fala na voz de quem responde: quem
 * aceitou ou recusou (`para`) escreve a `de`, e quem cancelou (`de`) escreve a
 * `para`. Sem exclamação e sem emoji (ANGULO.md §7).
 *
 * Uma mensagem que não dá para escrever (o pedido não existe, falta a pessoa
 * para quem escrever ou o nome dela, o endereço é vazio, o mês não existe)
 * devolve null, e não um texto com um buraco: a tela não oferece o botão. A
 * resposta de um pedido que ainda espera resposta também é null: não há o que
 * responder.
 *
 * Domínio puro: nada aqui lê relógio nem rede.
 */
import { ehMes, somarDias } from './datas.js';
import { pedidoGravado } from './pedidos.js';
import { intervaloDeDias, primeiroNome, tituloDoMes } from './textos.js';

/**
 * O endereço do app sem nada depois do "#" (o convite é uma senha) e sem os
 * espaços das pontas, que iriam para o link; null se não sobra endereço.
 */
function enderecoDoApp(app) {
  const endereco = typeof app === 'string' ? app.split('#')[0].trim() : '';
  return endereco === '' ? null : endereco;
}

/**
 * O primeiro nome de quem está no documento, ou null: sem a pessoa, ou sem o
 * nome dela, não há a quem escrever. O nome é lido do cadastro, e não de
 * nomeDe, que troca o vazio por "Pessoa desconhecida".
 */
function nomeParaEscrever(documento, id) {
  if (typeof id !== 'string' || !Object.hasOwn(documento.pessoas, id)) return null;
  return primeiroNome(documento.pessoas[id].nome) || null;
}

/** Os dias, em ordem, repartidos em sequências de dias seguidos. */
function sequencias(dias) {
  const grupos = [];
  for (const dia of dias) {
    const atual = grupos.at(-1);
    if (atual && somarDias(atual.at(-1), 1) === dia) atual.push(dia);
    else grupos.push([dia]);
  }
  return grupos;
}

/**
 * Os dias numa frase. Os seguidos viram um intervalo ("sex, 4 a dom, 6 de dez");
 * o que não é seguido entra à parte: "sex, 4 de dez e dom, 6 de dez". A partir
 * de três, o ponto e vírgula separa, porque cada dia já tem uma vírgula:
 * "sex, 4 de dez; dom, 6 de dez e ter, 8 de dez".
 * @param {string[]} dias em ordem
 * @returns {string}
 */
function listarDias(dias) {
  const partes = sequencias(dias).map((grupo) => intervaloDeDias(grupo[0], grupo.at(-1)));
  if (partes.length === 1) return partes[0];
  return `${partes.slice(0, -1).join('; ')} e ${partes.at(-1)}`;
}

/** O singular para um dia só, o plural para vários. */
function concordar(dias, singular, plural) {
  return dias.length === 1 ? singular : plural;
}

/**
 * A mensagem de quem pede, para quem recebe o pedido: de troca (quando há dias
 * de volta) ou de passar dias.
 * @param {object} documento
 * @param {string} id o id do pedido
 * @param {string} app o endereço do app, terminado em "/"
 * @returns {string|null} null se o pedido não existe, ou falta quem recebe (ou o nome dele), ou o endereço
 */
export function mensagemDoPedido(documento, id, app) {
  const pedido = pedidoGravado(documento, id);
  const endereco = enderecoDoApp(app);
  const nome = pedido ? nomeParaEscrever(documento, pedido.para) : null;
  if (!pedido || !nome || !endereco) return null;

  const { entrega, recebe } = pedido;
  const meus = `que ${concordar(entrega, 'é meu', 'são meus')}`;
  const abrir = `Abra o pedido para aceitar ou recusar: ${endereco}#/pedido/${id}`;
  if (recebe.length === 0) {
    return `${nome}, pedido de sobreaviso: você pode ficar com ${listarDias(entrega)}, ${meus}? ${abrir}`;
  }
  const seus = `que ${concordar(recebe, 'é seu', 'são seus')}`;
  return `${nome}, pedido de troca de sobreaviso: você fica com ${listarDias(entrega)}, ${meus}, e eu fico com ${listarDias(recebe)}, ${seus}. ${abrir}`;
}

/**
 * A mensagem de volta, conforme o estado do pedido: quem aceitou ou recusou
 * avisa quem pediu, e quem cancelou avisa quem ia receber. Não leva link: é um
 * aviso, e não pede nada. `app` fica na assinatura para as três mensagens
 * serem montadas do mesmo jeito.
 * @param {object} documento
 * @param {string} id o id do pedido
 * @param {string} app o endereço do app, terminado em "/"
 * @returns {string|null} null se o pedido não existe, ainda espera resposta, ou falta a pessoa para quem escrever (ou o nome dela)
 */
export function mensagemDaResposta(documento, id, app) {
  const pedido = pedidoGravado(documento, id);
  if (!pedido) return null;
  const { entrega, recebe } = pedido;
  if (pedido.estado === 'aceito') {
    const nome = nomeParaEscrever(documento, pedido.de);
    if (!nome) return null;
    const comigo = `${listarDias(entrega)} ${concordar(entrega, 'fica', 'ficam')} comigo`;
    if (recebe.length === 0) return `${nome}, aceitei o pedido: ${comigo}.`;
    return `${nome}, aceitei a troca: ${comigo} e ${listarDias(recebe)} ${concordar(recebe, 'fica', 'ficam')} com você.`;
  }
  if (pedido.estado === 'recusado') {
    const nome = nomeParaEscrever(documento, pedido.de);
    return nome ? `${nome}, recusei o pedido de ${listarDias(entrega)}.` : null;
  }
  if (pedido.estado === 'cancelado') {
    const nome = nomeParaEscrever(documento, pedido.para);
    return nome ? `${nome}, cancelei o pedido de ${listarDias(entrega)}.` : null;
  }
  return null;
}

/**
 * A mensagem que pede o aceite da escala de um mês a uma pessoa.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {string} pessoa o id de quem vai aceitar
 * @param {string} app o endereço do app, terminado em "/"
 * @returns {string|null} null se o mês não existe, a pessoa não está no documento ou não tem nome, ou o endereço é vazio
 */
export function mensagemDoAceiteDoMes(documento, mes, pessoa, app) {
  const endereco = enderecoDoApp(app);
  const nome = nomeParaEscrever(documento, pessoa);
  if (!ehMes(mes) || !nome || !endereco) return null;
  const [ano, numero] = mes.split('-').map(Number);
  const doMes = tituloDoMes(ano, numero).toLocaleLowerCase('pt-BR');
  return `${nome}, a escala de ${doMes} espera o seu aceite e só vale quando todos aceitarem. Abra a proposta para ver os seus dias e aceitar: ${endereco}#/proposta/${mes}`;
}
