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
 * EDITAR UM DIA E SUBSTITUIR O MÊS
 * --------------------------------
 * A proposta muda de dois jeitos, e a tela escolhe pelo que a pessoa fez:
 *   - editarDiaDaProposta muda UM dia sobre a versão pendente gravada no
 *     documento que recebe, que é sempre a mais nova (um toque num dia), e
 *     recusa a proposta desatualizada, que precisa ser refeita antes;
 *   - salvarProposta substitui o mês inteiro, de propósito: o Propor do
 *     construtor (o rascunho, dominio/rascunho.js) e o Refazer
 *     (rebasearProposta). Quem substitui o mês assume o mês inteiro: os dias
 *     são gravados como vêm, sem olhar a versão anterior.
 * São dois porque a tela que manda o mês inteiro para mudar um dia pode estar
 * velha (aberta antes da sincronia, o toque duplo, outro aparelho), e o mês
 * velho gravado com a base de agora desfaria, calado, uma troca aceita depois.
 * Editar não leva o resto do mês da tela; o Refazer calcula o mês no
 * documento que vai gravar. O Propor grava o rascunho, montado antes, depois
 * de conferir nesse documento só quem não pode mais ficar com um dia
 * (rascunho.conferirRascunho: a ausência e a saída do revezamento).
 *
 * QUEM ACEITA, E ATÉ QUANDO O ACEITE VALE
 * ---------------------------------------
 * Precisa aceitar quem está no revezamento e tem algum dia no mês, na escala
 * aceita ou na proposta pendente (envolvidos). O aceite é um registro por
 * pessoa e mês (`aceites["AAAA-MM/<id>"]`) com os dias dela na versão que ela
 * aceitou, e vale enquanto as duas coisas valem:
 *   - os dias dela na proposta são esses: editar a proposta faz voltar a
 *     faltar só quem teve dia mudado;
 *   - nenhum dia dela mudou na escala aceita depois do aceite: um dia do mês
 *     que é dela na escala aceita, ou que está nos dias que ela aceitou, não
 *     tem carimbo maior que o do aceite. Sem isso, o aceite dado antes de uma
 *     troca voltaria a valer para a versão que a desfaz (o mês substituído
 *     com os dias de antes), e a troca seria desfeita sem quem trocou ver.
 * Nada é apagado: o aceite velho continua gravado e só deixa de contar. Quem
 * salva ou edita uma versão conta como tendo aceitado, se os dias que passam
 * a ser dele passam na conferência das outras equipes (motivoDoAceite, a
 * mesma do aceite explícito). Quem aceita pode
 * mandar os dias que a tela mostrou (`diasVistos`): se a proposta mudou desde
 * então, nada é gravado.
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
 * bater: a proposta fica desatualizada, não é efetivada, para não desfazer a
 * troca calada, e não se edita. Refazer (rebasearProposta) é a fusão de três
 * vias: o dia mudado só na escala leva a mudança, o mudado só na proposta
 * fica, e o mudado nas duas fica com a escala e entra nos choques; o dia que
 * a saída do revezamento esvaziou na escala conta como não mudado. Depois da
 * fusão, o dia de quem não pode ficar com ele (ausente, ou fora do
 * revezamento) vai para a sugestão justa (justica.js, sugerirEscala), com os
 * outros dias fixos: ele fica com quem está mais atrás no saldo, e não com a
 * próxima da ordem. O Refazer da tela é rebasearProposta e salvarProposta com
 * a saída, no mesmo documento: o gravado é o que a tela mostrou.
 *
 * DIA ENCERRADO
 * -------------
 * Um dia cuja passagem seguinte já aconteceu (plantao.diaEncerrado) nunca
 * muda: salvar e refazer copiam o da escala aceita, editar o recusa, efetivar
 * não o grava, e uma ausência nele não é conflito.
 *
 * O MÊS QUE VEM DE FORA
 * ---------------------
 * O mês chega da barra de endereço (#/proposta/AAAA-MM). Um mês que não
 * existe é recusado: aceitar e descartar devolvem o motivo 'mes-invalido', e
 * editar, a frase da tela (as recusas dela são frases, como as de
 * pedidos.js); quem pergunta ou grava o mês inteiro lança TypeError, porque a
 * tela confere o mês (datas.ehMes) antes de chegar aqui. Os mapas são lidos
 * só por chave própria (Object.hasOwn), para "constructor" não achar a função
 * que todo objeto herda.
 *
 * Domínio puro: o "agora" chega por parâmetro e o carimbo chega pronto
 * (edicao.js, proximoCarimbo). Como em toda edição, só o registro que muda é
 * carimbado, e quem não muda nada devolve o próprio documento.
 */
import { ausentesNoDia, estaAusente } from './ausencias.js';
import { diasDoMes, ehChave, ehMes } from './datas.js';
import { ajustesDe, listaDeDias, ordemDoRodizio } from './escala.js';
import { sugerirEscala } from './justica.js';
import { mesmoConteudo } from './mesclagem.js';
import { diaEncerrado } from './plantao.js';
import { diaCurto, maiuscula, tituloDoMes } from './textos.js';
import { motivoDeFora, ocupacaoDeFora } from './vinculos.js';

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

/**
 * Diz se o aceite gravado da pessoa vale para uma versão da proposta (os dias
 * de `proposta.dias`). Vale com os dias que ela aceitou iguais aos dela nessa
 * versão, e sem nenhum dia dela mudado na escala aceita depois do aceite: um
 * dia do mês que é dela agora, ou que está nos dias que ela aceitou, com
 * carimbo maior ou igual ao do aceite (uma troca, um dia passado, uma
 * efetivação). O empate só acontece entre aparelhos, e aí não dá para saber
 * se o aceite viu a mudança: vale a escolha que só pede mais aceites.
 *
 * O carimbo é o relógio lógico: quem grava um aceite ou um dia tem de usar um
 * carimbo de edicao.proximoCarimbo sobre o documento (estado.carimboPara).
 * Assim, quem aceita depois de ver a mudança carimba acima dela, e o aceite
 * dele vale. Com um carimbo menor, o aceite gravado não valeria.
 */
function aceitou(documento, mes, proposta, pessoa) {
  const aceite = proprio(documento.aceites, chaveDoAceite(mes, pessoa));
  if (aceite === undefined || !mesmoConteudo(aceite.dias, diasDaPessoa(proposta.dias, pessoa))) return false;
  const aceitos = new Set(aceite.dias);
  return !diasDoMes(mes).some((dia) => {
    const registro = proprio(documento.dias, dia);
    return registro !== undefined && registro.t >= aceite.t && (registro.p === pessoa || aceitos.has(dia));
  });
}

/**
 * Grava a versão `dias` da proposta do mês (null: a versão gravada fica) e o
 * aceite do autor a ela, se o dele ainda não vale e se `aceitar` (veja
 * motivoDoAceite). Só o que muda é carimbado: sem nada a gravar, devolve o
 * próprio documento.
 */
function gravarVersao(documento, mes, dias, base, autor, carimbo, aceitar = true) {
  const { t, por } = carimbo;
  const propostas = dias === null
    ? documento.propostas
    : { ...documento.propostas, [mes]: { autor, dias, base, estado: 'pendente', t, por } };
  const versao = propostas[mes];
  const aceites = !aceitar || aceitou(documento, mes, versao, autor)
    ? documento.aceites
    : { ...documento.aceites, [chaveDoAceite(mes, autor)]: { dias: diasDaPessoa(versao.dias, autor), t, por } };
  if (propostas === documento.propostas && aceites === documento.aceites) return documento;
  return { ...documento, propostas, aceites };
}

/**
 * Por que o aceite de `pessoa` à versão `dias` do mês não vale, olhando as
 * outras equipes dela (vinculos.js): os dias dela na versão que a efetivação
 * gravaria (os não encerrados que ainda não são dela na escala aceita) e que
 * cruzam com o plantão dela lá, ou estão numa equipe que o aparelho não lê.
 * null quando vale. É a mesma conferência no aceite explícito
 * (aceitarProposta) e no aceite de quem grava ou edita a proposta
 * (salvarProposta, editarDiaDaProposta): sem ela neste, quem refaz ou edita a
 * proposta aceitaria, sem a conferência, o dia que outra pessoa lhe deu, e a
 * efetivação o gravaria.
 */
function motivoDoAceite(documento, pessoa, dias, agora, escalas) {
  const { horaPassagem } = ajustesDe(documento);
  const muda = Object.fromEntries(diasDaPessoa(dias, pessoa)
    .filter((dia) => !diaEncerrado(dia, agora, horaPassagem) && aceitaNoDia(documento, dia) !== pessoa)
    .map((dia) => [dia, pessoa]));
  return motivoDeFora(documento, muda, escalas, pessoa);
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
 * Substitui o mês inteiro da proposta por `dias` e grava o aceite do autor: é
 * o que o Propor do construtor (o rascunho) e o Refazer (rebasearProposta)
 * gravam.
 * Quem substitui o mês assume o mês inteiro: os dias são gravados como vêm,
 * sem olhar a versão anterior (pendente, descartada ou efetiva), e cada
 * envolvido aceita de novo o que mudou para ele (veja "até quando o aceite
 * vale", no começo do arquivo). Os dias encerrados vêm da escala aceita, seja
 * o que for que veio em `dias`, e a base passa a ser a escala aceita do mês
 * agora.
 *
 * Os dias têm de ser calculados no documento que vai ser gravado, na mesma
 * transformação: um mês calculado num documento mais velho leva a escala de
 * antes de uma troca, e a base de agora a esconderia. Para mudar um dia, a
 * tela usa editarDiaDaProposta, e não o mês que ela mostra.
 *
 * Com o mesmo conteúdo da versão pendente e em dia (dias e base), a proposta
 * não é carimbada de novo e o autor dela continua o mesmo; só o aceite de
 * quem salva é gravado, se o dele ainda não vale. Sem mudança nenhuma (o
 * toque duplo), devolve o próprio documento.
 *
 * O aceite de quem salva só é gravado se os dias que passam a ser dele passam
 * na conferência das outras equipes (motivoDoAceite, com `escalas`); senão a
 * proposta é gravada assim mesmo, e ele fica entre os que faltam aceitar: o
 * aceite explícito dele diz o motivo.
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Record<string, string|null>} dias cada dia do mês, e só eles: id de uma pessoa do documento, ou null
 * @param {string} autor quem salva: uma pessoa do documento
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {object} documento novo, ou o recebido quando nada muda
 * @throws {TypeError} se o mês não existe, se `dias` não cobre o mês, ou se uma pessoa (ou o autor) não é do documento
 */
export function salvarProposta(documento, mes, dias, autor, agora, carimbo, escalas = []) {
  conferirMes(mes);
  if (!pessoaConhecida(documento, autor)) throw new TypeError(`Autor desconhecido: ${String(autor)}`);
  const doMes = diasDoMes(mes);
  if (!ehObjeto(dias) || Object.keys(dias).length !== doMes.length || !doMes.every((dia) => Object.hasOwn(dias, dia))) {
    throw new TypeError(`A proposta precisa de todos os dias de ${mes}, e só deles.`);
  }

  const { horaPassagem } = ajustesDe(documento);
  const aceita = escalaAceita(documento, mes);
  const proposto = {};
  for (const dia of doMes) {
    const pessoa = dias[dia];
    if (diaEncerrado(dia, agora, horaPassagem)) proposto[dia] = aceita[dia];
    else if (pessoa === null || pessoaConhecida(documento, pessoa)) proposto[dia] = pessoa;
    else throw new TypeError(`Pessoa desconhecida em ${dia}: ${String(pessoa)}`);
  }

  const anterior = propostaDe(documento, mes);
  const mesmaVersao = anterior?.estado === 'pendente'
    && mesmoConteudo(anterior.dias, proposto) && mesmoConteudo(anterior.base, aceita);
  const aceitar = motivoDoAceite(documento, autor, proposto, agora, escalas) === null;
  return gravarVersao(documento, mes, mesmaVersao ? null : proposto, aceita, autor, carimbo, aceitar);
}

/**
 * Edita um dia da proposta pendente: põe `pessoa` (ou ninguém, null) em `dia`
 * sobre a versão gravada no documento recebido, que é a mais nova, e grava o
 * autor, o carimbo e o aceite do autor. Só esse dia muda; o resto do mês não
 * vem da tela. O aceite dos outros cai sozinho, porque é por dias: só quem
 * teve o dia mudado volta a faltar. Com o valor que o dia já tem, devolve o
 * próprio documento.
 *
 * A proposta desatualizada (a base difere da escala aceita de agora) não se
 * edita: a versão editada levaria a base de agora com os dias de antes da
 * mudança da escala, pareceria em dia, e efetivar desfaria a troca. A tela
 * refaz a proposta antes (rebasearProposta e salvarProposta).
 *
 * As recusas são frases da tela, como as de pedidos.js, com o documento
 * recebido: mês que não existe; dia que não existe ou de outro mês; autor que
 * não é do documento; mês sem proposta pendente; proposta desatualizada; dia
 * encerrado; pessoa ausente ou fora do revezamento (validarDiaDaProposta),
 * com o que fazer no fim: "Escolha outra pessoa para este dia." Quem edita
 * pondo a si mesmo num dia em que está ausente lê a frase na 2ª pessoa, com o
 * outro conserto que só ele tem: "Você está de férias em seg, 11 de jan.
 * Cancele a ausência ou escolha outra pessoa para este dia."
 * @param {object} documento
 * @param {string} mes "AAAA-MM", da barra de endereço
 * @param {string} dia a chave do dia
 * @param {string|null} pessoa quem fica com o dia, ou null para ninguém
 * @param {string} autor quem edita: o "eu" do aparelho
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 *   (vinculos.js): quem está de plantão lá num horário que cruza o dia não fica com ele
 * @returns {{documento: object, motivo: string|null}} motivo null quando a edição vale (gravada, ou sem nada a mudar)
 */
export function editarDiaDaProposta(documento, mes, dia, pessoa, autor, agora, carimbo, escalas = []) {
  const recusa = (motivo) => ({ documento, motivo });
  if (!ehMes(mes)) return recusa('Escolha um mês do calendário.');
  const [ano, numero] = mes.split('-').map(Number);
  const titulo = tituloDoMes(ano, numero);
  const doMes = titulo.toLocaleLowerCase('pt-BR');
  if (!ehChave(dia) || !dia.startsWith(`${mes}-`)) return recusa(`Escolha um dia de ${doMes}.`);
  if (!pessoaConhecida(documento, autor)) return recusa('Escolha quem usa este aparelho.');
  const proposta = propostaDe(documento, mes);
  if (proposta?.estado !== 'pendente') return recusa(`${titulo} não tem proposta esperando aceite.`);
  const aceita = escalaAceita(documento, mes);
  if (!mesmoConteudo(proposta.base, aceita)) {
    return recusa(`A escala de ${doMes} mudou depois desta proposta. Refaça a proposta antes de editar.`);
  }
  if (diaEncerrado(dia, agora, ajustesDe(documento).horaPassagem)) return recusa(`${maiuscula(diaCurto(dia))} já passou.`);
  const impedido = validarDiaDaProposta(documento, dia, pessoa, autor, escalas);
  if (impedido) {
    const proprioAusente = pessoa === autor && estaAusente(documento, pessoa, dia);
    return recusa(`${impedido} ${proprioAusente ? 'Cancele a ausência ou escolha' : 'Escolha'} outra pessoa para este dia.`);
  }
  if (noMapa(proposta.dias, dia) === pessoa) return { documento, motivo: null };
  // O aceite de quem edita cobre todos os dias dele na versão nova: só vale se eles passam na conferência de fora.
  const nova = { ...proposta.dias, [dia]: pessoa };
  const aceitar = motivoDoAceite(documento, autor, nova, agora, escalas) === null;
  return { documento: gravarVersao(documento, mes, nova, aceita, autor, carimbo, aceitar), motivo: null };
}

/**
 * Grava o aceite de uma pessoa à proposta pendente do mês, com os dias dela
 * nessa versão. Só a pessoa aceita por si: quem chama passa o "eu" do
 * aparelho. Quem já aceitou esta versão (e o aceite ainda vale) não é
 * carimbado de novo.
 *
 * A versão no documento que chega pode ser mais nova que a que a tela mostrou
 * (outra versão chegou por sincronia antes do toque). Com `diasVistos`, os
 * dias da pessoa que a tela mostrou, o aceite só é gravado se forem os dela na
 * versão atual, em qualquer ordem; senão o motivo é 'mudou', e a tela diz "A
 * proposta mudou desde que você abriu. Confira os seus dias de novo." Só a
 * falta do argumento (undefined) dispensa a conferência: uma lista que não é
 * de dias não confere com nada.
 *
 * `agora` só entra na conferência das outras equipes (vinculos.js): o aceite
 * recusa, com a frase da tela, o dia que a efetivação gravaria para a pessoa
 * (os dela, não encerrados, que ainda não são dela na escala aceita) e que
 * cruza com o plantão dela em outra equipe, ou numa equipe que o aparelho não
 * lê. O dia que já é dela na escala aceita não é conferido: a efetivação não o
 * grava, e o conflito antigo aparece na faixa (conflitosEntreEquipes).
 *
 * Motivos (com o documento recebido, sem mudança): 'mes-invalido';
 * 'sem-proposta'; 'efetiva' ou 'descartada', o estado da proposta que não está
 * pendente; 'nao-envolvida', para quem não está no revezamento ou não tem dia
 * no mês em nenhuma das versões; 'mudou', para os dias vistos que não são os
 * da versão atual.
 * @param {object} documento
 * @param {string} mes "AAAA-MM", da barra de endereço
 * @param {string} pessoa
 * @param {Date} agora
 * @param {{t: number, por: string}} carimbo
 * @param {string[]} [diasVistos] os dias da pessoa que a tela mostrou
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {{documento: object, motivo: string|null}} motivo null quando o aceite vale
 */
export function aceitarProposta(documento, mes, pessoa, agora, carimbo, diasVistos, escalas = []) {
  if (!ehMes(mes)) return { documento, motivo: 'mes-invalido' };
  const proposta = propostaDe(documento, mes);
  if (!proposta) return { documento, motivo: 'sem-proposta' };
  if (proposta.estado !== 'pendente') return { documento, motivo: proposta.estado };
  if (!envolvidos(documento, mes).includes(pessoa)) return { documento, motivo: 'nao-envolvida' };
  const seus = diasDaPessoa(proposta.dias, pessoa);
  if (diasVistos !== undefined && !mesmoConteudo(listaDeDias(diasVistos), seus)) return { documento, motivo: 'mudou' };
  if (aceitou(documento, mes, proposta, pessoa)) return { documento, motivo: null };
  const deFora = motivoDoAceite(documento, pessoa, proposta.dias, agora, escalas);
  if (deFora) return { documento, motivo: deFora };
  const aceite = { dias: seus, t: carimbo.t, por: carimbo.por };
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
 *     diferentes, fica com a escala e entra em `choques`. O dia que a escala
 *     esvaziou e que a base tinha com quem agora está fora do revezamento
 *     conta como não mudado na escala: quem o esvaziou foi a saída
 *     (tirarDoRevezamento), e não uma escolha. Se a proposta mantinha a
 *     pessoa, o dia fica com ela na fusão e vai para a sugestão; se a
 *     proposta o tinha dado a outra pessoa, fica com essa, sem choque;
 *   - depois, o dia em que a fusão dá alguém que não pode ficar com ele fica
 *     livre, e os outros entram fixos com o valor da fusão (o "ninguém" também:
 *     ele pode ser escolha de alguém, e a fusão não sabe). A sugestão justa
 *     (justica.js, sugerirEscala) preenche os livres, em volta dos fixos: o
 *     dia vai para quem está mais atrás no saldo, e não para a próxima da
 *     ordem. Cada dia livre entra em `substituicoes`.
 * Os dias encerrados vêm da escala aceita, sem choque nem substituição.
 * Numa proposta em dia e sem conflito, nenhum dia fica livre, e ela volta
 * com os dias que tinha.
 *
 * Uma substituição é `{dia, de, para, motivo}`: `de` é quem a fusão dava ao
 * dia; `para` é quem a sugestão pôs nele, ou null quando todos estão ausentes
 * nele; `motivo` diz por que `de` não podia: 'ausente' (ausente nesse dia),
 * 'fora-do-revezamento' (saiu do revezamento, ou é um id que não é de ninguém
 * do revezamento) ou 'outra-equipe' (está de plantão em outra equipe num
 * horário que cruza o dia, com `equipe`, o nome dela: vinculos.js).
 * @param {object} documento
 * @param {string} mes "AAAA-MM"
 * @param {Date} agora
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho
 * @returns {{dias: Record<string, string|null>, choques: Array<{dia: string, proposta: string|null, escala: string|null}>,
 *   substituicoes: Array<{dia: string, de: string, para: string|null, motivo: 'ausente'|'fora-do-revezamento'|'outra-equipe',
 *   equipe?: string}>}|null}
 *   null quando o mês não tem proposta pendente; as listas vêm em ordem de dia
 * @throws {TypeError} se o mês não existe
 */
export function rebasearProposta(documento, mes, agora, escalas = []) {
  conferirMes(mes);
  const proposta = propostaDe(documento, mes);
  if (proposta?.estado !== 'pendente') return null;
  const { horaPassagem } = ajustesDe(documento);
  const ordem = ordemDoRodizio(documento);
  const doMes = diasDoMes(mes);
  const { onde } = ocupacaoDeFora(documento, escalas, doMes[0], doMes.at(-1));
  const fixos = {};
  const choques = [];
  const impedidos = [];
  for (const dia of doMes) {
    // O dia encerrado não entra nos fixos: a sugestão o copia da escala aceita.
    if (diaEncerrado(dia, agora, horaPassagem)) continue;
    const [base, proposto] = [noMapa(proposta.base, dia), noMapa(proposta.dias, dia)];
    // O dia que a saída do revezamento esvaziou na escala aceita (tirarDoRevezamento) conta como não mudado: quem o
    // esvaziou foi a saída, e não uma escolha. Outro dia esvaziado na escala é mudança, e vale.
    const naEscala = aceitaNoDia(documento, dia);
    const aceita = naEscala === null && base !== null && !ordem.includes(base) ? base : naEscala;
    if (aceita !== base && proposto !== base && proposto !== aceita) choques.push({ dia, proposta: proposto, escala: aceita });
    const fundido = fundir(base, proposto, aceita);
    const motivo = impedimento(documento, ordem, dia, fundido);
    const equipe = motivo === null && fundido !== null ? onde.get(dia)?.get(fundido) ?? null : null;
    if (motivo !== null) impedidos.push({ dia, de: fundido, motivo });
    else if (equipe !== null) impedidos.push({ dia, de: fundido, motivo: 'outra-equipe', equipe });
    else fixos[dia] = fundido;
  }
  // Os fixos já passaram por `impedimento` e pelo plantão de fora, as regras que a sugestão também confere (no
  // revezamento, sem ausência e sem plantão que cruza lá); os avisos dela ficam de fora: quem não podia está em
  // `substituicoes`.
  const { dias } = sugerirEscala(documento, mes, agora, fixos, escalas);
  const substituicoes = impedidos.map(({ dia, de, motivo, equipe }) => ({ dia, de, para: dias[dia], motivo, ...(equipe ? { equipe } : {}) }));
  return { dias, choques, substituicoes };
}

/**
 * Por que a pessoa não pode ficar com o dia na proposta, numa frase para a
 * tela mostrar junto da opção desabilitada; null quando pode. Ninguém (null)
 * sempre pode. O dia encerrado é conferido pela tela, que nem o oferece.
 *
 * A frase diz o fato, sem o que fazer: junto da opção desabilitada, o que
 * fazer é escolher outra, e editarDiaDaProposta acrescenta o conserto. Quando
 * quem lê é a própria pessoa (`quemLe`), a frase fala com ela: "Você está de
 * férias em seg, 11 de jan."
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @param {string|null} pessoa
 * @param {string} [quemLe] o "eu" do aparelho, se a frase é para ele
 * @param {Array<{equipe: string, nome: string, documento: object|null}>} [escalas] as outras equipes deste aparelho:
 *   a pessoa que pode ficar com o dia aqui ainda não fica se está de plantão lá num horário que cruza, ou numa equipe
 *   que o aparelho não lê (vinculos.js, motivoDeFora, com a frase de lá)
 * @returns {string|null}
 * @throws {TypeError} se o dia não existe
 */
export function validarDiaDaProposta(documento, dia, pessoa, quemLe, escalas = []) {
  if (!ehChave(dia)) throw new TypeError(`Dia inválido: ${String(dia)}`);
  const motivo = impedimento(documento, ordemDoRodizio(documento), dia, pessoa);
  if (motivo === null) return pessoa === null ? null : motivoDeFora(documento, { [dia]: pessoa }, escalas, quemLe ?? null);
  const propria = pessoa === quemLe && pessoaConhecida(documento, pessoa);
  const nome = propria ? 'Você' : (pessoaConhecida(documento, pessoa) && documento.pessoas[pessoa].nome) || 'Essa pessoa';
  if (motivo === 'fora-do-revezamento') return `${nome} não está no revezamento.`;
  const { tipo } = ausentesNoDia(documento, dia).find((ausente) => ausente.pessoa === pessoa);
  return `${nome} está ${tipo === 'ferias' ? 'de férias' : 'indisponível'} em ${diaCurto(dia)}.`;
}
