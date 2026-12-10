/**
 * vinculos.js — a pessoa que está na escala de mais de uma equipe, e o
 * plantão que cruza com o de outra equipe.
 *
 * A REGRA
 * -------
 * Ninguém fica de sobreaviso em duas equipes ao mesmo tempo (decisão do dono
 * do projeto, 2026-12-10). O dia D de uma equipe vai de D na hora da passagem
 * dela até D + 1 na mesma hora (docs/PLANO.md §3), e cada equipe tem a sua
 * hora. Dois plantões CRUZAM quando os dois intervalos se sobrepõem no relógio;
 * encostar não é cruzar (intervalos semiabertos). Com a mesma hora, só o mesmo
 * dia cruza; com horas diferentes, um dia de uma equipe cruza dois da outra.
 * A conta é em minutos, a partir da chave do dia e da hora (datas.js,
 * numeroDoDia): as equipes estão no mesmo fuso, e o Brasil não tem horário de
 * verão desde 2019.
 *
 * QUEM É A MESMA PESSOA
 * ---------------------
 * Cada escala tem as suas pessoas, com ids sorteados. A pessoa daqui está
 * também em outra equipe quando:
 *   - uma MARCA ativa diz isso (escala.js, `vinculos`, formato 8): a chave é a
 *     pessoa daqui e o arquivo da outra equipe, e o registro traz o id dela lá
 *     (o mesmo id, se ela veio de lá por adicionarDeOutraEquipe, em
 *     edicao.js; outro, se dois cadastros feitos à mão foram vinculados);
 *   - ou o mesmo id aparece na escala lida de outra equipe: quem adicionou de
 *     lá já é a mesma pessoa antes de a marca chegar a este aparelho.
 * A marca existe para o aparelho que NÃO lê a outra equipe saber que precisa
 * dela: com marca ativa e sem a escala de lá, a atribuição é recusada, e a
 * frase pede um convite de consulta (decisão do dono do projeto: bloquear e
 * pedir consulta). A escala que o aparelho tem mas não conseguiu ler
 * (`documento: null`) também recusa: falha fechada.
 *
 * AS ESCALAS DE FORA
 * ------------------
 * Toda função que confere o cruzamento recebe `escalas`, as cópias locais das
 * outras equipes deste aparelho: [{equipe, nome, documento}], com `equipe` o
 * arquivo "dono/repo/caminho" (convite.js, arquivoDaEquipe), `nome` o nome que
 * este aparelho dá a ela e `documento` null quando não deu para lê-la. Da outra
 * equipe conta só a escala aceita (`dias`), nunca uma proposta, e a ordem de
 * `escalas` não muda nenhuma resposta: as equipes são percorridas pelo arquivo,
 * em texto simples.
 *
 * O QUE NÃO SE GARANTE
 * --------------------
 * Não há compare-and-swap entre dois arquivos: duas equipes que dão o mesmo
 * horário à mesma pessoa ao mesmo tempo, cada uma conferindo a cópia que tinha
 * da outra, gravam as duas. A efetivação de uma proposta (propostas.js) também
 * não confere, porque roda em qualquer aparelho e precisa dar o mesmo resultado
 * em todos. O conflito que passar aparece em conflitosEntreEquipes, para quem
 * lê as duas escalas.
 *
 * Domínio puro: nenhuma função aqui lê relógio, rede ou armazém.
 */
import { lerArquivoDaEquipe } from './convite.js';
import { minutosDaHora, numeroDoDia, somarDias } from './datas.js';
import { LIMITE_DO_NOME, ajustesDe, ehId, lerChaveDoVinculo, nomeDe, ordemDoRodizio } from './escala.js';
import { mesclar } from './mesclagem.js';
import { diaEncerrado } from './plantao.js';
import { diaCurto } from './textos.js';

const MINUTOS_DO_DIA = 1440;

/** Ordem de texto simples, a mesma em qualquer aparelho (sem localeCompare). */
function comparar(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * O intervalo do dia de sobreaviso em minutos desde 1970-01-01 00:00: começa
 * na hora da passagem e dura um dia. O fim não pertence ao dia.
 * @param {string} dia "AAAA-MM-DD"
 * @param {string} hora "HH:MM"
 * @returns {[number, number]} [início, fim)
 */
export function intervaloDoDia(dia, hora) {
  const inicio = numeroDoDia(dia) * MINUTOS_DO_DIA + minutosDaHora(hora);
  return [inicio, inicio + MINUTOS_DO_DIA];
}

/**
 * Diz se o dia `diaA` de uma equipe com passagem `horaA` cruza o dia `diaB` de
 * outra com passagem `horaB`.
 * @returns {boolean}
 */
export function cruzam(diaA, horaA, diaB, horaB) {
  const [inicioA, fimA] = intervaloDoDia(diaA, horaA);
  const [inicioB, fimB] = intervaloDoDia(diaB, horaB);
  return inicioA < fimB && inicioB < fimA;
}

/**
 * Os dias da outra equipe (passagem `horaLa`) que cruzam o dia `dia` desta
 * (passagem `horaAqui`), em ordem. Como os dois duram um dia, só a véspera, o
 * mesmo dia e o seguinte podem cruzar.
 * @param {string} dia
 * @param {string} horaAqui
 * @param {string} horaLa
 * @returns {string[]}
 */
export function diasQueCruzam(dia, horaAqui, horaLa) {
  return [-1, 0, 1].map((passo) => somarDias(dia, passo)).filter((la) => cruzam(dia, horaAqui, la, horaLa));
}

/** O nome que a frase usa para a equipe: o deste aparelho, o da marca ou, sem nenhum, o do arquivo. */
function nomeDaEquipe(nome, equipe) {
  if (nome) return nome;
  return (equipe.split('/').pop() ?? '').replace(/\.json$/i, '') || equipe;
}

/**
 * As escalas de fora sem repetir a equipe. Duas cópias do mesmo arquivo (a
 * mesma equipe ligada duas vezes no aparelho) viram uma, mescladas pela regra
 * da mesclagem, que não depende da ordem; com uma das duas ilegível, a equipe
 * fica ilegível. O nome é o menor em texto simples, para a frase não depender
 * da ordem.
 * @returns {Map<string, {equipe: string, nome: string, documento: object|null}>}
 */
function escalasPorEquipe(escalas) {
  const porEquipe = new Map();
  for (const escala of escalas) {
    const anterior = porEquipe.get(escala.equipe);
    if (!anterior) {
      porEquipe.set(escala.equipe, { equipe: escala.equipe, nome: escala.nome, documento: escala.documento });
      continue;
    }
    const [nome] = [anterior.nome, escala.nome].filter(Boolean).sort(comparar);
    const documento = anterior.documento && escala.documento ? mesclar(anterior.documento, escala.documento) : null;
    porEquipe.set(escala.equipe, { equipe: escala.equipe, nome: nome ?? '', documento });
  }
  return porEquipe;
}

/**
 * Onde mais a pessoa daqui está: as marcas ativas dela e as escalas lidas em
 * que o mesmo id aparece. Cada uma vem com a escala de lá, se o aparelho a tem
 * (`documento` null quando não a leu; `lida` false quando nem a tem), em ordem
 * de arquivo.
 * @param {object} documento a escala daqui
 * @param {string} pessoa o id daqui
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas
 * @returns {Array<{equipe: string, nome: string, pessoa: string, tem: boolean, documento: object|null}>}
 */
export function outrasEquipesDe(documento, pessoa, escalas) {
  const unicas = escalasPorEquipe(escalas);
  const porEquipe = new Map();
  for (const [chave, registro] of Object.entries(documento.vinculos ?? {})) {
    if (!registro.ativo) continue;
    const lida = lerChaveDoVinculo(chave);
    if (lida?.pessoa !== pessoa) continue;
    porEquipe.set(lida.equipe, { equipe: lida.equipe, nomeDaMarca: registro.nome, pessoa: registro.pessoa });
  }
  for (const escala of unicas.values()) {
    if (porEquipe.has(escala.equipe) || !escala.documento) continue;
    if (Object.hasOwn(escala.documento.pessoas, pessoa)) porEquipe.set(escala.equipe, { equipe: escala.equipe, nomeDaMarca: '', pessoa });
  }
  return [...porEquipe.values()]
    .sort((a, b) => comparar(a.equipe, b.equipe))
    .map(({ equipe, nomeDaMarca, pessoa: id }) => {
      const escala = unicas.get(equipe);
      return {
        equipe,
        nome: nomeDaEquipe(escala?.nome || nomeDaMarca, equipe),
        pessoa: id,
        tem: Boolean(escala),
        documento: escala?.documento ?? null,
      };
    });
}

/** Os dias de lá, da pessoa de lá, que cruzam o dia daqui, em ordem. */
function diasDeLaQueCruzam(dia, horaAqui, outra) {
  const horaLa = ajustesDe(outra.documento).horaPassagem;
  return diasQueCruzam(dia, horaAqui, horaLa)
    .filter((diaLa) => Object.hasOwn(outra.documento.dias, diaLa) && outra.documento.dias[diaLa].p === outra.pessoa);
}

/** A frase de quem está numa equipe que o aparelho não tem: `para` diz o que a consulta destrava. */
function fraseSemAcesso(quem, outra, para) {
  return `${quem} também está na escala da equipe ${outra.nome}, que este aparelho não lê. `
    + `${para}, peça a quem administra as equipes um convite de consulta à equipe ${outra.nome}.`;
}

/** A frase de quem está numa equipe que o aparelho tem mas ainda não leu. */
function fraseIlegivel(quem, outra) {
  return `${quem} também está na escala da equipe ${outra.nome}, e este aparelho ainda não conseguiu ler essa escala. `
    + 'Sincronize e tente de novo.';
}

/** A frase do plantão de lá que cruza com o dia daqui. */
function fraseDoCruzamento(quem, outra, diaLa, dia, horaAqui) {
  const horaLa = ajustesDe(outra.documento).horaPassagem;
  if (diaLa === dia && horaLa === horaAqui) {
    return `${quem} já está de sobreaviso na equipe ${outra.nome} em ${diaCurto(diaLa)}.`;
  }
  return `${quem} já está de sobreaviso na equipe ${outra.nome} de ${diaCurto(diaLa)}, às ${horaLa} até `
    + `${diaCurto(somarDias(diaLa, 1))}, às ${horaLa}, horário que cruza com o plantão de ${diaCurto(dia)}.`;
}

/**
 * Por que este aparelho não pode dar estes dias a estas pessoas, olhando as
 * outras equipes: a primeira recusa, em ordem de dia e de pessoa, ou null.
 * A tela chama com as atribuições que MUDAM (o dia que passa a ser de alguém);
 * o dia sem ninguém não pede nada.
 * @param {object} documento a escala daqui
 * @param {Record<string, string|null>} atribuicoes dia -> id da pessoa daqui
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas
 * @param {string|null} [quemLe] quem usa o aparelho: a frase o chama de "Você"
 * @returns {string|null}
 */
export function motivoDeFora(documento, atribuicoes, escalas, quemLe = null) {
  const horaAqui = ajustesDe(documento).horaPassagem;
  const pares = Object.entries(atribuicoes)
    .filter(([, pessoa]) => typeof pessoa === 'string')
    .sort(([diaA, pessoaA], [diaB, pessoaB]) => comparar(diaA, diaB) || comparar(pessoaA, pessoaB));
  for (const [dia, pessoa] of pares) {
    const voce = pessoa === quemLe;
    const quem = voce ? 'Você' : nomeDe(documento, pessoa);
    for (const outra of outrasEquipesDe(documento, pessoa, escalas)) {
      if (!outra.tem) return fraseSemAcesso(quem, outra, voce ? 'Para ficar com dias aqui' : `Para escalar ${quem}`);
      if (!outra.documento) return fraseIlegivel(quem, outra);
      const [diaLa] = diasDeLaQueCruzam(dia, horaAqui, outra);
      if (diaLa) return fraseDoCruzamento(quem, outra, diaLa, dia, horaAqui);
    }
  }
  return null;
}

/**
 * Por que este aparelho não pode montar nem publicar o mês: alguém do
 * revezamento também está numa equipe cuja escala ele não lê, ou não
 * conseguiu ler. Sem ela, o plantão de lá não entra na justiça (justica.js), e
 * o saldo dessa pessoa sairia errado no mês inteiro, e não só nos dias dela
 * (o plano da 0.6.0, D14). A pessoa vem na ordem do rodízio; null quando nada
 * impede.
 * @param {object} documento a escala daqui
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas
 * @param {string|null} [quemLe] quem usa o aparelho: a frase o chama de "Você"
 * @returns {string|null}
 */
export function bloqueioDoMes(documento, escalas, quemLe = null) {
  for (const pessoa of ordemDoRodizio(documento)) {
    const quem = pessoa === quemLe ? 'Você' : nomeDe(documento, pessoa);
    for (const outra of outrasEquipesDe(documento, pessoa, escalas)) {
      if (!outra.tem) return fraseSemAcesso(quem, outra, 'Para montar o mês');
      if (!outra.documento) return fraseIlegivel(quem, outra);
    }
  }
  return null;
}

/**
 * Quem, entre as pessoas daqui, está ocupado fora em cada dia de um
 * intervalo, e quem o aparelho não consegue conferir. É o que a justiça
 * (justica.js) soma às ausências: o plantão em outra equipe conta como
 * indisponível (decisão do dono do projeto, 2026-12-10).
 * @param {object} documento a escala daqui
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas
 * @param {string} inicio o primeiro dia daqui
 * @param {string} fim o último dia daqui
 * @returns {{ocupados: Map<string, Set<string>>, onde: Map<string, Map<string, string>>,
 *   semAcesso: Map<string, Array<{equipe: string, nome: string}>>, ilegiveis: Map<string, Array<{equipe: string, nome: string}>>}}
 *   `ocupados`: dia -> quem está de plantão fora nele (o dia sem ninguém não aparece); `onde`: dia -> pessoa -> o
 *   nome da equipe em que ela está (a primeira, pelo arquivo); `semAcesso`: quem tem marca ativa numa equipe que o
 *   aparelho não tem; `ilegiveis`: quem está numa equipe que o aparelho tem mas não leu
 */
export function ocupacaoDeFora(documento, escalas, inicio, fim) {
  const horaAqui = ajustesDe(documento).horaPassagem;
  const ocupados = new Map();
  const onde = new Map();
  const semAcesso = new Map();
  const ilegiveis = new Map();
  const anotar = (mapa, pessoa, outra) => {
    if (!mapa.has(pessoa)) mapa.set(pessoa, []);
    mapa.get(pessoa).push({ equipe: outra.equipe, nome: outra.nome });
  };
  for (const pessoa of Object.keys(documento.pessoas).sort(comparar)) {
    for (const outra of outrasEquipesDe(documento, pessoa, escalas)) {
      if (!outra.tem) {
        anotar(semAcesso, pessoa, outra);
        continue;
      }
      if (!outra.documento) {
        anotar(ilegiveis, pessoa, outra);
        continue;
      }
      const horaLa = ajustesDe(outra.documento).horaPassagem;
      for (const [diaLa, registro] of Object.entries(outra.documento.dias)) {
        if (registro.p !== outra.pessoa) continue;
        for (const dia of diasQueCruzam(diaLa, horaLa, horaAqui)) {
          if (dia < inicio || dia > fim) continue;
          if (!ocupados.has(dia)) {
            ocupados.set(dia, new Set());
            onde.set(dia, new Map());
          }
          ocupados.get(dia).add(pessoa);
          if (!onde.get(dia).has(pessoa)) onde.get(dia).set(pessoa, outra.nome);
        }
      }
    }
  }
  return { ocupados, onde, semAcesso, ilegiveis };
}

/**
 * Os plantões da escala aceita daqui que cruzam com o da mesma pessoa em outra
 * equipe, nos dias que ainda não acabaram: o conflito que passou pela corrida
 * entre dois arquivos, para a faixa de Agora e de Mês.
 * @param {object} documento a escala daqui
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} escalas
 * @param {Date} agora
 * @returns {Array<{dia: string, pessoa: string, equipe: string, nome: string, diaLa: string}>}
 */
export function conflitosEntreEquipes(documento, escalas, agora) {
  const horaAqui = ajustesDe(documento).horaPassagem;
  const conflitos = [];
  for (const [dia, registro] of Object.entries(documento.dias).sort(([a], [b]) => comparar(a, b))) {
    if (typeof registro.p !== 'string' || diaEncerrado(dia, agora, horaAqui)) continue;
    for (const outra of outrasEquipesDe(documento, registro.p, escalas)) {
      if (!outra.documento) continue;
      for (const diaLa of diasDeLaQueCruzam(dia, horaAqui, outra)) {
        conflitos.push({ dia, pessoa: registro.p, equipe: outra.equipe, nome: outra.nome, diaLa });
      }
    }
  }
  return conflitos;
}

/**
 * Grava a marca de que a pessoa daqui também está na outra equipe (ou a
 * desliga, com `ativo: false`). Só carimba o que muda: a mesma pessoa de lá e
 * o mesmo `ativo` devolvem o mesmo documento, e o nome que a marca já tinha
 * fica (dois aparelhos que dão nomes diferentes à equipe não se alternam).
 * @param {object} documento a escala daqui
 * @param {string} pessoa o id daqui
 * @param {{equipe: string, nome?: string, pessoaLa?: string, ativo?: boolean}} marca
 *   `equipe`: o arquivo da outra equipe; `pessoaLa`: o id dela lá (o mesmo, se omitido)
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 * @throws {TypeError} se a pessoa, o arquivo ou o id de lá não são válidos
 */
export function marcarVinculo(documento, pessoa, { equipe, nome = '', pessoaLa = pessoa, ativo = true }, carimbo) {
  const chave = `${pessoa}/${equipe}`;
  if (!ehId(pessoa) || !lerArquivoDaEquipe(equipe) || !lerChaveDoVinculo(chave)) {
    throw new TypeError(`Vínculo inválido: ${chave}`);
  }
  if (!ehId(pessoaLa)) throw new TypeError(`Id de pessoa inválido na outra equipe: ${pessoaLa}`);
  const anterior = Object.hasOwn(documento.vinculos, chave) ? documento.vinculos[chave] : null;
  if (anterior && anterior.pessoa === pessoaLa && anterior.ativo === Boolean(ativo)) return documento;
  const registro = {
    nome: anterior?.nome || String(nome ?? '').trim().slice(0, LIMITE_DO_NOME).trim(),
    pessoa: pessoaLa,
    ativo: Boolean(ativo),
    t: carimbo.t,
    por: carimbo.por,
  };
  return { ...documento, vinculos: { ...documento.vinculos, [chave]: registro } };
}

/**
 * A pessoa daqui que é a mesma que `idLa` na outra equipe: pela marca daqui,
 * pela marca de lá ou pelo mesmo id, nessa ordem, e só se ela está no
 * revezamento daqui. É como o aparelho que já sabe quem o usa numa equipe
 * acha quem o usa na outra (equipes.js).
 * @param {{equipe: string, documento: object}} aqui
 * @param {{equipe: string, documento: object}} la
 * @param {string} idLa
 * @returns {string|null}
 */
export function pessoaCorrespondente(aqui, la, idLa) {
  const ativa = (id) => typeof id === 'string' && Object.hasOwn(aqui.documento.pessoas, id) && !aqui.documento.pessoas[id].removida;
  for (const [chave, registro] of Object.entries(aqui.documento.vinculos ?? {}).sort(([a], [b]) => comparar(a, b))) {
    const lida = lerChaveDoVinculo(chave);
    if (registro.ativo && lida?.equipe === la.equipe && registro.pessoa === idLa && ativa(lida.pessoa)) return lida.pessoa;
  }
  const chaveDeLa = `${idLa}/${aqui.equipe}`;
  const deLa = Object.hasOwn(la.documento.vinculos ?? {}, chaveDeLa) ? la.documento.vinculos[chaveDeLa] : null;
  if (deLa?.ativo && ativa(deLa.pessoa)) return deLa.pessoa;
  return ativa(idLa) ? idLa : null;
}

/**
 * O que falta nas marcas daqui, olhando uma outra equipe que o aparelho lê:
 *   - a marca que só existe lá (a de lá aponta para cá, e a daqui não volta);
 *   - a do mesmo id nas duas escalas, sem marca;
 *   - desligar a marca de quem saiu da escala de lá (`removida`).
 * Ninguém ganha marca se saiu de uma das duas, e a falta do registro lá nunca
 * desliga uma marca: uma cópia velha não é uma saída. Aplicadas as mudanças
 * dos dois lados (marcarVinculo), não sobra nenhuma.
 * @param {{equipe: string, nome: string, documento: object}} aqui
 * @param {{equipe: string, nome: string, documento: object}} la
 * @returns {Array<{pessoa: string, equipe: string, nome: string, pessoaLa: string, ativo: boolean}>} em ordem de pessoa
 */
export function vinculosQueFaltam(aqui, la) {
  const ativa = (pessoas, id) => Object.hasOwn(pessoas, id) && !pessoas[id].removida;
  const pessoasAqui = aqui.documento.pessoas;
  const pessoasLa = la.documento.pessoas;
  const marcasAqui = new Map();
  for (const [chave, registro] of Object.entries(aqui.documento.vinculos)) {
    const lida = lerChaveDoVinculo(chave);
    if (lida?.equipe === la.equipe && registro.ativo) marcasAqui.set(lida.pessoa, registro.pessoa);
  }
  const desejadas = new Map();
  for (const [chave, registro] of Object.entries(la.documento.vinculos)) {
    const lida = lerChaveDoVinculo(chave);
    if (lida?.equipe !== aqui.equipe || !registro.ativo) continue;
    const [daqui, dela] = [registro.pessoa, lida.pessoa];
    if (!marcasAqui.has(daqui) && ativa(pessoasAqui, daqui) && ativa(pessoasLa, dela)) desejadas.set(daqui, dela);
  }
  for (const id of Object.keys(pessoasAqui)) {
    if (!marcasAqui.has(id) && !desejadas.has(id) && ativa(pessoasAqui, id) && ativa(pessoasLa, id)) desejadas.set(id, id);
  }
  const mudancas = [...desejadas].map(([pessoa, pessoaLa]) => ({ pessoa, equipe: la.equipe, nome: la.nome, pessoaLa, ativo: true }));
  for (const [pessoa, pessoaLa] of marcasAqui) {
    if (Object.hasOwn(pessoasLa, pessoaLa) && pessoasLa[pessoaLa].removida) {
      mudancas.push({ pessoa, equipe: la.equipe, nome: la.nome, pessoaLa, ativo: false });
    }
  }
  return mudancas.sort((a, b) => comparar(a.pessoa, b.pessoa));
}
