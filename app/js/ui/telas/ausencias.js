/**
 * ausencias.js — férias e dias em que a pessoa não pode ficar com o celular:
 * a lista de todos e o formulário de cada um.
 *
 * TRÊS DECISÕES (dominio/ausencias.js)
 * ------------------------------------
 *   1. A ausência não muda a escala. Aqui ela aparece (esta lista, o calendário,
 *      a folha do dia) e avisa quem está escalado em dia de ausência.
 *   2. Duas pessoas ausentes nos mesmos dias são um aviso no formulário, nunca
 *      um bloqueio: a faixa aparece enquanto se escolhem as datas, e salvar
 *      continua valendo.
 *   3. Só a própria pessoa marca, muda e cancela as suas, sem aceite dos
 *      colegas. "A própria pessoa" é quem usa este aparelho (Ajustes); sem isso,
 *      o formulário pergunta ali mesmo. A ausência de outra pessoa abre só para
 *      leitura, e a que já terminou também, mesmo a da própria pessoa: salvar
 *      sempre erraria ("o fim já passou"), e a lista já a põe em "Passadas".
 *
 * A LISTA
 * -------
 * As próximas primeiro (a em curso e a que termina hoje entram), por início. As
 * passadas ficam recolhidas, e o app lembra se estavam abertas: a tela é
 * redesenhada a cada minuto e a cada sincronia, e um grupo que fecha sozinho
 * seria um defeito. Só entra quem está no revezamento, como no calendário.
 *
 * O FORMULÁRIO
 * ------------
 * Não é redesenhado quando a escala sincroniza (como o cadastro de uma pessoa).
 * O id da ausência vem da barra de endereço e só vale se for chave própria de
 * `documento.ausencias` e de uma pessoa que o documento conhece: "constructor"
 * abre "não encontrada", não uma tela quebrada, e a ausência de quem não está
 * no documento também (a tela diria "Pessoa desconhecida"). A cancelada (a
 * lápide) diz que foi cancelada. Salvar guarda antes de anunciar: se o aparelho
 * não consegue guardar, a tela diz isso e fica onde está.
 *
 * Os avisos do formulário (as datas que se cruzam, a falha ao salvar) entram
 * numa região viva só, acima do botão, e a faixa que entra não leva `role`:
 * uma região viva dentro de outra é lida duas vezes. A região fica fora da
 * grade do formulário, porque um item vazio da grade abre, sozinho, um vão de
 * uma folga (24 px) entre o último campo e o botão.
 */
import { cancelarAusencia, salvarAusencia, sobreposicoes, validarAusencia } from '../../dominio/ausencias.js';
import { diasEntre, ehChave } from '../../dominio/datas.js';
import { LIMITE_DA_AUSENCIA, nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { intervaloDeDias, maiuscula, primeiroNome, tipoDeAusencia } from '../../dominio/textos.js';
import { novoId } from '../../estado.js';
import { ausenciasDoRevezamento, avisoDeConflito, hojeDePlantao, pessoaDe, pessoaDoAparelho } from '../ausencia.js';
import { avisar, botao, cabecalho, campo, confirmar, estadoVazio, faixa, mostrarErros, secao } from '../componentes.js';
import { h, icone, preencher } from '../dom.js';
import { avatar } from '../pessoa.js';
import { linhaDeSincronia } from '../sincronia.js';

const VOLTAR = { href: '#/ausencias', rotulo: 'Ausências' };
const AJUDA_DO_TIPO = 'Sem motivo escrito: os colegas veem só o tipo e os dias.';
const FALHA_AO_GUARDAR = 'Não foi possível guardar a ausência neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';

/** As ausências passadas estavam abertas na última vez que a lista foi desenhada? */
let passadasAbertas = false;

/** "1 dia", "3 dias". */
const quantosDias = (dias) => (dias === 1 ? '1 dia' : `${dias} dias`);

/** Uma linha da lista: a pessoa, o tipo e o período. Toda linha abre a ausência. */
function linha(documento, ausencia) {
  return h('li', { class: 'linha-pessoa linha-ausencia' },
    h('a', { class: 'linha-pessoa-dados', href: `#/ausencias/${encodeURIComponent(ausencia.id)}` },
      avatar(pessoaDe(documento, ausencia.pessoa), 40),
      h('span', { class: 'item-texto' },
        h('span', { class: 'item-titulo' }, nomeDe(documento, ausencia.pessoa)),
        h('span', { class: 'item-apoio' }, `${maiuscula(tipoDeAusencia(ausencia.tipo))} · ${intervaloDeDias(ausencia.inicio, ausencia.fim)}`))));
}

/** As passadas num grupo recolhido; o estado aberto ou fechado fica na memória do módulo. */
function passadasRecolhidas(documento, passadas) {
  const grupo = h('details', { class: 'recolher', open: passadasAbertas, ontoggle: () => { passadasAbertas = grupo.open; } },
    h('summary', {}, icone('proximo'), h('span', {}, `Passadas (${passadas.length})`)),
    h('ul', { class: 'lista' }, passadas.map((ausencia) => linha(documento, ausencia))));
  return grupo;
}

/**
 * A lista de ausências de todos.
 * @param {object} ctx
 */
export function telaAusencias(ctx) {
  const { estado } = ctx;
  const documento = estado.documento;
  const titulo = 'Ausências';
  const cabeca = cabecalho({
    titulo,
    voltar: { href: '#/pessoas', rotulo: 'Pessoas' },
    apoio: 'Férias e dias indisponíveis de quem divide o celular. Marcar uma ausência não muda a escala.',
  });

  if (pessoasAtivas(documento).length === 0) {
    return {
      titulo,
      conteudo: [cabeca, estadoVazio('Ninguém no revezamento ainda. Cadastre quem divide o celular do sobreaviso antes de marcar ausências.',
        botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
    };
  }

  const { proximas, passadas } = ausenciasDoRevezamento(ctx);
  const marcar = botao({ rotulo: 'Marcar ausência', peso: 'primario', icone: 'mais', href: '#/ausencias/nova' });
  if (!proximas.length && !passadas.length) {
    return {
      titulo,
      conteudo: [cabeca,
        estadoVazio('Nenhuma ausência marcada. Quem for tirar férias ou ficar indisponível marca aqui, e todos veem os dias no calendário.', marcar),
        linhaDeSincronia(ctx)],
    };
  }

  return {
    titulo,
    conteudo: [
      cabeca,
      avisoDeConflito(ctx),
      secao('Próximas', proximas.length
        ? h('ul', { class: 'lista' }, proximas.map((ausencia) => linha(documento, ausencia)))
        : h('p', { class: 'apoio-texto' }, 'Nenhuma ausência daqui para a frente.')),
      passadas.length > 0 && passadasRecolhidas(documento, passadas),
      h('div', { class: 'acoes' }, marcar),
      linhaDeSincronia(ctx),
    ],
  };
}

/**
 * O seletor de "quem usa este aparelho", no lugar do formulário enquanto o
 * aparelho não sabe quem é a pessoa (o mesmo campo de Ajustes). Escolher
 * redesenha a tela, e o formulário aparece.
 *
 * O redesenho tira o seletor do ar, e com ele o foco: sem um passo a mais ele
 * cairia no <body>. Vai para o primeiro campo do formulário, ou para o título
 * quando a tela que aparece é só de leitura (a ausência é de outra pessoa).
 */
function seletorDeQuemUsa(ctx, explicacao) {
  const { estado } = ctx;
  const escolha = h('select', {
    name: 'eu',
    onchange: async () => {
      if (!escolha.value) return;
      await estado.definirEu(escolha.value);
      (document.getElementById('ausencia-inicio') ?? document.querySelector('h1'))?.focus();
      avisar(`Este aparelho é de ${nomeDe(estado.documento, escolha.value)} agora. Para mudar, abra Ajustes.`);
    },
  },
  h('option', { value: '' }, 'Escolha uma pessoa'),
  pessoasAtivas(estado.documento).map((pessoa) => h('option', { value: pessoa.id }, pessoa.nome)));
  return h('div', { class: 'formulario' },
    h('p', { class: 'corpo-texto' }, explicacao),
    campo({ id: 'ausencia-eu', rotulo: 'Quem usa este aparelho', controle: escolha, ajuda: 'Só neste aparelho. Dá para mudar depois em Ajustes.' }));
}

/** A faixa de aviso (não de bloqueio) de quem mais está ausente nas datas escolhidas. */
function avisoDeSobreposicao(documento, outras) {
  if (!outras.length) return null;
  return faixa([
    h('p', {}, outras.length === 1 ? 'Outra pessoa ausente nesses dias:' : 'Outras pessoas ausentes nesses dias:'),
    h('ul', { class: 'lista-simples' }, outras.map((outra) => h('li', { class: 'linha-bloco' },
      h('span', {}, nomeDe(documento, outra.pessoa)),
      h('span', {}, `${maiuscula(tipoDeAusencia(outra.tipo))}, ${intervaloDeDias(outra.inicio, outra.fim)}`)))),
    h('p', {}, 'Você pode salvar assim mesmo. A ausência não muda a escala; combinem quem fica com o celular.'),
  ], 'alerta');
}

/**
 * O formulário de uma ausência da própria pessoa (nova, sem `id`, ou a que ela
 * já marcou).
 */
function formularioDaAusencia(ctx, { id, registro, eu }) {
  const { estado } = ctx;
  const hoje = hojeDePlantao(ctx);
  const titulo = registro ? `${maiuscula(tipoDeAusencia(registro.tipo))} de ${primeiroNome(eu.nome)}` : 'Nova ausência';

  const tipoFerias = h('input', { type: 'radio', name: 'tipo', value: 'ferias', checked: registro?.tipo === 'ferias' });
  const tipoIndisponivel = h('input', { type: 'radio', name: 'tipo', value: 'indisponivel', checked: registro?.tipo === 'indisponivel' });
  const inicio = h('input', { type: 'date', name: 'inicio', value: registro?.inicio ?? hoje, required: true });
  const fim = h('input', { type: 'date', name: 'fim', value: registro?.fim ?? hoje, required: true });
  // Dois espaços (as datas e o resultado do salvar) dentro de uma região viva só. Os espaços não são
  // regiões: a faixa que entra neles não leva `role`.
  const sobreposicao = h('div');
  const resultado = h('div');
  const avisos = h('div', { class: 'faixa-viva', 'aria-live': 'polite' }, sobreposicao, resultado);
  const salvar = botao({ rotulo: 'Salvar ausência', peso: 'primario', tipo: 'submit' });
  const tipoEscolhido = () => [tipoFerias, tipoIndisponivel].find((opcao) => opcao.checked)?.value ?? '';
  const opcao = (controle, tipo) => h('label', { class: 'opcao' }, controle, h('span', { class: 'opcao-nome' }, maiuscula(tipoDeAusencia(tipo))));

  const formulario = h('form', { class: 'formulario', novalidate: true },
    h('fieldset', { class: 'campo', dataset: { campo: 'tipo' }, 'aria-describedby': 'ausencia-tipo-ajuda' },
      h('legend', {}, 'Tipo'),
      h('div', { class: 'opcoes opcoes-lado' }, opcao(tipoFerias, 'ferias'), opcao(tipoIndisponivel, 'indisponivel')),
      h('p', { class: 'campo-ajuda', id: 'ausencia-tipo-ajuda', dataset: { ajuda: AJUDA_DO_TIPO } }, AJUDA_DO_TIPO)),
    campo({ id: 'ausencia-inicio', rotulo: 'Início', controle: inicio, ajuda: 'O primeiro dia fora.' }),
    campo({
      id: 'ausencia-fim', rotulo: 'Fim', controle: fim,
      ajuda: `O último dia fora; ele conta como ausente. Uma ausência vai até ${LIMITE_DA_AUSENCIA} dias.`,
    }),
    // A região viva e as ações são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, avisos, h('div', { class: 'acoes' }, salvar)),
  );

  /** Quem mais está ausente nas datas escolhidas, de quem está no revezamento. */
  const atualizarAviso = () => {
    const documento = estado.documento;
    const dados = { pessoa: eu.id, inicio: inicio.value, fim: fim.value };
    const ativas = new Set(pessoasAtivas(documento).map((pessoa) => pessoa.id));
    const valido = ehChave(dados.inicio) && ehChave(dados.fim) && dados.fim >= dados.inicio;
    const outras = valido ? sobreposicoes(documento, dados, id).filter((outra) => ativas.has(outra.pessoa)) : [];
    preencher(sobreposicao, avisoDeSobreposicao(documento, outras));
  };
  // Um fim que ficou antes do novo início acompanha o início: o caso comum é uma ausência de um dia só.
  inicio.addEventListener('change', () => {
    if (!ehChave(fim.value) || fim.value < inicio.value) fim.value = inicio.value;
  });
  for (const controle of [inicio, fim]) {
    controle.addEventListener('input', atualizarAviso);
    controle.addEventListener('change', atualizarAviso);
  }
  atualizarAviso();

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dados = { pessoa: eu.id, inicio: inicio.value, fim: fim.value, tipo: tipoEscolhido() };
    const { pessoa: erroDaPessoa, ...erros } = validarAusencia(estado.documento, dados, new Date());
    preencher(resultado, erroDaPessoa && faixa(erroDaPessoa, 'perigo'));
    if (mostrarErros(formulario, erros) || erroDaPessoa) return;

    salvar.disabled = true;
    salvar.lastChild.textContent = 'Salvando…';
    const alvo = id ?? novoId();
    try {
      await estado.editar((doc, carimbo) => salvarAusencia(doc, alvo, dados, carimbo));
    } catch (erro) {
      console.error(erro);
      preencher(resultado, faixa(FALHA_AO_GUARDAR, 'perigo'));
      salvar.disabled = false;
      salvar.lastChild.textContent = 'Salvar ausência';
      return;
    }
    avisar(`Ausência salva: ${tipoDeAusencia(dados.tipo)}, ${intervaloDeDias(dados.inicio, dados.fim)}.`);
    ctx.navegar('#/ausencias');
  });

  const cancelar = registro && botao({
    rotulo: 'Cancelar ausência', peso: 'destrutivo', icone: 'excluir',
    aoClicar: async () => {
      const confirmado = await confirmar({
        titulo: 'Cancelar esta ausência?',
        texto: `${maiuscula(tipoDeAusencia(registro.tipo))}, ${intervaloDeDias(registro.inicio, registro.fim)}. Ela deixa de aparecer no calendário e na lista. A escala não muda.`,
        rotulo: 'Cancelar ausência',
        // O botão que confirma já começa com "Cancelar": quem desiste não pode ter o mesmo verbo.
        recusar: 'Manter ausência',
        destrutivo: true,
      });
      if (!confirmado) return;
      try {
        await estado.editar((doc, carimbo) => cancelarAusencia(doc, id, carimbo));
      } catch (erro) {
        console.error(erro);
        avisar('Não foi possível cancelar a ausência neste aparelho. Libere espaço no navegador e tente de novo.');
        return;
      }
      avisar('Ausência cancelada.');
      ctx.navegar('#/ausencias');
    },
  });

  return {
    titulo,
    formulario: true,
    conteudo: [
      cabecalho({ titulo, voltar: VOLTAR }),
      formulario,
      cancelar && h('div', { class: 'zona-final' }, cancelar),
    ],
  };
}

/**
 * A ausência de outra pessoa, de quem saiu do revezamento, ou a que já
 * terminou (a da própria pessoa também): só para leitura. Sem saber quem usa o
 * aparelho, oferece o seletor, porque a ausência pode ser de quem está com ele
 * na mão.
 */
function leituraDaAusencia(ctx, registro, eu) {
  const documento = ctx.estado.documento;
  const nome = nomeDe(documento, registro.pessoa);
  const titulo = `${maiuscula(tipoDeAusencia(registro.tipo))} de ${primeiroNome(nome)}`;
  const ativa = pessoasAtivas(documento).some((pessoa) => pessoa.id === registro.pessoa);
  let nota;
  if (!ativa) nota = h('p', { class: 'apoio-texto' }, `${nome} saiu do revezamento. A ausência não aparece no calendário.`);
  // `eu` só existe para quem está no revezamento: a ausência da própria pessoa chega aqui só depois de terminar.
  else if (eu?.id === registro.pessoa) nota = h('p', { class: 'apoio-texto' }, 'Esta ausência já terminou. Não dá mais para mudá-la nem cancelá-la.');
  else if (eu) nota = h('p', { class: 'apoio-texto' }, `Só ${primeiroNome(nome)} muda ou cancela esta ausência.`);
  else nota = seletorDeQuemUsa(ctx, 'Se esta ausência é sua, diga quem usa este aparelho para mudá-la ou cancelá-la.');
  return {
    titulo,
    formulario: ativa && !eu,
    conteudo: [
      cabecalho({ titulo, voltar: VOLTAR }),
      h('dl', { class: 'ficha' },
        h('div', {}, h('dt', {}, 'Pessoa'), h('dd', {}, nome)),
        h('div', {}, h('dt', {}, 'Tipo'), h('dd', {}, maiuscula(tipoDeAusencia(registro.tipo)))),
        h('div', {}, h('dt', {}, 'Período'),
          h('dd', {}, `${maiuscula(intervaloDeDias(registro.inicio, registro.fim))} (${quantosDias(diasEntre(registro.inicio, registro.fim) + 1)})`))),
      nota,
    ],
  };
}

/** A tela de uma ausência que não se abre: o título, uma frase que diz o que houve e o caminho de volta à lista. */
function semAusencia(titulo, frase) {
  return {
    titulo,
    conteudo: [cabecalho({ titulo, voltar: VOLTAR }), estadoVazio(frase, botao({ rotulo: 'Ver as ausências', href: '#/ausencias' }))],
  };
}

/**
 * Uma ausência: nova (sem `id`), a da própria pessoa (formulário) ou a de
 * outra (só leitura).
 * @param {object} ctx
 * @param {string} [id]
 */
export function telaAusencia(ctx, id) {
  const { estado } = ctx;
  const documento = estado.documento;
  const nova = id === undefined;
  // O id vem da barra de endereço: "constructor" ou "__proto__" não podem achar o que o objeto herda.
  const registro = !nova && Object.hasOwn(documento.ausencias, id) ? documento.ausencias[id] : null;

  // Sem registro, ou de uma pessoa que o documento não conhece (a tela diria "Pessoa desconhecida"): não se abre.
  if (!nova && (!registro || !pessoaDe(documento, registro.pessoa))) {
    return semAusencia('Ausência não encontrada',
      'Esta ausência não foi encontrada. Confira o endereço, ou escolha uma das ausências marcadas na lista.');
  }
  if (!nova && registro.removida) {
    return semAusencia('Ausência cancelada',
      'Esta ausência foi cancelada, talvez em outro aparelho. As que continuam marcadas estão na lista.');
  }

  const eu = pessoaDoAparelho(estado);
  if (nova) {
    const titulo = 'Nova ausência';
    if (pessoasAtivas(documento).length === 0) {
      return {
        titulo,
        conteudo: [cabecalho({ titulo, voltar: VOLTAR }), estadoVazio('Cadastre as pessoas do revezamento antes de marcar ausências.',
          botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
      };
    }
    if (!eu) {
      return {
        titulo,
        formulario: true,
        conteudo: [cabecalho({ titulo, voltar: VOLTAR }),
          seletorDeQuemUsa(ctx, 'Só a própria pessoa marca as suas ausências. Diga quem usa este aparelho; dá para mudar depois em Ajustes.')],
      };
    }
    return formularioDaAusencia(ctx, { id: undefined, registro: null, eu });
  }

  // Terminou: a mesma regra da lista ("Passadas") e de validarAusencia ("O fim já passou"). Não abre formulário.
  const terminou = registro.fim < hojeDePlantao(ctx);
  if (eu && eu.id === registro.pessoa && !terminou) return formularioDaAusencia(ctx, { id, registro, eu });
  return leituraDaAusencia(ctx, registro, eu);
}
