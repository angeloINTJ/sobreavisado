/**
 * pedido.js (tela) — um pedido de troca ou de passar dias (#/pedido/<id>) e a
 * lista dos pedidos de quem usa o aparelho (#/pedidos).
 *
 * QUEM FAZ O QUÊ
 * --------------
 * Só quem tem o dia pede (a folha do dia, a troca no mês, Passar dias), e a
 * escala só muda quando a outra pessoa aceita no app dela. Toda ação é de
 * quem usa este aparelho (ui/pessoa.js); sem saber quem é, ou com o aparelho
 * nas mãos de uma terceira pessoa, a tela mostra o pedido e o seletor ali
 * mesmo.
 *   - Quem pediu (`de`), com o pedido esperando resposta: "Mandar pedido no
 *     WhatsApp", o botão primário, um link wa.me que a pessoa toca (um
 *     window.open depois de um await seria bloqueado), com a mensagem de
 *     dominio/mensagens.js, que leva só o endereço do pedido, nunca o
 *     convite. O link só existe com a escala ligada ao GitHub: sem ele,
 *     ninguém mais vê o pedido. No pendente com motivo (a outra pessoa está
 *     ausente no dia, por exemplo), o link fica, para quem pediu combinar com
 *     ela, mas como secundário: a faixa diz que o pedido ainda não pode ser
 *     aceito. "Cancelar o pedido" aparece sempre para quem pediu enquanto o
 *     pedido espera, vencido e desatualizado inclusive: é o jeito de limpá-lo.
 *   - Quem recebe (`para`): "Aceitar" e "Recusar". Aceitar some no pedido
 *     vencido, no desatualizado e no pendente com motivo (alguém ausente ou
 *     fora do revezamento), e o motivo aparece no lugar; recusar continua.
 *   - Aceitar, recusar e cancelar vão por estado.decidir: só valem com o PUT
 *     aceito pelo GitHub. Depois, quem decidiu avisa o outro pelo WhatsApp
 *     ("Avisar Ana no WhatsApp", mensagemDaResposta).
 * Um mês com proposta esperando aceite ganha um aviso: aceitar o pedido muda
 * a escala aceita do mês, e a proposta precisa ser refeita.
 *
 * Quem recebe um dia tem de estar livre nele nas outras equipes
 * (dominio/vinculos.js): a situação do pedido confere as escalas de fora deste
 * aparelho lidas na hora do desenho (ui/vinculo.js), e o aceite sincroniza as
 * outras equipes antes e as lê dentro da transformação, a cada tentativa.
 *
 * O PEDIDO QUE AINDA NÃO CHEGOU
 * -----------------------------
 * O link pode chegar antes do pedido: quem pediu estava sem rede, ou a
 * sincronia dele ainda não rodou. A tela sincroniza ("Procurando o pedido…")
 * e, sem achar, diz que ele ainda não chegou, com "Sincronizar agora"; quando
 * uma sincronia o traz, a tela se redesenha com ele. Quem abre não sabe quem
 * fez o pedido (o link leva só o id), e a frase fala de "quem fez o pedido".
 * O aparelho fora da escala (sem GitHub) não tem como recebê-lo: a tela pede
 * o convite.
 *
 * SUBIU OU NÃO
 * ------------
 * A linha de sincronia diz se há mudança deste aparelho esperando para subir.
 * O pedido gravado neste aparelho depois da última sincronia ainda não subiu
 * com certeza, e a tela diz isso a quem o fez: a outra pessoa só o vê depois.
 *
 * O ID QUE VEM DA BARRA DE ENDEREÇO
 * ---------------------------------
 * Um id que a normalização recusaria (escala.ehId), como "constructor" ou um
 * texto com espaço, abre "Pedido não encontrado" sem procurar: nenhuma
 * sincronia o traria. O pedido é lido com pedidoGravado (só chave própria), e
 * o de uma pessoa que o documento não conhece também não abre (a tela diria
 * "Pessoa desconhecida").
 *
 * O AVISO QUE SOBREVIVE AO REDESENHO
 * ----------------------------------
 * Como na proposta do mês (telas/proposta.js): o resultado de uma decisão
 * recusada fica guardado no módulo e volta a cada desenho da mesma rota, numa
 * região viva só, no mesmo item da grade que as ações; a ação em curso também,
 * para o botão continuar "carregando" num redesenho.
 *
 * O FOCO
 * ------
 * A procura que acaba e a decisão, feita ou recusada, redesenham a mesma rota
 * e tiram do ar o botão tocado: o foco vai para o título (focarNoTitulo), e
 * não cai no <body>, de onde o leitor de tela recomeçaria do topo.
 */
import { linkDoWhatsApp } from '../../dominio/contatos.js';
import { ehId, nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { mensagemDaResposta, mensagemDoPedido } from '../../dominio/mensagens.js';
import {
  aceitarPedido, cancelarPedido, pedidoGravado, pedidosDe, pedidosPara, recusarPedido, situacaoDoPedido,
} from '../../dominio/pedidos.js';
import { situacaoDaProposta } from '../../dominio/propostas.js';
import { listarDias, listarNomes, maiuscula, primeiroNome } from '../../dominio/textos.js';
import { avisar, botao, cabecalho, confirmar, estadoVazio, faixa, secao } from '../componentes.js';
import { fraseDaFalha, tomDaRecusa } from '../decisao.js';
import { h } from '../dom.js';
import { linhaDoPedido, rotaDoPedido, seloDoPedido } from '../pedido.js';
import { pessoaDoAparelho, seletorDeQuemUsa } from '../pessoa.js';
import { podeEditarEquipe } from '../permissoes.js';
import { nomeDoMes } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';
import { escalasDeFora, sincronizarOutras } from '../vinculo.js';
import { enderecoDoApp } from './conexao.js';

const ID_DA_REGIAO = 'pedido-avisos';
const VOLTAR = { href: '#/pedidos', rotulo: 'Pedidos' };
const FALHA_NA_DECISAO = 'Não foi possível terminar a decisão neste aparelho. Libere espaço no navegador, abra o app de novo e confira o pedido.';

/**
 * As três decisões: a função do domínio, o rótulo em curso e o que dizer quando ela vale. Só o aceite dá dias, e só
 * ele confere as outras equipes (`daDias`): a tela as sincroniza antes, e a transformação as lê.
 */
const DECISOES = {
  aceitar: {
    fazer: (documento, id, pessoa, agora, carimbo, escalas) => aceitarPedido(documento, id, pessoa, agora, carimbo, escalas),
    daDias: true,
    emCurso: 'Aceitando…',
    feita: (troca) => (troca ? 'Troca aceita. A escala já mudou.' : 'Pedido aceito. A escala já mudou.'),
  },
  recusar: { fazer: recusarPedido, daDias: false, emCurso: 'Recusando…', feita: () => 'Pedido recusado. A escala não mudou.' },
  cancelar: { fazer: cancelarPedido, daDias: false, emCurso: 'Cancelando…', feita: () => 'Pedido cancelado.' },
};

/** O resultado da última ação, que volta a cada desenho da mesma rota: {rota, tom, frase}. */
let aviso = null;
/** A decisão no ar, para o botão dela continuar "carregando" num redesenho: {rota, acao}. */
let emCurso = null;
/** A procura do pedido que não está neste aparelho: {id, procurando}. É da visita, como o aviso. */
let busca = null;

// O aviso e a procura são da visita: sair da rota os encerra.
window.addEventListener('hashchange', () => {
  aviso = null;
  busca = null;
});

/** O primeiro nome de quem tem o id. */
function nome(documento, id) {
  return primeiroNome(nomeDe(documento, id));
}

/** Diz se a tela à vista é a deste pedido (a pessoa pode ter saído durante uma decisão). */
function naTela(id) {
  return location.hash === rotaDoPedido(id);
}

/** Leva o foco ao título da tela redesenhada (veja O FOCO, no começo do arquivo). */
function focarNoTitulo() {
  document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
}

/** Mostra o resultado de uma ação na região viva e o guarda para os próximos desenhos desta rota. */
function anunciar(id, tom, frase) {
  aviso = { rota: rotaDoPedido(id), tom, frase };
  const regiao = document.getElementById(ID_DA_REGIAO);
  regiao?.replaceChildren(faixa(frase, tom));
  regiao?.scrollIntoView({ block: 'nearest' });
  return Boolean(regiao);
}

/** Tira o aviso da tela e da memória: uma ação nova começa. */
function limparAviso() {
  aviso = null;
  document.getElementById(ID_DA_REGIAO)?.replaceChildren();
}

/** Desabilita o botão da ação no ar e troca o rótulo pelo que está em curso (ANGULO.md §4.1). */
function marcarEmCurso(acao) {
  const alvo = document.getElementById(`pedido-${acao}`);
  if (!alvo) return;
  alvo.disabled = true;
  alvo.lastChild.textContent = DECISOES[acao].emCurso;
}

/**
 * Uma decisão recusada: a tela redesenhada (os botões voltam), o foco no
 * título, a frase do motivo na região viva e uma sincronia, para a cópia local
 * alcançar o que a decisão leu. Fora da tela, a frase vai no aviso passageiro.
 */
function recusada(ctx, id, motivo) {
  const frase = motivo === null ? FALHA_NA_DECISAO : (fraseDaFalha(motivo) ?? motivo);
  let mostrada = false;
  if (naTela(id)) {
    ctx.navegar(rotaDoPedido(id));
    focarNoTitulo();
    mostrada = anunciar(id, tomDaRecusa(motivo), frase);
  }
  if (!mostrada) avisar(frase);
  ctx.estado.sincronizarAgora();
}

/** Aceita, recusa ou cancela o pedido por quem usa o aparelho (estado.decidir). */
async function decidirPedido(ctx, id, acao) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  if (!eu || emCurso) return;
  const troca = (pedidoGravado(estado.documento, id)?.recebe.length ?? 0) > 0;
  limparAviso();
  emCurso = { rota: rotaDoPedido(id), acao };
  marcarEmCurso(acao);
  let resultado;
  try {
    if (DECISOES[acao].daDias) await sincronizarOutras(ctx, equipeId);
    resultado = await estado.decidir((documento, carimbo, agora) => DECISOES[acao].fazer(documento, id, eu.id, agora, carimbo,
      escalasDeFora(ctx, equipeId)));
  } catch (erro) {
    console.error(erro);
    resultado = { feito: false, motivo: null };
  } finally {
    emCurso = null;
  }
  if (!resultado.feito) {
    recusada(ctx, id, resultado.motivo);
    return;
  }
  avisar(DECISOES[acao].feita(troca));
  if (naTela(id)) {
    ctx.navegar(rotaDoPedido(id));
    focarNoTitulo();
  }
}

/** Cancela o pedido, depois de confirmar: a outra pessoa não pode mais aceitá-lo. */
async function cancelar(ctx, id) {
  const documento = ctx.estado.documento;
  const pedido = pedidoGravado(documento, id);
  if (!pedido || emCurso) return;
  const confirmado = await confirmar({
    titulo: 'Cancelar este pedido?',
    texto: `${nome(documento, pedido.para)} não vai mais poder aceitar, e a escala não muda. Para pedir de novo, faça outro pedido.`,
    rotulo: 'Cancelar o pedido',
    // O botão que confirma já começa com "Cancelar": quem desiste não pode ter o mesmo verbo.
    recusar: 'Manter o pedido',
    destrutivo: true,
  });
  if (confirmado) await decidirPedido(ctx, id, 'cancelar');
}

/** Um botão de decisão, com o id que marcarEmCurso procura e o rótulo em curso num redesenho. */
function botaoDeDecisao(ctx, id, acao, { rotulo, peso, icone }) {
  const noAr = emCurso?.rota === rotaDoPedido(id) && emCurso.acao === acao;
  const elemento = botao({
    rotulo: noAr ? DECISOES[acao].emCurso : rotulo, peso, icone, desabilitado: noAr,
    aoClicar: () => (acao === 'cancelar' ? cancelar(ctx, id) : decidirPedido(ctx, id, acao)),
  });
  elemento.id = `pedido-${acao}`;
  return elemento;
}

/**
 * Um link do WhatsApp para a pessoa, com a mensagem; sem número cadastrado, a
 * frase que diz isso, com o caminho para cadastrar. Sem mensagem possível
 * (dominio/mensagens.js devolve null), nada: o botão não aparece.
 */
function linkOuMotivo(documento, pessoa, mensagem, { rotulo, peso }) {
  const telefone = Object.hasOwn(documento.pessoas, pessoa) ? documento.pessoas[pessoa].telefone : '';
  if (!telefone) {
    const primeiro = nome(documento, pessoa);
    return h('p', { class: 'apoio-texto' }, `${primeiro} não tem WhatsApp cadastrado. `,
      h('a', { href: `#/pessoas/${encodeURIComponent(pessoa)}` }, `Cadastrar o WhatsApp de ${primeiro}`));
  }
  const link = mensagem ? linkDoWhatsApp(telefone, mensagem) : null;
  return link ? botao({ rotulo, peso, icone: 'mensagem', href: link, alvo: '_blank' }) : null;
}

/** O aviso de que aceitar o pedido faz a proposta do mês, que espera aceite, precisar ser refeita. */
function avisoDaProposta(ctx, pedido) {
  const { estado, agora } = ctx;
  const meses = [...new Set([...pedido.entrega, ...pedido.recebe].map((dia) => dia.slice(0, 7)))].sort()
    .filter((mes) => situacaoDaProposta(estado.documento, mes, agora).estado === 'pendente');
  if (!meses.length) return null;
  const nomes = listarNomes(meses.map(nomeDoMes));
  return faixa(meses.length === 1
    ? `${maiuscula(nomes)} tem uma proposta de escala esperando aceite. Aceitar este pedido faz a proposta precisar ser refeita.`
    : `${maiuscula(nomes)} têm propostas de escala esperando aceite. Aceitar este pedido faz as propostas precisarem ser refeitas.`, 'alerta');
}

/** O que a tela diz da situação: o motivo de não poder aceitar, o vencido, o desatualizado e o decidido. */
function fraseDaSituacao(documento, situacao, papel) {
  const { estado, pedido, motivo } = situacao;
  const [de, para] = [nome(documento, pedido.de), nome(documento, pedido.para)];
  if (estado === 'vencido' || estado === 'desatualizado') {
    let conserto = '';
    if (papel === 'de') conserto = ' Cancele este pedido e, se ainda precisar, faça outro.';
    else if (papel === 'para') conserto = ` Recuse este pedido; se ainda precisar, ${de} faz outro.`;
    return faixa(`${motivo}${conserto}`, 'perigo');
  }
  if (estado === 'pendente' && motivo) return faixa([h('p', {}, 'Este pedido ainda não pode ser aceito.'), h('p', {}, motivo)], 'alerta');
  if (estado === 'aceito') return h('p', { class: 'corpo-texto' }, `${para} aceitou, e a escala já mudou.`);
  if (estado === 'recusado') return h('p', { class: 'corpo-texto' }, `${para} recusou o pedido. A escala não mudou.`);
  if (estado === 'cancelado') return h('p', { class: 'corpo-texto' }, `${de} cancelou o pedido. A escala não mudou.`);
  return null;
}

/**
 * O pedido ainda não subiu: foi gravado neste aparelho depois da última
 * sincronia que terminou bem, e há mudança esperando para subir.
 */
function aindaNaoSubiu(estado, pedido) {
  const { pendente, ultimaEm } = estado.sincronia;
  if (!estado.ligada || !pendente || pedido.por !== estado.aparelho.id) return false;
  return !ultimaEm || pedido.t > Date.parse(ultimaEm);
}

/** As ações de quem usa o aparelho, conforme o papel dele no pedido e a situação. */
function acoesDoPedido(ctx, id, situacao, papel) {
  const { estado } = ctx;
  const documento = estado.documento;
  const { pedido } = situacao;
  const troca = pedido.recebe.length > 0;
  const objeto = troca ? 'a troca' : 'o pedido';
  const pendente = pedido.estado === 'pendente';
  const app = enderecoDoApp();
  const acoes = [];
  if (papel === 'de' && situacao.estado === 'pendente') {
    if (estado.ligada) {
      // Com motivo, o pedido ainda não pode ser aceito (a faixa diz por quê): mandá-lo deixa de ser "a" ação da tela.
      const peso = situacao.motivo ? 'secundario' : 'primario';
      acoes.push(linkOuMotivo(documento, pedido.para, mensagemDoPedido(documento, id, app), { rotulo: 'Mandar pedido no WhatsApp', peso }));
    } else {
      acoes.push(h('p', { class: 'apoio-texto' }, `O pedido só chega no celular de ${nome(documento, pedido.para)} com a escala ligada ao GitHub. `,
        h('a', { href: '#/conectar' }, 'Ligar ao GitHub')));
    }
  }
  if (papel === 'para' && pendente) {
    if (situacao.estado === 'pendente' && !situacao.motivo) {
      acoes.push(botaoDeDecisao(ctx, id, 'aceitar', { rotulo: `Aceitar ${objeto}`, peso: 'primario', icone: 'feito' }));
    }
    acoes.push(botaoDeDecisao(ctx, id, 'recusar', { rotulo: `Recusar ${objeto}`, peso: 'secundario', icone: 'fechar' }));
  }
  // Quem decidiu avisa o outro: quem recebeu, depois de aceitar ou recusar; quem pediu, depois de cancelar.
  const avisa = (pedido.estado === 'aceito' || pedido.estado === 'recusado') ? 'para' : pedido.estado === 'cancelado' && 'de';
  if (avisa && papel === avisa) {
    const outro = avisa === 'para' ? pedido.de : pedido.para;
    acoes.push(linkOuMotivo(documento, outro, mensagemDaResposta(documento, id, app), { rotulo: `Avisar ${nome(documento, outro)} no WhatsApp`, peso: 'primario' }));
  }
  return acoes;
}

/** A tela de um pedido que está no documento. */
function telaDoPedido(ctx, id, pedido) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const rota = rotaDoPedido(id);
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  let papel = null;
  if (eu) papel = eu.id === pedido.de ? 'de' : eu.id === pedido.para ? 'para' : 'outra';
  const situacao = situacaoDoPedido(documento, id, agora, eu?.id, escalasDeFora(ctx));
  const troca = pedido.recebe.length > 0;
  const titulo = troca ? 'Pedido de troca' : 'Pedido para passar dias';
  const [de, para] = [nome(documento, pedido.de), nome(documento, pedido.para)];

  const dias = secao('Os dias do pedido',
    h('dl', { class: 'ficha', id: 'pedido-dias' },
      h('div', {}, h('dt', {}, `De ${de} para ${para}`), h('dd', {}, maiuscula(listarDias(pedido.entrega)))),
      troca && h('div', {}, h('dt', {}, `De ${para} para ${de}`), h('dd', {}, maiuscula(listarDias(pedido.recebe))))));

  const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite', id: ID_DA_REGIAO },
    aviso?.rota === rota && faixa(aviso.frase, aviso.tom));
  const acoes = papel === 'de' || papel === 'para' ? acoesDoPedido(ctx, id, situacao, papel).filter(Boolean) : [];

  let quemUsa = null;
  if (!eu) {
    quemUsa = seletorDeQuemUsa(ctx, {
      id: 'pedido-eu',
      explicacao: 'Para responder a este pedido, ou cancelá-lo, diga quem usa este aparelho.',
      foco: () => document.querySelector('#conteudo .acoes :is(button, a)'),
    });
  } else if (papel === 'outra') {
    quemUsa = seletorDeQuemUsa(ctx, {
      id: 'pedido-eu',
      explicacao: `Este pedido é para ${para}. Neste aparelho está ${primeiroNome(eu.nome)}.`,
      foco: () => document.querySelector('#conteudo .acoes :is(button, a)'),
    });
  }

  const cancelavel = papel === 'de' && pedido.estado === 'pendente';
  return {
    titulo,
    // Enquanto o seletor está à vista, uma sincronia não o redesenha no meio da escolha.
    formulario: Boolean(quemUsa),
    conteudo: [
      cabecalho({ titulo, voltar: VOLTAR, apoio: `De ${de} para ${para}.`, acoes: seloDoPedido(situacao.estado) }),
      fraseDaSituacao(documento, situacao, papel),
      situacao.estado === 'pendente' && avisoDaProposta(ctx, pedido),
      papel === 'de' && situacao.estado === 'pendente' && aindaNaoSubiu(estado, pedido)
        && faixa(`Este pedido ainda não subiu: ${para} só o vê depois da próxima sincronia, que acontece sozinha quando houver conexão.`),
      dias,
      quemUsa,
      // A região e as ações são UM item da grade: vazia, a região não abre uma folga a mais.
      h('div', {}, regiao, acoes.length > 0 && h('div', { class: 'acoes' }, acoes)),
      cancelavel && h('div', { class: 'zona-final' },
        botaoDeDecisao(ctx, id, 'cancelar', { rotulo: 'Cancelar o pedido', peso: 'destrutivo', icone: 'excluir' })),
      linhaDeSincronia(ctx),
    ],
  };
}

/** A tela de um pedido que não abre: o título, uma frase que diz o que houve e o caminho de volta. */
function semPedido(titulo, frase, acao) {
  return { titulo, conteudo: [cabecalho({ titulo, voltar: VOLTAR }), estadoVazio(frase, acao)] };
}

/**
 * Sincroniza para achar o pedido que não está neste aparelho. Terminada a
 * rodada, a tela se redesenha com o que ela trouxe (o pedido, ou "ainda não
 * chegou"), e o foco vai para o título novo: a mesma rota não o moveria, e o
 * leitor de tela não saberia que a procura acabou.
 */
function procurar(ctx, id) {
  const atual = { id, procurando: true };
  busca = atual;
  ctx.estado.sincronizarAgora().finally(() => {
    if (busca !== atual) return;
    atual.procurando = false;
    if (!naTela(id)) return;
    ctx.navegar(rotaDoPedido(id));
    focarNoTitulo();
  });
}

/** O pedido que não está neste aparelho: procurando, ou procurado e não achado. */
function pedidoQueNaoChegou(ctx, id) {
  const { estado } = ctx;
  if (busca?.id !== id) procurar(ctx, id);
  if (busca.procurando) {
    const titulo = 'Pedido';
    return { titulo, conteudo: [cabecalho({ titulo, voltar: VOLTAR }), estadoVazio('Procurando o pedido…')] };
  }
  const sincronizar = botao({
    rotulo: 'Sincronizar agora', peso: 'primario', icone: 'sincronizar',
    aoClicar: () => {
      procurar(ctx, id);
      ctx.navegar(rotaDoPedido(id));
    },
  });
  const frase = estado.sincronia.erro
    ? 'Não deu para procurar o pedido: a sincronia deste aparelho não terminou. O motivo está logo abaixo.'
    : 'Este pedido ainda não chegou a este aparelho. Ele aparece quando quem fez o pedido sincronizar; peça para essa pessoa abrir o app.';
  const titulo = 'Pedido ainda não chegou';
  return { titulo, conteudo: [cabecalho({ titulo, voltar: VOLTAR }), estadoVazio(frase, sincronizar), linhaDeSincronia(ctx)] };
}

/**
 * Um pedido, pela rota #/pedido/<id>.
 * @param {object} ctx
 * @param {string} id da barra de endereço
 * @returns {{titulo: string, conteudo: Node[], formulario?: boolean}}
 */
export function telaPedido(ctx, id) {
  const { estado } = ctx;
  const documento = estado.documento;
  const naoEncontrado = () => semPedido('Pedido não encontrado',
    'Este pedido não foi encontrado. Confira o endereço, ou abra um dos pedidos da lista.',
    botao({ rotulo: 'Ver os pedidos', href: '#/pedidos' }));
  if (!ehId(id)) return naoEncontrado();
  const pedido = pedidoGravado(documento, id);
  if (pedido) {
    const conhecida = (pessoa) => Object.hasOwn(documento.pessoas, pessoa);
    return conhecida(pedido.de) && conhecida(pedido.para) ? telaDoPedido(ctx, id, pedido) : naoEncontrado();
  }
  if (!estado.ligada) {
    return semPedido('Pedido não encontrado', 'Este aparelho ainda não está na escala. Abra o convite e depois o pedido de novo.',
      botao({ rotulo: 'Entrar com um convite', peso: 'primario', icone: 'entrar', href: '#/entrar' }));
  }
  return pedidoQueNaoChegou(ctx, id);
}

/**
 * Os pedidos de quem usa o aparelho: os que recebeu e os que fez, os que
 * esperam resposta primeiro (pedidosPara e pedidosDe).
 * @param {object} ctx
 * @returns {{titulo: string, conteudo: Node[], formulario?: boolean}}
 */
export function telaPedidos(ctx) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const titulo = 'Pedidos de troca';
  const cabeca = cabecalho({
    titulo,
    voltar: { href: '#/mes', rotulo: 'Mês' },
    apoio: 'Trocas e dias passados entre colegas. Para pedir, toque num dia seu no calendário.',
  });
  if (!pessoasAtivas(documento).length) {
    return { titulo, conteudo: [cabeca, estadoVazio('Ninguém no revezamento ainda. Cadastre quem divide o celular do sobreaviso.',
      botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))] };
  }
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  if (!eu) {
    return {
      titulo,
      formulario: true,
      conteudo: [cabeca, seletorDeQuemUsa(ctx, { id: 'pedidos-eu', explicacao: 'Para ver os seus pedidos, diga quem usa este aparelho.' })],
    };
  }
  const paraMim = pedidosPara(documento, eu.id, agora);
  const meus = pedidosDe(documento, eu.id, agora);
  if (!paraMim.length && !meus.length) {
    return {
      titulo,
      conteudo: [cabeca,
        estadoVazio('Nenhum pedido ainda. Para pedir uma troca, ou passar um dia seu a outra pessoa, toque no dia no calendário.',
          botao({ rotulo: 'Ver o mês', peso: 'primario', icone: 'mes', href: '#/mes' })),
        linhaDeSincronia(ctx)],
    };
  }
  const lista = (itens) => h('ul', { class: 'lista' }, itens.map((item) => linhaDoPedido(documento, item, eu.id)));
  return {
    titulo,
    conteudo: [
      cabeca,
      secao('Para você', paraMim.length ? lista(paraMim) : h('p', { class: 'apoio-texto' }, 'Nenhum pedido para você.')),
      secao(`Pedidos de ${primeiroNome(eu.nome)}`, meus.length ? lista(meus) : h('p', { class: 'apoio-texto' }, `${primeiroNome(eu.nome)} ainda não fez pedido.`)),
      linhaDeSincronia(ctx),
    ],
  };
}
