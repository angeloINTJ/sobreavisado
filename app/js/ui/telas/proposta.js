/**
 * proposta.js (tela) — a proposta da escala de um mês (#/proposta/AAAA-MM):
 * o mês proposto com o que muda, como fica o saldo de cada um, quem aceitou e
 * quem falta, o pedido de aceite pelo WhatsApp, e aceitar, editar um dia,
 * refazer, montar a escala de novo e descartar.
 *
 * O MESMO MÊS DO CONSTRUTOR
 * -------------------------
 * O calendário, as frases da legenda e a folha do dia são os do construtor
 * (ui/proposta.js: calendarioDaProposta, frasesDasMarcas e abrirFolhaDoDia):
 * o dia que já passou recuado e sem toque, o ponto da ausência, o número
 * sublinhado do feriado, e na folha quem está no dia, o feriado, quem está
 * ausente e "Quem fica com o celular", com quem não pode ficar com ele
 * desabilitado. A proposta não tem dia fixo, e nada leva o alfinete; tem o
 * destaque do dia que muda de pessoa em relação à escala aceita, que o
 * construtor não tem. Escolher na folha edita só aquele dia, na hora
 * (editarDiaDaProposta). O painel "Como fica o saldo" é o do construtor, só
 * para ler (ui/justica.js, painelDaProposta): os saldos com os dias da
 * proposta, e a faixa de quando a diferença passa de 3 dias, sem mandar
 * soltar dias nem sugerir de novo, que aqui não existem. "Montar a escala de
 * novo" (secundário) abre o construtor no mês, que começa pelos dias desta
 * proposta (dominio/rascunho.js, POR ONDE COMEÇA); ele aparece quando a
 * proposta se edita (quem usa o aparelho é conhecido, e ela não ficou para
 * trás) e o construtor monta o mês (ui/proposta.js, mesesDoConstrutor). Se
 * um rascunho velho do mês ficou na memória, o construtor o mostra e oferece
 * "Começar pela proposta". No mês sem proposta, ou com a proposta
 * descartada, "Montar a escala do mês" segue a mesma regra do mês: fora dos
 * meses que o construtor monta, a tela diz por quê e leva ao mês.
 *
 * QUEM FAZ O QUÊ
 * --------------
 * A escala nova de um mês só vale quando todos os envolvidos aceitam (quem
 * tem dia no mês, na escala aceita ou na proposta); quem monta ou edita conta
 * como tendo aceitado. Toda ação é de quem usa este aparelho (ui/pessoa.js):
 * sem saber quem é, a tela mostra a proposta e pergunta ali mesmo.
 *   - Editar um dia e refazer vão por estado.editar: mudam a proposta, não a
 *     escala aceita, e funcionam sem rede.
 *   - Aceitar e descartar vão por estado.decidir: o último aceite muda a
 *     escala aceita, e a decisão só vale com o PUT aceito pelo GitHub.
 *   - Pedir aceite é um link do WhatsApp (wa.me) que a pessoa toca: um
 *     window.open depois de um await seria bloqueado. A mensagem leva só o
 *     endereço da proposta, nunca o convite (dominio/mensagens.js), e só
 *     existe com a escala ligada ao GitHub: sem ele, ninguém mais a vê.
 *
 * A PROPOSTA DESATUALIZADA
 * ------------------------
 * A escala aceita mudou depois da proposta (uma troca aceita, um dia vazio
 * que alguém pegou): ela não vale até ser refeita, e por isso "Refazer a
 * proposta" é o botão primário, e aceitar e pedir o aceite saem da tela, com o
 * motivo no lugar deles. Um aceite dado agora não faria a proposta valer.
 * "Montar a escala de novo" também sai: o construtor começaria pelos dias de
 * antes da mudança, e o Refazer é quem leva a mudança da escala aceita à
 * proposta (a fusão de três vias de rebasearProposta).
 *
 * O FOCO DEPOIS DE UMA AÇÃO
 * -------------------------
 * Aceitar, descartar, refazer, fazer valer e escolher o dia redesenham a tela
 * e tiram do ar o botão tocado: o foco vai para os dias de quem usa o
 * aparelho, ou para o título (ui/proposta.js, focarNaProposta). Depois de
 * escolher o dia, o foco não volta ao dia (como no construtor): a edição
 * pode ter mudado os dias de quem usa o aparelho e o aceite dele (quem edita
 * conta como tendo aceitado), que ficam junto do aviso das ações.
 *
 * OS DIAS QUE A PESSOA VIU
 * ------------------------
 * Aceitar leva os dias da pessoa que a tela mostrou (`diasVistos`, os do
 * desenho, guardados no fecho do botão). Se outra versão da proposta chegou
 * depois do desenho, nada é gravado: a tela diz "A proposta mudou desde que
 * você abriu." e se redesenha com os dias novos.
 *
 * O MÊS QUE VEM DA BARRA DE ENDEREÇO
 * ----------------------------------
 * O mês passa por ehMes antes de virar chave: "2027-13" ou "constructor"
 * abrem "Proposta não encontrada", não uma tela quebrada.
 *
 * AS OUTRAS EQUIPES
 * -----------------
 * Uma pessoa pode estar também na escala de outra equipe (dominio/vinculos.js),
 * e não fica de sobreaviso nas duas ao mesmo tempo. Aceitar, editar um dia e
 * refazer recebem as escalas de fora deste aparelho (ui/vinculo.js), lidas
 * dentro da transformação, e antes de gravar a tela sincroniza as outras
 * equipes. Quando alguém do revezamento está numa equipe que este aparelho não
 * lê (bloqueioDoMes), o Refazer fica desabilitado, com a frase que pede a
 * consulta junto dele, e o painel do saldo mostra a mesma frase numa faixa.
 *
 * O AVISO QUE SOBREVIVE AO REDESENHO
 * ----------------------------------
 * A tela não é um formulário: uma sincronia e o relógio a redesenham, e a
 * decisão recusada pede uma sincronia logo depois (a cópia local não se
 * atualiza sozinha). Por isso o resultado de uma ação fica guardado no módulo
 * e volta a cada desenho, até a próxima ação ou até a rota mudar. Ele mora
 * numa região viva só, junto das ações e no mesmo item da grade que elas
 * (vazia, não abre folga; o padrão de telas/ausencias.js), e a faixa que
 * entra nela não leva `role`. A ação em curso (aceitar, descartar) também
 * fica no módulo, para o botão continuar desabilitado se a tela for
 * redesenhada no meio.
 */
import { linkDoWhatsApp } from '../../dominio/contatos.js';
import { ehMes } from '../../dominio/datas.js';
import { nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { mensagemDoAceiteDoMes } from '../../dominio/mensagens.js';
import { pessoaDoDia } from '../../dominio/plantao.js';
import {
  aceitarProposta, descartarProposta, editarDiaDaProposta, envolvidos, rebasearProposta, salvarProposta, situacaoDaProposta,
} from '../../dominio/propostas.js';
import { agruparDias, diaCurto, intervaloDeDias, maiuscula, primeiroNome } from '../../dominio/textos.js';
import { ausentesDoDia } from '../ausencia.js';
import { avisar, botao, cabecalho, confirmar, estadoVazio, faixa, secao, selo } from '../componentes.js';
import { fraseDaFalha, tomDaRecusa } from '../decisao.js';
import { h } from '../dom.js';
import { feriadoDoDia, fraseDoFeriado } from '../feriado.js';
import { painelDaProposta } from '../justica.js';
import { acessoIndisponivel, podeEditarEquipe, podeVer } from '../permissoes.js';
import { avatar, pessoaDoAparelho, seletorDeQuemUsa } from '../pessoa.js';
import {
  ID_DOS_MEUS_DIAS, abrirFolhaDoDia, calendarioDaProposta, diasDe, fazerValerNoAparelho, focarNaProposta, frasesDasSubstituicoes,
  frasesDosConflitos, legendaDoCalendario, mesesDoConstrutor, nomeDoMes, partesDoMes, rotaDaProposta, rotaDoConstrutor, tituloDaChave,
} from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';
import { bloqueioDaEquipe, escalasDeFora, sincronizarOutras } from '../vinculo.js';
import { enderecoDoApp } from './conexao.js';
import { rotaDoMes } from './mes.js';

const ID_DA_REGIAO = 'proposta-avisos';
const FALHA_AO_GUARDAR = 'Não foi possível guardar a proposta neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
const FALHA_NA_DECISAO = 'Não foi possível terminar a decisão neste aparelho. Libere espaço no navegador, abra o app de novo e confira a proposta.';

/** O resultado da última ação, que volta a cada desenho da mesma rota: {rota, tom, blocos}. */
let aviso = null;
/** A ação no ar, para o botão dela continuar "carregando" num redesenho: {rota, acao}. */
let emCurso = null;

// O aviso é da visita: sair da rota (ou ir para outro mês) o encerra.
window.addEventListener('hashchange', () => { aviso = null; });

/**
 * O que dizer quando uma decisão é recusada (estado.decidir e o domínio): o
 * que houve e o que fazer. As falhas de conexão e de acesso são as de toda
 * decisão (ui/decisao.js); os códigos de propostas.js são daqui.
 * @param {string|null} motivo null quando a falha foi neste aparelho (guardar)
 * @param {string} mes
 * @returns {string}
 */
function fraseDoMotivo(motivo, mes) {
  const doMes = nomeDoMes(mes);
  const falha = fraseDaFalha(motivo);
  if (falha) return falha;
  const frases = {
    'mes-invalido': 'Este endereço não é de um mês. Abra a proposta pelo calendário.',
    'sem-proposta': `${maiuscula(doMes)} não tem proposta esperando aceite.`,
    efetiva: `A escala de ${doMes} já vale: todos aceitaram.`,
    descartada: `A proposta de ${doMes} foi descartada. Para mudar ${doMes}, monte outra proposta.`,
    'nao-envolvida': `Você não tem dia em ${doMes}, nem na escala aceita nem na proposta: não precisa aceitar.`,
    mudou: 'A proposta mudou desde que você abriu. Confira os seus dias de novo.',
  };
  if (motivo === null) return FALHA_NA_DECISAO;
  return Object.hasOwn(frases, motivo) ? frases[motivo] : 'Não deu para gravar a decisão. Sincronize e tente de novo.';
}

/** A faixa de um aviso: parágrafos e listas, no tom dele. Sem `role`: ela entra numa região viva. */
function faixaDoAviso({ tom, blocos }) {
  return faixa(blocos.map((bloco) => (Array.isArray(bloco)
    ? h('ul', { class: 'lista-simples' }, bloco.map((item) => h('li', { class: 'linha-bloco' }, item)))
    : h('p', {}, bloco))), tom);
}

/**
 * Mostra o resultado de uma ação na região viva (o leitor de tela o anuncia)
 * e o guarda para os próximos desenhos desta rota. A região fica junto do
 * aceite, e a ação pode ter sido tocada longe dela (refazer, no alto; o dia,
 * no calendário): ela rola até ficar à vista.
 * @param {string} mes
 * @param {'neutro'|'alerta'|'perigo'} tom
 * @param {Array<string|string[]>} blocos parágrafos, ou listas de itens
 * @returns {boolean} false quando a tela à vista não tem a região (a proposta já não espera aceite)
 */
function anunciar(mes, tom, blocos) {
  aviso = { rota: rotaDaProposta(mes), tom, blocos };
  const regiao = document.getElementById(ID_DA_REGIAO);
  regiao?.replaceChildren(faixaDoAviso(aviso));
  regiao?.scrollIntoView({ block: 'nearest' });
  return Boolean(regiao);
}

/** Tira o aviso da tela e da memória: uma ação nova começa. */
function limparAviso() {
  aviso = null;
  document.getElementById(ID_DA_REGIAO)?.replaceChildren();
}

/** Diz se a tela à vista é a proposta deste mês (a pessoa pode ter saído durante uma decisão). */
function naTela(mes) {
  return location.hash === rotaDaProposta(mes);
}

/** Desabilita o botão da ação no ar e troca o rótulo pelo que está em curso (ANGULO.md §4.1). */
function marcarEmCurso(id, rotulo) {
  const alvo = document.getElementById(id);
  if (!alvo) return;
  alvo.disabled = true;
  alvo.lastChild.textContent = rotulo;
}

/** O Refazer de volta ao ar, com o rótulo e o foco, depois de uma falha que não redesenhou a tela. */
function devolverORefazer() {
  const alvo = document.getElementById('proposta-refazer');
  if (!alvo) return;
  alvo.disabled = false;
  alvo.lastChild.textContent = 'Refazer a proposta';
  alvo.focus();
}

/**
 * Uma decisão recusada: a tela redesenhada (os botões voltam, e com 'mudou'
 * os dias são os novos), o foco nos dias de quem usa o aparelho, a frase do
 * motivo na região viva, e uma sincronia para a cópia local alcançar o que a
 * decisão leu. Fora da tela, ou numa tela sem a região (a proposta já não
 * espera aceite), a frase vai no aviso passageiro.
 */
function recusar(ctx, mes, motivo) {
  const frase = fraseDoMotivo(motivo, mes);
  const tom = tomDaRecusa(motivo);
  let mostrada = false;
  if (naTela(mes)) {
    ctx.navegar(rotaDaProposta(mes));
    // O foco antes do aviso: a região rola até ficar à vista, e o foco não a tira de lá.
    focarNaProposta(mes);
    mostrada = anunciar(mes, tom, [frase]);
  }
  if (!mostrada) avisar(frase);
  ctx.estado.sincronizarAgora();
}

/**
 * Aceita a proposta por quem usa o aparelho, com os dias dela que a tela
 * mostrou. Se o aceite completa a proposta, a escala do mês passa a valer na
 * mesma rodada (estado.decidir).
 */
async function aceitar(ctx, mes, diasVistos) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  if (!eu || emCurso) return;
  const doMes = nomeDoMes(mes);
  limparAviso();
  emCurso = { rota: rotaDaProposta(mes), acao: 'aceitar' };
  marcarEmCurso('proposta-aceitar', 'Aceitando…');
  let resultado;
  try {
    // O aceite confere o plantão de quem aceita nas outras equipes: a cópia delas fica a mais nova que dá para ter.
    await sincronizarOutras(ctx, equipeId);
    resultado = await estado.decidir((documento, carimbo, agora) => aceitarProposta(documento, mes, eu.id, agora, carimbo, diasVistos,
      escalasDeFora(ctx, equipeId)));
  } catch (erro) {
    console.error(erro);
    resultado = { feito: false, motivo: null };
  } finally {
    emCurso = null;
  }
  if (!resultado.feito) {
    recusar(ctx, mes, resultado.motivo);
    return;
  }
  const valeu = situacaoDaProposta(estado.documento, mes, new Date()).estado === 'efetiva';
  avisar(valeu ? `A escala de ${doMes} passou a valer.` : `Você aceitou a escala de ${doMes}.`);
  focarNaProposta(mes);
}

/** Descarta a proposta, depois de confirmar. A escala aceita do mês não muda. */
async function descartar(ctx, mes) {
  const { estado } = ctx;
  const doMes = nomeDoMes(mes);
  if (emCurso) return;
  const confirmado = await confirmar({
    titulo: `Descartar a proposta de ${doMes}?`,
    texto: `Ninguém mais precisa aceitá-la, e a escala aceita de ${doMes} continua como está. Para mudar ${doMes}, monte outra proposta.`,
    rotulo: 'Descartar a proposta',
    destrutivo: true,
  });
  if (!confirmado || emCurso) return;
  limparAviso();
  emCurso = { rota: rotaDaProposta(mes), acao: 'descartar' };
  marcarEmCurso('proposta-descartar', 'Descartando…');
  let resultado;
  try {
    resultado = await estado.decidir((documento, carimbo) => descartarProposta(documento, mes, carimbo));
  } catch (erro) {
    console.error(erro);
    resultado = { feito: false, motivo: null };
  } finally {
    emCurso = null;
  }
  if (!resultado.feito) {
    recusar(ctx, mes, resultado.motivo);
    return;
  }
  avisar(`Proposta de ${doMes} descartada.`);
  focarNaProposta(mes);
}

/**
 * Muda um dia da proposta (editarDiaDaProposta, por estado.editar): só esse
 * dia, sobre a versão mais nova. Quem edita conta como tendo aceitado.
 */
async function editarDia(ctx, mes, dia, pessoa) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  if (!eu) return;
  limparAviso();
  const agora = new Date();
  // Conferir antes evita gravar (e subir) um documento igual quando a edição é recusada.
  const previa = editarDiaDaProposta(estado.documento, mes, dia, pessoa, eu.id, agora, { t: 0, por: '' }, escalasDeFora(ctx, equipeId));
  if (previa.motivo) {
    anunciar(mes, 'alerta', [previa.motivo]);
    return;
  }
  let motivo = null;
  try {
    await estado.editar((documento, carimbo) => {
      const resultado = editarDiaDaProposta(documento, mes, dia, pessoa, eu.id, agora, carimbo, escalasDeFora(ctx, equipeId));
      motivo = resultado.motivo;
      return resultado.documento;
    });
  } catch (erro) {
    console.error(erro);
    anunciar(mes, 'perigo', [FALHA_AO_GUARDAR]);
    return;
  }
  if (motivo) {
    anunciar(mes, 'alerta', [motivo]);
    return;
  }
  const doDia = maiuscula(diaCurto(dia));
  avisar(pessoa === null ? `${doDia} fica sem ninguém na proposta.` : `${doDia} fica com ${primeiroNome(nomeDe(estado.documento, pessoa))} na proposta.`);
  await fazerValerNoAparelho(ctx, mes);
  // A edição redesenhou a tela: o foco vai para os dias de quem usa o aparelho (veja O FOCO DEPOIS DE UMA AÇÃO).
  focarNaProposta(mes);
}

/** "Sex, 4 de dez fica com Bruno, como na escala aceita (a proposta tinha Carla)." */
function fraseDoChoque(documento, { dia, proposta, escala }) {
  const nome = (id) => primeiroNome(nomeDe(documento, id));
  const ficou = escala === null ? 'fica sem ninguém' : `fica com ${nome(escala)}`;
  const tinha = proposta === null ? 'a proposta não tinha ninguém' : `a proposta tinha ${nome(proposta)}`;
  return `${maiuscula(diaCurto(dia))} ${ficou}, como na escala aceita (${tinha}).`;
}

/**
 * Refaz a proposta contra a escala aceita de agora: rebasearProposta e
 * salvarProposta com o que ela devolve, numa edição só, para o gravado ser o
 * que se calculou. Mostra os choques (dias mudados na escala e na proposta,
 * que ficam com a escala) e quem saiu de um dia que não podia ter.
 */
async function refazer(ctx, mes) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  if (!eu || emCurso) return;
  limparAviso();
  const agora = new Date();
  let refeita = null;
  emCurso = { rota: rotaDaProposta(mes), acao: 'refazer' };
  marcarEmCurso('proposta-refazer', 'Refazendo…');
  try {
    // O Refazer tira dos dias quem está de plantão na outra equipe: a cópia dela fica a mais nova que dá para ter.
    await sincronizarOutras(ctx, equipeId);
    await estado.editar((documento, carimbo) => {
      const escalas = escalasDeFora(ctx, equipeId);
      refeita = rebasearProposta(documento, mes, agora, escalas);
      return refeita ? salvarProposta(documento, mes, refeita.dias, eu.id, agora, carimbo, escalas) : documento;
    });
  } catch (erro) {
    console.error(erro);
    emCurso = null;
    // A edição não foi guardada, e a tela não se redesenhou: o botão volta ao ar, com o foco.
    devolverORefazer();
    anunciar(mes, 'perigo', [FALHA_AO_GUARDAR]);
    return;
  } finally {
    emCurso = null;
  }
  // A tela redesenhada pela edição desenhou o botão ainda em curso: se ele continua na tela, volta ao ar.
  const refazerNaTela = document.getElementById('proposta-refazer');
  if (refazerNaTela) {
    refazerNaTela.disabled = Boolean(bloqueioDaEquipe(ctx));
    refazerNaTela.lastChild.textContent = 'Refazer a proposta';
  }
  // Gravada a edição, a tela se redesenhou sem o botão tocado: o foco vai antes do aviso, que rola até ficar à vista.
  if (!refeita) {
    focarNaProposta(mes);
    anunciar(mes, 'alerta', [fraseDoMotivo('sem-proposta', mes)]);
    return;
  }
  if (await fazerValerNoAparelho(ctx, mes)) return;
  const documento = estado.documento;
  const blocos = ['Proposta refeita com a escala aceita de agora.'];
  if (refeita.choques.length) {
    blocos.push('Estes dias mudaram na escala aceita e na proposta, e ficaram como na escala aceita:',
      refeita.choques.map((choque) => fraseDoChoque(documento, choque)));
  }
  const substituicoes = frasesDasSubstituicoes(documento, refeita.substituicoes);
  if (substituicoes.length) blocos.push('Quem não podia ficar com o dia saiu dele:', substituicoes);
  if (naTela(mes)) {
    focarNaProposta(mes);
    anunciar(mes, refeita.choques.length ? 'alerta' : 'neutro', blocos);
  }
}

/**
 * A folha de um dia da proposta: a folha comum do construtor
 * (abrirFolhaDoDia), com quem está no dia, na proposta e na escala aceita, o
 * feriado e quem está ausente, e quem pode ficar com ele; quem está ausente
 * ou fora do revezamento aparece desabilitado, com o motivo. Sem "Soltar este
 * dia": a proposta não tem dia fixo. Escolher fecha a folha e grava na hora
 * só esse dia (editarDia); escolher quem já está nele não grava nada.
 */
function abrirDiaDaProposta(ctx, mes, dia) {
  const documento = ctx.estado.documento;
  const proposta = Object.hasOwn(documento.propostas, mes) ? documento.propostas[mes] : null;
  const atual = proposta?.dias[dia] ?? null;
  const nome = (id) => (id === null ? 'ninguém' : nomeDe(documento, id));
  const feriado = feriadoDoDia(documento, dia);
  const ausentes = ausentesDoDia(documento, dia);
  abrirFolhaDoDia(ctx, {
    dia,
    atual,
    linhas: [
      `Na proposta: ${nome(atual)}. Na escala aceita: ${nome(pessoaDoDia(documento, dia))}.`,
      feriado !== null && `${fraseDoFeriado(feriado)}.`,
      ausentes.length > 0 && `Ausentes neste dia: ${ausentes.join(', ')}.`,
    ].filter(Boolean),
    aoEscolher: (pessoa) => {
      if (pessoa !== atual) editarDia(ctx, mes, dia, pessoa);
    },
  });
}

/**
 * Uma linha de "Quem precisa aceitar": a pessoa, o selo do aceite e, para
 * quem falta (e não é quem usa o aparelho), o pedido de aceite pelo WhatsApp.
 */
function linhaDoAceite(ctx, mes, id, { aceitou, podePedir }) {
  const documento = ctx.estado.documento;
  const pessoa = documento.pessoas[id];
  const primeiro = primeiroNome(pessoa.nome);
  let acao = null;
  if (!aceitou && podePedir) {
    const mensagem = mensagemDoAceiteDoMes(documento, mes, id, enderecoDoApp());
    const link = mensagem ? linkDoWhatsApp(pessoa.telefone, mensagem) : null;
    acao = link
      ? botao({ rotulo: `Pedir aceite a ${primeiro}`, icone: 'mensagem', href: link, alvo: '_blank' })
      : h('p', { class: 'apoio-texto' }, `${primeiro} não tem WhatsApp cadastrado. `,
        h('a', { href: `#/pessoas/${encodeURIComponent(id)}` }, `Cadastrar o WhatsApp de ${primeiro}`));
  }
  return h('li', { class: 'linha-aceite' },
    h('div', { class: 'linha-aceite-topo' },
      avatar(pessoa, 32),
      h('span', { class: 'linha-aceite-nome' }, pessoa.nome),
      aceitou ? selo('Aceitou', 'positivo') : selo('Falta aceitar', 'alerta')),
    acao);
}

/**
 * As faixas do alto: a proposta que precisa ser refeita, e a que já está
 * pronta para valer. "Refazer a proposta" é o primário quando `primario`: na
 * desatualizada, e quando quem usa o aparelho não tem o que aceitar.
 */
function faixasDoEstado(ctx, mes, situacao, eu, primario) {
  const { estado } = ctx;
  const documento = estado.documento;
  const doMes = nomeDoMes(mes);
  const faixas = [];
  if (situacao.desatualizada || situacao.conflitos.length) {
    // O mês travado (veja AS OUTRAS EQUIPES): o Refazer fica desabilitado, com a frase junto dele.
    const bloqueio = eu ? bloqueioDaEquipe(ctx) : null;
    const refazendo = emCurso?.rota === rotaDaProposta(mes) && emCurso.acao === 'refazer';
    const refazerBotao = eu && botao({
      rotulo: refazendo ? 'Refazendo…' : 'Refazer a proposta', peso: primario ? 'primario' : 'secundario', icone: 'sincronizar',
      desabilitado: refazendo || Boolean(bloqueio), aoClicar: () => refazer(ctx, mes),
    });
    if (refazerBotao) {
      refazerBotao.id = 'proposta-refazer';
      if (bloqueio) refazerBotao.setAttribute('aria-describedby', 'proposta-bloqueio');
    }
    const paragrafos = [];
    if (situacao.desatualizada) {
      paragrafos.push(h('p', {}, `A escala de ${doMes} mudou depois desta proposta. Refaça a proposta para levar a mudança a ela: até lá, ela não vale, não se edita nem se aceita.`));
    }
    if (situacao.conflitos.length) {
      paragrafos.push(
        h('p', {}, 'Estes dias estão com quem não pode ficar com eles:'),
        h('ul', { class: 'lista-simples' }, frasesDosConflitos(documento, situacao.conflitos).map((frase) => h('li', { class: 'linha-bloco' }, frase))),
        h('p', {}, 'Toque no dia para escolher outra pessoa, ou refaça a proposta: os dias de quem não pode ficar com eles vão para quem está mais atrás no saldo.'),
      );
    }
    faixas.push(faixa(h('div', { class: 'pilha-curta' }, paragrafos,
      bloqueio && h('p', { id: 'proposta-bloqueio' }, bloqueio),
      refazerBotao), 'alerta'));
  }
  if (situacao.pronta) {
    faixas.push(faixa(h('div', { class: 'pilha-curta' },
      h('p', {}, `Todos aceitaram a escala de ${doMes}.`),
      estado.ligada
        ? [h('p', {}, 'Ela passa a valer na próxima sincronia.'),
          botao({ rotulo: 'Sincronizar agora', icone: 'sincronizar', aoClicar: () => estado.sincronizarAgora() })]
        : eu && botao({ rotulo: `Fazer a escala de ${doMes} valer`, peso: 'primario', icone: 'feito', aoClicar: () => fazerValerNoAparelho(ctx, mes) })),
    'positivo'));
  }
  return faixas;
}

/** A proposta que espera aceite: o que muda, os dias de quem usa o aparelho, quem aceitou e as ações. */
function propostaPendente(ctx, mes, situacao) {
  const { estado } = ctx;
  const documento = estado.documento;
  const proposta = documento.propostas[mes];
  const doMes = nomeDoMes(mes);
  const rota = rotaDaProposta(mes);
  const titulo = `Proposta de ${tituloDaChave(mes).toLocaleLowerCase('pt-BR')}`;
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  const euFalta = Boolean(eu) && situacao.faltam.includes(eu.id);
  const podeMontarProposta = podeVer(ctx, 'montar');
  const editavel = Boolean(eu) && podeMontarProposta && !situacao.desatualizada;

  const calendario = calendarioDaProposta(ctx, {
    mes, dias: proposta.dias, rotulo: titulo, aoTocar: editavel ? (dia) => abrirDiaDaProposta(ctx, mes, dia) : null,
  });
  // Montar de novo é editar o mês inteiro: some com a proposta que não se edita, e no mês que o construtor não monta.
  const montarDeNovo = editavel && mesesDoConstrutor(ctx).includes(mes)
    && h('div', { class: 'acoes' }, botao({ rotulo: 'Montar a escala de novo', icone: 'modelo', href: rotaDoConstrutor(mes) }));

  let dosDias = null;
  if (eu) {
    const primeiro = primeiroNome(eu.nome);
    // Os dias que a tela mostra como de quem usa o aparelho: os mesmos que o aceite leva (diasVistos).
    const meus = diasDe(proposta.dias, eu.id);
    const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite', id: ID_DA_REGIAO },
      aviso?.rota === rota && faixaDoAviso(aviso));
    let acao;
    if (euFalta && situacao.desatualizada) {
      acao = h('p', { class: 'apoio-texto' }, 'Refaça a proposta antes de aceitar: até lá, ela não vale.');
    } else if (euFalta) {
      const emAceite = emCurso?.rota === rota && emCurso.acao === 'aceitar';
      acao = botao({
        rotulo: emAceite ? 'Aceitando…' : `Aceitar a escala de ${doMes}`, peso: 'primario', icone: 'feito', desabilitado: emAceite,
        aoClicar: () => aceitar(ctx, mes, meus),
      });
      acao.id = 'proposta-aceitar';
    } else if (situacao.aceitaram.includes(eu.id)) {
      acao = h('p', { class: 'apoio-texto' }, 'Você já aceitou esta proposta. Se um dia seu mudar nela, o app pede o seu aceite de novo.');
    } else {
      acao = h('p', { class: 'apoio-texto' }, fraseDoMotivo('nao-envolvida', mes));
    }
    // Os dias são o lugar do foco depois de uma ação (focarNaProposta): tabindex -1 os deixa receber o foco sem entrar no Tab.
    dosDias = secao(`Dias de ${primeiro} na proposta`,
      meus.length
        ? h('ul', { class: 'lista-simples', id: ID_DOS_MEUS_DIAS, tabindex: '-1' }, agruparDias(meus).map((bloco) => h('li', { class: 'linha-bloco' },
          h('span', {}, maiuscula(intervaloDeDias(bloco.inicio, bloco.fim))),
          h('span', { class: 'apoio-texto' }, bloco.dias === 1 ? '1 dia' : `${bloco.dias} dias`))))
        : h('p', { class: 'apoio-texto', id: ID_DOS_MEUS_DIAS, tabindex: '-1' }, `${primeiro} não tem dia nesta proposta.`),
      // A região e a ação são UM item da grade: vazia, a região não abre uma folga a mais.
      h('div', {}, regiao, acao));
  }

  // Pedir o aceite de uma proposta desatualizada levaria a pessoa a uma proposta que ela não pode aceitar.
  const podePedir = Boolean(eu) && estado.ligada && !situacao.desatualizada;
  const daLista = envolvidos(documento, mes);
  const faltamOutros = Boolean(eu) && situacao.faltam.some((id) => id !== eu.id);
  const aceites = secao('Quem precisa aceitar',
    daLista.length
      ? h('ul', { class: 'lista-simples' }, daLista.map((id) => linhaDoAceite(ctx, mes, id, {
        aceitou: situacao.aceitaram.includes(id), podePedir: podePedir && id !== eu.id,
      })))
      : h('p', { class: 'apoio-texto' }, `Ninguém tem dia em ${doMes}, nem na escala aceita nem na proposta.`),
    faltamOutros && estado.ligada && situacao.desatualizada && h('p', { class: 'apoio-texto' },
      'Refaça a proposta antes de pedir o aceite: até lá, ela não vale.'),
    faltamOutros && !estado.ligada && h('p', { class: 'apoio-texto' },
      'Para os colegas aceitarem do celular deles, ligue a escala ao GitHub. ', h('a', { href: '#/conectar' }, 'Ligar ao GitHub')));

  const emDescarte = emCurso?.rota === rota && emCurso.acao === 'descartar';
  const descartarBotao = eu && podeMontarProposta && botao({
    rotulo: emDescarte ? 'Descartando…' : 'Descartar a proposta', peso: 'destrutivo', icone: 'excluir', desabilitado: emDescarte,
    aoClicar: () => descartar(ctx, mes),
  });
  if (descartarBotao) descartarBotao.id = 'proposta-descartar';

  return {
    titulo,
    // Enquanto o seletor está à vista, uma sincronia não o redesenha no meio da escolha.
    formulario: !eu,
    conteudo: [
      cabecalho({
        titulo,
        voltar: { href: rotaDoMes(...partesDoMes(mes)), rotulo: 'Mês' },
        apoio: `Só vale quando todos com dia em ${doMes} aceitarem. Até lá, vale a escala aceita.`,
      }),
      faixasDoEstado(ctx, mes, situacao, eu, situacao.desatualizada || !euFalta),
      !eu && seletorDeQuemUsa(ctx, {
        id: 'proposta-eu',
        explicacao: 'Para aceitar, editar ou pedir o aceite, diga quem usa este aparelho.',
        foco: () => document.getElementById('proposta-aceitar'),
      }),
      calendario,
      legendaDoCalendario(ctx, mes, calendario, { tocavel: editavel }),
      montarDeNovo,
      painelDaProposta(ctx, mes, doMes, proposta.dias),
      dosDias,
      aceites,
      descartarBotao && h('div', { class: 'zona-final' }, descartarBotao),
      linhaDeSincronia(ctx),
    ],
  };
}

/**
 * Por que a tela não oferece montar a escala do mês: ele já passou, ou está
 * além dos meses que o construtor monta.
 * @param {object} ctx
 * @param {string} mes "AAAA-MM", fora de mesesDoConstrutor
 * @returns {string}
 */
function foraDoConstrutor(ctx, mes) {
  const meses = mesesDoConstrutor(ctx);
  return mes < meses[0]
    ? 'O mês já passou, e a escala dele fica como está.'
    : `Dá para montar a escala até ${tituloDaChave(meses.at(-1)).toLocaleLowerCase('pt-BR')}.`;
}

/**
 * A proposta da escala de um mês.
 * @param {object} ctx
 * @param {string} mes "AAAA-MM", da barra de endereço
 * @returns {{titulo: string, conteudo: Node[], formulario?: boolean}}
 */
export function telaProposta(ctx, mes) {
  if (!ehMes(mes)) {
    const titulo = 'Proposta não encontrada';
    return {
      titulo,
      conteudo: [cabecalho({ titulo, voltar: { href: '#/mes', rotulo: 'Mês' } }),
        estadoVazio('Esta proposta não foi encontrada. Confira o endereço, ou abra o mês no calendário.',
          botao({ rotulo: 'Ver o mês', href: '#/mes' }))],
    };
  }
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const titulo = `Proposta de ${tituloDaChave(mes).toLocaleLowerCase('pt-BR')}`;
  const doMes = nomeDoMes(mes);
  const voltar = { href: rotaDoMes(...partesDoMes(mes)), rotulo: 'Mês' };

  if (pessoasAtivas(documento).length === 0) {
    return {
      titulo,
      conteudo: [cabecalho({ titulo, voltar }), estado.ligada
        ? estadoVazio('Ninguém no revezamento ainda. Cadastre quem divide o celular do sobreaviso.',
          podeVer(ctx, 'pessoas') && botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))
        : estadoVazio('Este aparelho ainda não está na escala. Abra o convite e depois a proposta de novo.',
          podeVer(ctx, 'equipes') && botao({ rotulo: 'Entrar com um convite', peso: 'primario', icone: 'entrar', href: '#/entrar' }))],
    };
  }

  const situacao = situacaoDaProposta(documento, mes, agora);
  if (situacao.estado === 'pendente') return propostaPendente(ctx, mes, situacao);

  // O construtor só monta os meses dele (o de plantão e os 11 seguintes): fora deles, o link abriria outro mês.
  const podeMontar = podeVer(ctx, 'montar') && mesesDoConstrutor(ctx).includes(mes);
  const montar = (peso) => podeMontar && botao({ rotulo: 'Montar a escala do mês', peso, icone: 'modelo', href: rotaDoConstrutor(mes) });
  const verOMes = botao({ rotulo: `Ver a escala de ${doMes}`, peso: 'primario', icone: 'mes', href: voltar.href });
  let vazio;
  if (situacao.estado === 'efetiva') {
    vazio = estadoVazio(`A escala de ${doMes} já vale: todos aceitaram a proposta.`, verOMes);
  } else if (situacao.estado === 'descartada') {
    vazio = podeMontar
      ? estadoVazio(`A proposta de ${doMes} foi descartada. Para mudar ${doMes}, monte outra proposta.`, montar('primario'))
      : estadoVazio(`A proposta de ${doMes} foi descartada. ${foraDoConstrutor(ctx, mes)}`, verOMes);
  } else if (estado.ligada) {
    vazio = estadoVazio(`${maiuscula(doMes)} não tem proposta neste aparelho. Se você recebeu um link, a proposta aparece quando quem a montou sincronizar: peça para essa pessoa abrir o app.`,
      h('div', { class: 'acoes' },
        botao({ rotulo: 'Sincronizar agora', peso: 'primario', icone: 'sincronizar', aoClicar: () => estado.sincronizarAgora() }),
        montar('secundario')));
  } else {
    vazio = podeMontar
      ? estadoVazio(`${maiuscula(doMes)} não tem proposta. Monte a escala do mês: o app sugere os dias pelo saldo de cada um.`, montar('primario'))
      : estadoVazio(`${maiuscula(doMes)} não tem proposta. ${foraDoConstrutor(ctx, mes)}`, verOMes);
  }
  return { titulo, conteudo: [cabecalho({ titulo, voltar }), vazio, linhaDeSincronia(ctx)] };
}
