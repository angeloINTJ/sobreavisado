/**
 * construtor.js (tela) — o construtor justo da escala do mês
 * (#/montar/AAAA-MM; #/montar, #/modelo e #/modelo/AAAA-MM são apelidos).
 * Mês e a proposta entram por aqui, pelo "Montar a escala do mês". O que se
 * grava é uma proposta: ela só vale quando todos com dia no mês aceitarem, e
 * até lá vale a escala aceita (dominio/propostas.js).
 *
 * UMA TELA SÓ
 * -----------
 * O calendário já vem sugerido (dominio/justica.js, sugerirEscala), ou com a
 * proposta pendente do mês, ou com a escala aceita dele (dominio/rascunho.js,
 * POR ONDE COMEÇA). Tocar num dia abre a folha dele (ui/proposta.js,
 * abrirFolhaDoDia): escolher uma pessoa, ou "Ninguém", troca a pessoa e deixa o
 * dia FIXO, com o alfinete; "Soltar este dia" tira o alfinete. "Sugerir de
 * novo" refaz só os dias soltos, em volta dos fixos, e "Soltar os dias fixos"
 * solta todos. O painel "Como fica o saldo" (ui/justica.js) acompanha cada
 * escolha. "Propor a escala de janeiro" é o primário; com a Escala livre
 * (veja PUBLICAR), "Publicar a escala de janeiro" passa a ser, e o Propor fica
 * secundário. "Cancelar" descarta o rascunho do mês e volta a Mês.
 *
 * O RASCUNHO
 * ----------
 * Vive só na memória deste módulo, um por mês, enquanto a página está aberta:
 * trocar de mês no seletor, ou ir a outra tela (Pessoas, Ausências) e voltar,
 * não perde o que se montou. O Propor que grava e o Cancelar o descartam, e a
 * visita seguinte começa de novo pela proposta, pela escala aceita ou pela
 * sugestão. Fora deles, só sai o rascunho de outra escala (o aparelho saiu
 * desta e entrou noutra com a página aberta), que fala de gente que o
 * documento não conhece (rascunhoDaEscala). Ao voltar, a tela desenha o
 * rascunho como estava, com os fixos, sobre o documento de agora: a ausência
 * que chegou aparece no dia (o ponto e o rótulo), o Propor recusa o que ficou
 * inválido, e Sugerir de novo refaz. A proposta que chegou de outro aparelho
 * não troca o rascunho: a faixa diz que o mês tem uma proposta esperando
 * aceite, e não que ela está aqui (avisoDaPropostaDoMes, pela versão de onde
 * o rascunho começou), e oferece "Começar pela proposta" (discreto), que
 * descarta o rascunho do mês e recomeça pelos dias dela, sem fixos; é o que
 * "Montar a escala de novo", na proposta, encontra quando um rascunho velho
 * ficou na memória. É um formulário: uma sincronia não redesenha a tela
 * (app.js), para não apagar o que se monta; um aviso diz que a escala mudou
 * em outro aparelho. Escolher, soltar e Sugerir de novo atualizam o próprio
 * DOM (as faixas do mês, o calendário, a legenda, os avisos e o painel),
 * lendo o documento de agora; o resto fica como foi desenhado. A faixa da
 * proposta acompanha o rascunho: depois de Sugerir de novo ou de soltar, a
 * proposta já não é o que ele mostra, e ela diz só que o mês tem uma.
 *
 * PROPOR
 * ------
 * Confere o rascunho contra o documento de agora (conferirRascunho): uma
 * ausência marcada em outro aparelho depois do rascunho, ou uma troca aceita
 * lá que mudou a escala aceita de um dia dele (rascunho.js, A ESCALA QUE
 * MUDOU), recusa sem gravar, a frase manda Sugerir de novo, e o calendário se
 * redesenha com o documento de agora.
 * Substituir uma proposta que já espera aceite pede confirmação. Grava por
 * estado.editar(salvarProposta), conferindo de novo no documento que vai ser
 * gravado (a sincronia pode ter chegado entre a conferência e a gravação), e
 * só então avisa, vai para a proposta e a faz valer no aparelho sem GitHub
 * (fazerValerNoAparelho). Se o aparelho não guarda, a tela diz isso junto do
 * botão, e nenhum aviso de "salva" sai. Quem propõe conta como tendo aceitado,
 * e por isso a tela precisa saber quem usa o aparelho: sem isso, pergunta ali
 * mesmo.
 *
 * PUBLICAR
 * --------
 * Com a permissão Escala livre, e o modo administrador desligado, o mês vale
 * sem o aceite dos colegas: "Publicar a escala de janeiro" pede uma
 * confirmação que diz isso (e que a proposta do mês que espera aceite, se
 * houver, é descartada) e grava por estado.decidir(publicarEscala), que
 * confere o rascunho como o Propor. Valendo, o rascunho sai, como no Propor, a
 * tela vai para o Mês e o aviso diz que a escala foi publicada; recusada, a
 * frase entra na região viva do resultado, a mesma do Propor.
 *
 * AS OUTRAS EQUIPES
 * -----------------
 * Uma pessoa pode estar também na escala de outra equipe (dominio/vinculos.js):
 * a sugestão, a folha do dia, o Propor e o Publicar recebem as escalas de fora
 * deste aparelho (ui/vinculo.js), lidas na hora de cada conta, e dentro da
 * transformação ao gravar; antes de gravar, a tela sincroniza as outras
 * equipes. Quando alguém do revezamento está numa equipe que este aparelho não
 * lê (bloqueioDoMes), o mês fica travado: o Propor e o Publicar ficam
 * desabilitados, com a frase que pede a consulta logo acima deles, e o painel
 * do saldo mostra a mesma frase numa faixa.
 *
 * AS REGIÕES VIVAS
 * ----------------
 * Três, nenhuma dentro de outra: os avisos da sugestão, junto de "Sugerir de
 * novo"; a faixa do saldo, no painel; e o resultado do Propor (a recusa, a
 * falha ao guardar), junto do botão e no mesmo item da grade que ele (o padrão
 * de telas/ausencias.js: vazia, ela não abre folga). Cada uma só muda quando
 * o texto muda. O aviso de cada escolha vai no aviso passageiro.
 *
 * O FOCO
 * ------
 * Escolher e soltar redesenham o calendário, e o dia tocado sai do ar: o foco
 * volta ao botão do mesmo dia (idDoDia). "Soltar os dias fixos" fica
 * desabilitado sem fixo, e o navegador tira o foco do botão desabilitado: ele
 * vai para "Sugerir de novo". O Propor e o Publicar desabilitam os dois
 * botões enquanto gravam; se a gravação falha ou é recusada, o foco volta ao
 * botão tocado. Trocar o mês muda a rota,
 * e o foco volta ao seletor, e não ao título. "Começar pela proposta" sai da
 * tela com a faixa que o tinha: o foco vai para o título.
 *
 * O RELÓGIO
 * ---------
 * O desenho usa ctx.agora, o relógio do app, que ele acerta a cada redesenho:
 * o calendário (o dia de hoje, o que já passou) e as faixas saem dele, também
 * quando escolher, soltar ou Sugerir de novo redesenham o rascunho. A tela é
 * um formulário, que o relógio de cada minuto não redesenha: o dia que se
 * encerra com ela aberta continua desenhado como estava. As ações usam o
 * instante do toque: escolher recusa esse dia, e Sugerir de novo e o Propor
 * põem nele o da escala aceita.
 */
import { nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { salvarProposta, situacaoDaProposta } from '../../dominio/propostas.js';
import {
  avisoDaPropostaDoMes, avisoDoMesAnterior, comecarRascunho, conferirRascunho, escolherNoDia, fraseDaEscolha, fraseDoSoltar,
  frasesDosAvisos, mostraAProposta, publicarEscala, rascunhoDaEscala, soltarDia, soltarTodos, sugerirDeNovo,
} from '../../dominio/rascunho.js';
import { maiuscula } from '../../dominio/textos.js';
import { ausentesDoDia } from '../ausencia.js';
import { avisar, botao, cabecalho, campo, confirmar, estadoVazio, faixa } from '../componentes.js';
import { fraseDaFalha, tomDaRecusa } from '../decisao.js';
import { h, preencher } from '../dom.js';
import { feriadoDoDia, fraseDoFeriado } from '../feriado.js';
import { painelDoSaldo } from '../justica.js';
import { acessoIndisponivel, adminAtivo, podeVer } from '../permissoes.js';
import { pessoaDoAparelho, seletorDeQuemUsa } from '../pessoa.js';
import {
  abrirFolhaDoDia, calendarioDaProposta, fazerValerNoAparelho, frasesDasMarcas, frasesDasSubstituicoes, idDoDia, mesesDoConstrutor,
  nomeDoMes, partesDoMes, rotaDaProposta, rotaDoConstrutor, tituloDaChave,
} from '../proposta.js';
import { bloqueioDaEquipe, escalasDeFora, sincronizarOutras } from '../vinculo.js';
import { rotaDoMes } from './mes.js';

const TITULO = 'Montar a escala do mês';
const FALHA_AO_GUARDAR = 'Não foi possível guardar a proposta neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
const FALHA_NA_DECISAO = 'Não foi possível terminar a decisão neste aparelho. Libere espaço no navegador, abra o app de novo e confira o mês.';

const ID_DO_MES = 'construtor-mes';
const ID_DE_SUGERIR = 'construtor-sugerir';
const ID_DE_SOLTAR = 'construtor-soltar';
const ID_DE_PROPOR = 'construtor-propor';
const ID_DE_PUBLICAR = 'construtor-publicar';
const ID_DO_BLOQUEIO = 'construtor-bloqueio';
const ID_DOS_AVISOS = 'construtor-avisos';
const ID_DO_RESULTADO = 'construtor-resultado';

/**
 * Quem está num dia solto, na folha do dia, pela origem do rascunho: "Na
 * sugestão: Bruno Reis." Depois de soltar (origem 'mista'), o dia solto pode
 * ter a escolha de antes, e a folha diz só "Neste dia", como a de Mês.
 */
const SOLTO = { sugestao: 'Na sugestão', proposta: 'Na proposta', aceita: 'Na escala aceita', mista: 'Neste dia' };

/**
 * Os rascunhos, por mês, enquanto a página está aberta: {rascunho, avisos, resultado}.
 * `avisos` são as frases da última sugestão (ou do começo), e `resultado`, a
 * recusa ou a falha do último Propor ({texto, tom}), que volta a cada desenho.
 */
const rascunhos = new Map();
/**
 * O que está sendo gravado, {chave, acao}: a chave (equipe/mês) e 'propor' ou 'publicar', para o botão continuar
 * "Propondo…" ou "Publicando…", e o outro desabilitado, se a tela for redesenhada no meio.
 */
let emCurso = null;
/** O seletor trocou o mês: o foco volta a ele no desenho do mês novo. */
let focarNoMes = false;

/** Chave única do rascunho por equipe e mês. */
function chaveDoRascunho(ctx, mes) {
  return `${ctx.equipes?.ativa.id ?? 'principal'}/${mes}`;
}

/** Os rótulos do Propor e do Publicar, pelo id do botão, e o rótulo de cada um enquanto grava. */
function rotulosDasAcoes(doMes) {
  return {
    [ID_DE_PROPOR]: { rotulo: `Propor a escala de ${doMes}`, emCurso: 'Propondo…' },
    [ID_DE_PUBLICAR]: { rotulo: `Publicar a escala de ${doMes}`, emCurso: 'Publicando…' },
  };
}

/** Diz se a Escala livre vale nesta tela: a permissão, com o modo administrador desligado (ele edita o mês em Mês). */
function comEscalaLivre(ctx) {
  return !adminAtivo(ctx) && podeVer(ctx, 'livre');
}

/** As frases do começo de um rascunho: quem saiu de um dia da origem e os avisos da sugestão, sem repetir. */
function avisosDoComeco(documento, { avisos, substituicoes }) {
  return [...new Set([...frasesDasSubstituicoes(documento, substituicoes), ...frasesDosAvisos(documento, avisos)])];
}

/** A legenda do calendário do construtor: o que é o alfinete e o que Sugerir de novo faz e, à vista, as marcas (as da proposta). */
function legendaDoConstrutor(calendario) {
  return ['Toque num dia para trocar a pessoa: o dia fica fixo, com o alfinete. Sugerir de novo refaz só os dias soltos.',
    ...frasesDasMarcas(calendario)].join(' ');
}

/** A faixa dos avisos: uma lista de frases, no tom de alerta, sem `role` (ela entra numa região viva). */
function faixaDosAvisos(frases) {
  return frases.length > 0 && faixa(h('ul', { class: 'lista-simples' }, frases.map((frase) => h('li', { class: 'linha-bloco' }, frase))), 'alerta');
}

/**
 * O construtor da escala do mês.
 * @param {object} ctx
 * @param {string} [parametro] o mês da rota ("AAAA-MM"); fora dos meses oferecidos, vale o de plantão
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaConstrutor(ctx, parametro) {
  if (!podeVer(ctx, 'montar')) return acessoIndisponivel(TITULO, { href: '#/mes', rotulo: 'Mês' });
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const meses = mesesDoConstrutor(ctx);
  const mes = meses.includes(parametro) ? parametro : meses[0];
  const doMes = nomeDoMes(mes);
  const voltar = { href: rotaDoMes(...partesDoMes(mes)), rotulo: 'Mês' };
  const cabeca = cabecalho({ titulo: TITULO, voltar });

  if (!pessoasAtivas(documento).length) {
    return {
      titulo: TITULO,
      formulario: true,
      conteudo: [cabeca, estadoVazio('Cadastre as pessoas do revezamento antes de montar a escala.',
        botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
    };
  }
  if (!pessoaDoAparelho(estado)) {
    return {
      titulo: TITULO,
      formulario: true,
      conteudo: [cabeca, seletorDeQuemUsa(ctx, {
        id: 'construtor-eu',
        explicacao: 'Quem monta a escala do mês conta como tendo aceitado a proposta. Diga quem usa este aparelho; dá para mudar depois em Ajustes.',
        foco: () => document.getElementById(ID_DO_MES),
      })],
    };
  }

  const chave = chaveDoRascunho(ctx, mes);
  if (!rascunhos.has(chave) || !rascunhoDaEscala(documento, rascunhos.get(chave).rascunho)) {
    const comeco = comecarRascunho(documento, mes, agora, escalasDeFora(ctx));
    rascunhos.set(chave, { rascunho: comeco.rascunho, avisos: avisosDoComeco(documento, comeco), resultado: null });
  }
  const { resultado } = rascunhos.get(chave);

  // ---- o mês
  const escolhaDoMes = h('select', {
    name: 'mes',
    onchange: () => {
      focarNoMes = true;
      ctx.navegar(rotaDoConstrutor(escolhaDoMes.value));
    },
  }, meses.map((valor) => h('option', { value: valor, selected: valor === mes }, tituloDaChave(valor))));
  if (focarNoMes) {
    focarNoMes = false;
    // app.js leva o foco ao título na troca de rota, logo depois deste desenho: o seletor o pega de volta em seguida.
    requestAnimationFrame(() => escolhaDoMes.focus());
  }

  // ---- as partes que cada escolha redesenha
  // As faixas do mês (a proposta que espera aceite e o mês anterior que ainda não vale), fora de região viva: o que muda
  // nelas acompanha uma ação que já tem o seu aviso.
  const lugarDasFaixas = h('div', { class: 'faixas-do-mes' });
  const lugarDoCalendario = h('div', {});
  const legenda = h('p', { class: 'apoio-texto' });
  const regiaoDosAvisos = h('div', { class: 'faixa-viva', 'aria-live': 'polite', id: ID_DOS_AVISOS });
  const painel = painelDoSaldo(ctx, mes, doMes);
  let avisosMostrados = null;

  const focarNoDia = (dia) => (document.getElementById(idDoDia(dia)) ?? document.getElementById(ID_DE_SUGERIR))?.focus();

  /** Guarda o rascunho novo e limpa o resultado do último Propor, que já não fala dele. */
  const guardar = (mudancas) => {
    rascunhos.set(chave, { ...rascunhos.get(chave), ...mudancas, resultado: null });
    document.getElementById(ID_DO_RESULTADO)?.replaceChildren();
  };

  /** Redesenha as faixas do mês, o calendário, a legenda, os avisos e o painel com o rascunho e o documento de agora. */
  const desenharRascunho = () => {
    const { rascunho, avisos } = rascunhos.get(chave);
    const atual = estado.documento;
    const daProposta = avisoDaPropostaDoMes(atual, rascunho, ctx.agora);
    // A proposta que espera aceite e não está no rascunho: a faixa oferece começar por ela.
    const comecarPorEla = daProposta && !mostraAProposta(atual, rascunho, ctx.agora)
      && botao({ rotulo: 'Começar pela proposta', peso: 'discreto', aoClicar: comecarPelaProposta });
    const doMesAnterior = avisoDoMesAnterior(atual, mes, ctx.agora);
    preencher(lugarDasFaixas,
      daProposta && faixa(comecarPorEla ? h('div', { class: 'pilha-curta' }, h('p', {}, daProposta), comecarPorEla) : daProposta, 'neutro'),
      doMesAnterior && faixa(doMesAnterior, 'alerta'));
    const calendario = calendarioDaProposta(ctx, {
      mes, dias: rascunho.dias, rotulo: `Rascunho da escala de ${doMes}`, aoTocar: abrirDia, fixos: rascunho.fixos, destacar: false,
    });
    preencher(lugarDoCalendario, calendario);
    legenda.textContent = legendaDoConstrutor(calendario);
    const texto = avisos.join('\n');
    if (texto !== avisosMostrados) {
      avisosMostrados = texto;
      preencher(regiaoDosAvisos, faixaDosAvisos(avisos));
    }
    soltar.disabled = Object.keys(rascunho.fixos).length === 0;
    painel.atualizar(rascunho);
    atualizarAcoes();
  };

  /** Escolhe quem fica com o dia: o dia fica fixo, ou a frase diz por que não pode. */
  const escolher = (dia, pessoa) => {
    const atual = estado.documento;
    const { rascunho, motivo } = escolherNoDia(atual, rascunhos.get(chave).rascunho, dia, pessoa, new Date(), escalasDeFora(ctx));
    if (motivo) {
      // A folha mostrou a pessoa como possível, e a escala mudou depois (uma sincronia): o calendário se redesenha com ela.
      desenharRascunho();
      focarNoDia(dia);
      avisar(motivo);
      return;
    }
    guardar({ rascunho });
    desenharRascunho();
    focarNoDia(dia);
    avisar(fraseDaEscolha(atual, dia, pessoa));
  };

  /** Solta um dia: ele fica com a pessoa e perde o alfinete. */
  const soltarUm = (dia) => {
    guardar({ rascunho: soltarDia(rascunhos.get(chave).rascunho, dia) });
    desenharRascunho();
    focarNoDia(dia);
    avisar(fraseDoSoltar([dia]));
  };

  /**
   * Descarta o rascunho do mês e recomeça pelos dias da proposta pendente, sem fixos (comecarRascunho). O botão sai
   * com a faixa, que passa a dizer que a proposta está aqui: o foco vai para o título, e não cai no <body>.
   */
  function comecarPelaProposta() {
    const atual = estado.documento;
    const comeco = comecarRascunho(atual, mes, new Date(), escalasDeFora(ctx));
    rascunhos.set(chave, { rascunho: comeco.rascunho, avisos: avisosDoComeco(atual, comeco), resultado: null });
    document.getElementById(ID_DO_RESULTADO)?.replaceChildren();
    desenharRascunho();
    document.querySelector('#conteudo h1')?.focus();
    avisar(comeco.rascunho.origem === 'proposta'
      ? `O rascunho de ${doMes} recomeçou pela proposta.`
      : `O rascunho de ${doMes} recomeçou: a proposta já não espera aceite.`);
  }

  /** A folha do dia: quem está nele e se é fixo, o feriado, quem está ausente, e quem pode ficar com ele. */
  function abrirDia(dia) {
    const { rascunho } = rascunhos.get(chave);
    const atual = estado.documento;
    const pessoa = rascunho.dias[dia];
    const nome = pessoa === null ? 'ninguém' : nomeDe(atual, pessoa);
    const fixo = Object.hasOwn(rascunho.fixos, dia);
    const feriado = feriadoDoDia(atual, dia);
    const ausentes = ausentesDoDia(atual, dia);
    abrirFolhaDoDia(ctx, {
      dia,
      atual: pessoa,
      linhas: [
        fixo ? `Fixo: ${nome}.` : `${SOLTO[rascunho.origem]}: ${nome}.`,
        feriado !== null && `${fraseDoFeriado(feriado)}.`,
        ausentes.length > 0 && `Ausentes neste dia: ${ausentes.join(', ')}.`,
      ].filter(Boolean),
      aoEscolher: (escolhida) => escolher(dia, escolhida),
      extra: fixo ? { rotulo: 'Soltar este dia', aoClicar: () => soltarUm(dia) } : null,
    });
  }

  // ---- as ações do rascunho
  const sugerir = botao({
    rotulo: 'Sugerir de novo', icone: 'sincronizar',
    aoClicar: () => {
      const atual = estado.documento;
      const refeito = sugerirDeNovo(atual, rascunhos.get(chave).rascunho, new Date(), escalasDeFora(ctx));
      guardar({ rascunho: refeito.rascunho, avisos: frasesDosAvisos(atual, refeito.avisos) });
      desenharRascunho();
      avisar(refeito.frase);
    },
  });
  sugerir.id = ID_DE_SUGERIR;
  const soltar = botao({
    rotulo: 'Soltar os dias fixos',
    aoClicar: () => {
      const { rascunho } = rascunhos.get(chave);
      const dias = Object.keys(rascunho.fixos).sort();
      if (!dias.length) return;
      guardar({ rascunho: soltarTodos(rascunho) });
      desenharRascunho();
      // O botão ficou desabilitado, e o navegador tira o foco dele: o foco vai para a ação que vem depois de soltar.
      document.getElementById(ID_DE_SUGERIR)?.focus();
      avisar(fraseDoSoltar(dias));
    },
  });
  soltar.id = ID_DE_SOLTAR;

  // ---- propor e publicar
  const rotulos = rotulosDasAcoes(doMes);
  const regiaoDoResultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite', id: ID_DO_RESULTADO },
    resultado && faixa(resultado.texto, resultado.tom));
  const livre = comEscalaLivre(ctx);
  const propor = botao({
    rotulo: rotulos[ID_DE_PROPOR].rotulo, peso: livre ? 'secundario' : 'primario', icone: 'modelo',
    aoClicar: () => proporEsteMes(ctx, mes, desenharRascunho),
  });
  propor.id = ID_DE_PROPOR;
  const publicar = livre && botao({
    rotulo: rotulos[ID_DE_PUBLICAR].rotulo, peso: 'primario', icone: 'feito',
    aoClicar: () => publicarEsteMes(ctx, mes, desenharRascunho),
  });
  if (publicar) publicar.id = ID_DE_PUBLICAR;
  // A frase do mês travado, logo acima dos botões que ela desabilita; sem bloqueio, fica fora da tela.
  const travado = h('p', { class: 'apoio-texto', id: ID_DO_BLOQUEIO, hidden: true });

  /** Os botões do Propor e do Publicar com o que vale agora: gravando um deles, ou travados pelo mês (bloqueioDoMes). */
  function atualizarAcoes() {
    const bloqueio = bloqueioDaEquipe(ctx);
    const noAr = emCurso?.chave === chave ? emCurso.acao : null;
    travado.textContent = bloqueio ?? '';
    travado.hidden = !bloqueio;
    for (const [elemento, acao] of [[propor, 'propor'], [publicar, 'publicar']]) {
      if (!elemento) continue;
      const { rotulo, emCurso: gravando } = rotulos[elemento.id];
      elemento.lastChild.textContent = noAr === acao ? gravando : rotulo;
      elemento.disabled = noAr !== null || Boolean(bloqueio);
      if (bloqueio) elemento.setAttribute('aria-describedby', ID_DO_BLOQUEIO);
      else elemento.removeAttribute('aria-describedby');
    }
  }
  // Cancelar descarta o rascunho do mês (os dos outros meses ficam) e volta a Mês, pelo link. Abrir o link noutra aba
  // (com Ctrl, Cmd ou Shift) deixa esta tela aberta, e com ela o rascunho.
  const cancelar = botao({
    rotulo: 'Cancelar', peso: 'discreto', href: voltar.href,
    aoClicar: (evento) => {
      if (!evento.ctrlKey && !evento.metaKey && !evento.shiftKey) rascunhos.delete(chave);
    },
  });

  const conteudo = [
    cabeca,
    campo({
      id: ID_DO_MES, rotulo: 'Mês', controle: escolhaDoMes,
      ajuda: livre
        ? 'Publicar faz o mês valer na hora, para todos; a proposta só vale quando todos com dia no mês aceitarem. Os dias que já passaram ficam como estão.'
        : 'A proposta cobre o mês inteiro e só vale quando todos com dia no mês aceitarem. Os dias que já passaram ficam como estão.',
    }),
    lugarDasFaixas,
    lugarDoCalendario,
    legenda,
    // A região dos avisos e as ações são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, regiaoDosAvisos, h('div', { class: 'acoes' }, sugerir, soltar)),
    painel.elemento,
    h('div', {}, regiaoDoResultado, h('div', { class: 'pilha-curta' }, travado, h('div', { class: 'acoes' }, publicar, propor, cancelar))),
  ];
  desenharRascunho();
  return { titulo: TITULO, formulario: true, conteudo };
}

/**
 * Mostra a recusa ou a falha do Propor na região viva e a guarda para os
 * próximos desenhos do mês; a região rola até ficar à vista.
 */
function mostrarResultado(chave, texto, tom) {
  const entrada = rascunhos.get(chave);
  if (entrada) rascunhos.set(chave, { ...entrada, resultado: { texto, tom } });
  const regiao = document.getElementById(ID_DO_RESULTADO);
  regiao?.replaceChildren(faixa(texto, tom));
  regiao?.scrollIntoView({ block: 'nearest' });
}

/**
 * Marca a gravação no ar: os dois botões desabilitados, e o tocado com o
 * rótulo em curso ("Propondo…", ANGULO.md §4.1).
 */
function marcarEmCurso(ctx, mes, acao) {
  const chave = chaveDoRascunho(ctx, mes);
  emCurso = { chave, acao };
  const rotulos = rotulosDasAcoes(nomeDoMes(mes));
  for (const id of [ID_DE_PROPOR, ID_DE_PUBLICAR]) {
    const alvo = document.getElementById(id);
    if (!alvo) continue;
    alvo.disabled = true;
    if ((id === ID_DE_PROPOR) === (acao === 'propor')) alvo.lastChild.textContent = rotulos[id].emCurso;
  }
}

/**
 * Devolve os botões do Propor e do Publicar ao ar, com os rótulos, e o foco
 * ao tocado: a falha e a recusa deixam a pessoa tentar de novo. O mês que
 * ficou travado no meio deixa os dois desabilitados.
 */
function devolverAsAcoes(ctx, mes, focar) {
  emCurso = null;
  const travado = Boolean(bloqueioDaEquipe(ctx));
  for (const [id, { rotulo }] of Object.entries(rotulosDasAcoes(nomeDoMes(mes)))) {
    const alvo = document.getElementById(id);
    if (!alvo) continue;
    alvo.disabled = travado;
    alvo.lastChild.textContent = rotulo;
  }
  document.getElementById(focar)?.focus();
}

/**
 * Propõe o rascunho do mês (veja PROPOR, no começo do arquivo).
 * @param {object} ctx
 * @param {string} mes
 * @param {() => void} redesenhar redesenha o rascunho com o documento de agora: a recusa mostra no calendário o que mudou
 */
async function proporEsteMes(ctx, mes, redesenhar) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const chave = chaveDoRascunho(ctx, mes);
  const entrada = rascunhos.get(chave);
  if (emCurso || !entrada) return;
  const { rascunho } = entrada;
  const doMes = nomeDoMes(mes);
  const agoraDoToque = new Date();
  // Uma tentativa nova: o resultado da anterior sai da tela e da memória (um redesenho no meio o traria de volta).
  rascunhos.set(chave, { ...entrada, resultado: null });
  document.getElementById(ID_DO_RESULTADO)?.replaceChildren();

  // A escala pode ter mudado em outro aparelho depois do rascunho: conferir antes evita gravar (e subir) nada. A tela,
  // que a sincronia não redesenhou, passa a mostrar a ausência (o ponto e o rótulo) no dia que a recusa cita.
  const recusa = conferirRascunho(estado.documento, rascunho, agoraDoToque, escalasDeFora(ctx, equipeId));
  if (recusa) {
    redesenhar();
    mostrarResultado(chave, recusa, 'alerta');
    return;
  }
  if (situacaoDaProposta(estado.documento, mes, agoraDoToque).estado === 'pendente' && !(await confirmar({
    titulo: `Substituir a proposta de ${doMes}?`,
    texto: `${maiuscula(doMes)} já tem uma proposta esperando aceite. A nova fica no lugar dela, e quem tiver algum dia mudado precisa aceitar de novo.`,
    rotulo: 'Substituir a proposta',
  }))) return;
  // Quem usa o aparelho pode ter saído do revezamento enquanto a tela estava aberta.
  const autor = pessoaDoAparelho(estado);
  if (!autor) {
    mostrarResultado(chave, 'Quem usa este aparelho saiu do revezamento. Escolha outra pessoa em Ajustes e tente de novo.', 'perigo');
    return;
  }
  if (emCurso) return;

  marcarEmCurso(ctx, mes, 'propor');
  let motivo = null;
  try {
    // A cópia das outras equipes fica a mais nova que dá para ter: o Propor confere o plantão de lá.
    await sincronizarOutras(ctx, equipeId);
    await estado.editar((documento, carimbo) => {
      const escalas = escalasDeFora(ctx, equipeId);
      motivo = conferirRascunho(documento, rascunho, agoraDoToque, escalas);
      return motivo ? documento : salvarProposta(documento, mes, rascunho.dias, autor.id, agoraDoToque, carimbo, escalas);
    });
  } catch (erro) {
    console.error(erro);
    mostrarResultado(chave, FALHA_AO_GUARDAR, 'perigo');
    devolverAsAcoes(ctx, mes, ID_DE_PROPOR);
    return;
  }
  if (motivo) {
    mostrarResultado(chave, motivo, 'alerta');
    devolverAsAcoes(ctx, mes, ID_DE_PROPOR);
    return;
  }
  emCurso = null;
  rascunhos.delete(chave);
  avisar(`Proposta de ${doMes} salva. Ela vale quando todos com dia no mês aceitarem.`);
  ctx.navegar(rotaDaProposta(mes));
  await fazerValerNoAparelho(ctx, mes);
}

/**
 * Publica o rascunho do mês, com a Escala livre (veja PUBLICAR, no começo do
 * arquivo): a escala vale para todos agora, sem o aceite dos colegas.
 * @param {object} ctx
 * @param {string} mes
 * @param {() => void} redesenhar redesenha o rascunho com o documento de agora: a recusa mostra no calendário o que mudou
 */
async function publicarEsteMes(ctx, mes, redesenhar) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const chave = chaveDoRascunho(ctx, mes);
  const entrada = rascunhos.get(chave);
  if (emCurso || !entrada) return;
  const { rascunho } = entrada;
  const doMes = nomeDoMes(mes);
  const agoraDoToque = new Date();
  // Uma tentativa nova: o resultado da anterior sai da tela e da memória (um redesenho no meio o traria de volta).
  rascunhos.set(chave, { ...entrada, resultado: null });
  document.getElementById(ID_DO_RESULTADO)?.replaceChildren();

  // Conferir antes evita pedir confirmação de um mês que seria recusado; a decisão confere de novo, no documento que lê.
  const recusa = conferirRascunho(estado.documento, rascunho, agoraDoToque, escalasDeFora(ctx, equipeId));
  if (recusa) {
    redesenhar();
    mostrarResultado(chave, recusa, 'alerta');
    return;
  }
  const pendente = situacaoDaProposta(estado.documento, mes, agoraDoToque).estado === 'pendente';
  const confirmado = await confirmar({
    titulo: `Publicar a escala de ${doMes}?`,
    texto: `A escala de ${doMes} passa a valer para todos agora, sem o aceite dos colegas.${
      pendente ? ` A proposta de ${doMes} que espera aceite será descartada.` : ''}`,
    rotulo: 'Publicar a escala',
  });
  if (!confirmado || emCurso) return;

  marcarEmCurso(ctx, mes, 'publicar');
  let resultado;
  try {
    await sincronizarOutras(ctx, equipeId);
    resultado = await estado.decidir((documento, carimbo, agora) => publicarEscala(documento, rascunho, agora, carimbo,
      escalasDeFora(ctx, equipeId)));
  } catch (erro) {
    console.error(erro);
    resultado = { feito: false, motivo: null };
  }
  if (!resultado.feito) {
    const frase = resultado.motivo === null ? FALHA_NA_DECISAO : (fraseDaFalha(resultado.motivo) ?? resultado.motivo);
    mostrarResultado(chave, frase, tomDaRecusa(resultado.motivo));
    devolverAsAcoes(ctx, mes, ID_DE_PUBLICAR);
    // A cópia local não se atualiza sozinha depois de uma decisão recusada.
    estado.sincronizarAgora();
    return;
  }
  emCurso = null;
  rascunhos.delete(chave);
  avisar(`Escala de ${doMes} publicada. Ela já vale para todos.`);
  ctx.navegar(rotaDoMes(...partesDoMes(mes)));
}
