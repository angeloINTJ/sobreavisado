/**
 * rascunho.js — o rascunho do construtor justo: a escala de um mês que a
 * pessoa monta na tela (telas/construtor.js) antes de propor.
 *
 * O RASCUNHO
 * ----------
 * Um objeto {mes, dias, fixos, origem, propostaVista}, que vive só na
 * memória da tela:
 *   - dias: todos os dias do mês, dia -> id ou null ("Ninguém");
 *   - fixos: os dias que a pessoa escolheu, dia -> id ou null. Sugerir de
 *     novo refaz só os outros, os SOLTOS, em volta deles (justica.js,
 *     sugerirEscala com os fixos);
 *   - origem: de onde vêm os dias soltos: 'sugestao', 'proposta' (a proposta
 *     pendente do mês), 'aceita' (a escala aceita) ou 'mista' (soltar deixou
 *     num dia solto a escolha que ele tinha, e os soltos vêm de mais de um
 *     lugar). Sugerir de novo a torna 'sugestao'. A folha do dia e a faixa do
 *     saldo falam dela: "Mesmo com a sugestão" só vale para os dias dela;
 *   - propostaVista: o carimbo ({t, por}) da versão da proposta pendente de
 *     onde o rascunho começou, ou null. O rascunho vive enquanto a página
 *     está aberta, e outra versão pode chegar nesse meio tempo (de outro
 *     aparelho, ou da tela da proposta): ela não está no rascunho, e a faixa
 *     da proposta (avisoDaPropostaDoMes) não diz que está.
 * Nada aqui grava: cada função devolve um rascunho novo, e o de antes não
 * muda. Propor é da tela, por salvarProposta (propostas.js), depois de
 * conferirRascunho.
 *
 * POR ONDE COMEÇA
 * ---------------
 * Pela proposta pendente do mês, se houver; senão, pela escala aceita, se o
 * mês tem alguém nela; senão, pela sugestão. Nos dois primeiros casos nenhum
 * dia começa fixo, e:
 *   - o dia encerrado vem da escala aceita, que é o que salvarProposta grava
 *     nele (a sugestão o copia de lá);
 *   - o dia de quem não pode ficar com ele agora (ausente, ou fora do
 *     revezamento) vai para a sugestão, em volta dos outros dias, como no
 *     Refazer da proposta (rebasearProposta), e entra em `substituicoes`;
 *   - o dia vazio da escala aceita também vai para a sugestão: lá ele é um dia
 *     que ninguém pegou (tirarDoRevezamento esvazia os dias de quem sai "para
 *     outra pessoa assumir", e ficarComDia pode deixar um mês com poucos dias
 *     preenchidos). Na proposta, o dia sem ninguém fica sem ninguém: é a
 *     escolha de quem propôs.
 *
 * ESCOLHER E CONFERIR
 * -------------------
 * Escolher confere o dia contra o documento de agora (o dia encerrado e quem
 * não pode ficar com ele são recusados, com a frase da folha). Propor confere
 * o rascunho inteiro de novo (conferirRascunho): uma ausência marcada em outro
 * aparelho, ou uma saída do revezamento, pode ter chegado pela sincronia
 * depois que o mês foi montado, e a tela de formulário não se redesenha
 * sozinha. A recusa diz o que mudou e manda Sugerir de novo, que refaz os
 * dias soltos e descarta, com aviso, o fixo que deixou de valer.
 *
 * AS FRASES
 * ---------
 * As frases da tela que dependem destas regras moram aqui, como as de
 * propostas.js. Nelas a pessoa é chamada pelo primeiro nome, como nas frases
 * da proposta (ui/proposta.js, frasesDasSubstituicoes e frasesDosConflitos);
 * por isso a ausência não usa motivoDaAusencia (ausencias.js), que escreve o
 * nome inteiro, e repete dela só o verbo ("marcou férias", "marcou que está
 * indisponível"). A folha do dia e o painel do saldo mostram o nome inteiro,
 * como rótulo, e a recusa de escolher usa a frase da folha
 * (validarDiaDaProposta), que é a mesma da opção desabilitada.
 *
 * Domínio puro: "agora" chega por parâmetro.
 */
import { ausentesNoDia } from './ausencias.js';
import { diasDoMes, ehMes } from './datas.js';
import { ajustesDe, nomeDe, ordemDoRodizio } from './escala.js';
import { sugerirEscala } from './justica.js';
import { diaEncerrado } from './plantao.js';
import { situacaoDaProposta, validarDiaDaProposta } from './propostas.js';
import { diaCurto, intervaloDeDias, listarDias, maiuscula, primeiroNome, quantosDias, tituloDoMes } from './textos.js';

/**
 * A diferença entre o maior e o menor saldo "depois" do mês, em dias, a partir
 * da qual a faixa do saldo aparece (ela aparece quando a diferença PASSA disso).
 * É a garantia do ótimo local da sugestão (justica.js, 1 + PESO_SEGUIDOS).
 * @type {number}
 */
export const LIMITE_DA_DIFERENCA_EM_DIAS = 3;

/** Lança TypeError se o mês não existe. */
function conferirMes(mes) {
  if (!ehMes(mes)) throw new TypeError(`Mês inválido: ${String(mes)}`);
}

/** O nome do mês no meio da frase: "janeiro". */
function nomeDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return tituloDoMes(ano, numero).split(' ')[0].toLocaleLowerCase('pt-BR');
}

/** O mês logo antes. */
function mesAnterior(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return numero === 1 ? `${String(ano - 1).padStart(4, '0')}-12` : `${mes.slice(0, 5)}${String(numero - 1).padStart(2, '0')}`;
}

/** O primeiro nome de quem tem o id, para o meio da frase. */
function quem(documento, id) {
  return primeiroNome(nomeDe(documento, id));
}

/**
 * Por que a pessoa não pode ficar com o dia: 'fora-do-revezamento' (não está
 * em `ordem`, os ids do revezamento), 'ausente' ou null, que é poder. Ninguém
 * (null) sempre pode. É a regra de propostas.js e de sugerirEscala.
 */
function impedimento(documento, ordem, dia, pessoa) {
  if (pessoa === null) return null;
  if (!ordem.includes(pessoa)) return 'fora-do-revezamento';
  return ausentesNoDia(documento, dia).some((ausente) => ausente.pessoa === pessoa) ? 'ausente' : null;
}

/** "marcou férias" ou "marcou que está indisponível": a ausência da pessoa no dia (a de menor id, como em motivoDaAusencia). */
function oQueMarcou(documento, pessoa, dia) {
  const ausencia = ausentesNoDia(documento, dia).find((ausente) => ausente.pessoa === pessoa);
  return ausencia?.tipo === 'ferias' ? 'marcou férias' : 'marcou que está indisponível';
}

/**
 * Começa o rascunho de um mês: pela proposta pendente, pela escala aceita ou
 * pela sugestão (veja POR ONDE COMEÇA, no começo do arquivo). Nenhum dia
 * começa fixo.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Date} agora
 * @returns {{rascunho: {mes: string, dias: Record<string, string|null>, fixos: {}, origem: 'sugestao'|'proposta'|'aceita',
 *   propostaVista: {t: number, por: string}|null},
 *   avisos: object[], substituicoes: Array<{dia: string, de: string, para: string|null, motivo: 'ausente'|'fora-do-revezamento'}>}}
 *   `avisos` são os de sugerirEscala; `substituicoes`, os dias da origem que não podiam ficar como estavam, em ordem de dia
 * @throws {TypeError} se o mês não existe
 */
export function comecarRascunho(documento, mes, agora) {
  conferirMes(mes);
  const proposta = Object.hasOwn(documento.propostas, mes) ? documento.propostas[mes] : null;
  const aceita = Object.fromEntries(diasDoMes(mes).map((dia) => [dia, Object.hasOwn(documento.dias, dia) ? documento.dias[dia].p ?? null : null]));
  let origem;
  let base;
  if (proposta?.estado === 'pendente') [origem, base] = ['proposta', proposta.dias];
  else if (Object.values(aceita).some((pessoa) => pessoa !== null)) [origem, base] = ['aceita', aceita];
  else {
    const { dias, avisos } = sugerirEscala(documento, mes, agora);
    return { rascunho: { mes, dias, fixos: {}, origem: 'sugestao', propostaVista: null }, avisos, substituicoes: [] };
  }
  const propostaVista = origem === 'proposta' ? { t: proposta.t, por: proposta.por } : null;

  // Os dias que ficam como na origem entram presos na sugestão, que preenche só os outros. O encerrado fica de fora:
  // a sugestão o copia da escala aceita.
  const { horaPassagem } = ajustesDe(documento);
  const ordem = ordemDoRodizio(documento);
  const presos = {};
  const impedidos = [];
  for (const dia of diasDoMes(mes)) {
    if (diaEncerrado(dia, agora, horaPassagem)) continue;
    const pessoa = Object.hasOwn(base, dia) ? base[dia] ?? null : null;
    if (pessoa === null) {
      if (origem === 'proposta') presos[dia] = null;
      continue;
    }
    const motivo = impedimento(documento, ordem, dia, pessoa);
    if (motivo === null) presos[dia] = pessoa;
    else impedidos.push({ dia, de: pessoa, motivo });
  }
  const { dias, avisos } = sugerirEscala(documento, mes, agora, presos);
  return {
    rascunho: { mes, dias, fixos: {}, origem, propostaVista },
    avisos,
    substituicoes: impedidos.map(({ dia, de, motivo }) => ({ dia, de, para: dias[dia], motivo })),
  };
}

/**
 * Escolhe quem fica com um dia, ou "Ninguém" (null): troca a pessoa e fixa o
 * dia. Recusa, com a frase da tela e o mesmo rascunho, o dia encerrado e quem
 * não pode ficar com ele agora (ausente, ou fora do revezamento).
 * @param {object} documento o de agora
 * @param {object} rascunho
 * @param {string} dia um dia do mês do rascunho
 * @param {string|null} pessoa
 * @param {Date} agora
 * @returns {{rascunho: object, motivo: string|null}} motivo null quando a escolha vale
 * @throws {TypeError} se o dia não é do mês do rascunho
 */
export function escolherNoDia(documento, rascunho, dia, pessoa, agora) {
  if (!Object.hasOwn(rascunho.dias, dia)) throw new TypeError(`Dia fora do rascunho de ${rascunho.mes}: ${String(dia)}`);
  if (diaEncerrado(dia, agora, ajustesDe(documento).horaPassagem)) return { rascunho, motivo: `${maiuscula(diaCurto(dia))} já passou.` };
  const impedido = validarDiaDaProposta(documento, dia, pessoa);
  if (impedido) return { rascunho, motivo: `${impedido} Escolha outra pessoa para este dia.` };
  return {
    rascunho: { ...rascunho, dias: { ...rascunho.dias, [dia]: pessoa }, fixos: { ...rascunho.fixos, [dia]: pessoa } },
    motivo: null,
  };
}

/**
 * Solta um dia: ele deixa de ser fixo e fica com quem está nele até Sugerir de
 * novo, e os dias soltos passam a ter origem 'mista'. O dia que não é fixo
 * devolve o mesmo rascunho.
 * @param {object} rascunho
 * @param {string} dia
 * @returns {object}
 */
export function soltarDia(rascunho, dia) {
  if (!Object.hasOwn(rascunho.fixos, dia)) return rascunho;
  const fixos = { ...rascunho.fixos };
  delete fixos[dia];
  return { ...rascunho, fixos, origem: 'mista' };
}

/**
 * Solta todos os dias fixos, com as pessoas onde estão (origem 'mista', como
 * em soltarDia). Sem fixo, devolve o mesmo rascunho.
 * @param {object} rascunho
 * @returns {object}
 */
export function soltarTodos(rascunho) {
  return Object.keys(rascunho.fixos).length === 0 ? rascunho : { ...rascunho, fixos: {}, origem: 'mista' };
}

/**
 * Sugerir de novo: os dias soltos passam a ser os da sugestão (sugerirEscala)
 * em volta dos fixos. O fixo que deixou de valer (o dia encerrado, quem ficou
 * ausente ou saiu do revezamento) sai dos fixos, e o aviso da sugestão diz
 * por quê. A frase diz se algo mudou: "Sugestão refeita em volta de 3 dias
 * fixos." ou "A sugestão continua a mesma."
 * @param {object} documento o de agora
 * @param {object} rascunho
 * @param {Date} agora
 * @returns {{rascunho: object, avisos: object[], mudou: boolean, frase: string}}
 */
export function sugerirDeNovo(documento, rascunho, agora) {
  const { dias, avisos } = sugerirEscala(documento, rascunho.mes, agora, rascunho.fixos);
  const descartados = new Set(avisos.filter((aviso) => aviso.tipo === 'fixo-descartado').map((aviso) => aviso.dia));
  const fixos = Object.fromEntries(Object.entries(rascunho.fixos).filter(([dia]) => !descartados.has(dia)));
  const mudou = Object.keys(dias).some((dia) => dias[dia] !== rascunho.dias[dia]);
  const quantos = Object.keys(fixos).length;
  let frase = 'A sugestão continua a mesma.';
  if (mudou && quantos === 0) frase = 'Sugestão refeita, sem dias fixos.';
  else if (mudou) frase = `Sugestão refeita em volta de ${quantos === 1 ? '1 dia fixo' : `${quantos} dias fixos`}.`;
  return { rascunho: { ...rascunho, dias, fixos, origem: 'sugestao' }, avisos, mudou, frase };
}

/**
 * Os avisos de sugerirEscala em frases, um por aviso e na ordem deles:
 *   - "Ninguém está disponível no fim de semana inteiro de sex, 8 a dom, 10
 *     de jan: ele ficou dividido." (as pontas são as do trecho dividido: o
 *     bloco que emenda num feriado vai de qui ou até seg);
 *   - "Todos estão ausentes em qua, 20 de jan: o dia fica sem ninguém.";
 *   - o fixo que deixou de valer: "Ana marcou férias em seg, 11 de jan: o dia
 *     deixou de ser fixo.", "Velho saiu do revezamento: o dia seg, 11 de jan
 *     deixou de ser fixo." e "Seg, 11 de jan já passou: o dia deixou de ser
 *     fixo."
 * @param {object} documento o mesmo da sugestão
 * @param {object[]} avisos
 * @returns {string[]}
 */
export function frasesDosAvisos(documento, avisos) {
  return avisos.map((aviso) => {
    if (aviso.tipo === 'bloco-dividido') {
      return `Ninguém está disponível no fim de semana inteiro de ${intervaloDeDias(aviso.dias[0], aviso.dias.at(-1))}: ele ficou dividido.`;
    }
    if (aviso.tipo === 'todos-ausentes') return `Todos estão ausentes em ${diaCurto(aviso.dia)}: o dia fica sem ninguém.`;
    if (aviso.motivo === 'encerrado') return `${maiuscula(diaCurto(aviso.dia))} já passou: o dia deixou de ser fixo.`;
    if (aviso.motivo === 'ausente') {
      return `${quem(documento, aviso.pessoa)} ${oQueMarcou(documento, aviso.pessoa, aviso.dia)} em ${diaCurto(aviso.dia)}: o dia deixou de ser fixo.`;
    }
    return `${quem(documento, aviso.pessoa)} saiu do revezamento: o dia ${diaCurto(aviso.dia)} deixou de ser fixo.`;
  });
}

/**
 * O aviso de que o mês anterior tem uma proposta esperando aceite: a
 * sugestão só conta a escala aceita (justica.js), e o saldo deste mês fica
 * melhor montado depois que o anterior valer.
 * @param {object} documento
 * @param {string} mes "AAAA-MM", o que se monta
 * @param {Date} agora
 * @returns {string|null} null quando o mês anterior não tem proposta pendente
 * @throws {TypeError} se o mês não existe
 */
export function avisoDoMesAnterior(documento, mes, agora) {
  conferirMes(mes);
  const anterior = mesAnterior(mes);
  if (situacaoDaProposta(documento, anterior, agora).estado !== 'pendente') return null;
  const [deAntes, deste] = [nomeDoMes(anterior), nomeDoMes(mes)];
  return `A proposta de ${deAntes} ainda espera aceite, e a sugestão de ${deste} não a conta. Para um ${deste} mais justo, monte-o depois que ${deAntes} valer.`;
}

/**
 * O aviso de que o mês do rascunho já tem uma proposta esperando aceite, e
 * que propor de novo a substitui. "Ela está aqui para você mudar" só enquanto
 * o rascunho mostra a proposta: a origem dele é ela, e a versão pendente é a
 * de onde ele começou (propostaVista). Depois de Sugerir de novo ou de
 * soltar, num rascunho montado antes de ela chegar, ou com outra versão (de
 * outro aparelho), não: o rascunho não é trocado por ela em silêncio.
 * @param {object} documento
 * @param {object} rascunho
 * @param {Date} agora
 * @returns {string|null} null sem proposta pendente
 */
export function avisoDaPropostaDoMes(documento, rascunho, agora) {
  if (situacaoDaProposta(documento, rascunho.mes, agora).estado !== 'pendente') return null;
  const mes = maiuscula(nomeDoMes(rascunho.mes));
  const { t, por } = documento.propostas[rascunho.mes];
  const vista = rascunho.propostaVista;
  return rascunho.origem === 'proposta' && vista?.t === t && vista?.por === por
    ? `${mes} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`
    : `${mes} já tem uma proposta esperando aceite. Propor de novo põe a nova no lugar dela.`;
}

/**
 * Diz se o rascunho é da escala do documento: todas as pessoas dos dias dele
 * estão no cadastro (quem sai do revezamento continua nele, como removida).
 * O rascunho vive enquanto a página está aberta; se o aparelho sai da escala
 * e entra noutra nesse meio tempo, o rascunho de antes fala de gente que o
 * documento não conhece, e a tela começa outro.
 * @param {object} documento
 * @param {object} rascunho
 * @returns {boolean}
 */
export function rascunhoDaEscala(documento, rascunho) {
  return Object.values(rascunho.dias).every((pessoa) => pessoa === null || Object.hasOwn(documento.pessoas, pessoa));
}

/**
 * Confere o rascunho contra o documento de agora, antes de propor: um dia
 * que ainda não acabou com quem não pode mais ficar com ele (marcou ausência,
 * ou saiu do revezamento, depois que o mês foi montado) recusa o Propor, sem
 * gravar. A frase junta os dias por pessoa: "Ana marcou férias em seg, 11 de
 * jan depois que você montou o mês. Toque em Sugerir de novo para refazer
 * esse dia." e "Sáb, 9 de jan está com Velho, que saiu do revezamento depois
 * que você montou o mês." O dia encerrado não conta: salvarProposta grava
 * nele o da escala aceita.
 * @param {object} documento o de agora
 * @param {object} rascunho
 * @param {Date} agora
 * @returns {string|null} a recusa, ou null quando o rascunho pode ser proposto
 */
export function conferirRascunho(documento, rascunho, agora) {
  const { horaPassagem } = ajustesDe(documento);
  const ordem = ordemDoRodizio(documento);
  const grupos = new Map();
  let quantos = 0;
  for (const dia of diasDoMes(rascunho.mes)) {
    if (diaEncerrado(dia, agora, horaPassagem)) continue;
    const pessoa = Object.hasOwn(rascunho.dias, dia) ? rascunho.dias[dia] : null;
    const motivo = impedimento(documento, ordem, dia, pessoa);
    if (motivo === null) continue;
    const marcou = motivo === 'ausente' ? oQueMarcou(documento, pessoa, dia) : '';
    const chave = `${motivo}/${pessoa}/${marcou}`;
    if (!grupos.has(chave)) grupos.set(chave, { pessoa, motivo, marcou, dias: [] });
    grupos.get(chave).dias.push(dia);
    quantos += 1;
  }
  if (quantos === 0) return null;
  const frases = [...grupos.values()].map(({ pessoa, motivo, marcou, dias }) => (motivo === 'ausente'
    ? `${quem(documento, pessoa)} ${marcou} em ${listarDias(dias)} depois que você montou o mês.`
    : `${maiuscula(listarDias(dias))} ${dias.length === 1 ? 'está' : 'estão'} com ${quem(documento, pessoa)}, que saiu do revezamento depois que você montou o mês.`));
  return `${frases.join(' ')} Toque em Sugerir de novo para refazer ${quantos === 1 ? 'esse dia' : 'esses dias'}.`;
}

/**
 * O aviso de uma escolha: "Sex, 8 de jan fica com Carla. O dia ficou fixo."
 * @param {object} documento
 * @param {string} dia
 * @param {string|null} pessoa
 * @returns {string}
 */
export function fraseDaEscolha(documento, dia, pessoa) {
  const fica = pessoa === null ? 'fica sem ninguém' : `fica com ${quem(documento, pessoa)}`;
  return `${maiuscula(diaCurto(dia))} ${fica}. O dia ficou fixo.`;
}

/**
 * O aviso de soltar: "Sex, 8 de jan deixou de ser fixo." ou, com mais de um
 * dia, "3 dias deixaram de ser fixos."
 * @param {string[]} dias um ou mais
 * @returns {string}
 */
export function fraseDoSoltar(dias) {
  return dias.length === 1 ? `${maiuscula(diaCurto(dias[0]))} deixou de ser fixo.` : `${dias.length} dias deixaram de ser fixos.`;
}

/**
 * A diferença entre o maior e o menor saldo "depois" do mês, quando ela passa
 * de LIMITE_DA_DIFERENCA_EM_DIAS: quem fica à frente (o id e o primeiro
 * nome), quem fica atrás e quanto, em palavras ("4 dias"). No empate, vale a
 * primeira na ordem do balanço, dos dois lados.
 * @returns {{frente: string, primeira: string, segunda: string, quanto: string}|null} null quando não passa
 */
function diferencaQuePassa(documento, { unidade, pessoas }) {
  if (pessoas.length < 2) return null;
  let [frente, atras] = [pessoas[0], pessoas[0]];
  for (const linha of pessoas) {
    if (linha.depois.total > frente.depois.total) frente = linha;
    if (linha.depois.total < atras.depois.total) atras = linha;
  }
  const diferenca = frente.depois.total - atras.depois.total;
  if (diferenca <= LIMITE_DA_DIFERENCA_EM_DIAS * unidade) return null;
  return { frente: frente.pessoa, primeira: quem(documento, frente.pessoa), segunda: quem(documento, atras.pessoa), quanto: quantosDias(diferenca, unidade) };
}

/**
 * A faixa do painel do saldo: quando a diferença entre o maior e o menor
 * saldo "depois" do mês passa de LIMITE_DA_DIFERENCA_EM_DIAS, quem fica à
 * frente de quem, e o que fazer. Com dias fixos da pessoa que está à frente:
 * "Com os dias fixos, Ana fica 4 dias à frente de Carla. Solte alguns dias de
 * Ana e toque em Sugerir de novo." Com os dias soltos da sugestão: "Mesmo com
 * a sugestão, Ana fica 4 dias à frente de Carla neste mês. A diferença passa
 * para o saldo dos próximos." Com os dias soltos da proposta ou da escala
 * aceita, que a sugestão ainda não refez: "Ana fica 4 dias à frente de Carla
 * neste mês. Toque em Sugerir de novo para dividir os dias pelo saldo." No
 * empate, vale a primeira na ordem do balanço. Depois de soltar (origem
 * 'mista'), os dias soltos têm escolhas de antes, e a frase é a última.
 * @param {object} documento
 * @param {{unidade: number, pessoas: Array<{pessoa: string, depois: {total: number}}>}} balanco o de balancoDoMes, para os dias do rascunho
 * @param {object} rascunho
 * @returns {string|null} null quando a diferença não passa do limite
 */
export function alertaDoSaldo(documento, balanco, rascunho) {
  const passa = diferencaQuePassa(documento, balanco);
  if (passa === null) return null;
  const { frente, primeira, segunda, quanto } = passa;
  if (Object.values(rascunho.fixos).includes(frente)) {
    return `Com os dias fixos, ${primeira} fica ${quanto} à frente de ${segunda}. Solte alguns dias de ${primeira} e toque em Sugerir de novo.`;
  }
  if (rascunho.origem === 'sugestao') {
    return `Mesmo com a sugestão, ${primeira} fica ${quanto} à frente de ${segunda} neste mês. A diferença passa para o saldo dos próximos.`;
  }
  return `${primeira} fica ${quanto} à frente de ${segunda} neste mês. Toque em Sugerir de novo para dividir os dias pelo saldo.`;
}

/**
 * A faixa do painel do saldo na tela da proposta, que só se lê: quando a
 * diferença passa de LIMITE_DA_DIFERENCA_EM_DIAS, "Com esta proposta, Ana
 * fica 4 dias à frente de Carla neste mês. A diferença passa para o saldo dos
 * próximos." É a frase do construtor sem dias fixos, com o que é verdade na
 * proposta: ela não tem dia fixo nem "Sugerir de novo", e a frase não manda
 * soltar nem sugerir; e não diz "mesmo com a sugestão", porque os dias dela
 * podem ter sido escolhidos à mão, no construtor ou um a um na proposta.
 * @param {object} documento
 * @param {{unidade: number, pessoas: Array<{pessoa: string, depois: {total: number}}>}} balanco o de balancoDoMes, para os dias da proposta
 * @returns {string|null} null quando a diferença não passa do limite
 */
export function alertaDoSaldoDaProposta(documento, balanco) {
  const passa = diferencaQuePassa(documento, balanco);
  if (passa === null) return null;
  return `Com esta proposta, ${passa.primeira} fica ${passa.quanto} à frente de ${passa.segunda} neste mês. A diferença passa para o saldo dos próximos.`;
}
