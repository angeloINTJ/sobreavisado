/**
 * justica.js — o construtor justo da escala do mês: o saldo de cada um, os
 * blocos de fim de semana e a sugestão da escala.
 *
 * O SALDO
 * -------
 * Justiça é o total de dias, todo dia valendo igual. O saldo de uma pessoa é o
 * que ela recebeu menos a parte justa, e a parte justa de cada dia se divide
 * entre quem estava DISPONÍVEL nele: no revezamento e sem ausência. Férias não
 * geram dívida, e cobrir não gera crédito: quem trabalha num dia em que estava
 * ausente ganha o dia inteiro. Os feriados têm um saldo à parte, com a mesma
 * conta feita só nos dias de feriado ativo (feriadosEntre).
 *
 * O plantão em outra equipe conta como ausência (decisão do dono do projeto,
 * 2026-12-10): o dia daqui que cruza no relógio com um dia da pessoa na escala
 * aceita de outra equipe (dominio/vinculos.js, ocupacaoDeFora) a deixa
 * indisponível, na janela e no mês, como uma ausência "indisponível" nos
 * mesmos dias e com a mesma regra (só para quem está no revezamento). As
 * escalas das outras equipes chegam em `escalas`, as cópias deste aparelho; a
 * marca de uma equipe que ele não lê não muda a conta, e quem a recusa é o
 * Propor e o Publicar (rascunho.js, conferirRascunho). Sem `escalas`, nada
 * muda: a mesma entrada continua dando a mesma sugestão, em qualquer aparelho.
 *
 * O "antes" de um mês olha JANELA_EM_MESES para trás, do dia 1 do mês de 12
 * meses antes até a véspera do mês, e lê só a escala aceita (`dias`): uma
 * proposta pendente não conta. Na janela, cada pessoa conta a partir do
 * primeiro dia dela em `dias`, e quem saiu do revezamento conta até o último
 * dia dele (sem as ausências, que só valem para quem está no revezamento). O
 * dia sem ninguém, o dia de um id que não é de ninguém e o dia com todos
 * ausentes não contam. No mês que se monta, a parte de cada dia se divide entre
 * as pessoas do revezamento que não estão ausentes e quem saiu do revezamento,
 * do primeiro ao último dia dele em `dias`, como na janela: quem cobriu o dia
 * estava disponível nele. Quem saiu não é candidato a dia nenhum, e só tem dia
 * encerrado no mês, porque tirarDoRevezamento (edicao.js) esvazia os outros.
 * Assim o "depois" de um mês é o "antes" do seguinte, quando nenhum dia sai da
 * janela e todos do revezamento já tinham entrado na escala. É a mesma conta
 * que a sugestão minimiza, e o painel mostra o que o algoritmo otimizou.
 *
 * INTEIROS
 * --------
 * A parte de um dia é 1/|A| de dia, com |A| disponíveis. Os saldos são
 * inteiros em 1/L de dia, com L = mmc(1..k) e k o maior número de disponíveis
 * num mesmo dia, na janela (nos dias que contam) ou no mês: com três pessoas,
 * sextos de dia. Nenhuma conta de vírgula flutuante decide um empate. Com até
 * 12 pessoas no revezamento e até 12 disponíveis num dia, o maior custo
 * possível (397 dias de saldo por pessoa, ao quadrado, somados, mais as
 * penalidades) é 1,45e15, abaixo de 2^53, e toda conta é exata; com 13, ele
 * passa de 2^53 (conta conferida em 2026-12-04).
 *
 * OS BLOCOS
 * ---------
 * O fim de semana é um bloco, de sexta a domingo, com a mesma pessoa. Um
 * feriado colado nele emenda: o bloco cresce um dia por vez para o lado que é
 * feriado (com feriado dos dois lados, para o mais perto da sexta a domingo, e
 * no empate para a frente: a segunda antes da quinta) até BLOCO_MAXIMO dias.
 * Com o teto de 5, o bloco de uma sexta f fica entre f − 2 e f + 4, e dois
 * blocos nunca disputam o mesmo dia. O dia fora de todo bloco é avulso.
 *
 * A SUGESTÃO
 * ----------
 * Um dia encerrado fica com a escala aceita, e um fixo que vale fica como está:
 * os dois são dias PRESOS. O fixo não vale no dia encerrado, com quem não está
 * no revezamento ou com quem está ausente, e sai com aviso. Os outros dias são
 * LIVRES e se agrupam em unidades, que recebem uma pessoa cada:
 *   - num bloco, os dias livres do mês em trechos seguidos (um dia preso corta
 *     o trecho). As ÂNCORAS do trecho são as pessoas dos dias do bloco logo
 *     antes e logo depois dele: um dia preso do mês, ou um vizinho de outro mês
 *     com alguém na escala aceita;
 *   - cada avulso livre é uma unidade sem âncora.
 * As candidatas de uma unidade são as pessoas disponíveis em todos os dias
 * dela. Sem nenhuma em comum, o trecho se corta da esquerda no maior pedaço
 * com alguém em comum, e cada pedaço herda a âncora do seu lado (aviso
 * bloco-dividido). O dia sem ninguém disponível fica sem ninguém (aviso
 * todos-ausentes).
 *
 * O custo J é uma tupla comparada em ordem, e menor é melhor:
 *   Q  as âncoras contrariadas (a coesão do bloco);
 *   JF a soma dos quadrados dos saldos de feriados depois do mês;
 *   JT a soma dos quadrados dos saldos totais depois do mês, mais L² vezes
 *      PESO_SEGUIDOS por par de dias seguidos com a mesma pessoa em
 *      agrupamentos diferentes (dentro de um bloco não conta; o avulso que
 *      emenda num bloco conta) e PESO_BLOCOS por par de blocos seguidos em que
 *      a mesma pessoa tem dia nos dois. Os pares olham também o dia, e o bloco,
 *      de antes e de depois do mês, pela escala aceita. Cada penalidade vale um
 *      dia de saldo: dar um bloco de 3 dias a quem está 1 dia atrás empata com
 *      o bloco seguido.
 * O GULOSO percorre as unidades com feriado, depois as de bloco e depois as
 * avulsas, cada grupo pelo número de candidatas e pelo primeiro dia, e dá cada
 * uma à candidata de menor J (a unidade ainda sem pessoa conta como de
 * ninguém). A MELHORIA LOCAL repete: varre as unidades pelo primeiro dia e as
 * candidatas na ordem das pessoas, primeiro movendo uma unidade para outra
 * candidata e depois trocando as pessoas de duas unidades (cada uma candidata
 * da outra), aplica o primeiro movimento que deixa J estritamente menor e
 * recomeça, até nenhum melhorar. J é uma tupla de inteiros que só cai, então
 * termina; MAXIMO_DE_MOVIMENTOS é só a trava de segurança, por começo.
 *
 * VÁRIOS COMEÇOS. Essa melhoria local para no primeiro ótimo local, e a ordem
 * do guloso decide em qual. A sugestão roda o guloso e a melhoria de quatro
 * começos (COMECOS: a ordem acima; a mesma sem a classe; e as duas com o
 * primeiro dia de trás para a frente) e fica com o de menor J, no empate o
 * primeiro. Medido em 2026-12-04, no Node 22: em 600 casos sorteados (3 e 4
 * pessoas, história desequilibrada, ausências e fixos), os quatro deram J
 * menor que o da ordem do plano sozinha em 261 casos e maior em nenhum; em
 * 2027 simulado mês a mês com 3 pessoas, a maior diferença de saldo no fim do
 * ano caiu de 1,5 para 1 dia. O tempo de uma sugestão passou de 0,65 ms para
 * 1,7 ms, na média dos 600 casos.
 *
 * A garantia exata do ótimo local: se p tem um avulso livre sem feriado e q
 * podia ficar com ele, o saldo de p depois do mês passa o de q em no máximo
 * 1 + PESO_SEGUIDOS = 3 dias; num avulso com feriado, o de feriados passa em no
 * máximo 1.
 *
 * O QUE O PLANO NÃO DIZIA, E FICOU DECIDIDO AQUI
 * ----------------------------------------------
 *   - Um fixo de um dia de outro mês não conta, nem gera aviso: a tela guarda
 *     os fixos por mês. Um fixo `undefined` é um dia sem fixo.
 *   - A âncora sem ninguém não conta: contrariá-la custaria o mesmo a toda
 *     candidata. A âncora fica no dia da unidade que encosta nela, e o Q de uma
 *     escala qualquer (custoDaEscala) conta a âncora cuja vizinha tem outra
 *     pessoa.
 *   - Um dia com todos ausentes no meio de um trecho o corta, e só há aviso de
 *     bloco dividido quando o trecho vira mais de um pedaço.
 *   - blocosSeguidos conta pares de blocos, e não pessoas por par.
 *   - O desempate do guloso: no avulso, fica com o dia quem teve o último dia
 *     antes dele há mais tempo; numa unidade de bloco, quem teve o último bloco
 *     antes do dela há mais tempo; nos dois, na linha do tempo conhecida (a
 *     escala aceita da janela, os dias presos e as unidades já decididas), e
 *     quem nunca teve conta como o mais antigo. Persistindo o empate, vale a
 *     ordem das pessoas.
 *   - Os avisos vêm em ordem de dia (o do bloco dividido, pelo primeiro dia
 *     dele); no mesmo dia, o fixo descartado, depois o bloco dividido, depois
 *     o dia com todos ausentes.
 *
 * Domínio puro: sem relógio e sem sorteio. "Agora" chega por parâmetro, e o
 * desempate final é a `ordem` das pessoas e depois o id, em comparação de texto
 * simples (localeCompare muda com o idioma, e pode diferir entre o Chrome e o
 * Safari). Cada chamada calcula uma vez a disponibilidade de cada dia e o saldo
 * "antes": o custo J roda milhares de vezes na melhoria local.
 */
import { ausentesEntre } from './ausencias.js';
import { diaDaSemana, diasDoMes, diasEntre, ehMes, somarDias } from './datas.js';
import { ajustesDe } from './escala.js';
import { feriadosEntre } from './feriados.js';
import { diaEncerrado } from './plantao.js';
import { ocupacaoDeFora } from './vinculos.js';

/**
 * Quantos meses o saldo olha para trás.
 * @type {number}
 */
export const JANELA_EM_MESES = 12;

/**
 * Mais dias num bloco de fim de semana com a emenda dos feriados.
 * @type {number}
 */
export const BLOCO_MAXIMO = 5;

/**
 * O peso de um par de dias seguidos com a mesma pessoa, em dia² (vezes L² no custo).
 * @type {number}
 */
export const PESO_SEGUIDOS = 2;

/**
 * O peso de um par de blocos seguidos com a mesma pessoa, em dia² (vezes L² no custo).
 * @type {number}
 */
export const PESO_BLOCOS = 6;

/**
 * A trava de segurança da melhoria local, em movimentos aplicados: J só cai, e ela termina bem antes disso.
 * @type {number}
 */
export const MAXIMO_DE_MOVIMENTOS = 1000;

/** "Ninguém" na escala de trabalho (os dias do mês viram códigos: a pessoa na ordem é 0..n−1). */
const NINGUEM = -1;

/** A posição de cada tipo de aviso entre os avisos do mesmo dia. */
const ORDEM_DOS_AVISOS = { 'fixo-descartado': 0, 'bloco-dividido': 1, 'todos-ausentes': 2 };

/** Ordem de texto simples, igual em todo aparelho (localeCompare muda com o idioma). */
function comparar(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Lança TypeError se o mês não existe. */
function conferirMes(mes) {
  if (!ehMes(mes)) throw new TypeError(`Mês inválido: ${String(mes)}`);
}

/** Compara dois custos [Q, JF, JT] em ordem: negativo quando `a` é menor. */
function compararCustos(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function mdc(a, b) {
  let [x, y] = [a, b];
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/** mmc(1..k); 1 quando k é 0 ou 1. */
function mmcAte(k) {
  let mmc = 1;
  for (let numero = 2; numero <= k; numero += 1) mmc = (mmc / mdc(mmc, numero)) * numero;
  return mmc;
}

/**
 * As pessoas do revezamento, por `ordem` e depois por id em texto simples. Não
 * é a ordem de escala.pessoasAtivas, que desempata pelo nome com localeCompare.
 */
function pessoasEmOrdem(documento) {
  return Object.entries(documento.pessoas)
    .filter(([, pessoa]) => !pessoa.removida)
    .sort(([idA, a], [idB, b]) => {
      if (a.ordem !== b.ordem) return a.ordem < b.ordem ? -1 : 1;
      return comparar(idA, idB);
    })
    .map(([id]) => id);
}

/** O dia 1 do mês `quantos` meses antes de `mes`. */
function primeiroDiaMesesAntes(mes, quantos) {
  const [ano, numero] = mes.split('-').map(Number);
  const indice = ano * 12 + (numero - 1) - quantos;
  return `${String(Math.floor(indice / 12)).padStart(4, '0')}-${String((indice % 12) + 1).padStart(2, '0')}-01`;
}

/** Os dias de feriado ativo entre duas datas, num Set. */
function feriadosAtivosEntre(documento, inicio, fim) {
  return new Set(feriadosEntre(documento, inicio, fim).filter((feriado) => feriado.ativo).map((feriado) => feriado.dia));
}

/**
 * O bloco de uma sexta: sexta, sábado e domingo, crescendo um dia por vez para
 * o lado que é feriado enquanto couber. Com feriado dos dois lados, cresce para
 * o mais perto da sexta a domingo; no empate, para a frente.
 * @param {string} sexta
 * @param {Set<string>} feriados os dias de feriado ativo
 * @returns {string[]} os dias, em ordem
 */
function blocoDaSexta(sexta, feriados) {
  // Em dias a contar da sexta: o núcleo vai de 0 a 2.
  let inicio = 0;
  let fim = 2;
  while (fim - inicio + 1 < BLOCO_MAXIMO) {
    const frente = feriados.has(somarDias(sexta, fim + 1));
    const tras = feriados.has(somarDias(sexta, inicio - 1));
    if (!frente && !tras) break;
    // A distância ao núcleo: a da frente conta do domingo (fim + 1 − 2), a de trás conta da sexta (0 − (inicio − 1)).
    if (frente && (!tras || fim - 1 <= 1 - inicio)) fim += 1;
    else inicio -= 1;
  }
  return Array.from({ length: fim - inicio + 1 }, (_, indice) => somarDias(sexta, inicio + indice));
}

/** A primeira sexta-feira a partir do dia. */
function sextaDesde(dia) {
  return somarDias(dia, (5 - diaDaSemana(dia) + 7) % 7);
}

/**
 * Os blocos que tocam o intervalo, em ordem: os das sextas de (primeiro − 4) a
 * (último + 2), as únicas cujo bloco, com no máximo 2 dias de cada lado, chega
 * a ele.
 */
function blocosQueTocam(primeiro, ultimo, feriados) {
  const blocos = [];
  const ateSexta = somarDias(ultimo, 2);
  for (let sexta = sextaDesde(somarDias(primeiro, -4)); sexta <= ateSexta; sexta = somarDias(sexta, 7)) {
    const dias = blocoDaSexta(sexta, feriados);
    if (dias.at(-1) >= primeiro && dias[0] <= ultimo) blocos.push({ sexta, dias });
  }
  return blocos;
}

/**
 * Tudo o que um mês pede e não depende de "agora" nem dos fixos: as pessoas, a
 * unidade L, o saldo "antes", quem está disponível em cada dia do mês, os
 * feriados e os blocos. É calculado uma vez por chamada.
 */
function contextoDoMes(documento, mes, escalas = []) {
  conferirMes(mes);
  const pessoas = pessoasEmOrdem(documento);
  const n = pessoas.length;
  const doMes = diasDoMes(mes);
  const [primeiro, ultimo] = [doMes[0], doMes.at(-1)];
  const inicioDaJanela = primeiroDiaMesesAntes(mes, JANELA_EM_MESES);
  const vespera = somarDias(primeiro, -1);
  // A folga em volta: os blocos do mês e os vizinhos a ele crescem até duas semanas para cada lado, e os da janela
  // (no desempate) até uma semana antes dela.
  const feriados = feriadosAtivosEntre(documento, somarDias(inicioDaJanela, -14), somarDias(ultimo, 16));
  // As ausências e o plantão em outra equipe, de quem está no revezamento: os dois tiram a pessoa do dia.
  const ausencias = ausentesEntre(documento, inicioDaJanela, ultimo);
  const deFora = ocupacaoDeFora(documento, escalas, inicioDaJanela, ultimo);
  const ausentes = new Map([...ausencias].map(([dia, quem]) => [dia, new Set(quem)]));
  const doRevezamento = new Set(pessoas);
  for (const [dia, quem] of deFora.ocupados) {
    for (const pessoa of quem) {
      if (!doRevezamento.has(pessoa)) continue;
      if (!ausentes.has(dia)) ausentes.set(dia, new Set());
      ausentes.get(dia).add(pessoa);
    }
  }
  const aceita = (dia) => (Object.hasOwn(documento.dias, dia) ? documento.dias[dia].p : null);

  // Os códigos: as pessoas do revezamento são 0..n−1, na ordem; quem saiu e os ids de ninguém ganham os seguintes,
  // na hora em que aparecem. `conhecido` diz se o código é de alguém de `pessoas` (o dia de um id de ninguém não conta).
  const codigos = new Map(pessoas.map((id, posicao) => [id, posicao]));
  const ids = [...pessoas];
  const conhecido = pessoas.map(() => true);
  const codigoDe = (valor) => {
    if (valor === null || valor === undefined) return NINGUEM;
    if (!codigos.has(valor)) {
      codigos.set(valor, ids.length);
      ids.push(valor);
      conhecido.push(typeof valor === 'string' && Object.hasOwn(documento.pessoas, valor));
    }
    return codigos.get(valor);
  };

  // Na janela, cada pessoa de `pessoas` com dia em `dias` conta do primeiro dia dela; quem saiu, até o último. Só o
  // dia com alguém de `pessoas` pode contar: uma passada pelos registros dá a entrada, a saída e os dias da janela, sem
  // gerar a chave de cada um dos 365 dias. A soma não depende da ordem dos dias.
  const entrada = new Map();
  const saida = new Map();
  const daJanela = [];
  for (const [dia, registro] of Object.entries(documento.dias)) {
    const pessoa = registro?.p;
    if (typeof pessoa !== 'string' || !Object.hasOwn(documento.pessoas, pessoa)) continue;
    if (!entrada.has(pessoa) || dia < entrada.get(pessoa)) entrada.set(pessoa, dia);
    if (!saida.has(pessoa) || dia > saida.get(pessoa)) saida.set(pessoa, dia);
    if (dia >= inicioDaJanela && dia <= vespera) daJanela.push([dia, pessoa]);
  }
  const naEscala = [...entrada.keys()].sort(comparar).map((id) => ({
    id,
    entrada: entrada.get(id),
    saida: documento.pessoas[id].removida ? saida.get(id) : null,
  }));

  // Os dias da janela que contam. L só se sabe no fim (depende do maior número de disponíveis), então cada pessoa
  // junta os dias que recebeu e, por número de disponíveis a, os dias em que estava entre eles: a parte dela é
  // a soma de (L / a) por esses dias. O último dia de cada pessoa do revezamento na janela serve ao desempate.
  const naEscalaPorId = new Map(naEscala.map((x, indice) => [x.id, indice]));
  const contas = (tamanho) => naEscala.map(() => new Array(tamanho).fill(0));
  const recebeu = [contas(1), contas(1)];
  const estava = [contas(naEscala.length + 1), contas(naEscala.length + 1)];
  // Quem estava disponível no dia: os primeiros `a` índices desta lista, reaproveitada de um dia para o outro.
  const disponiveis = new Array(naEscala.length).fill(0);
  const ultimoDiaAntes = pessoas.map(() => null);
  let k = 0;
  for (const [dia, quem] of daJanela) {
    const posicao = codigos.get(quem);
    if (posicao !== undefined && (ultimoDiaAntes[posicao] === null || dia > ultimoDiaAntes[posicao])) ultimoDiaAntes[posicao] = dia;
    const fora = ausentes.get(dia);
    let a = 0;
    for (let indice = 0; indice < naEscala.length; indice += 1) {
      const x = naEscala[indice];
      if (x.entrada <= dia && (x.saida === null || dia <= x.saida) && !fora?.has(x.id)) disponiveis[a++] = indice;
    }
    if (a === 0) continue;
    k = Math.max(k, a);
    // A conta de todo dia vai em [0]; a do dia de feriado vai também em [1].
    const quantasContas = feriados.has(dia) ? 2 : 1;
    const deQuem = naEscalaPorId.get(quem);
    for (let conta = 0; conta < quantasContas; conta += 1) {
      recebeu[conta][deQuem][0] += 1;
      for (let indice = 0; indice < a; indice += 1) estava[conta][disponiveis[indice]][a] += 1;
    }
  }

  // No mês, as candidatas de cada dia são as pessoas do revezamento que não estão ausentes nele. A parte do dia se
  // divide entre elas e quem saiu do revezamento, do primeiro ao último dia dele em `dias` (as ausências de quem
  // saiu não contam, como na janela): `naParteNoMes` é quantos dividem cada dia.
  const disponivelNoMes = doMes.map((dia) => {
    const fora = ausentes.get(dia);
    const lista = [];
    for (let posicao = 0; posicao < n; posicao += 1) if (!fora?.has(pessoas[posicao])) lista.push(posicao);
    return lista;
  });
  const sairam = naEscala.filter((x) => x.saida !== null);
  const naParteNoMes = doMes.map((dia, posicao) => disponivelNoMes[posicao].length
    + sairam.filter((x) => x.entrada <= dia && dia <= x.saida).length);
  for (const quantos of naParteNoMes) k = Math.max(k, quantos);
  const L = mmcAte(k);

  /** O saldo da janela de uma pessoa do revezamento, numa das duas contas (0: total; 1: feriados). */
  const saldoAntes = (id, conta) => {
    const indice = naEscalaPorId.get(id);
    if (indice === undefined) return 0;
    let saldo = L * recebeu[conta][indice][0];
    estava[conta][indice].forEach((dias, a) => {
      if (a > 0) saldo -= dias * (L / a);
    });
    return saldo;
  };

  const blocos = blocosQueTocam(primeiro, ultimo, feriados);
  return {
    documento,
    mes,
    pessoas,
    n,
    L,
    doMes,
    primeiro,
    ultimo,
    vespera,
    inicioDaJanela,
    feriados,
    feriadoNoMes: doMes.map((dia) => feriados.has(dia)),
    disponivelNoMes,
    // Por que a pessoa do revezamento não está disponível no dia do mês: a ausência vem antes da outra equipe.
    foraPorQue: (dia, pessoa) => (ausencias.get(dia)?.has(pessoa) ? null : deFora.onde.get(dia)?.get(pessoa) ?? null),
    naParteNoMes,
    antesTotal: pessoas.map((id) => saldoAntes(id, 0)),
    antesFeriados: pessoas.map((id) => saldoAntes(id, 1)),
    ultimoDiaAntes,
    blocos,
    aceita,
    codigoDe,
    idDe: (codigo) => (codigo === NINGUEM ? null : ids[codigo]),
    conhecido,
  };
}

/** A posição do dia no mês (0 é o dia 1), ou −1 se ele é de outro mês. */
function posicaoNoMes(contexto, dia) {
  return dia.startsWith(`${contexto.mes}-`) ? Number(dia.slice(8)) - 1 : -1;
}

/**
 * O que depende de "agora" e dos fixos: os dias presos, os avisos dos fixos,
 * as unidades com as candidatas e as âncoras, e o que o custo lê de fora do mês
 * (o dia antes e o depois, os blocos vizinhos, os agrupamentos de cada dia).
 */
function estruturaDaSugestao(contexto, agora, fixos) {
  const { documento, doMes, disponivelNoMes, feriadoNoMes, codigoDe, aceita } = contexto;
  const { horaPassagem } = ajustesDe(documento);
  const total = doMes.length;
  const avisos = [];
  const preso = new Array(total).fill(false);
  const escala = new Array(total).fill(NINGUEM);

  for (let posicao = 0; posicao < total; posicao += 1) {
    const dia = doMes[posicao];
    const temFixo = Object.hasOwn(fixos, dia) && fixos[dia] !== undefined;
    if (diaEncerrado(dia, agora, horaPassagem)) {
      preso[posicao] = true;
      escala[posicao] = codigoDe(aceita(dia));
      if (temFixo) avisos.push({ tipo: 'fixo-descartado', dia, pessoa: fixos[dia], motivo: 'encerrado' });
      continue;
    }
    if (!temFixo) continue;
    const pessoa = fixos[dia];
    if (pessoa === null) {
      preso[posicao] = true;
      continue;
    }
    const codigo = typeof pessoa === 'string' && contexto.pessoas.includes(pessoa) ? codigoDe(pessoa) : NINGUEM;
    if (codigo === NINGUEM) {
      avisos.push({ tipo: 'fixo-descartado', dia, pessoa, motivo: 'fora' });
    } else if (!disponivelNoMes[posicao].includes(codigo)) {
      const equipe = contexto.foraPorQue(dia, pessoa);
      avisos.push(equipe === null
        ? { tipo: 'fixo-descartado', dia, pessoa, motivo: 'ausente' }
        : { tipo: 'fixo-descartado', dia, pessoa, motivo: 'outra-equipe', equipe });
    } else {
      preso[posicao] = true;
      escala[posicao] = codigo;
    }
  }

  const blocoDoDia = new Array(total).fill(-1);
  contexto.blocos.forEach((bloco, indice) => {
    for (const dia of bloco.dias) {
      const posicao = posicaoNoMes(contexto, dia);
      if (posicao >= 0) blocoDoDia[posicao] = indice;
    }
  });

  const unidades = [];
  const comFeriado = (dias) => dias.some((posicao) => feriadoNoMes[posicao]);
  const semNinguemDisponivel = (posicao) => {
    // Sem ninguém no revezamento, ninguém está ausente: o dia fica sem ninguém, sem aviso.
    if (contexto.pessoas.length > 0) avisos.push({ tipo: 'todos-ausentes', dia: doMes[posicao] });
    preso[posicao] = true;
  };

  for (let posicao = 0; posicao < total; posicao += 1) {
    if (preso[posicao] || blocoDoDia[posicao] !== -1) continue;
    if (disponivelNoMes[posicao].length === 0) semNinguemDisponivel(posicao);
    else unidades.push({ dias: [posicao], candidatos: disponivelNoMes[posicao], ancoras: [], bloco: -1, feriado: feriadoNoMes[posicao] });
  }

  // A pessoa de um dia do bloco que não é livre: o dia preso do mês, ou o vizinho de outro mês pela escala aceita.
  const pessoaFixaDoDia = (dia) => {
    const posicao = posicaoNoMes(contexto, dia);
    return posicao >= 0 ? escala[posicao] : codigoDe(aceita(dia));
  };

  contexto.blocos.forEach((bloco, indiceDoBloco) => {
    const posicoes = bloco.dias.map((dia) => posicaoNoMes(contexto, dia));
    const livre = (indice) => posicoes[indice] >= 0 && !preso[posicoes[indice]];
    // O trecho inteiro é lido antes de cortado: o dia sem ninguém disponível vira preso dentro do corte, e o laço
    // pula para depois do trecho, para não começar outro no meio dele.
    for (let comeco = 0, fim = 0; comeco < posicoes.length; comeco = fim + 1) {
      fim = comeco;
      if (!livre(comeco)) continue;
      while (fim + 1 < posicoes.length && livre(fim + 1)) fim += 1;
      const trecho = posicoes.slice(comeco, fim + 1);
      const esquerda = comeco > 0 ? pessoaFixaDoDia(bloco.dias[comeco - 1]) : NINGUEM;
      const direita = fim + 1 < posicoes.length ? pessoaFixaDoDia(bloco.dias[fim + 1]) : NINGUEM;

      // Corta da esquerda no maior pedaço com alguém em comum; o dia sem ninguém disponível corta também.
      const pedacos = [];
      let atual = null;
      for (const posicao of trecho) {
        const podem = disponivelNoMes[posicao];
        if (podem.length === 0) {
          semNinguemDisponivel(posicao);
          if (atual) pedacos.push(atual);
          atual = null;
          continue;
        }
        if (atual) {
          const comuns = atual.candidatos.filter((codigo) => podem.includes(codigo));
          if (comuns.length > 0) {
            atual.dias.push(posicao);
            atual.candidatos = comuns;
            continue;
          }
          pedacos.push(atual);
        }
        atual = { dias: [posicao], candidatos: podem };
      }
      if (atual) pedacos.push(atual);
      if (pedacos.length > 1) avisos.push({ tipo: 'bloco-dividido', dias: trecho.map((posicao) => doMes[posicao]) });

      for (const { dias, candidatos } of pedacos) {
        const ancoras = [];
        if (dias[0] === trecho[0] && esquerda !== NINGUEM) ancoras.push({ posicao: dias[0], pessoa: esquerda });
        if (dias.at(-1) === trecho.at(-1) && direita !== NINGUEM) ancoras.push({ posicao: dias.at(-1), pessoa: direita });
        unidades.push({ dias, candidatos, ancoras, bloco: indiceDoBloco, feriado: comFeriado(dias) });
      }
    }
  });
  unidades.sort((a, b) => a.dias[0] - b.dias[0]);

  // Os agrupamentos dos dias, do dia antes do mês (posição −1) ao dia depois (posição total): o bloco do mês em que o
  // dia está, ou o próprio dia.
  const depois = somarDias(contexto.ultimo, 1);
  const blocoDe = (dia) => contexto.blocos.findIndex((bloco) => bloco.dias.includes(dia));
  const grupos = [blocoDe(contexto.vespera), ...blocoDoDia, blocoDe(depois)]
    .map((indice, posicao) => (indice >= 0 ? indice : -1 - posicao));
  // Os blocos em sequência, com o de antes e o de depois do mês: os dias do mês são lidos da escala que se pesa, os
  // de fora vêm da escala aceita.
  const primeiraSexta = contexto.blocos[0].sexta;
  const ultimaSexta = contexto.blocos.at(-1).sexta;
  const sequencia = [
    blocoDaSexta(somarDias(primeiraSexta, -7), contexto.feriados),
    ...contexto.blocos.map((bloco) => bloco.dias),
    blocoDaSexta(somarDias(ultimaSexta, 7), contexto.feriados),
  ].map((dias) => ({
    posicoes: dias.map((dia) => posicaoNoMes(contexto, dia)).filter((posicao) => posicao >= 0),
    fora: dias.filter((dia) => posicaoNoMes(contexto, dia) < 0).map((dia) => codigoDe(aceita(dia))).filter((codigo) => codigo !== NINGUEM),
  }));

  return {
    avisos,
    escala,
    unidades,
    ancoras: unidades.flatMap((unidade) => unidade.ancoras),
    grupos,
    antes: codigoDe(aceita(contexto.vespera)),
    depois: codigoDe(aceita(depois)),
    sequencia,
  };
}

/**
 * Os saldos depois do mês, total e de feriados, por pessoa do revezamento, para a escala `escala` (códigos). A parte
 * de cada dia se divide entre `naParteNoMes` pessoas: as do revezamento que não estão ausentes e quem saiu e ainda
 * estava na escala nele, cuja parte não aparece aqui.
 */
function saldosDepois(contexto, escala) {
  const { n, L, disponivelNoMes, naParteNoMes, feriadoNoMes, conhecido } = contexto;
  const total = contexto.antesTotal.slice();
  const feriados = contexto.antesFeriados.slice();
  for (let posicao = 0; posicao < escala.length; posicao += 1) {
    const codigo = escala[posicao];
    if (codigo === NINGUEM || !conhecido[codigo]) continue;
    const podem = disponivelNoMes[posicao];
    if (naParteNoMes[posicao] === 0) continue;
    const parte = L / naParteNoMes[posicao];
    if (codigo < n) total[codigo] += L;
    for (const pessoa of podem) total[pessoa] -= parte;
    if (!feriadoNoMes[posicao]) continue;
    if (codigo < n) feriados[codigo] += L;
    for (const pessoa of podem) feriados[pessoa] -= parte;
  }
  return { total, feriados };
}

/** O custo J = [Q, JF, JT] da escala `escala` (códigos dos dias do mês), contado do zero. */
function custo(contexto, estrutura, escala) {
  const { n, L } = contexto;
  const { total, feriados } = saldosDepois(contexto, escala);
  let jf = 0;
  let jt = 0;
  for (let pessoa = 0; pessoa < n; pessoa += 1) {
    jf += feriados[pessoa] * feriados[pessoa];
    jt += total[pessoa] * total[pessoa];
  }
  let q = 0;
  for (const { posicao, pessoa } of estrutura.ancoras) {
    const codigo = escala[posicao];
    if (codigo !== NINGUEM && codigo !== pessoa) q += 1;
  }
  const { grupos } = estrutura;
  const naPosicao = (posicao) => {
    if (posicao < 0) return estrutura.antes;
    if (posicao >= escala.length) return estrutura.depois;
    return escala[posicao];
  };
  let seguidos = 0;
  for (let posicao = -1; posicao < escala.length; posicao += 1) {
    const codigo = naPosicao(posicao);
    if (codigo !== NINGUEM && codigo === naPosicao(posicao + 1) && grupos[posicao + 1] !== grupos[posicao + 2]) seguidos += 1;
  }
  let blocosSeguidos = 0;
  let anterior = null;
  for (const { posicoes, fora } of estrutura.sequencia) {
    const quem = [...fora];
    for (const posicao of posicoes) if (escala[posicao] !== NINGUEM) quem.push(escala[posicao]);
    if (anterior && quem.some((codigo) => anterior.includes(codigo))) blocosSeguidos += 1;
    anterior = quem;
  }
  return [q, jf, jt + L * L * (PESO_SEGUIDOS * seguidos + PESO_BLOCOS * blocosSeguidos)];
}

/** Põe a pessoa (código) em todos os dias da unidade. */
function pintar(escala, unidade, codigo) {
  for (const posicao of unidade.dias) escala[posicao] = codigo;
}

/**
 * O desempate do guloso entre candidatas de mesmo custo (em ordem): fica com a
 * unidade quem teve o último dia antes dela há mais tempo (numa unidade de
 * bloco, o último bloco), na linha do tempo conhecida; persistindo o empate,
 * a primeira na ordem.
 */
function desempatar(contexto, estrutura, escala, unidade, empatadas) {
  const quando = unidade.bloco < 0
    ? (pessoa) => ultimoDia(contexto, escala, unidade.dias[0], pessoa)
    : (pessoa) => ultimoBloco(contexto, estrutura, escala, unidade.bloco, pessoa);
  let escolhida = empatadas[0];
  let maisAntigo = quando(escolhida);
  for (const pessoa of empatadas.slice(1)) {
    const ultimo = quando(pessoa);
    if (ultimo < maisAntigo) [escolhida, maisAntigo] = [pessoa, ultimo];
  }
  return escolhida;
}

/** O último dia da pessoa antes da posição, em dias a contar do dia 1 do mês (negativo antes dele); −∞ sem nenhum. */
function ultimoDia(contexto, escala, ate, pessoa) {
  for (let posicao = ate - 1; posicao >= 0; posicao -= 1) if (escala[posicao] === pessoa) return posicao;
  const dia = contexto.ultimoDiaAntes[pessoa];
  return dia === null ? -Infinity : diasEntre(contexto.primeiro, dia);
}

/**
 * O último bloco da pessoa antes do bloco `indice` do mês: o índice dele entre
 * os blocos do mês, ou negativo para os blocos de antes do mês (−1 é o
 * imediatamente anterior); −∞ sem nenhum na janela.
 */
function ultimoBloco(contexto, estrutura, escala, indice, pessoa) {
  for (let bloco = indice - 1; bloco >= 0; bloco -= 1) {
    const { posicoes, fora } = estrutura.sequencia[bloco + 1];
    if (fora.includes(pessoa) || posicoes.some((posicao) => escala[posicao] === pessoa)) return bloco;
  }
  estrutura.blocosDeAntes ??= blocosDeAntes(contexto);
  const achado = estrutura.blocosDeAntes.findIndex((codigos) => codigos.includes(pessoa));
  return achado < 0 ? -Infinity : -1 - achado;
}

/** As pessoas (códigos) de cada bloco antes do mês, do mais perto ao mais longe, até o começo da janela. */
function blocosDeAntes(contexto) {
  const lista = [];
  for (let sexta = somarDias(contexto.blocos[0].sexta, -7); somarDias(sexta, 4) >= contexto.inicioDaJanela; sexta = somarDias(sexta, -7)) {
    lista.push(blocoDaSexta(sexta, contexto.feriados).map((dia) => contexto.codigoDe(contexto.aceita(dia))));
  }
  return lista;
}

/** A classe da unidade na ordem do plano: com feriado, depois de bloco, depois avulsa. */
const CLASSE_DO_PLANO = (unidade) => {
  if (unidade.feriado) return 0;
  return unidade.bloco >= 0 ? 1 : 2;
};

/**
 * Os começos do guloso, em ordem. O primeiro é a ordem do plano; os outros
 * tiram a classe ou percorrem os dias de trás para a frente. A melhoria local
 * só move uma unidade ou troca duas, e começos diferentes param em ótimos
 * locais diferentes: otimizar roda todos e fica com o de menor J, e no empate
 * com o primeiro.
 */
const COMECOS = [
  { classe: CLASSE_DO_PLANO, sentido: 1 },
  { classe: () => 0, sentido: 1 },
  { classe: CLASSE_DO_PLANO, sentido: -1 },
  { classe: () => 0, sentido: -1 },
];

/** O guloso e a melhoria local de cada começo: a escala do mês em códigos, a de menor J. */
function otimizar(contexto, estrutura) {
  let melhor = null;
  let custoDoMelhor = null;
  for (const comeco of COMECOS) {
    const escala = otimizarDe(contexto, estrutura, comeco);
    const custoDela = custo(contexto, estrutura, escala);
    if (melhor === null || compararCustos(custoDela, custoDoMelhor) < 0) [melhor, custoDoMelhor] = [escala, custoDela];
  }
  return melhor;
}

/** O guloso de um começo e a melhoria local depois dele: a escala do mês em códigos. */
function otimizarDe(contexto, estrutura, { classe, sentido }) {
  const escala = estrutura.escala.slice();
  const gulosa = [...estrutura.unidades].sort((a, b) => classe(a) - classe(b)
    || a.candidatos.length - b.candidatos.length
    || sentido * (a.dias[0] - b.dias[0]));
  for (const unidade of gulosa) {
    let melhor = null;
    let empatadas = [];
    for (const pessoa of unidade.candidatos) {
      pintar(escala, unidade, pessoa);
      const custoAqui = custo(contexto, estrutura, escala);
      const diferenca = melhor === null ? -1 : compararCustos(custoAqui, melhor);
      if (diferenca < 0) [melhor, empatadas] = [custoAqui, [pessoa]];
      else if (diferenca === 0) empatadas.push(pessoa);
    }
    pintar(escala, unidade, empatadas.length === 1 ? empatadas[0] : desempatar(contexto, estrutura, escala, unidade, empatadas));
  }

  const unidades = estrutura.unidades;
  let atual = custo(contexto, estrutura, escala);
  const melhorou = (novo) => {
    if (compararCustos(novo, atual) >= 0) return false;
    atual = novo;
    return true;
  };
  const primeiroMovimento = () => {
    for (const unidade of unidades) {
      const dela = escala[unidade.dias[0]];
      for (const pessoa of unidade.candidatos) {
        if (pessoa === dela) continue;
        pintar(escala, unidade, pessoa);
        if (melhorou(custo(contexto, estrutura, escala))) return true;
      }
      pintar(escala, unidade, dela);
    }
    for (let a = 0; a < unidades.length; a += 1) {
      const u = unidades[a];
      const x = escala[u.dias[0]];
      for (let b = a + 1; b < unidades.length; b += 1) {
        const v = unidades[b];
        const y = escala[v.dias[0]];
        if (x === y || !u.candidatos.includes(y) || !v.candidatos.includes(x)) continue;
        pintar(escala, u, y);
        pintar(escala, v, x);
        if (melhorou(custo(contexto, estrutura, escala))) return true;
        pintar(escala, u, x);
        pintar(escala, v, y);
      }
    }
    return false;
  };
  let movimentos = 0;
  while (movimentos < MAXIMO_DE_MOVIMENTOS && primeiroMovimento()) movimentos += 1;
  return escala;
}

/** A escala `dias` (dia -> id ou null) em códigos, um por dia do mês; o dia que falta é de ninguém. */
function codigosDe(contexto, dias) {
  return contexto.doMes.map((dia) => contexto.codigoDe(dias && Object.hasOwn(dias, dia) ? dias[dia] : null));
}

/** O dia pelo qual o aviso se ordena. */
const diaDoAviso = (aviso) => aviso.dia ?? aviso.dias[0];

/**
 * Os saldos de cada pessoa do revezamento antes do mês, na janela de
 * JANELA_EM_MESES meses que termina na véspera dele: recebeu − parte justa,
 * em inteiros de 1/`unidade` de dia. Quem saiu do revezamento entra na conta e
 * não no resultado.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {{unidade: number, total: Record<string, number>, feriados: Record<string, number>}}
 *   `unidade` é L, e cada saldo é um inteiro: −9 com L = 6 é um dia e meio a menos
 * @throws {TypeError} se o mês não existe
 */
export function saldos(documento, mes, escalas = []) {
  const contexto = contextoDoMes(documento, mes, escalas);
  return {
    unidade: contexto.L,
    total: Object.fromEntries(contexto.pessoas.map((id, pessoa) => [id, contexto.antesTotal[pessoa]])),
    feriados: Object.fromEntries(contexto.pessoas.map((id, pessoa) => [id, contexto.antesFeriados[pessoa]])),
  };
}

/**
 * O balanço do mês para uma escala dele: por pessoa do revezamento, em ordem
 * (`ordem`, depois o id em texto simples), quantos dias e quantos feriados ela
 * tem no mês e os saldos antes e depois dele. "Depois" é o "antes" com a conta
 * dos dias do mês, em que a parte de cada dia se divide entre as pessoas do
 * revezamento que não estão ausentes nele e quem saiu do revezamento, do
 * primeiro ao último dia dele na escala aceita: a mesma conta que sugerirEscala
 * minimiza. O dia sem ninguém, o que falta em `dias` e o de um id que não é de
 * ninguém não contam; o de quem saiu do revezamento conta, e a parte dele não
 * aparece no resultado.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Record<string, string|null>} dias a escala do mês, dia -> id ou null
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {{unidade: number, pessoas: Array<{pessoa: string, dias: number, feriados: number,
 *   antes: {total: number, feriados: number}, depois: {total: number, feriados: number}}>}}
 *   os saldos são inteiros em 1/`unidade` de dia
 * @throws {TypeError} se o mês não existe
 */
export function balancoDoMes(documento, mes, dias, escalas = []) {
  const contexto = contextoDoMes(documento, mes, escalas);
  const escala = codigosDe(contexto, dias);
  const depois = saldosDepois(contexto, escala);
  return {
    unidade: contexto.L,
    pessoas: contexto.pessoas.map((id, pessoa) => ({
      pessoa: id,
      dias: escala.filter((codigo) => codigo === pessoa).length,
      feriados: escala.filter((codigo, posicao) => codigo === pessoa && contexto.feriadoNoMes[posicao]).length,
      antes: { total: contexto.antesTotal[pessoa], feriados: contexto.antesFeriados[pessoa] },
      depois: { total: depois.total[pessoa], feriados: depois.feriados[pessoa] },
    })),
  };
}

/**
 * Os blocos de fim de semana que tocam o mês, em ordem: sexta a domingo, com a
 * emenda dos feriados ativos colados até BLOCO_MAXIMO dias. Um bloco pode
 * atravessar o mês: os dias dele de outro mês são os vizinhos. Os dias do mês
 * fora de todo bloco são avulsos.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @returns {Array<{dias: string[], noMes: string[], vizinhos: string[]}>}
 * @throws {TypeError} se o mês não existe
 */
export function blocosDoMes(documento, mes) {
  conferirMes(mes);
  const doMes = diasDoMes(mes);
  const feriados = feriadosAtivosEntre(documento, somarDias(doMes[0], -7), somarDias(doMes.at(-1), 7));
  return blocosQueTocam(doMes[0], doMes.at(-1), feriados).map(({ dias }) => ({
    dias,
    noMes: dias.filter((dia) => dia.startsWith(`${mes}-`)),
    vizinhos: dias.filter((dia) => !dia.startsWith(`${mes}-`)),
  }));
}

/**
 * A escala sugerida para o mês, em volta dos dias fixos: a de menor custo J que
 * o guloso e a melhoria local acham (veja o começo do arquivo).
 *
 * Avisos, em ordem de dia (são dados; as frases ficam com a tela):
 *   - {tipo: 'fixo-descartado', dia, pessoa, motivo}: o fixo não vale e o dia
 *     ficou livre; `motivo` é 'encerrado' (o dia já acabou e fica com a escala
 *     aceita), 'fora' (a pessoa não está no revezamento, ou não existe),
 *     'ausente' ou 'outra-equipe' (com `equipe`, o nome dela: a pessoa está de
 *     plantão lá num horário que cruza o dia);
 *   - {tipo: 'bloco-dividido', dias}: ninguém podia ficar com o trecho inteiro
 *     do bloco, e ele foi dividido; `dias` são os dias livres do trecho;
 *   - {tipo: 'todos-ausentes', dia}: o dia livre ficou sem ninguém.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Date} agora para saber que dias já se encerraram (diaEncerrado, com a hora da passagem dos ajustes)
 * @param {Record<string, string|null>} [fixos] dia -> id, ou null para "Ninguém"; os dias de outro mês não contam
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {{dias: Record<string, string|null>, avisos: object[],
 *   unidades: Array<{dias: string[], candidatos: string[], pessoa: string, bloco: boolean}>}}
 *   `dias` tem todos os dias do mês, em ordem, e o dia encerrado com a pessoa da escala aceita; `unidades` são os
 *   grupos de dias livres que a melhoria local move, em ordem de dia, cada um com as candidatas na ordem das pessoas
 *   e com a pessoa que ficou com ele (`bloco` diz se a unidade é de um bloco de fim de semana)
 * @throws {TypeError} se o mês não existe
 */
export function sugerirEscala(documento, mes, agora, fixos = {}, escalas = []) {
  const contexto = contextoDoMes(documento, mes, escalas);
  const estrutura = estruturaDaSugestao(contexto, agora, fixos ?? {});
  const escala = otimizar(contexto, estrutura);
  const avisos = estrutura.avisos
    .map((aviso, indice) => ({ aviso, indice }))
    .sort((a, b) => comparar(diaDoAviso(a.aviso), diaDoAviso(b.aviso))
      || ORDEM_DOS_AVISOS[a.aviso.tipo] - ORDEM_DOS_AVISOS[b.aviso.tipo]
      || a.indice - b.indice)
    .map(({ aviso }) => aviso);
  return {
    dias: Object.fromEntries(contexto.doMes.map((dia, posicao) => [dia, contexto.idDe(escala[posicao])])),
    avisos,
    unidades: estrutura.unidades.map((unidade) => ({
      dias: unidade.dias.map((posicao) => contexto.doMes[posicao]),
      candidatos: unidade.candidatos.map((pessoa) => contexto.pessoas[pessoa]),
      pessoa: contexto.idDe(escala[unidade.dias[0]]),
      bloco: unidade.bloco >= 0,
    })),
  };
}

/**
 * O custo J = [Q, JF, JT] de uma escala do mês, com as unidades e as âncoras
 * que `agora` e `fixos` dão: a régua que sugerirEscala minimiza, contada do
 * zero. Compare em ordem: o menor Q vence; no empate, o menor JF; depois, o
 * menor JT.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Date} agora
 * @param {Record<string, string|null>} dias a escala do mês, dia -> id ou null
 * @param {Record<string, string|null>} [fixos]
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {[number, number, number]} inteiros
 * @throws {TypeError} se o mês não existe
 */
export function custoDaEscala(documento, mes, agora, dias, fixos = {}, escalas = []) {
  const contexto = contextoDoMes(documento, mes, escalas);
  const estrutura = estruturaDaSugestao(contexto, agora, fixos ?? {});
  return custo(contexto, estrutura, codigosDe(contexto, dias));
}
