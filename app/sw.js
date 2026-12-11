/* sw.js — guarda o Sobreavisado no aparelho, para ele abrir sem rede.
 *
 * Quem está de sobreaviso precisa da escala na hora, inclusive num lugar sem
 * sinal. Por isso a resposta vem SEMPRE da cópia guardada, sem esperar a rede
 * (uma rede fraca que não responde é pior que rede nenhuma), e a rede só é
 * consultada na instalação de uma versão nova.
 *
 * Uma versão é o conjunto inteiro de arquivos: todos entram juntos num cache
 * com o nome da versão, ou nenhum entra. Assim um app.js novo nunca encontra
 * um módulo velho. A versão nova é baixada em segundo plano e assume na
 * próxima abertura do app, ou antes, pelo botão "Atualizar agora".
 *
 * VERSAO, ARQUIVOS e FORA_DO_APP são CARIMBADOS por tools/carimbar_sw.mjs,
 * que lê a pasta app/: não edite o bloco entre as marcas.
 *
 * A escala não passa por aqui: ela fica no IndexedDB e sincroniza com a API
 * do GitHub, que é de outra origem e não é interceptada. O APK do widget
 * (widget/) fica fora do cache: é baixado uma vez, por quem quer. As pastas
 * de FORA_DO_APP (a página de prova da passkey, prova/) não são o app: o
 * service worker não as guarda nem as responde, e o que se pede a elas,
 * inclusive a navegação, vai à rede. */

/* carimbo:inicio */
const VERSAO = "7db60f2ddc94e9fa";
const ARQUIVOS = [
  "./",
  "assets/angulo.css",
  "assets/fonts/angulo-display-600.woff2",
  "assets/icones.svg",
  "css/aparencia.css",
  "css/app.css",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "icones/icone-maskable-512.png",
  "index.html",
  "js/app.js",
  "js/dados/armazem.js",
  "js/dados/cripto.js",
  "js/dados/github.js",
  "js/dados/sincronia.js",
  "js/dominio/acessos.js",
  "js/dominio/assinatura.js",
  "js/dominio/ausencias.js",
  "js/dominio/base64.js",
  "js/dominio/contatos.js",
  "js/dominio/convite.js",
  "js/dominio/datas.js",
  "js/dominio/edicao.js",
  "js/dominio/escala.js",
  "js/dominio/feriados.js",
  "js/dominio/hora.js",
  "js/dominio/identidades.js",
  "js/dominio/justica.js",
  "js/dominio/mensagens.js",
  "js/dominio/mesclagem.js",
  "js/dominio/pdf.js",
  "js/dominio/pedidos.js",
  "js/dominio/plantao.js",
  "js/dominio/propostas.js",
  "js/dominio/rascunho.js",
  "js/dominio/textos.js",
  "js/dominio/vinculos.js",
  "js/equipes.js",
  "js/estado.js",
  "js/ui/acesso.js",
  "js/ui/atualizacao.js",
  "js/ui/ausencia.js",
  "js/ui/componentes.js",
  "js/ui/decisao.js",
  "js/ui/dia.js",
  "js/ui/dom.js",
  "js/ui/emitidos.js",
  "js/ui/exportar.js",
  "js/ui/feriado.js",
  "js/ui/gesto.js",
  "js/ui/hora.js",
  "js/ui/justica.js",
  "js/ui/licenca.js",
  "js/ui/menu.js",
  "js/ui/pedido.js",
  "js/ui/permissoes.js",
  "js/ui/pessoa.js",
  "js/ui/planilha.js",
  "js/ui/preferencias.js",
  "js/ui/proposta.js",
  "js/ui/sincronia.js",
  "js/ui/telas/agora.js",
  "js/ui/telas/ajustes.js",
  "js/ui/telas/ausencias.js",
  "js/ui/telas/conexao.js",
  "js/ui/telas/construtor.js",
  "js/ui/telas/mes.js",
  "js/ui/telas/passar.js",
  "js/ui/telas/pedido.js",
  "js/ui/telas/pessoas.js",
  "js/ui/telas/proposta.js",
  "js/ui/vinculo.js",
  "manifest.webmanifest",
  "tema.js",
];
const FORA_DO_APP = ["prova/"];
/* carimbo:fim */

const CACHE = `sobreavisado-${VERSAO}`;

/** O caminho da pasta do app, de onde partem as pastas de FORA_DO_APP. */
const RAIZ_DO_APP = new URL("./", self.location).pathname;

/** Diz se um caminho é de uma pasta de FORA_DO_APP, com ou sem a barra do fim. */
function foraDoApp(caminho) {
  if (!caminho.startsWith(RAIZ_DO_APP)) return false;
  const relativo = caminho.slice(RAIZ_DO_APP.length);
  return FORA_DO_APP.some((pasta) => relativo === pasta.slice(0, -1) || relativo.startsWith(pasta));
}

self.addEventListener("install", (evento) => {
  // cache: "no-cache" faz o navegador revalidar com o servidor em vez de
  // confiar no cache HTTP: a versão nova não pode ser montada com um arquivo
  // velho que ainda não expirou.
  evento.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(ARQUIVOS.map((url) => new Request(url, { cache: "no-cache" })))));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(caches.keys()
    .then((nomes) => Promise.all(nomes
      .filter((nome) => nome.startsWith("sobreavisado-") && nome !== CACHE)
      .map((nome) => caches.delete(nome))))
    .then(() => self.clients.claim()));
});

// O que a página pede (js/ui/atualizacao.js): que a versão à espera assuma
// já, ou qual é a versão deste service worker.
self.addEventListener("message", (evento) => {
  if (evento.data === "assumir") self.skipWaiting();
  if (evento.data === "versao") evento.ports[0]?.postMessage(VERSAO);
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  const url = new URL(pedido.url);
  if (pedido.method !== "GET" || url.origin !== self.location.origin) return;
  // O que não é o app vai à rede: nem o cache, nem o index.html do app.
  if (foraDoApp(url.pathname)) return;

  evento.respondWith(caches.open(CACHE).then(async (cache) => {
    // Uma navegação (abrir o app, recarregar) é sempre o index.html.
    const guardado = pedido.mode === "navigate"
      ? await cache.match("index.html")
      : await cache.match(pedido, { ignoreSearch: true });
    // Fora do cache só fica o que não é do app; aí a rede responde, se houver.
    return guardado ?? fetch(pedido);
  }));
});
