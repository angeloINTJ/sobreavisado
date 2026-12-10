/**
 * proposta.js (ui) — a proposta da escala do mês fora da tela dela
 * (telas/proposta.js): o calendário de uma proposta, a legenda das marcas
 * dele, a folha de escolher quem fica com um dia, as frases de quem cede o
 * dia e de quem não pode ficar com ele, a faixa que Mês e Agora mostram
 * enquanto falta aceite, e o passo que faz a escala valer num aparelho sem
 * GitHub. O construtor da escala (telas/construtor.js) e a tela da proposta
 * usam as mesmas peças (o calendário, as frases da legenda e a folha do dia),
 * para mostrarem o mês do mesmo jeito.
 *
 * A REGRA (dominio/propostas.js)
 * ------------------------------
 * A escala nova de um mês é uma proposta até todos os envolvidos aceitarem;
 * até lá vale a escala aceita, e o mês sem escala aceita fica sem ninguém. O
 * domínio responde (situacaoDaProposta, rebasearProposta); aqui só se decide
 * como mostrar.
 *
 * O CALENDÁRIO DA PROPOSTA
 * ------------------------
 * É o do mês (telas/mes.js) com a pessoa da proposta em cada dia. O dia que
 * muda de pessoa em relação à escala aceita (alguém perde o dia, para outra
 * pessoa ou para ninguém) fica em destaque, no par alerta-suave e alerta: é
 * uma pendência, que só vale com o aceite de todos. O dia vazio na escala
 * aceita que a proposta preenche não tira o dia de ninguém, e não fica em
 * destaque: num mês sem escala aceita, ou com poucos dias nela, o destaque
 * pintaria o mês inteiro e não diria nada. O dia que já passou não muda (o
 * domínio copia o da escala aceita): aparece recuado e não se toca. Os dias
 * de fora do mês não são da proposta: só o número, recuado, e fora do leitor
 * de tela. O dia de feriado ativo leva o número sublinhado, "Feriado: Natal" no
 * rótulo e, na legenda, a frase do sublinhado (ui/feriado.js, o mesmo de Mês).
 *
 * No construtor, o dia FIXO (o que a pessoa escolheu, e que Sugerir de novo
 * não refaz) leva o alfinete, o ícone `fixo`, ao lado do número, fora da foto
 * (que ele cobriria), e "Fixo" no rótulo, logo depois da pessoa: "Sexta, 8 de
 * janeiro: Carla Dias.
 * Fixo. Feriado: Corpus Christi. Ausentes: Ana Lima (férias)". O construtor
 * não destaca o que muda em relação à escala aceita (a legenda dele não fala
 * disso), e o dia que se toca tem um id (idDoDia), para o foco voltar a ele
 * depois que a escolha redesenha o calendário.
 *
 * FAZER VALER SEM GITHUB
 * ----------------------
 * Com o GitHub ligado, toda rodada de sincronia efetiva o que ficou pronto
 * (estado.js). Sem ele não há rodada, e só uma decisão (estado.decidir)
 * efetiva: a proposta que fica pronta por uma edição (quem monta sozinho o
 * mês, a edição que deixa todos aceitos) precisa de uma decisão que não muda
 * nada para valer. A escala aceita continua mudando só por decisão.
 *
 * O FOCO DEPOIS DE UMA AÇÃO
 * -------------------------
 * Aceitar, descartar, refazer, fazer valer e escolher o dia redesenham a tela
 * da proposta, e o botão tocado sai do ar: sem um passo a mais, o foco cairia
 * no <body>, e o leitor de tela recomeçaria do topo. Ele vai para os dias de
 * quem usa o aparelho, que ficam junto do aceite e do aviso da ação, ou, na
 * tela sem eles (a escala passou a valer, a proposta foi descartada), para o
 * título (focarNaProposta), como seletorDeQuemUsa faz depois da escolha.
 */
import { ausentesNoDia } from '../dominio/ausencias.js';
import { chaveDe, diaDaSemana, diasDaSemana, diasDoMes, ehMes, gradeDoMes } from '../dominio/datas.js';
import { ajustesDe, nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { diaEncerrado, pessoaDoDia } from '../dominio/plantao.js';
import { situacaoDaProposta, validarDiaDaProposta } from '../dominio/propostas.js';
import { DIAS_CURTOS, diaLongo, fraseDeQuemFalta, listarDias, maiuscula, primeiroNome, tituloDoMes } from '../dominio/textos.js';
import { ausentesDoDia, hojeDePlantao } from './ausencia.js';
import { abrirFolha, avisar, botao, faixa } from './componentes.js';
import { podeVer } from './permissoes.js';
import { h, icone } from './dom.js';
import { LEGENDA_DO_FERIADO, feriadosAtivosEntre, fraseDoFeriado } from './feriado.js';
import { avatar, pessoaDoAparelho } from './pessoa.js';
import { escalasDeFora } from './vinculo.js';

/**
 * O ano e o número de um mês.
 * @param {string} mes "AAAA-MM"
 * @returns {[number, number]} o mês de 1 a 12
 */
export function partesDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return [ano, numero];
}

/** O título de um mês: "Janeiro de 2027". */
export function tituloDaChave(mes) {
  return tituloDoMes(...partesDoMes(mes));
}

/** O nome de um mês no meio da frase: "janeiro". */
export function nomeDoMes(mes) {
  return tituloDaChave(mes).split(' ')[0].toLocaleLowerCase('pt-BR');
}

/**
 * Um mês adiante (ou atrás, com passo negativo).
 * @param {string} mes "AAAA-MM"
 * @param {number} [passo]
 * @returns {string}
 */
export function mesSeguinte(mes, passo = 1) {
  const [ano, numero] = partesDoMes(mes);
  const indice = ano * 12 + (numero - 1) + passo;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

/** A rota da proposta de um mês. */
export function rotaDaProposta(mes) {
  return `#/proposta/${mes}`;
}

/** O id da lista dos dias de quem usa o aparelho, na tela da proposta: o lugar do foco depois de uma ação. */
export const ID_DOS_MEUS_DIAS = 'proposta-meus-dias';

/**
 * Leva o foco, depois de uma ação na tela da proposta do mês, aos dias de quem
 * usa o aparelho ou, na tela sem eles, ao título (veja O FOCO DEPOIS DE UMA
 * AÇÃO, no começo do arquivo). Fora da tela da proposta (a pessoa saiu durante
 * a ação), o foco fica onde está.
 * @param {string} mes "AAAA-MM"
 */
export function focarNaProposta(mes) {
  if (location.hash !== rotaDaProposta(mes)) return;
  (document.getElementById(ID_DOS_MEUS_DIAS) ?? document.querySelector('#conteudo h1'))?.focus();
}

/** A rota do construtor da escala, já no mês (#/modelo, a de antes, é apelido dela). */
export function rotaDoConstrutor(mes) {
  return `#/montar/${mes}`;
}

/**
 * O mês do dia de plantão de agora: o primeiro mês que ainda tem dia por
 * acabar, e o primeiro que uma proposta pode mudar.
 * @param {object} ctx o contexto do app
 * @returns {string} "AAAA-MM"
 */
export function mesDePlantao(ctx) {
  return hojeDePlantao(ctx).slice(0, 7);
}

/** Quantos meses o construtor oferece, a partir do mês de plantão. */
const MESES_DO_CONSTRUTOR = 12;

/**
 * Os meses que o construtor monta, em ordem: o de plantão e os onze
 * seguintes. Fora deles, a rota do construtor abre o mês de plantão: quem
 * leva a ele (a proposta, com "Montar a escala de novo") confere antes.
 * @param {object} ctx o contexto do app
 * @returns {string[]} "AAAA-MM"
 */
export function mesesDoConstrutor(ctx) {
  const primeiro = mesDePlantao(ctx);
  return Array.from({ length: MESES_DO_CONSTRUTOR }, (_, passo) => mesSeguinte(primeiro, passo));
}

/**
 * A escala aceita de um mês, dia a dia.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @returns {Record<string, string|null>}
 */
export function escalaAceitaDoMes(documento, mes) {
  return Object.fromEntries(diasDoMes(mes).map((dia) => [dia, pessoaDoDia(documento, dia)]));
}

/** Diz se algum dia do mês tem alguém na escala aceita. */
export function temEscalaAceita(documento, mes) {
  return diasDoMes(mes).some((dia) => pessoaDoDia(documento, dia) !== null);
}

/**
 * Os dias de uma pessoa num mapa dia -> pessoa, em ordem: os que a tela
 * mostra como dela e manda ao aceitar.
 * @param {Record<string, string|null>} mapa
 * @param {string} pessoa
 * @returns {string[]}
 */
export function diasDe(mapa, pessoa) {
  return Object.keys(mapa).filter((dia) => mapa[dia] === pessoa).sort();
}

/** O primeiro nome de quem tem o id, ou "ninguém". */
function quem(documento, id) {
  return id === null ? 'ninguém' : primeiroNome(nomeDe(documento, id));
}

/**
 * O id do botão de um dia, no calendário que se toca: o foco volta a ele
 * depois que uma escolha redesenha o calendário.
 * @param {string} dia
 * @returns {string}
 */
export function idDoDia(dia) {
  return `calendario-dia-${dia}`;
}

/**
 * O calendário de uma proposta, ou do rascunho do construtor.
 * @param {object} ctx o contexto do app
 * @param {object} opcoes
 * @param {string} opcoes.mes "AAAA-MM"
 * @param {Record<string, string|null>} opcoes.dias quem fica com cada dia do mês
 * @param {string} opcoes.rotulo o nome do grupo para o leitor de tela
 * @param {(dia: string) => void} [opcoes.aoTocar] sem ele, nenhum dia se toca
 * @param {Record<string, string|null>} [opcoes.fixos] os dias fixos do construtor, que levam o alfinete
 * @param {boolean} [opcoes.destacar] destaca o dia que muda de pessoa em relação à escala aceita (a proposta, sim; o construtor, não)
 * @returns {HTMLElement}
 */
export function calendarioDaProposta(ctx, { mes, dias, rotulo, aoTocar, fixos = null, destacar = true }) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const { primeiroDia, horaPassagem } = ajustesDe(documento);
  const hoje = chaveDe(agora);
  const aceita = escalaAceitaDoMes(documento, mes);
  const nomes = diasDaSemana(hoje, primeiroDia).map(diaDaSemana);
  const diasDoPeriodo = diasDoMes(mes);
  const feriados = feriadosAtivosEntre(documento, diasDoPeriodo[0], diasDoPeriodo.at(-1));

  const celula = (dia) => {
    const numero = String(Number(dia.slice(8)));
    if (!dia.startsWith(`${mes}-`)) {
      return h('span', { class: 'calendario-dia', dataset: { fora: true }, 'aria-hidden': 'true' }, h('span', { class: 'calendario-numero' }, numero));
    }
    const id = dias[dia] ?? null;
    const pessoa = id !== null && Object.hasOwn(documento.pessoas, id) ? documento.pessoas[id] : null;
    const encerrado = diaEncerrado(dia, agora, horaPassagem);
    // Muda de pessoa: o dia é de alguém na escala aceita, e a proposta o dá a outra pessoa ou a ninguém.
    const muda = destacar && !encerrado && aceita[dia] !== null && id !== aceita[dia];
    const fixo = fixos !== null && Object.hasOwn(fixos, dia);
    const ausentes = ausentesDoDia(documento, dia);
    const feriado = feriados.get(dia);
    const descricao = [
      `${maiuscula(diaLongo(dia))}${dia === hoje ? ', hoje' : ''}: ${id === null ? 'ninguém' : nomeDe(documento, id)}`,
      fixo && 'Fixo',
      muda && `Na escala aceita: ${nomeDe(documento, aceita[dia])}`,
      encerrado && 'Já passou',
      feriado !== undefined && fraseDoFeriado(feriado),
      ausentes.length > 0 && `Ausentes: ${ausentes.join(', ')}`,
    ].filter(Boolean).join('. ');
    const props = {
      class: 'calendario-dia',
      dataset: { encerrado, muda, ausencia: ausentes.length > 0, feriado: feriado !== undefined, fixo },
      'aria-current': dia === hoje ? 'date' : null,
    };
    // O alto da célula: o número e, no dia fixo, o alfinete ao lado dele. O ícone é decorativo, e "Fixo" vai no rótulo.
    const topo = (oculto) => h('span', { class: 'calendario-topo', 'aria-hidden': oculto && 'true' },
      h('span', { class: 'calendario-numero' }, numero), fixo && icone('fixo', 16));
    if (aoTocar && !encerrado) {
      return h('button', { ...props, id: idDoDia(dia), type: 'button', 'aria-label': descricao, onclick: () => aoTocar(dia) },
        topo(false),
        avatar(pessoa, 32),
        h('span', { class: 'calendario-nome' }, pessoa ? primeiroNome(pessoa.nome) : ''));
    }
    // Só leitura: o desenho fica fora do leitor de tela, e a frase inteira vai num texto escondido.
    return h('div', props,
      topo(true),
      avatar(pessoa, 32),
      h('span', { class: 'calendario-nome', 'aria-hidden': 'true' }, pessoa ? primeiroNome(pessoa.nome) : ''),
      h('span', { class: 'sr-only' }, descricao));
  };

  return h('div', { class: 'calendario', role: 'group', 'aria-label': rotulo },
    h('div', { class: 'calendario-semana calendario-nomes', 'aria-hidden': 'true' }, nomes.map((dia) => h('span', {}, DIAS_CURTOS[dia]))),
    gradeDoMes(...partesDoMes(mes), primeiroDia).map((semana) => h('div', { class: 'calendario-semana' }, semana.map(celula))));
}

/**
 * As frases da legenda sobre as marcas do calendário de calendarioDaProposta
 * que estão à vista: o dia recuado, o número sublinhado e o ponto. A proposta
 * e o construtor desenham o mesmo calendário, e por isso as marcas se
 * explicam com as mesmas frases nas duas telas; cada uma acrescenta o que é
 * só dela (o destaque da proposta, o alfinete do construtor).
 * @param {HTMLElement} calendario o de calendarioDaProposta
 * @returns {string[]}
 */
export function frasesDasMarcas(calendario) {
  const frases = [];
  if (calendario.querySelector('[data-encerrado]')) frases.push('Os dias que já passaram ficam como estão na escala aceita.');
  if (calendario.querySelector('[data-feriado]')) frases.push(LEGENDA_DO_FERIADO);
  if (calendario.querySelector('[data-ausencia]')) frases.push('Ponto: alguém ausente.');
  return frases;
}

/**
 * A legenda do calendário de uma proposta: o que é o destaque, as marcas à
 * vista (frasesDasMarcas) e se o dia se toca. Só diz o que está à vista.
 * @param {object} ctx
 * @param {string} mes
 * @param {HTMLElement} calendario o de calendarioDaProposta
 * @param {{tocavel: boolean}} opcoes
 * @returns {HTMLElement}
 */
export function legendaDoCalendario(ctx, mes, calendario, { tocavel }) {
  const frases = [];
  if (!temEscalaAceita(ctx.estado.documento, mes)) frases.push(`${maiuscula(nomeDoMes(mes))} ainda não tem escala aceita: todo dia da proposta é novo.`);
  else if (calendario.querySelector('[data-muda]')) frases.push('Em destaque, os dias que mudam de pessoa em relação à escala aceita.');
  else frases.push('Nenhum dia muda de pessoa em relação à escala aceita.');
  frases.push(...frasesDasMarcas(calendario));
  if (tocavel) frases.push('Toque num dia para mudar quem fica com ele na proposta.');
  return h('p', { class: 'apoio-texto' }, frases.join(' '));
}

/**
 * Uma opção da folha de um dia: a pessoa, e o motivo quando ela não pode
 * ficar com o dia (a opção fica desabilitada, com o motivo legível: o desvio
 * registrado em AGENTS.md).
 * @param {object} opcoes
 * @param {{nome: string, foto: string|null}|null} opcoes.pessoa null é "Ninguém"
 * @param {string} opcoes.rotulo
 * @param {string|null} opcoes.motivo
 * @param {boolean} opcoes.escolhida quem está no dia agora
 * @param {() => void} opcoes.aoEscolher
 * @returns {HTMLElement}
 */
export function opcaoDoDia({ pessoa, rotulo, motivo, escolhida, aoEscolher }) {
  return h('li', {},
    h('button', { class: 'opcao-pessoa', type: 'button', 'aria-pressed': escolhida ? 'true' : 'false', disabled: Boolean(motivo), onclick: aoEscolher },
      avatar(pessoa, 40),
      h('span', { class: 'opcao-pessoa-texto' },
        h('span', { class: 'opcao-pessoa-nome' }, rotulo),
        motivo && h('span', { class: 'opcao-pessoa-motivo' }, motivo)),
      escolhida && h('span', { class: 'opcao-pessoa-marca' }, 'Neste dia')));
}

/**
 * A folha comum de um dia em que se escolhe quem fica com o celular (o
 * construtor e a proposta): as frases do dia, "Quem fica com o celular", com
 * quem não pode ficar com ele desabilitado e com o motivo
 * (validarDiaDaProposta, com as escalas das outras equipes lidas na hora do
 * desenho: quem está de plantão lá num horário que cruza o dia também fica
 * desabilitado), e "Ninguém"; embaixo, uma ação a mais, se vier ("Soltar este
 * dia", só no dia fixo do construtor). O motivo de quem usa o aparelho fala
 * com ele ("Você está de férias..."). Escolher e a ação fecham
 * a folha antes de chamar quem a abriu, que redesenha a tela e leva o foco:
 * fechar devolve o foco ao dia que abriu a folha, e o redesenho o tira do ar.
 * @param {object} ctx
 * @param {object} opcoes
 * @param {string} opcoes.dia
 * @param {string[]} opcoes.linhas as frases do dia, cada uma com o ponto
 * @param {string|null} opcoes.atual quem está no dia
 * @param {(pessoa: string|null) => void} opcoes.aoEscolher
 * @param {{rotulo: string, aoClicar: () => void}|null} [opcoes.extra]
 * @returns {Promise<string>} resolve quando a folha fecha
 */
export function abrirFolhaDoDia(ctx, { dia, linhas, atual, aoEscolher, extra = null }) {
  const documento = ctx.estado.documento;
  const quemLe = pessoaDoAparelho(ctx.estado)?.id ?? null;
  const escalas = escalasDeFora(ctx);
  return abrirFolha({
    titulo: maiuscula(diaLongo(dia)),
    conteudo: (fechar) => {
      const depoisDeFechar = (acao) => () => {
        fechar();
        acao();
      };
      return h('div', { class: 'pilha' },
        linhas.map((linha) => h('p', { class: 'corpo-texto' }, linha)),
        h('section', { class: 'secao' },
          h('h3', { class: 'secao-titulo' }, 'Quem fica com o celular'),
          h('ul', { class: 'lista-pessoas' },
            pessoasAtivas(documento).map((pessoa) => opcaoDoDia({
              pessoa, rotulo: pessoa.nome, motivo: validarDiaDaProposta(documento, dia, pessoa.id, quemLe, escalas),
              escolhida: pessoa.id === atual, aoEscolher: depoisDeFechar(() => aoEscolher(pessoa.id)),
            })),
            opcaoDoDia({ pessoa: null, rotulo: 'Ninguém', motivo: null, escolhida: atual === null, aoEscolher: depoisDeFechar(() => aoEscolher(null)) }))),
        extra && h('div', { class: 'acoes' }, botao({ rotulo: extra.rotulo, aoClicar: depoisDeFechar(extra.aoClicar) })));
    },
  });
}

/** "de férias" ou "indisponível": a ausência de alguém num dia, no meio da frase. */
function comoEstaAusente(documento, pessoa, dia) {
  const ausencia = ausentesNoDia(documento, dia).find((registro) => registro.pessoa === pessoa);
  return ausencia?.tipo === 'ferias' ? 'de férias' : 'indisponível';
}

/**
 * Junta itens com a mesma chave, na ordem do primeiro de cada um.
 * @returns {Array<{item: object, dias: string[]}>}
 */
function agrupar(itens, chaveDe) {
  const grupos = new Map();
  for (const item of itens) {
    const chave = chaveDe(item);
    if (!grupos.has(chave)) grupos.set(chave, { item, dias: [] });
    grupos.get(chave).dias.push(item.dia);
  }
  return [...grupos.values()];
}

/**
 * As substituições (rebasearProposta e o começo do rascunho do construtor,
 * dominio/rascunho.js) em frases, uma por quem cede e quem fica: "Ana está de
 * férias: Bruno fica com seg, 7 e qui, 10 de dez.", "Velho saiu do
 * revezamento: Bruno fica com sáb, 9 de jan." e, de quem está de plantão em
 * outra equipe num horário que cruza o dia (dominio/vinculos.js), "Ana está de
 * sobreaviso na equipe Predial: Bruno fica com qua, 10 de mar." Com todos
 * ausentes, a sugestão deixa o dia sem ninguém, também o de quem saiu do
 * revezamento ("Velho saiu do revezamento: sáb, 9 de jan fica sem ninguém.") e
 * o de quem está na outra equipe.
 * @param {object} documento
 * @param {Array<{dia: string, de: string, para: string|null, motivo: string, equipe?: string}>} substituicoes
 *   `equipe`: o nome da outra equipe, no motivo 'outra-equipe'
 * @returns {string[]}
 */
export function frasesDasSubstituicoes(documento, substituicoes) {
  const chaveDaTroca = (troca) => {
    // Sem ninguém, a chave termina vazia: nenhum id é vazio. O nome da equipe vem por último: ele pode ter barra.
    if (troca.motivo === 'outra-equipe') return `outra/${troca.de}/${troca.para ?? ''}/${troca.equipe}`;
    if (troca.motivo !== 'ausente') return `fora/${troca.de}/${troca.para ?? ''}`;
    if (troca.para === null) return 'todos';
    return `ausente/${troca.de}/${comoEstaAusente(documento, troca.de, troca.dia)}/${troca.para}`;
  };
  return agrupar(substituicoes, chaveDaTroca).map(({ item, dias }) => {
    const ficam = dias.length === 1 ? 'fica' : 'ficam';
    if (item.motivo === 'outra-equipe') {
      const fora = `${maiuscula(quem(documento, item.de))} está de sobreaviso na equipe ${item.equipe}:`;
      return item.para === null ? `${fora} ${listarDias(dias)} ${ficam} sem ninguém.` : `${fora} ${quem(documento, item.para)} fica com ${listarDias(dias)}.`;
    }
    if (item.motivo !== 'ausente') {
      const saiu = `${maiuscula(quem(documento, item.de))} saiu do revezamento:`;
      return item.para === null ? `${saiu} ${listarDias(dias)} ${ficam} sem ninguém.` : `${saiu} ${quem(documento, item.para)} fica com ${listarDias(dias)}.`;
    }
    if (item.para === null) return `Todos estão ausentes em ${listarDias(dias)}: ${dias.length === 1 ? 'o dia fica' : 'os dias ficam'} sem ninguém.`;
    return `${maiuscula(quem(documento, item.de))} está ${comoEstaAusente(documento, item.de, item.dia)}: ${quem(documento, item.para)} fica com ${listarDias(dias)}.`;
  });
}

/**
 * Os conflitos de uma proposta (situacaoDaProposta) em frases, uma por
 * pessoa e motivo: "Ana está de férias em seg, 7 e qui, 10 de dez."
 * @param {object} documento
 * @param {Array<{dia: string, pessoa: string, motivo: string}>} conflitos
 * @returns {string[]}
 */
export function frasesDosConflitos(documento, conflitos) {
  const chaveDoConflito = (conflito) => (conflito.motivo === 'ausente'
    ? `ausente/${conflito.pessoa}/${comoEstaAusente(documento, conflito.pessoa, conflito.dia)}`
    : `fora/${conflito.pessoa}`);
  return agrupar(conflitos, chaveDoConflito).map(({ item, dias }) => (item.motivo === 'ausente'
    ? `${maiuscula(quem(documento, item.pessoa))} está ${comoEstaAusente(documento, item.pessoa, item.dia)} em ${listarDias(dias)}.`
    : `${maiuscula(quem(documento, item.pessoa))} saiu do revezamento e continua com ${listarDias(dias)} na proposta.`));
}

/**
 * A faixa de um mês em Mês e Agora: o mês sem escala aceita e a proposta que
 * espera aceite ("Falta Bruno e Carla aceitarem a escala de janeiro."), com o
 * caminho para a proposta, ou para montar a escala quando não há proposta.
 * A proposta pendente é uma pendência (alerta); o mês vazio sem proposta é
 * só um fato (neutro).
 * @param {object} ctx
 * @param {string} mes "AAAA-MM"
 * @param {{semEscala: boolean, montar: boolean}} opcoes `semEscala`: diz que
 *   o mês não tem escala aceita; `montar`: oferece montar a escala quando o
 *   mês está vazio e sem proposta (a tela Mês já tem o botão)
 * @returns {HTMLElement|null} null quando não há o que dizer
 */
export function faixaDoMes(ctx, mes, { semEscala, montar }) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const situacao = situacaoDaProposta(documento, mes, agora);
  const doMes = nomeDoMes(mes);
  const frases = [];
  if (semEscala && !temEscalaAceita(documento, mes)) frases.push(`${maiuscula(doMes)} ainda não tem escala aceita.`);
  let acao = null;
  if (situacao.estado === 'pendente') {
    // A desatualizada não se aceita até ser refeita (telas/proposta.js): "Falta Bruno aceitar"
    // levaria a pessoa a um botão que não está lá.
    if (situacao.desatualizada || (!situacao.faltam.length && !situacao.pronta)) frases.push(`A proposta de ${doMes} precisa ser refeita para valer.`);
    else if (situacao.faltam.length) frases.push(fraseDeQuemFalta(situacao.faltam.map((id) => quem(documento, id)), doMes));
    else frases.push(`Todos aceitaram a escala de ${doMes}. ${estado.ligada ? 'Ela passa a valer na próxima sincronia.' : 'Abra a proposta para ela passar a valer.'}`);
    acao = h('a', { href: rotaDaProposta(mes) }, `Ver a proposta de ${doMes}`);
  } else if (montar && podeVer(ctx, 'montar') && frases.length) {
    acao = h('a', { href: rotaDoConstrutor(mes) }, `Montar a escala de ${doMes}`);
  }
  if (!frases.length) return null;
  return faixa(h('div', { class: 'pilha-curta' }, frases.map((frase) => h('p', {}, frase)), acao), situacao.estado === 'pendente' ? 'alerta' : 'neutro');
}

/**
 * As faixas da tela Agora: a do mês de agora (sem escala aceita, ou com
 * proposta esperando aceite) e a de cada mês seguinte com proposta esperando
 * aceite.
 * @param {object} ctx
 * @returns {HTMLElement[]}
 */
export function faixasDasPropostas(ctx) {
  const atual = mesDePlantao(ctx);
  const seguintes = Object.keys(ctx.estado.documento.propostas).filter((mes) => ehMes(mes) && mes > atual).sort();
  return [atual, ...seguintes].map((mes) => faixaDoMes(ctx, mes, { semEscala: mes === atual, montar: true })).filter(Boolean);
}

/**
 * Faz valer, num aparelho sem GitHub, a proposta do mês que ficou pronta (veja
 * FAZER VALER SEM GITHUB, no começo do arquivo). Com o GitHub ligado não faz
 * nada: a rodada que a edição agendou efetiva. Quando a escala passa a valer,
 * a tela da proposta vira a da escala que vale, e o foco vai para o título.
 * @param {object} ctx
 * @param {string} mes "AAAA-MM"
 * @returns {Promise<boolean>} true quando a escala do mês passou a valer
 */
export async function fazerValerNoAparelho(ctx, mes) {
  const { estado } = ctx;
  if (estado.ligada || !situacaoDaProposta(estado.documento, mes, new Date()).pronta) return false;
  const { feito } = await estado.decidir((documento) => ({ documento, motivo: null }));
  const valeu = feito && situacaoDaProposta(estado.documento, mes, new Date()).estado === 'efetiva';
  if (valeu) {
    avisar(`A escala de ${nomeDoMes(mes)} passou a valer.`);
    focarNaProposta(mes);
  }
  return valeu;
}
