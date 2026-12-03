/**
 * componentes.js — os componentes do Ângulo (ANGULO.md §4) e os que o app
 * compõe com eles: botão, selo, faixa, cabeçalho de tela, seção, estado
 * vazio, campo de formulário, folha, diálogo de confirmação e aviso.
 *
 * Cada função devolve um elemento pronto; nenhuma guarda estado. O que
 * flutua (folha, diálogo) usa <dialog> nativo: foco preso, Esc fecha e o
 * fundo fica inerte sem uma linha de código nossa. (Vem do cipar, com o
 * campo de formulário acrescentado.)
 */
import { h, icone } from './dom.js';

/**
 * Um botão (ou um link com cara de botão, quando recebe `href`).
 *
 * @param {object} opcoes
 * @param {string} opcoes.rotulo verbo e objeto: "Salvar pessoa"
 * @param {'primario'|'secundario'|'discreto'|'destrutivo'} [opcoes.peso]
 * @param {string} [opcoes.icone] nome do ícone do sprite, à esquerda do rótulo
 * @param {'button'|'submit'} [opcoes.tipo]
 * @param {string} [opcoes.href] transforma o botão em link
 * @param {string} [opcoes.alvo] `target` do link ("_blank" para sair do app)
 * @param {(evento: Event) => void} [opcoes.aoClicar]
 * @param {boolean} [opcoes.largo] ocupa a largura toda
 * @param {boolean} [opcoes.desabilitado]
 * @param {string} [opcoes.classe] classes a mais
 * @returns {HTMLElement}
 */
export function botao({ rotulo, peso = 'secundario', icone: nomeDoIcone, tipo = 'button', href, alvo, aoClicar, largo, desabilitado, classe = '' }) {
  const classes = `botao botao-${peso}${largo ? ' botao-largo' : ''}${classe ? ` ${classe}` : ''}`;
  const miolo = [nomeDoIcone && icone(nomeDoIcone), rotulo];
  if (href) {
    return h('a', { class: classes, href, target: alvo, rel: alvo === '_blank' ? 'noopener noreferrer' : null, onclick: aoClicar }, miolo);
  }
  return h('button', { class: classes, type: tipo, onclick: aoClicar, disabled: Boolean(desabilitado) }, miolo);
}

/**
 * Um botão só de ícone. O nome acessível é obrigatório: um ícone nunca é a
 * única forma de dizer o que o botão faz (ANGULO.md §6).
 * @param {{icone: string, rotulo: string, href?: string, alvo?: string, aoClicar?: (evento: Event) => void, desabilitado?: boolean}} opcoes
 * @returns {HTMLElement}
 */
export function botaoIcone({ icone: nomeDoIcone, rotulo, href, alvo, aoClicar, desabilitado }) {
  const props = { class: 'botao-icone', 'aria-label': rotulo, title: rotulo, onclick: aoClicar };
  return href
    ? h('a', { ...props, href, target: alvo, rel: alvo === '_blank' ? 'noopener noreferrer' : null }, icone(nomeDoIcone))
    : h('button', { ...props, type: 'button', disabled: Boolean(desabilitado) }, icone(nomeDoIcone));
}

/**
 * Um selo: um estado numa palavra (ANGULO.md §4.3). Informa, não é clicável.
 * @param {string} texto
 * @param {'positivo'|'alerta'|'perigo'|'neutro'} [tom]
 * @returns {HTMLElement}
 */
export function selo(texto, tom = 'neutro') {
  return h('span', { class: tom === 'neutro' ? 'selo' : `selo selo-${tom}` }, texto);
}

/**
 * Uma faixa de mensagem, no tom do estado.
 * @param {unknown} conteudo texto ou nós
 * @param {'positivo'|'alerta'|'perigo'|'neutro'} [tom]
 * @param {Record<string, any>} [props] atributos a mais (role, id)
 * @returns {HTMLElement}
 */
export function faixa(conteudo, tom = 'neutro', props = {}) {
  return h('div', { class: tom === 'neutro' ? 'faixa' : `faixa faixa-${tom}`, ...props }, h('div', { class: 'faixa-texto' }, conteudo));
}

/**
 * O cabeçalho de uma tela: o caminho de volta, o único título da tela e uma
 * linha de apoio. O h1 recebe o foco na troca de tela (app.js), para o
 * leitor de tela anunciar onde a pessoa chegou.
 *
 * @param {object} opcoes
 * @param {string} opcoes.titulo
 * @param {{href: string, rotulo: string}} [opcoes.voltar]
 * @param {unknown} [opcoes.apoio] texto ou nós sob o título
 * @param {unknown} [opcoes.acoes] botões ao lado do título
 * @returns {HTMLElement}
 */
export function cabecalho({ titulo, voltar, apoio, acoes }) {
  return h('header', { class: 'cabeca' },
    voltar && h('a', { class: 'voltar', href: voltar.href }, icone('voltar'), voltar.rotulo),
    h('div', { class: 'cabeca-linha cabeca-titulo' }, h('h1', { tabindex: '-1' }, titulo), acoes && h('div', { class: 'cabeca-acoes' }, acoes)),
    apoio && h('div', { class: 'cabeca-apoio' }, apoio),
  );
}

/**
 * Uma seção de tela com título de grupo.
 * @param {string} titulo
 * @param {...unknown} filhos
 * @returns {HTMLElement}
 */
export function secao(titulo, ...filhos) {
  return h('section', { class: 'secao' }, h('h2', { class: 'secao-titulo' }, titulo), filhos);
}

/**
 * O estado vazio: uma frase que diz o que fazer para preencher a tela, e
 * opcionalmente a ação (ANGULO.md §7).
 * @param {string} frase
 * @param {HTMLElement} [acao]
 * @returns {HTMLElement}
 */
export function estadoVazio(frase, acao) {
  return h('div', { class: 'vazio' }, h('p', {}, frase), acao);
}

// ---------------------------------------------------------------- formulário

/**
 * Um campo de formulário: rótulo, controle, e ajuda ou erro, nesta ordem
 * (ANGULO.md §4.2). O erro ocupa o lugar da ajuda (`mostrarErros`).
 *
 * @param {object} opcoes
 * @param {string} opcoes.id o id do controle (o rótulo aponta para ele)
 * @param {string} opcoes.rotulo
 * @param {HTMLElement} opcoes.controle input, select ou textarea, com o mesmo `id` e um `name`
 * @param {string} [opcoes.ajuda] o que o app faz com o dado
 * @param {boolean} [opcoes.opcional]
 * @returns {HTMLElement}
 */
export function campo({ id, rotulo, controle, ajuda, opcional }) {
  const idDaAjuda = `${id}-ajuda`;
  controle.id = id;
  controle.setAttribute('aria-describedby', idDaAjuda);
  const nota = h('p', { class: 'campo-ajuda', id: idDaAjuda }, ajuda ?? '');
  nota.dataset.ajuda = ajuda ?? '';
  return h('div', { class: 'campo', dataset: { campo: controle.name || id } },
    h('label', { for: id }, rotulo, opcional && h('span', { class: 'campo-opcional' }, ' (opcional)')),
    controle,
    nota,
  );
}

/**
 * Mostra os erros de um formulário no lugar das ajudas e leva o foco ao
 * primeiro campo com erro. Campos sem erro voltam à ajuda.
 * @param {HTMLElement} formulario
 * @param {Record<string, string>} erros nome do campo -> o que fazer
 * @returns {boolean} true se havia erro
 */
export function mostrarErros(formulario, erros) {
  let primeiro = null;
  for (const bloco of formulario.querySelectorAll('.campo[data-campo]')) {
    const erro = erros[bloco.dataset.campo];
    const nota = bloco.querySelector('.campo-ajuda');
    const controle = bloco.querySelector('input, select, textarea');
    if (erro) {
      bloco.dataset.erro = '';
      if (nota) nota.textContent = erro;
      controle?.setAttribute('aria-invalid', 'true');
      primeiro ??= controle;
    } else {
      delete bloco.dataset.erro;
      if (nota) nota.textContent = nota.dataset.ajuda ?? '';
      controle?.removeAttribute('aria-invalid');
    }
  }
  primeiro?.focus();
  return primeiro !== null;
}

// ---------------------------------------------------------------- o que flutua

/** Os <dialog> abertos, para a troca de tela fechar todos de uma vez. */
const abertos = new Set();

/** Fecha toda folha e todo diálogo aberto. */
export function fecharFlutuantes() {
  for (const dialogo of [...abertos]) dialogo.close();
}

/**
 * Abre um <dialog> modal e o remove do documento ao fechar.
 * @param {HTMLDialogElement} dialogo
 * @returns {Promise<string>} resolve com o returnValue quando fecha
 */
function abrirModal(dialogo) {
  document.body.append(dialogo);
  abertos.add(dialogo);
  return new Promise((resolver) => {
    dialogo.addEventListener('close', () => {
      abertos.delete(dialogo);
      dialogo.remove();
      resolver(dialogo.returnValue);
    }, { once: true });
    dialogo.showModal();
  });
}

/**
 * Abre uma folha: um painel que sobe do pé da tela no celular e vira um
 * diálogo centrado na tela larga.
 *
 * @param {object} opcoes
 * @param {string} opcoes.titulo
 * @param {(fechar: (valor?: string) => void) => unknown} opcoes.conteudo recebe a função que fecha a folha
 * @returns {Promise<string>} resolve quando a folha fecha, com o valor passado a `fechar`
 */
export function abrirFolha({ titulo, conteudo }) {
  const dialogo = h('dialog', { class: 'folha', 'aria-label': titulo });
  const fechar = (valor = '') => dialogo.close(valor);
  dialogo.append(h('div', { class: 'folha-corpo' },
    h('div', { class: 'folha-cabeca' },
      h('h2', {}, titulo),
      botaoIcone({ icone: 'fechar', rotulo: 'Fechar', aoClicar: () => fechar() }),
    ),
    conteudo(fechar),
  ));
  return abrirModal(dialogo);
}

/**
 * Pede confirmação antes de uma ação que não tem volta.
 *
 * @param {object} opcoes
 * @param {string} opcoes.titulo a pergunta: "Remover Ana do revezamento?"
 * @param {string} opcoes.texto a consequência, em uma ou duas frases
 * @param {string} opcoes.rotulo o botão que confirma: verbo e objeto
 * @param {boolean} [opcoes.destrutivo] pinta o botão de perigo
 * @param {string} [opcoes.recusar] o botão que desiste, "Cancelar" por padrão; troque quando o
 *   rótulo de quem confirma também começa com "Cancelar" ("Manter ausência")
 * @returns {Promise<boolean>} true só se a pessoa confirmou
 */
export async function confirmar({ titulo, texto, rotulo, destrutivo = false, recusar = 'Cancelar' }) {
  const dialogo = h('dialog', { class: 'dialogo', 'aria-label': titulo });
  dialogo.append(h('div', { class: 'folha-corpo' },
    h('div', { class: 'folha-cabeca' }, h('h2', {}, titulo)),
    h('p', { class: 'corpo-texto' }, texto),
    h('div', { class: 'acoes' },
      botao({ rotulo, peso: destrutivo ? 'destrutivo' : 'primario', aoClicar: () => dialogo.close('sim') }),
      // Cancelar é o primeiro foco de um diálogo destrutivo: Enter não apaga nada.
      h('button', { class: 'botao botao-secundario', type: 'button', autofocus: destrutivo, onclick: () => dialogo.close() }, recusar),
    ),
  ));
  return (await abrirModal(dialogo)) === 'sim';
}

/** Quanto tempo um aviso fica na tela, em milissegundos. */
const DURACAO_DO_AVISO = 4000;

/** O temporizador do aviso em exibição. */
let temporizadorDoAviso = null;

/**
 * Mostra um aviso passageiro ("Sábado, 5 de dezembro: Ana."). A região tem
 * aria-live, então o leitor de tela o anuncia sem tirar o foco de onde está.
 * Só um aviso por vez: o novo substitui o anterior.
 * @param {string} mensagem
 */
export function avisar(mensagem) {
  const regiao = document.getElementById('avisos');
  if (!regiao) return;
  clearTimeout(temporizadorDoAviso);
  regiao.replaceChildren(h('p', { class: 'aviso' }, mensagem));
  temporizadorDoAviso = setTimeout(() => regiao.replaceChildren(), DURACAO_DO_AVISO);
}
