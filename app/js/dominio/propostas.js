/**
 * propostas.js — a escala nova de um mês, que só passa a valer quando todos
 * os envolvidos aceitam.
 *
 * O QUE É UMA PROPOSTA
 * --------------------
 * Um registro por mês em `documento.propostas` (o formato está em escala.js):
 * `dias` cobre o mês inteiro, `base` é a escala aceita do mês quando a versão
 * foi gravada, `autor` é quem gravou a última versão, e `estado` é pendente,
 * efetiva ou descartada. Enquanto ela espera, vale a escala aceita
 * (`documento.dias`): nada aqui grava em `dias`, fora efetivarPropostas.
 *
 * QUEM ACEITA, E ATÉ QUANDO O ACEITE VALE
 * ---------------------------------------
 * Precisa aceitar quem está no revezamento e tem algum dia no mês, na escala
 * aceita ou na proposta pendente (envolvidos). O aceite é um registro por
 * pessoa e mês (`aceites["AAAA-MM/<id>"]`) com os dias dela na versão que ela
 * aceitou, e vale enquanto os dias dela na proposta forem esses: editar a
 * proposta faz voltar a faltar só quem teve dia mudado. Nada é apagado: o
 * aceite velho continua gravado e só deixa de contar. Quem salva uma versão
 * conta como tendo aceitado.
 *
 * QUANDO A PROPOSTA VIRA A ESCALA
 * -------------------------------
 * Pronta é a proposta pendente, em dia (a base é a escala aceita de agora),
 * sem conflito (ninguém ausente nem fora do revezamento num dia não
 * encerrado) e sem ninguém faltando. efetivarPropostas grava só os dias não
 * encerrados que mudam e marca a proposta como efetiva; sem nada pronto,
 * devolve o mesmo documento, e efetivar duas vezes é efetivar uma. Os aceites
 * são registros separados: duas cópias com um aceite cada só ficam prontas
 * depois de mescladas, e por isso a efetivação roda depois da mesclagem.
 *
 * A BASE
 * ------
 * Uma troca aceita depois da proposta muda a escala aceita e a base deixa de
 * bater: a proposta fica desatualizada e não é efetivada, para não desfazer a
 * troca calada. Refazer (rebasearProposta) é a fusão de três vias: o dia
 * mudado só na escala leva a mudança, o mudado só na proposta fica, e o
 * mudado nas duas fica com a escala e entra nos choques. salvarProposta
 * aplica a mesma fusão ao dia que a gravação não mexeu (veja lá por quê).
 *
 * DIA ENCERRADO
 * -------------
 * Um dia cuja passagem seguinte já aconteceu (plantao.diaEncerrado) nunca
 * muda: salvar e refazer copiam o da escala aceita, efetivar não o grava, e
 * uma ausência nele não é conflito.
 *
 * O MÊS QUE VEM DE FORA
 * ---------------------
 * O mês chega da barra de endereço (#/proposta/AAAA-MM). Um mês que não
 * existe é recusado: as decisões (aceitar, descartar) devolvem o motivo
 * 'mes-invalido'; quem pergunta ou grava lança TypeError, porque a tela
 * confere o mês (datas.ehMes) antes de chegar aqui. Os mapas são lidos só por
 * chave própria (Object.hasOwn), para "constructor" não achar a função que
 * todo objeto herda.
 *
 * Domínio puro: o "agora" chega por parâmetro e o carimbo chega pronto
 * (edicao.js, proximoCarimbo). Como em toda edição, só o registro que muda é
 * carimbado, e quem não muda nada devolve o próprio documento.
 */
import { ausentesNoDia, estaAusente } from './ausencias.js';
import { diasDoMes, ehChave, ehMes } from './datas.js';
import { ajustesDe, ordemDoRodizio } from './escala.js';
import { mesmoConteudo } from './mesclagem.js';
import { pessoaPeloModelo } from './modelo.js';
import { diaEncerrado } from './plantao.js';
import { diaCurto } from './textos.js';

/** O valor de uma chave própria do mapa, ou undefined. */
function proprio(mapa, chave) {
  return Object.hasOwn(mapa, chave) ? mapa[chave] : undefined;
}

/** Diz se um valor é um objeto comum (não null, não lista). */
function ehObjeto(valor) {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** Diz se o valor é o id de uma pessoa do documento, no revezamento ou não. */
function pessoaConhecida(documento, valor) {
  return typeof valor === 'string' && Object.hasOwn(documento.pessoas, valor);
}

/** Lança TypeError se o mês não existe. */
function conferirMes(mes) {
  if (!ehMes(mes)) throw new TypeError(`Mês inválido: ${String(mes)}`);
}

/** A proposta gravada para o mês, ou undefined. */
function propostaDe(documento, mes) {
  return proprio(documento.propostas, mes);
}

/** A pessoa de um dia na escala aceita; dia sem registro é dia sem ninguém. */
function aceitaNoDia(documento, dia) {
  return proprio(documento.dias, dia)?.p ?? null;
}

/** A pessoa de um dia num mapa da proposta (`dias` ou `base`). */
function noMapa(mapa, dia) {
  return proprio(mapa, dia) ?? null;
}

/** A escala aceita do mês, dia a dia: o mapa que a base guarda. */
function escalaAceita(documento, mes) {
  return Object.fromEntries(diasDoMes(mes).map((dia) => [dia, aceitaNoDia(documento, dia)]));
}

/** Os dias de uma pessoa num mapa dia -> pessoa, em ordem: o que o aceite guarda. */
function diasDaPessoa(mapa, pessoa) {
  return Object.keys(mapa).filter((dia) => mapa[dia] === pessoa).sort();
}

/** A chave do aceite de uma pessoa num mês. */
function chaveDoAceite(mes, pessoa) {
  return `${mes}/${pessoa}`;
}

/** Diz se o aceite gravado da pessoa vale para a versão atual da proposta: os dias dela são os que ela aceitou. */
function aceitou(documento, mes, proposta, pessoa) {
  const aceite = proprio(documento.aceites, chaveDoAceite(mes, pessoa));
  return aceite !== undefined && mesmoConteudo(aceite.dias, diasDaPessoa(proposta.dias, pessoa));
}

/**
 * A fusão de três vias num dia. Se a escala aceita não mudou desde a base,
 * fica o da proposta (mudado ou não); se mudou, fica o da escala, tenha a
 * proposta mudado o dia ou não.
 */
function fundir(base, proposta, aceita) {
  return aceita === base ? proposta : aceita;
}

/**
 * Por que a pessoa não pode ficar com o dia: 'fora-do-revezamento' (não está
 * em `ordem`, os ids no revezamento), 'ausente' ou null, que é poder.
 * Ninguém (null) sempre pode.
 */
function impedimento(documento, ordem, dia, pessoa) {
  if (pessoa === null) return null;
  if (!ordem.includes(pessoa)) return 'fora-do-revezamento';
  return estaAusente(documento, pessoa, dia) ? 'ausente' : null;
}

/**
 * Quem fica com o dia no lugar de quem não pode. O dia de quem saiu do
 * revezamento fica sem ninguém, como o modelo faz com quem não está na ordem.
 * O de quem está ausente passa à próxima pessoa disponível da ordem, dando a
 * volta, e fica sem ninguém se todos estão ausentes.
 * @returns {{dia: string, de: string, para: string|null, motivo: string}|null} null quando a pessoa pode
 */
function substituicao(documento, ordem, dia, pessoa) {
  const motivo = impedimento(documento, ordem, dia, pessoa);
  if (motivo === null) return null;
  let para = null;
  if (motivo === 'ausente') {
    const posicao = ordem.indexOf(pessoa);
    for (let passo = 1; passo < ordem.length && para === null; passo += 1) {
      const outra = ordem[(posicao + passo) % ordem.length];
      if (!estaAusente(documento, outra, dia)) para = outra;
    }
  }
  return { dia, de: pessoa, para, motivo };
}

/** Os conflitos da proposta: os dias não encerrados com alguém que não pode ficar com eles, em ordem. */
function conflitosDe(documento, mes, proposta, agora) {
  const { horaPassagem } = ajustesDe(documento);
  const ordem = ordemDoRodizio(documento);
  const conflitos = [];
  for (const dia of diasDoMes(mes)) {
    if (diaEncerrado(dia, agora, horaPassagem)) continue;
    const pessoa = noMapa(proposta.dias, dia);
    const motivo = impedimento(documento, ordem, dia, pessoa);
    if (motivo !== null) conflitos.push({ dia, pessoa, motivo });
  }
  return conflitos;
}

/**
 * Quem precisa aceitar a proposta do mês: as pessoas no revezamento com algum
 * dia no mês, na escala aceita ou na proposta pendente. Uma proposta
 * descartada ou efetiva não envolve mais ninguém.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @returns {string[]} os ids, na ordem do rodízio
 * @throws {TypeError} se o mês não existe
 */
export function envolvidos(documento, mes) {
  conferirMes(mes);
  const proposta = propostaDe(documento, mes);
  const pendente = proposta?.estado === 'pendente' ? proposta : null;
  const comDia = new Set();
  for (const dia of diasDoMes(mes)) {
    comDia.add(aceitaNoDia(documento, dia));
    if (pendente) comDia.add(noMapa(pendente.dias, dia));
  }
  return ordemDoRodizio(documento).filter((pessoa) => comDia.has(pessoa));
}

/**
 * Grava uma versão da proposta do mês e o aceite do autor. A base passa a ser
 * a escala aceita do mês agora. Os dias encerrados vêm da escala aceita, seja
 * o que for que veio em `dias`.
 *
 * O DIA QUE A GRAVAÇÃO NÃO MEXEU
 * Um dia não encerrado em que `dias` traz o mesmo valor da versão gravada
 * passa pela fusão de três vias contra a base dela: se a escala aceita mudou
 * nesse dia desde então (uma troca aceita), fica o valor da escala. Sem isso,
 * editar um dia de uma proposta desatualizada partindo dos dias gravados nela
 * (ou só salvá-la de novo) daria à versão nova a base de agora com o valor de
 * antes da troca: a proposta deixaria de parecer desatualizada, e efetivar
 * desfaria a troca calada. Numa proposta em dia a fusão não muda nada.
 *
 * A exceção é a versão refeita, gravada como rebasearProposta a devolve: ela
 * já passou pela fusão, e um dia em que a substituição devolve o dia a quem a
 * proposta já tinha nele (o Bruno, ausente no dia que ganhou numa troca, cede
 * à Carla, que o tinha antes) pareceria não mexido e voltaria ao ausente.
 *
 * Com o mesmo conteúdo da versão pendente gravada (dias e base), a proposta
 * não é carimbada de novo e o autor dela continua o mesmo; só o aceite de
 * quem salva é gravado, se ainda não valia. Sem mudança nenhuma, devolve o
 * próprio documento.
 *
 * Os dias vêm de propostaDoModelo, de rebasearProposta ou da versão gravada
 * com um dia mudado.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Record<string, string|null>} dias cada dia do mês, e só eles: id de uma pessoa do documento, ou null
 * @param {string} autor quem salva: uma pessoa do documento
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo, ou o recebido quando nada muda
 * @throws {TypeError} se o mês não existe, se `dias` não cobre o mês, ou se uma pessoa (ou o autor) não é do documento
 */
export function salvarProposta(documento, mes, dias, autor, agora, carimbo) {
  conferirMes(mes);
  if (!pessoaConhecida(documento, autor)) throw new TypeError(`Autor desconhecido: ${String(autor)}`);
  const doMes = diasDoMes(mes);
  if (!ehObjeto(dias) || Object.keys(dias).length !== doMes.length || !doMes.every((dia) => Object.hasOwn(dias, dia))) {
    throw new TypeError(`A proposta precisa de todos os dias de ${mes}, e só deles.`);
  }

  const { horaPassagem } = ajustesDe(documento);
  const aceita = escalaAceita(documento, mes);
  const anterior = propostaDe(documento, mes);
  const refeita = rebasearProposta(documento, mes, agora);
  const ehRefeita = refeita !== null && mesmoConteudo(refeita.dias, dias);
  const proposto = {};
  for (const dia of doMes) {
    const pessoa = dias[dia];
    if (diaEncerrado(dia, agora, horaPassagem)) {
      proposto[dia] = aceita[dia];
    } else if (anterior && !ehRefeita && pessoa === noMapa(anterior.dias, dia)) {
      proposto[dia] = fundir(noMapa(anterior.base, dia), pessoa, aceita[dia]);
    } else if (pessoa === null || pessoaConhecida(documento, pessoa)) {
      proposto[dia] = pessoa;
    } else {
      throw new TypeError(`Pessoa desconhecida em ${dia}: ${String(pessoa)}`);
    }
  }

  const mesmaVersao = anterior?.estado === 'pendente'
    && mesmoConteudo(anterior.dias, proposto) && mesmoConteudo(anterior.base, aceita);
  const chave = chaveDoAceite(mes, autor);
  const diasDoAutor = diasDaPessoa(proposto, autor);
  const aceiteAnterior = proprio(documento.aceites, chave);
  const mesmoAceite = aceiteAnterior !== undefined && mesmoConteudo(aceiteAnterior.dias, diasDoAutor);
  if (mesmaVersao && mesmoAceite) return documento;

  const { t, por } = carimbo;
  return {
    ...documento,
    propostas: mesmaVersao
      ? documento.propostas
      : { ...documento.propostas, [mes]: { autor, dias: proposto, base: aceita, estado: 'pendente', t, por } },
    aceites: mesmoAceite ? documento.aceites : { ...documento.aceites, [chave]: { dias: diasDoAutor, t, por } },
  };
}

/**
 * Grava o aceite de uma pessoa à proposta pendente do mês, com os dias dela
 * nessa versão. Só a pessoa aceita por si: quem chama passa o "eu" do
 * aparelho. Quem já aceitou esta versão não é carimbado de novo.
 *
 * `agora` não entra na conta, porque o aceite vale pelos dias e não pela
 * hora; está na assinatura para ela ser a das outras decisões.
 *
 * Motivos (com o documento recebido, sem mudança): 'mes-invalido';
 * 'sem-proposta'; 'efetiva' ou 'descartada', o estado da proposta que não está
 * pendente; 'nao-envolvida', para quem não está no revezamento ou não tem dia
 * no mês em nenhuma das versões.
 * @param {object} documento
 * @param {string} mes "AAAA-MM", da barra de endereço
 * @param {string} pessoa
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}} motivo null quando o aceite vale
 */
export function aceitarProposta(documento, mes, pessoa, agora, carimbo) {
  if (!ehMes(mes)) return { documento, motivo: 'mes-invalido' };
  const proposta = propostaDe(documento, mes);
  if (!proposta) return { documento, motivo: 'sem-proposta' };
  if (proposta.estado !== 'pendente') return { documento, motivo: proposta.estado };
  if (!envolvidos(documento, mes).includes(pessoa)) return { documento, motivo: 'nao-envolvida' };
  if (aceitou(documento, mes, proposta, pessoa)) return { documento, motivo: null };
  const aceite = { dias: diasDaPessoa(proposta.dias, pessoa), t: carimbo.t, por: carimbo.por };
  return { documento: { ...documento, aceites: { ...documento.aceites, [chaveDoAceite(mes, pessoa)]: aceite } }, motivo: null };
}

/**
 * Descarta a proposta pendente do mês. Ela fica gravada como descartada (a
 * lápide), com os mesmos dias, base e autor, para a mesclagem não trazê-la de
 * volta de uma cópia velha.
 *
 * Motivos (com o documento recebido, sem mudança): 'mes-invalido';
 * 'sem-proposta'; 'efetiva' ou 'descartada', o estado da proposta que não está
 * pendente (a efetiva já virou escala: não há o que descartar).
 * @param {object} documento
 * @param {string} mes "AAAA-MM", da barra de endereço
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function descartarProposta(documento, mes, carimbo) {
  if (!ehMes(mes)) return { documento, motivo: 'mes-invalido' };
  const proposta = propostaDe(documento, mes);
  if (!proposta) return { documento, motivo: 'sem-proposta' };
  if (proposta.estado !== 'pendente') return { documento, motivo: proposta.estado };
  const descartada = { ...proposta, estado: 'descartada', t: carimbo.t, por: carimbo.por };
  return { documento: { ...documento, propostas: { ...documento.propostas, [mes]: descartada } }, motivo: null };
}

/**
 * Em que pé está a proposta do mês. Só a pendente espera alguma coisa: sem
 * proposta (estado null), efetiva ou descartada, as listas vêm vazias e as
 * perguntas, falsas.
 *   - desatualizada: a base difere da escala aceita do mês agora (alguém
 *     mudou a escala depois da proposta);
 *   - conflitos: os dias não encerrados com alguém ausente ou fora do
 *     revezamento, em ordem de dia;
 *   - aceitaram e faltam: os envolvidos, na ordem do rodízio, separados por
 *     terem ou não um aceite que vale para esta versão;
 *   - pronta: nenhuma das três coisas acima impede a efetivação.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Date} agora
 * @returns {{estado: string|null, desatualizada: boolean, conflitos: Array<{dia: string, pessoa: string, motivo: string}>,
 *   aceitaram: string[], faltam: string[], pronta: boolean}}
 * @throws {TypeError} se o mês não existe
 */
export function situacaoDaProposta(documento, mes, agora) {
  conferirMes(mes);
  const proposta = propostaDe(documento, mes);
  if (proposta?.estado !== 'pendente') {
    return { estado: proposta?.estado ?? null, desatualizada: false, conflitos: [], aceitaram: [], faltam: [], pronta: false };
  }
  const desatualizada = !mesmoConteudo(proposta.base, escalaAceita(documento, mes));
  const conflitos = conflitosDe(documento, mes, proposta, agora);
  const aceitaram = [];
  const faltam = [];
  for (const pessoa of envolvidos(documento, mes)) (aceitou(documento, mes, proposta, pessoa) ? aceitaram : faltam).push(pessoa);
  const pronta = !desatualizada && conflitos.length === 0 && faltam.length === 0;
  return { estado: 'pendente', desatualizada, conflitos, aceitaram, faltam, pronta };
}

/**
 * Efetiva toda proposta pronta (situacaoDaProposta): grava na escala aceita
 * os dias não encerrados em que a proposta difere dela, e marca a proposta
 * como efetiva. Proposta e dias levam o mesmo carimbo; o resto não é tocado.
 * Cada mês é tratado por si. Sem proposta pronta, devolve o próprio
 * documento: quem chama pode comparar referências, e efetivar duas vezes é
 * efetivar uma.
 * @param {object} documento
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo, ou o recebido quando nada muda
 */
export function efetivarPropostas(documento, agora, carimbo) {
  const { horaPassagem } = ajustesDe(documento);
  const { t, por } = carimbo;
  let dias = null;
  let propostas = null;
  for (const mes of Object.keys(documento.propostas).filter(ehMes).sort()) {
    if (!situacaoDaProposta(documento, mes, agora).pronta) continue;
    const proposta = documento.propostas[mes];
    for (const dia of diasDoMes(mes)) {
      const pessoa = noMapa(proposta.dias, dia);
      if (diaEncerrado(dia, agora, horaPassagem) || pessoa === aceitaNoDia(documento, dia)) continue;
      dias ??= { ...documento.dias };
      dias[dia] = { p: pessoa, t, por };
    }
    propostas ??= { ...documento.propostas };
    propostas[mes] = { ...proposta, estado: 'efetiva', t, por };
  }
  if (propostas === null) return documento;
  return { ...documento, dias: dias ?? documento.dias, propostas };
}

/**
 * Refaz a proposta pendente do mês contra a escala aceita de agora, para
 * quem vai salvá-la de novo (salvarProposta). Em cada dia não encerrado:
 *   - a fusão de três vias: o dia mudado só na escala leva a mudança, o
 *     mudado só na proposta fica, e o mudado nas duas, para pessoas
 *     diferentes, fica com a escala e entra em `choques`;
 *   - depois, quem não pode ficar com o dia sai: o dia de quem saiu do
 *     revezamento fica sem ninguém, e o de quem está ausente passa à próxima
 *     pessoa disponível da ordem (`substituicoes`).
 * Os dias encerrados vêm da escala aceita, sem choque nem substituição.
 * Numa proposta em dia e sem conflito, devolve os dias dela.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Date} agora
 * @returns {{dias: Record<string, string|null>, choques: Array<{dia: string, proposta: string|null, escala: string|null}>,
 *   substituicoes: Array<{dia: string, de: string, para: string|null, motivo: string}>}|null}
 *   null quando o mês não tem proposta pendente
 * @throws {TypeError} se o mês não existe
 */
export function rebasearProposta(documento, mes, agora) {
  conferirMes(mes);
  const proposta = propostaDe(documento, mes);
  if (proposta?.estado !== 'pendente') return null;
  const { horaPassagem } = ajustesDe(documento);
  const ordem = ordemDoRodizio(documento);
  const dias = {};
  const choques = [];
  const substituicoes = [];
  for (const dia of diasDoMes(mes)) {
    const aceita = aceitaNoDia(documento, dia);
    if (diaEncerrado(dia, agora, horaPassagem)) {
      dias[dia] = aceita;
      continue;
    }
    const [base, proposto] = [noMapa(proposta.base, dia), noMapa(proposta.dias, dia)];
    if (aceita !== base && proposto !== base && proposto !== aceita) choques.push({ dia, proposta: proposto, escala: aceita });
    const fundido = fundir(base, proposto, aceita);
    const troca = substituicao(documento, ordem, dia, fundido);
    if (troca) substituicoes.push(troca);
    dias[dia] = troca ? troca.para : fundido;
  }
  return { dias, choques, substituicoes };
}

/**
 * Por que a pessoa não pode ficar com o dia na proposta, numa frase para a
 * tela mostrar junto da opção desabilitada; null quando pode. Ninguém (null)
 * sempre pode. O dia encerrado é conferido pela tela, que nem o oferece.
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @param {string|null} pessoa
 * @returns {string|null}
 * @throws {TypeError} se o dia não existe
 */
export function validarDiaDaProposta(documento, dia, pessoa) {
  if (!ehChave(dia)) throw new TypeError(`Dia inválido: ${String(dia)}`);
  const motivo = impedimento(documento, ordemDoRodizio(documento), dia, pessoa);
  if (motivo === null) return null;
  const nome = (pessoaConhecida(documento, pessoa) && documento.pessoas[pessoa].nome) || 'Essa pessoa';
  if (motivo === 'fora-do-revezamento') return `${nome} não está no revezamento.`;
  const { tipo } = ausentesNoDia(documento, dia).find((ausente) => ausente.pessoa === pessoa);
  return `${nome} está ${tipo === 'ferias' ? 'de férias' : 'indisponível'} em ${diaCurto(dia)}.`;
}

/**
 * A âncora que a proposta do mês usa para girar o modelo. Com a semana e a
 * repetição iguais às do modelo gravado, a dele: janeiro continua o rodízio
 * de dezembro, em vez de recomeçar a cada mês. Com qualquer uma das duas
 * mudada, ou sem modelo gravado, o dia 1 do mês: a semana dele usa o modelo
 * como está. Quem grava o modelo junto com a proposta (edicao.salvarModelo)
 * grava esta âncora, e o mês seguinte continua dela.
 * @param {object} documento
 * @param {{semana: Array<string|null>, girar: boolean}} modelo o modelo como está na tela
 * @param {string} mes "AAAA-MM"
 * @returns {string} a chave do dia
 * @throws {TypeError} se o mês não existe
 */
export function ancoraDoModelo(documento, { semana, girar }, mes) {
  conferirMes(mes);
  const gravado = documento.modelo;
  const mesmo = ehObjeto(gravado) && gravado.girar === girar && gravado.semana.length === semana.length
    && gravado.semana.every((id, indice) => id === (semana[indice] ?? null));
  return mesmo ? gravado.ancora : `${mes}-01`;
}

/**
 * A proposta do mês feita pelo modelo de semana, com a âncora de
 * ancoraDoModelo (a `ancora` de `modelo`, se vier, não conta). Quem está
 * ausente num dia cede o dia à próxima pessoa disponível da ordem; com todos
 * ausentes, o dia fica sem ninguém. `substituicoes` lista esses dias, para a
 * prévia mostrar.
 *
 * Cobre o mês inteiro, sem olhar o relógio: o dia encerrado sai daqui como o
 * modelo manda, e salvarProposta põe no lugar o da escala aceita.
 * @param {object} documento
 * @param {{semana: Array<string|null>, girar: boolean}} modelo
 * @param {string[]} ordem os ids das pessoas ativas, na ordem do rodízio
 * @param {string} mes "AAAA-MM"
 * @param {0|1} [primeiroDia] o dos ajustes do documento, se não vier
 * @returns {{dias: Record<string, string|null>, substituicoes: Array<{dia: string, de: string, para: string|null, motivo: string}>}}
 * @throws {TypeError} se o mês não existe
 */
export function propostaDoModelo(documento, modelo, ordem, mes, primeiroDia = ajustesDe(documento).primeiroDia) {
  conferirMes(mes);
  const comAncora = { semana: modelo.semana, girar: modelo.girar, ancora: ancoraDoModelo(documento, modelo, mes) };
  const dias = {};
  const substituicoes = [];
  for (const dia of diasDoMes(mes)) {
    const pessoa = pessoaPeloModelo(comAncora, ordem, dia, primeiroDia);
    const troca = substituicao(documento, ordem, dia, pessoa);
    if (troca) substituicoes.push(troca);
    dias[dia] = troca ? troca.para : pessoa;
  }
  return { dias, substituicoes };
}
