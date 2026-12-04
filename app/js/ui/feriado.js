/**
 * feriado.js — o feriado na tela: a marca nos calendários, a linha da folha do
 * dia e o grupo "Feriados" de Ajustes, onde se liga, desliga e marca.
 *
 * O domínio (dominio/feriados.js) diz quais são os feriados e grava; aqui só
 * se decide como mostrar.
 *
 * A MARCA
 * -------
 * Só o feriado ativo conta: o número do dia fica sublinhado (CSS), o rótulo do
 * dia ganha "Feriado: Natal" e a legenda do calendário diz o que é o
 * sublinhado. O sublinhado não diz o nome a quem não o vê, e por isso o nome
 * vai no rótulo e na folha do dia. O embutido desligado não é feriado e não
 * tem marca. Mês e a proposta usam as mesmas peças daqui, para dizerem a mesma
 * coisa do mesmo jeito.
 *
 * O GRUPO DE AJUSTES
 * ------------------
 * Lista os feriados de um ano, o de agora ou o seguinte (`ctx.agora`, o mesmo
 * relógio das outras telas), com uma ação por linha: "Desligar" o embutido
 * ligado, "Ligar" o desligado, "Remover" o marcado. O nome acessível do botão
 * leva o nome e o dia ("Desligar o feriado Carnaval de seg, 8 de fev"): o
 * Carnaval tem dois dias, e dois botões "Desligar" seriam iguais para quem não
 * vê a linha. "Marcar feriado" abre a folha com o dia e o nome; quem erra vê o
 * erro do domínio (validarFeriado) ao lado do campo.
 *
 * Ligar, desligar e marcar são edições, de qualquer pessoa da escala: não
 * dependem de quem usa o aparelho. O aviso só fala depois de guardado; se o
 * aparelho não guarda, a tela diz isso e nada muda (na linha, em aviso
 * passageiro; na folha, na região viva dela, que fica aberta).
 *
 * O FOCO DEPOIS DE UMA AÇÃO
 * -------------------------
 * Toda edição redesenha a tela (app.js) e tira do ar o botão tocado, e app.js
 * só devolve o foco a quem o tinha no instante do redesenho. O botão fica
 * desabilitado enquanto a edição corre, e o navegador tira o foco de um botão
 * desabilitado (medido no Chromium em 2026-12-03: um quadro depois, o foco está
 * no <body>): no redesenho não há mais foco a devolver, e sem um passo a mais
 * ele ficaria no <body>. O passo é este: o foco vai para o botão da mesma linha;
 * se a linha saiu (o marcado removido), para o botão da linha que vinha depois
 * dela e, se era a última, para "Marcar feriado", que vem depois da lista. A
 * folha de "Marcar feriado" também leva o foco à linha nova: fechá-la o devolve
 * ao botão que a abriu, que o redesenho tirou do ar.
 *
 * O ANO DA LISTA
 * --------------
 * A lista mostra um ano por vez, e a pessoa escolhe entre dois: o de agora e o
 * seguinte. A escolha vale até a rota mudar (como o aviso da proposta): o
 * redesenho de uma edição a mantém, e uma visita nova começa no ano de agora.
 * Por isso a folha só aceita dias desses dois anos: um feriado de outro ano
 * ficaria fora da lista, sem como ser desligado ou removido. Marcar um feriado
 * do outro ano leva a lista a esse ano, onde a linha nova aparece.
 *
 * A lista é montada por feriadosDoAno, e o seletor só troca o ano e redesenha
 * a lista: o resto de Ajustes, com o que a pessoa digitou nele, fica como está.
 * Ajustes é uma tela de formulário (uma sincronia não a redesenha), então a
 * lista não acompanha, sozinha, um feriado que outro aparelho mudou; ligar ou
 * desligar um que já mudou lá não faz mal (a edição não muda o que já está).
 */
import { feriadosDoAno, feriadosEntre, gravarFeriado, validarFeriado } from '../dominio/feriados.js';
import { diaCurto, maiuscula } from '../dominio/textos.js';
import { abrirFolha, avisar, botao, campo, faixa, mostrarErros, secao, selo } from './componentes.js';
import { h, preencher } from './dom.js';

/** A frase do sublinhado, na legenda do calendário que tem um feriado à vista. */
export const LEGENDA_DO_FERIADO = 'Número sublinhado: feriado.';

/**
 * "Feriado: Natal": o pedaço do rótulo do dia no calendário e, com o ponto no
 * fim, a linha da folha do dia.
 * @param {string} nome
 * @returns {string}
 */
export function fraseDoFeriado(nome) {
  return `Feriado: ${nome}`;
}

/**
 * Os feriados ativos de um intervalo, por dia: o que o calendário marca. Os
 * dois extremos entram.
 * @param {object} documento
 * @param {string} inicio a chave do primeiro dia
 * @param {string} fim a chave do último dia
 * @returns {Map<string, string>} dia -> nome
 */
export function feriadosAtivosEntre(documento, inicio, fim) {
  return new Map(feriadosEntre(documento, inicio, fim).filter((feriado) => feriado.ativo).map((feriado) => [feriado.dia, feriado.nome]));
}

/**
 * O nome do feriado ativo de um dia, para a folha dele.
 * @param {object} documento
 * @param {string} dia a chave do dia
 * @returns {string|null} null quando o dia não é feriado (o embutido desligado também não é)
 */
export function feriadoDoDia(documento, dia) {
  return feriadosAtivosEntre(documento, dia, dia).get(dia) ?? null;
}

// ---------------------------------------------------------------- Ajustes

const TEXTO_DO_GRUPO = 'Os nacionais, o do Rio Grande do Sul e os de Montenegro já vêm na lista. Um feriado na quinta ou na segunda emenda no fim de semana, e a mesma pessoa fica com tudo. Os feriados têm saldo à parte, para se dividirem entre todos. O que você muda aqui vale para todos.';
const FALHA_AO_GUARDAR = 'Não foi possível guardar o feriado neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';

/** Como cada tipo de feriado se lê na lista. */
const TIPOS = { nacional: 'Nacional', estadual: 'Estadual (RS)', municipal: 'Municipal (Montenegro)', marcado: 'Marcado por vocês' };

/** O id do botão que abre a folha: o lugar do foco depois da última linha. */
const ID_DE_MARCAR = 'feriado-marcar';
/** O id do botão de uma linha, pelo dia: o foco volta a ele depois de uma ação. */
const idDaAcao = (dia) => `feriado-acao-${dia}`;

/** O ano que a pessoa pôs na lista (um dos dois que ela oferece), ou null enquanto vale o ano de agora. Vale até a rota mudar. */
let anoEscolhido = null;
window.addEventListener('hashchange', () => { anoEscolhido = null; });

/** Os dois anos que a lista oferece: o de agora e o seguinte. */
const anosDaLista = (agora) => [agora.getFullYear(), agora.getFullYear() + 1];

/**
 * Leva o foco ao botão da linha do dia (veja O FOCO DEPOIS DE UMA AÇÃO) ou,
 * sem ela, ao botão da linha que vinha depois e, por fim, a "Marcar feriado".
 * @param {string} dia
 * @param {string} [seguinte] o dia da linha que vinha depois
 */
function focarNaLista(dia, seguinte) {
  const alvo = document.getElementById(idDaAcao(dia))
    ?? (seguinte ? document.getElementById(idDaAcao(seguinte)) : null)
    ?? document.getElementById(ID_DE_MARCAR);
  alvo?.focus();
}

/** O que a ação de uma linha faz: o verbo do botão, o que grava e o aviso que diz o que ficou gravado. */
function acaoDoFeriado({ nome, embutido, ativo }) {
  if (!embutido) return { verbo: 'Remover', ativar: false, aviso: `Feriado removido: ${nome}.` };
  if (ativo) return { verbo: 'Desligar', ativar: false, aviso: `Feriado desligado: ${nome}. A sugestão da escala deixa de contá-lo.` };
  return { verbo: 'Ligar', ativar: true, aviso: `Feriado ligado: ${nome}.` };
}

/** Uma linha da lista: o dia e o nome, o tipo (e o selo, se desligado) e a ação da linha. */
function linhaDoFeriado(ctx, feriado, seguinte) {
  const { estado } = ctx;
  const { dia, nome, tipo, ativo } = feriado;
  const { verbo, ativar, aviso } = acaoDoFeriado(feriado);
  const acao = botao({
    rotulo: verbo, peso: 'discreto',
    aoClicar: async () => {
      if (acao.disabled) return;
      acao.disabled = true;
      try {
        await estado.editar((doc, carimbo) => gravarFeriado(doc, dia, { nome, ativo: ativar }, carimbo));
      } catch (erro) {
        console.error(erro);
        acao.disabled = false;
        acao.focus();
        avisar(FALHA_AO_GUARDAR);
        return;
      }
      focarNaLista(dia, seguinte);
      avisar(aviso);
    },
  });
  acao.id = idDaAcao(dia);
  acao.setAttribute('aria-label', `${verbo} o feriado ${nome} de ${diaCurto(dia)}`);
  return h('li', { class: 'linha-pessoa linha-feriado', dataset: { dia, desligado: !ativo } },
    h('span', { class: 'item-texto' },
      h('span', { class: 'item-titulo' }, `${maiuscula(diaCurto(dia))} · ${nome}`),
      h('span', { class: 'linha-feriado-apoio' },
        h('span', { class: 'item-apoio' }, TIPOS[tipo]),
        !ativo && selo('Desligado'))),
    acao);
}

/** O seletor do ano: o de agora e o seguinte, lado a lado. */
function seletorDoAno(anos, ano, aoEscolher) {
  return h('fieldset', { class: 'campo' },
    h('legend', {}, 'Ano'),
    h('div', { class: 'opcoes opcoes-lado' }, anos.map((valor) => h('label', { class: 'opcao' },
      h('input', { type: 'radio', name: 'ano-dos-feriados', value: String(valor), checked: valor === ano, onchange: () => aoEscolher(valor) }),
      h('span', { class: 'opcao-nome' }, String(valor))))));
}

/**
 * A folha de "Marcar feriado": o dia e o nome, com os erros do domínio ao lado
 * de cada campo. Salvar guarda antes de anunciar.
 */
function abrirMarcarFeriado(ctx, anos) {
  const { estado } = ctx;
  return abrirFolha({
    titulo: 'Marcar feriado',
    conteudo: (fechar) => {
      const dia = h('input', { type: 'date', name: 'dia', required: true, min: `${anos[0]}-01-01`, max: `${anos[1]}-12-31`, autofocus: true });
      const nome = h('input', { type: 'text', name: 'nome', autocomplete: 'off', required: true });
      const resultado = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
      const salvar = botao({ rotulo: 'Salvar feriado', peso: 'primario', tipo: 'submit' });
      salvar.id = 'feriado-salvar';
      const formulario = h('form', { class: 'formulario', novalidate: true },
        campo({ id: 'feriado-dia', rotulo: 'Dia', controle: dia }),
        campo({ id: 'feriado-nome', rotulo: 'Nome', controle: nome, ajuda: 'Por exemplo, Ponto facultativo.' }),
        // A região viva e a ação são UM item da grade: vazia, a região não abre uma folga a mais.
        h('div', {}, resultado, h('div', { class: 'acoes' }, salvar)));

      formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const dados = { dia: dia.value, nome: nome.value };
        const erros = validarFeriado(estado.documento, dados);
        // A lista só mostra os dois anos: um dia de outro ano ficaria fora de alcance para desligar ou remover.
        if (!erros.dia && (dados.dia < `${anos[0]}-01-01` || dados.dia > `${anos[1]}-12-31`)) {
          erros.dia = `Escolha um dia de ${anos[0]} ou de ${anos[1]}.`;
        }
        preencher(resultado);
        if (mostrarErros(formulario, erros)) return;

        salvar.disabled = true;
        salvar.lastChild.textContent = 'Salvando…';
        // A edição redesenha Ajustes; a lista deve abrir no ano do feriado novo, onde a linha dele aparece.
        const anterior = anoEscolhido;
        anoEscolhido = Number(dados.dia.slice(0, 4));
        try {
          await estado.editar((doc, carimbo) => gravarFeriado(doc, dados.dia, { nome: dados.nome, ativo: true }, carimbo));
        } catch (erro) {
          console.error(erro);
          anoEscolhido = anterior;
          preencher(resultado, faixa(FALHA_AO_GUARDAR, 'perigo'));
          salvar.disabled = false;
          salvar.lastChild.textContent = 'Salvar feriado';
          // A falha chega depois de um quadro, e o navegador já tirou o foco do botão desabilitado: sem isto, ele ficaria fora da folha ou no <body>.
          salvar.focus();
          return;
        }
        fechar();
        // Fechar devolve o foco ao botão que abriu a folha, que o redesenho tirou do ar: ele vai à linha nova.
        focarNaLista(dados.dia);
        avisar(`Feriado marcado: ${dados.nome.trim()}, ${diaCurto(dados.dia)}.`);
      });
      return formulario;
    },
  });
}

/**
 * O grupo "Feriados" de Ajustes: o texto, o ano, a lista do ano e "Marcar
 * feriado". Sem botão primário, como o resto de Ajustes: o desvio registrado.
 * @param {object} ctx o contexto do app
 * @returns {HTMLElement}
 */
export function grupoDosFeriados(ctx) {
  const anos = anosDaLista(ctx.agora);
  const ano = anoEscolhido === anos[1] ? anos[1] : anos[0];
  const lista = h('ul', { class: 'lista' });
  const desenharLista = (doAno) => {
    const feriados = feriadosDoAno(ctx.estado.documento, doAno);
    lista.setAttribute('aria-label', `Feriados de ${doAno}`);
    preencher(lista, feriados.map((feriado, indice) => linhaDoFeriado(ctx, feriado, feriados[indice + 1]?.dia)));
  };
  desenharLista(ano);

  const marcar = botao({ rotulo: 'Marcar feriado', icone: 'mais', aoClicar: () => abrirMarcarFeriado(ctx, anos) });
  marcar.id = ID_DE_MARCAR;
  return secao('Feriados',
    h('p', { class: 'corpo-texto' }, TEXTO_DO_GRUPO),
    seletorDoAno(anos, ano, (escolhido) => {
      anoEscolhido = escolhido;
      desenharLista(escolhido);
    }),
    lista,
    h('div', { class: 'acoes' }, marcar));
}
