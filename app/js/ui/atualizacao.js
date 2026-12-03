/**
 * atualizacao.js — a troca de versão do app, à vista de quem usa.
 *
 * O service worker (sw.js) baixa a versão nova em segundo plano e, por
 * padrão, só a deixa assumir quando nenhuma tela da antiga está aberta. Num
 * app instalado isso quer dizer "tire o app dos recentes e abra duas vezes",
 * o que ninguém adivinha (visto em 2026-12-02: uma publicação pareceu não ter
 * chegado). Este módulo acompanha o registro do service worker e diz quando
 * há uma versão baixada à espera; a tela oferece "Atualizar agora".
 *
 * O QUE "ATUALIZAR AGORA" FAZ
 * ---------------------------
 * Manda a versão à espera assumir e recarrega a página quando ela assume.
 * Nada da escala é tocado: a versão é só código e assets, e a escala fica no
 * IndexedDB.
 *
 * A página nunca recarrega sozinha: só depois de um pedido de quem usa. A
 * primeira instalação do service worker também troca o controlador da
 * página, e ali não há o que recarregar.
 */

/** As mensagens que o sw.js entende. */
const PEDIDO_ASSUMIR = 'assumir';
const PEDIDO_VERSAO = 'versao';

/** Quanto esperar a resposta do service worker sobre a versão, em ms. */
const ESPERA_DA_VERSAO = 2000;

/** O registro do service worker desta página, depois de `iniciarAtualizacao`. */
let registro = null;

/**
 * Resolve quando o registro do service worker respondeu (ou falhou, ou não
 * existe). Antes disso ninguém sabe se há versão à espera.
 */
let registroConhecido = Promise.resolve();

/** Quem a tela pediu para avisar quando aparece uma versão à espera. */
let avisarMudanca = () => {};

/** Verdadeiro depois de "Atualizar agora": a troca de controlador recarrega. */
let recarregarAoTrocar = false;

/**
 * Diz se há uma versão nova baixada, à espera de assumir. Um service worker
 * à espera sem controlador na página é a primeira instalação, não uma
 * atualização.
 * @returns {boolean}
 */
export function haAtualizacao() {
  return Boolean(registro?.waiting && navigator.serviceWorker.controller);
}

/**
 * Acompanha um service worker em instalação e avisa quando ele termina de
 * baixar e fica à espera.
 * @param {ServiceWorker|null} instalando
 */
function acompanhar(instalando) {
  if (!instalando) return;
  instalando.addEventListener('statechange', () => {
    if (instalando.state === 'installed' && haAtualizacao()) avisarMudanca();
  });
}

/**
 * Registra o service worker e passa a acompanhar as versões novas. Uma falha
 * aqui não impede o uso: o app só não fica disponível offline.
 * @param {() => void} aoMudar chamado quando uma versão nova fica à espera
 */
export function iniciarAtualizacao(aoMudar) {
  if (!('serviceWorker' in navigator)) return;
  avisarMudanca = aoMudar;

  registroConhecido = navigator.serviceWorker.register('sw.js').then((novo) => {
    registro = novo;
    // Uma versão pode ter ficado à espera numa abertura anterior.
    if (haAtualizacao()) avisarMudanca();
    acompanhar(registro.installing);
    registro.addEventListener('updatefound', () => acompanhar(registro.installing));
  }).catch((erro) => console.warn('Service worker não registrado:', erro));

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregarAoTrocar) location.reload();
  });

  // O navegador só procura versão nova quando a página é aberta. Um app
  // instalado passa dias em segundo plano sem ser "aberto"; por isso a
  // procura se repete a cada volta para a frente. Sem rede, falha em silêncio.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) registro?.update().catch(() => {});
  });
}

/**
 * Diz se há versão à espera, esperando antes o registro do service worker
 * responder. `haAtualizacao` responde na hora, e logo depois de abrir o app
 * a resposta dela ainda pode ser um "não" por falta de informação.
 *
 * Só enxerga a versão que JÁ estava baixada quando o app abriu. Uma versão
 * publicada agora leva alguns segundos para baixar, e esta pergunta não
 * espera por isso.
 * @returns {Promise<boolean>}
 */
export async function atualizacaoPendenteAoAbrir() {
  await registroConhecido;
  return haAtualizacao();
}

/**
 * Manda a versão à espera assumir. A página recarrega quando ela assume.
 */
export function aplicarAtualizacao() {
  if (!haAtualizacao()) return;
  recarregarAoTrocar = true;
  registro.waiting.postMessage(PEDIDO_ASSUMIR);
}

/**
 * Procura uma versão nova agora e espera o download dela terminar.
 * @returns {Promise<'nova'|'em_dia'|'indisponivel'>} "indisponivel" quando
 *   não há service worker ou a rede não respondeu
 */
export async function procurarAtualizacao() {
  if (!registro) return 'indisponivel';
  try {
    await registro.update();
  } catch {
    return 'indisponivel';
  }

  // Achou: espera a instalação acabar (bem ou mal) antes de responder.
  const instalando = registro.installing;
  if (instalando) {
    await new Promise((resolver) => {
      const conferir = () => {
        if (instalando.state !== 'installing') resolver();
      };
      instalando.addEventListener('statechange', conferir);
      conferir();
    });
  }
  return haAtualizacao() ? 'nova' : 'em_dia';
}

/**
 * Pergunta ao service worker que controla a página qual é a versão dele: o
 * carimbo de tools/carimbar_sw.mjs, que muda quando qualquer arquivo do app
 * muda.
 * @returns {Promise<string|null>} null sem service worker ou sem resposta
 */
export function versaoEmUso() {
  const controlador = navigator.serviceWorker?.controller;
  if (!controlador) return Promise.resolve(null);
  return new Promise((resolver) => {
    const canal = new MessageChannel();
    const desistir = setTimeout(() => resolver(null), ESPERA_DA_VERSAO);
    canal.port1.onmessage = (evento) => {
      clearTimeout(desistir);
      resolver(typeof evento.data === 'string' ? evento.data : null);
    };
    controlador.postMessage(PEDIDO_VERSAO, [canal.port2]);
  });
}
