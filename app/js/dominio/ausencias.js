/**
 * ausencias.js — férias e dias indisponíveis de uma pessoa: conferir, gravar,
 * cancelar e perguntar.
 *
 * O QUE É UMA AUSÊNCIA
 * --------------------
 * Um registro `{pessoa, inicio, fim, tipo, removida, t, por}` em
 * `documento.ausencias` (o formato está em escala.js). `inicio` e `fim` são
 * dias de plantão e entram os dois: de 10 a 12 são três dias. O dia D vai da
 * passagem de D até a de D + 1 (plantao.js), então "o fim já passou" quer
 * dizer que a passagem seguinte ao fim já aconteceu (diaEncerrado), e não que
 * o dia do calendário virou.
 *
 * TRÊS DECISÕES
 * -------------
 *   1. A ausência não muda a escala. Ela se soma a ela: a tela pergunta aqui
 *      quem está ausente num dia (ausentesNoDia) e quais dias da escala aceita
 *      caem numa ausência da própria pessoa (conflitosComAceita), e decide o
 *      que mostrar. Nada é passado para outra pessoa por conta disso.
 *   2. Duas pessoas ausentes nos mesmos dias geram aviso, não bloqueio:
 *      sobreposicoes só devolve quem se cruza, e quem chama avisa.
 *   3. Só a própria pessoa marca as suas, e sem aceite dos colegas. Nada aqui
 *      pergunta quem está gravando: a tela só oferece a ação no "eu" do
 *      aparelho.
 *
 * LÁPIDE
 * ------
 * Cancelar não apaga o registro: grava `removida: true`, para a mesclagem não
 * trazer a ausência de volta de uma cópia velha, como em pessoas. As
 * perguntas daqui não contam a removida.
 *
 * Domínio puro: o "agora" e o "hoje" chegam por parâmetro, e o carimbo chega
 * pronto (edicao.js, proximoCarimbo). Como em edicao.js, só o registro que
 * mudou é carimbado; um registro carimbado sem ter mudado venceria, na
 * mesclagem, a edição de verdade de outro aparelho.
 */
import { diasEntre, ehChave, somarDias } from './datas.js';
import { LIMITE_DA_AUSENCIA, TIPOS_DE_AUSENCIA, ajustesDe, nomeDe, pessoasAtivas } from './escala.js';
import { diaDePlantao, diaEncerrado } from './plantao.js';
import { diaCurto } from './textos.js';

/** Ordem de texto simples, igual em todo aparelho (localeCompare muda com o idioma). */
function comparar(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Por início e, no empate, por id: a ordem das listas de ausências. */
function porInicioEId(a, b) {
  return comparar(a.inicio, b.inicio) || comparar(a.id, b.id);
}

/**
 * O registro gravado sob um id, ou undefined. O id pode vir da barra de
 * endereço (#/ausencias/<id>), e "constructor" ou "__proto__" não podem achar
 * uma ausência que não foi gravada.
 */
function gravada(documento, id) {
  return Object.hasOwn(documento.ausencias, id) ? documento.ausencias[id] : undefined;
}

/** As ausências que não foram canceladas, já no formato das listas daqui. A ordem fica para quem chama. */
function vivas(documento) {
  return Object.entries(documento.ausencias)
    .filter(([, ausencia]) => !ausencia.removida)
    .map(([id, { pessoa, inicio, fim, tipo }]) => ({ id, pessoa, inicio, fim, tipo }));
}

/**
 * Confere os dados de uma ausência antes de gravar.
 *
 * O fim ainda não pode ter sido encerrado (diaEncerrado, com a hora da
 * passagem dos ajustes do documento); o início pode estar no passado, para
 * quem marca uma ausência que já começou. Cada campo recebe no máximo uma
 * frase, a primeira regra que ele quebra.
 * @param {object} documento
 * @param {{pessoa: string, inicio: string, fim: string, tipo: string}} dados
 * @param {Date} agora
 * @returns {Record<string, string>} campo -> o que fazer; vazio quando está tudo certo
 */
export function validarAusencia(documento, dados, agora) {
  const { horaPassagem } = ajustesDe(documento);
  const { pessoa, inicio, fim, tipo } = dados;
  const inicioValido = ehChave(inicio);
  const erros = {};

  if (!pessoasAtivas(documento).some((ativa) => ativa.id === pessoa)) {
    erros.pessoa = 'Essa pessoa não está no revezamento. Escolha outra.';
  }
  if (!inicioValido) erros.inicio = 'Escolha o início da ausência.';
  if (!ehChave(fim)) {
    erros.fim = 'Escolha o fim da ausência.';
  } else if (inicioValido && fim < inicio) {
    erros.fim = `O fim vem antes do início. Escolha um fim a partir de ${diaCurto(inicio)}.`;
  } else if (inicioValido && diasEntre(inicio, fim) + 1 > LIMITE_DA_AUSENCIA) {
    erros.fim = `Uma ausência vai até ${LIMITE_DA_AUSENCIA} dias. Para um período maior, marque duas ausências seguidas.`;
  } else if (diaEncerrado(fim, agora, horaPassagem)) {
    erros.fim = `O fim já passou. Escolha um fim a partir de ${diaCurto(diaDePlantao(agora, horaPassagem))}.`;
  }
  if (!TIPOS_DE_AUSENCIA.has(tipo)) erros.tipo = 'Escolha o tipo da ausência: Férias ou Indisponível.';
  return erros;
}

/**
 * Grava uma ausência (nova, ou a mesma com outros dados). Só a ausência
 * gravada é carimbada. Com o mesmo conteúdo do que já está gravado, e sem
 * lápide, devolve o próprio documento: nada mudou, nada é carimbado, e quem
 * chama pode comparar referências para saber se houve edição. Salvar sobre uma
 * ausência cancelada a traz de volta.
 *
 * Quem chama confere os dados antes, com validarAusencia: um registro fora do
 * formato é descartado pela normalização na próxima leitura.
 * @param {object} documento
 * @param {string} id
 * @param {{pessoa: string, inicio: string, fim: string, tipo: 'ferias'|'indisponivel'}} dados
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo, ou o recebido quando nada muda
 */
export function salvarAusencia(documento, id, { pessoa, inicio, fim, tipo }, carimbo) {
  const anterior = gravada(documento, id);
  const igual = anterior && !anterior.removida
    && anterior.pessoa === pessoa && anterior.inicio === inicio && anterior.fim === fim && anterior.tipo === tipo;
  if (igual) return documento;
  const registro = { pessoa, inicio, fim, tipo, removida: false, t: carimbo.t, por: carimbo.por };
  return { ...documento, ausencias: { ...documento.ausencias, [id]: registro } };
}

/**
 * Cancela uma ausência: grava a lápide (`removida: true`), com os mesmos
 * pessoa, início, fim e tipo, para a mesclagem não trazê-la de volta. Uma
 * ausência que não existe, ou que já está cancelada, devolve o próprio
 * documento, sem carimbar.
 * @param {object} documento
 * @param {string} id
 * @param {{t: number, por: string}} carimbo
 * @returns {object} documento novo, ou o recebido quando nada muda
 */
export function cancelarAusencia(documento, id, carimbo) {
  const anterior = gravada(documento, id);
  if (!anterior || anterior.removida) return documento;
  const lapide = {
    pessoa: anterior.pessoa, inicio: anterior.inicio, fim: anterior.fim, tipo: anterior.tipo,
    removida: true, t: carimbo.t, por: carimbo.por,
  };
  return { ...documento, ausencias: { ...documento.ausencias, [id]: lapide } };
}

/**
 * Quem está ausente num dia de plantão. Conta só a ausência que não foi
 * cancelada, de quem está no revezamento, e os dois extremos entram.
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @returns {Array<{id: string, pessoa: string, tipo: string}>} por pessoa e, no empate, por id
 */
export function ausentesNoDia(documento, dia) {
  const ativas = new Set(pessoasAtivas(documento).map((pessoa) => pessoa.id));
  return vivas(documento)
    .filter((ausencia) => ativas.has(ausencia.pessoa) && ausencia.inicio <= dia && dia <= ausencia.fim)
    .sort((a, b) => comparar(a.pessoa, b.pessoa) || comparar(a.id, b.id))
    .map(({ id, pessoa, tipo }) => ({ id, pessoa, tipo }));
}

/**
 * Quem está ausente em cada dia de um intervalo: a regra de ausentesNoDia
 * (só a ausência que não foi cancelada, de quem está no revezamento, com os
 * dois extremos dentro), de uma vez para muitos dias. A justiça da escala
 * (justica.js) pergunta isso para um ano inteiro, e perguntar dia a dia refaria
 * a lista de pessoas e a de ausências a cada dia. As duas pontas do intervalo
 * entram; um intervalo ao contrário dá o mapa vazio.
 * @param {object} documento
 * @param {string} inicio a chave do primeiro dia
 * @param {string} fim a chave do último dia
 * @returns {Map<string, Set<string>>} dia -> os ids de quem está ausente nele; o dia sem ausente não aparece
 */
export function ausentesEntre(documento, inicio, fim) {
  const ativas = new Set(pessoasAtivas(documento).map((pessoa) => pessoa.id));
  const porDia = new Map();
  for (const ausencia of vivas(documento)) {
    if (!ativas.has(ausencia.pessoa)) continue;
    const de = ausencia.inicio > inicio ? ausencia.inicio : inicio;
    const ate = ausencia.fim < fim ? ausencia.fim : fim;
    for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
      if (!porDia.has(dia)) porDia.set(dia, new Set());
      porDia.get(dia).add(ausencia.pessoa);
    }
  }
  return porDia;
}

/**
 * Diz se a pessoa está ausente no dia (ausentesNoDia, para uma pessoa só).
 * @param {object} documento
 * @param {string} pessoa
 * @param {string} dia a chave do dia
 * @returns {boolean}
 */
export function estaAusente(documento, pessoa, dia) {
  return ausentesNoDia(documento, dia).some((ausente) => ausente.pessoa === pessoa);
}

/**
 * A frase da tela que diz que a pessoa está ausente num dia, para recusar um
 * dia que ela receberia: "Bruno marcou férias em sáb, 5 de dez." Vale a regra
 * de estaAusente. Com duas ausências da pessoa no dia, conta a de menor id
 * (ausentesNoDia ordena por pessoa e id): a frase de um dia tem uma resposta só.
 *
 * Quando quem lê a frase é a própria pessoa (`quemLe`), ela fala com ela:
 * "Você marcou férias em sáb, 5 de dez." É o caso de quem age e está
 * ausente, e quem chama acrescenta o que fazer.
 * @param {object} documento
 * @param {string} pessoa
 * @param {string} dia a chave do dia
 * @param {string} [quemLe] o "eu" do aparelho, se a frase é para ele
 * @returns {string|null} null quando a pessoa não está ausente nesse dia
 */
export function motivoDaAusencia(documento, pessoa, dia, quemLe) {
  const ausente = ausentesNoDia(documento, dia).find((registro) => registro.pessoa === pessoa);
  if (!ausente) return null;
  const marcou = ausente.tipo === 'ferias' ? 'marcou férias' : 'marcou que está indisponível';
  return `${pessoa === quemLe ? 'Você' : nomeDe(documento, pessoa)} ${marcou} em ${diaCurto(dia)}.`;
}

/**
 * Os dias em que a pessoa está na escala aceita (`dias`), está ausente e o dia
 * ainda não acabou: os que a tela avisa que merecem uma troca. Um dia
 * encerrado não entra, porque já não há o que trocar.
 * @param {object} documento
 * @param {string} pessoa
 * @param {Date} agora
 * @returns {string[]} as chaves dos dias, em ordem
 */
export function conflitosComAceita(documento, pessoa, agora) {
  const { horaPassagem } = ajustesDe(documento);
  return Object.entries(documento.dias)
    .filter(([dia, registro]) => registro.p === pessoa
      && !diaEncerrado(dia, agora, horaPassagem)
      && estaAusente(documento, pessoa, dia))
    .map(([dia]) => dia)
    .sort();
}

/**
 * As ausências de outras pessoas que se cruzam com os dias de `dados`, para
 * avisar (não bloquear) quando duas pessoas se ausentam juntas. Os dois
 * extremos entram: quem termina no dia em que a outra começa se cruza com ela.
 * Não confere se `dados` é válido (validarAusencia). Quem saiu do revezamento
 * fica de fora, como em ausentesNoDia: a ausência dele não reduz a cobertura.
 * @param {object} documento
 * @param {{pessoa: string, inicio: string, fim: string}} dados
 * @param {string} [ignorarId] uma ausência a deixar de fora, a que está sendo editada
 * @returns {Array<{id: string, pessoa: string, inicio: string, fim: string, tipo: string}>} por início e, no empate, por id
 */
export function sobreposicoes(documento, dados, ignorarId) {
  const ativas = new Set(pessoasAtivas(documento).map((pessoa) => pessoa.id));
  return vivas(documento)
    .filter((ausencia) => ausencia.id !== ignorarId
      && ativas.has(ausencia.pessoa)
      && ausencia.pessoa !== dados.pessoa
      && ausencia.inicio <= dados.fim
      && dados.inicio <= ausencia.fim)
    .sort(porInicioEId);
}

/**
 * As ausências que não foram canceladas, de quem está no revezamento, para a
 * lista (a de quem saiu não interessa a ninguém e ninguém mais a cancelaria). `proximas` traz
 * as que ainda não terminaram (a que está em curso e a que termina hoje
 * entram), por início e, no empate, por id. `passadas` traz as que já
 * terminaram, da que terminou há menos tempo para a que terminou há mais:
 * por fim e, no empate, por início, os dois do mais recente para o mais antigo,
 * e por fim por id.
 * @param {object} documento
 * @param {string} hoje o dia de plantão de agora (plantao.diaDePlantao)
 * @returns {{proximas: object[], passadas: object[]}} cada ausência é {id, pessoa, inicio, fim, tipo}
 */
export function ausenciasEmOrdem(documento, hoje) {
  const ativas = new Set(pessoasAtivas(documento).map((pessoa) => pessoa.id));
  const todas = vivas(documento).filter((ausencia) => ativas.has(ausencia.pessoa));
  return {
    proximas: todas.filter((ausencia) => ausencia.fim >= hoje).sort(porInicioEId),
    passadas: todas
      .filter((ausencia) => ausencia.fim < hoje)
      .sort((a, b) => comparar(b.fim, a.fim) || comparar(b.inicio, a.inicio) || comparar(a.id, b.id)),
  };
}
