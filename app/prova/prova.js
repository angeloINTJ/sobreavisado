/**
 * prova.js — a página de prova da passkey, fora do app.
 *
 * POR QUE EXISTE
 * --------------
 * A 0.4.0 vai pedir a passkey do celular a cada gravação. Antes de construir
 * isso, esta página prova nos celulares de verdade o que o app vai usar, nos
 * itens 1 a 13 (ITENS):
 *   - que o celular confirma com digital, rosto ou senha;
 *   - que a passkey ES256 nasce com o rpId do app e entrega a chave por
 *     getPublicKey, e que outro domínio é recusado;
 *   - que a asserção traz UP e UV e confere neste navegador, com
 *     ../js/dominio/assinatura.js, o mesmo módulo que o app vai usar;
 *   - que a passkey continua lá depois de fechar o navegador;
 *   - o get no toque e depois de uma espera, e em modo avião;
 *   - o nome e a mensagem do erro do cancelamento;
 *   - as chaves de software da recuperação e do convite;
 *   - o tamanho do link pessoal, mandado pelo WhatsApp.
 *
 * O Safari só pede a digital no gesto de quem toca. O primeiro toque do
 * passo 2 calcula o desafio no toque, com as esperas do WebCrypto, como o app
 * vai fazer, e o item 7 diz se o celular aceita isso; os outros pedidos usam
 * um desafio pronto antes do toque (`prontos`), para a prova não perder o
 * gesto e deixar de medir o resto. Cada pedido da digital tem o seu toque.
 *
 * O QUE ELA NÃO FAZ
 * -----------------
 * Não toca na escala nem nos dados do app. Os resultados ficam só neste
 * aparelho, no localStorage (CHAVE_LOCAL), e a chave do item 11 num IndexedDB
 * próprio (BANCO). O relatório sai só por "Copiar o resultado", e o link de
 * exemplo só pelo botão do WhatsApp, sem segredo real. A política de
 * segurança da página só deixa falar com a própria origem.
 *
 * A passkey de teste tem um user.id fixo de 18 bytes (ID_DO_USUARIO): os das
 * pessoas terão 16 (o SHA-256 truncado), e nenhum coincide com ele. Refazer a
 * prova substitui a passkey, em vez de empilhar.
 *
 * Os resultados ficam separados por modo (a aba do navegador e o app da tela
 * de início): no Android os dois dividem o armazenamento, e a prova de cada um
 * vale à parte. O service worker do app não guarda nem responde esta pasta
 * (FORA_DO_APP, tools/carimbar_sw.mjs).
 */
import { conferirChave, conferirPasskey, desafio, lerAutenticador, lerCliente, resumo } from '../js/dominio/assinatura.js';
import { deBase64Url, paraBase64Url } from '../js/dominio/base64.js';
import { h, preencher } from '../js/ui/dom.js';

/** Onde os resultados ficam guardados, só neste aparelho. */
const CHAVE_LOCAL = 'sobreavisado-prova:1';
/** A abertura que criou a passkey, na sessão desta aba: diz se a conferência do passo 3 veio de uma sessão nova. */
const CHAVE_DA_SESSAO = 'sobreavisado-prova:sessao';
/** O IndexedDB da chave não extraível do item 11, separado do banco do app. */
const BANCO = 'sobreavisado-prova';

const ID_DO_USUARIO = new TextEncoder().encode('sobreavisado/prova');
const ID_DO_CONTROLE = new TextEncoder().encode('sobreavisado/prova/dominio-errado');
const NOME_DA_PASSKEY = 'Prova do Sobreavisado';
/** A "escala" dos desafios da prova: nenhuma escala de verdade tem este nome. */
const ESCALA = 'prova-da-passkey';

/** A espera do item 7, depois do fetch. */
const ESPERA = 2000;
/** Quanto esperar a rede responder, em ms. */
const LIMITE_DA_REDE = 5000;
/** Quanto tempo o celular espera a digital. */
const TEMPO_DA_DIGITAL = 120000;

const P256 = { name: 'ECDSA', namedCurve: 'P-256' };
const ES256 = { name: 'ECDSA', hash: 'SHA-256' };

/** Os itens da prova, com o nome que vai na lista e no relatório. */
const ITENS = [
  [1, 'O celular confirma com digital, rosto ou senha'],
  [2, 'Criar a passkey ES256'],
  [3, 'Recusar a passkey de outro domínio'],
  [4, 'Assinar com a digital'],
  [5, 'Conferir a assinatura neste navegador'],
  [6, 'Achar a passkey depois de reabrir'],
  [7, 'Assinar no toque e depois de uma espera'],
  [8, 'Assinar em modo avião'],
  [9, 'Cancelar o pedido da digital'],
  [10, 'Chave de recuperação'],
  [11, 'Segredo do convite e chave guardada'],
  [12, 'Link de exemplo pelo WhatsApp'],
  [13, 'Resultado só por Copiar'],
];

const PALAVRA = { passou: 'passou', falhou: 'falhou', 'nao-se-aplica': 'não se aplica', falta: 'falta' };
const TOM_DO_SELO = { passou: 'selo selo-positivo', falhou: 'selo selo-perigo', 'nao-se-aplica': 'selo', falta: 'selo selo-alerta' };

/**
 * O sistema e o aparelho pelos Client Hints do Chrome: o user agent do
 * Chrome no Android é reduzido ("Android 10; K") e não diz a versão de
 * verdade. No Safari não há, e o user agent já diz a versão do iOS.
 */
let sistema = '';

async function lerSistema() {
  try {
    const dados = await navigator.userAgentData?.getHighEntropyValues?.(['platform', 'platformVersion', 'model']);
    if (dados) sistema = [dados.platform, dados.platformVersion, dados.model && `(${dados.model})`].filter(Boolean).join(' ');
  } catch {
    sistema = '';
  }
}

/** Esta abertura da página: o item 6 exige uma abertura depois da que criou a passkey. */
const CARGA = paraBase64Url(crypto.getRandomValues(new Uint8Array(9)));

/** O modo em que a página está: a aba do navegador ou o app da tela de início. */
const MODO = (() => {
  const exibicao = ['fullscreen', 'standalone', 'minimal-ui'].find((valor) => matchMedia(`(display-mode: ${valor})`).matches) ?? 'browser';
  const tela = navigator.standalone === true || exibicao !== 'browser';
  return { chave: tela ? 'tela-de-inicio' : 'aba', nome: tela ? 'app da tela de início' : 'aba do navegador', standalone: navigator.standalone, exibicao };
})();

// ------------------------------------------------------------- o que se guarda

/** Tudo o que a prova guardou neste aparelho: `modos[modo]` e `chegada` (o link de exemplo que voltou). */
let tudo = lerTudo();
/** Falso quando o navegador não guardou o último resultado (modo anônimo, sem espaço). */
let guardou = true;

function lerTudo() {
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE_LOCAL));
    return lido && typeof lido === 'object' ? lido : {};
  } catch {
    return {};
  }
}

function guardar() {
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(tudo));
    guardou = true;
  } catch {
    guardou = false;
  }
}

/** O que a prova guardou para o modo desta abertura. */
function doModo() {
  if (typeof tudo.modos !== 'object' || tudo.modos === null) tudo.modos = {};
  const modo = tudo.modos[MODO.chave];
  if (typeof modo !== 'object' || modo === null || typeof modo.itens !== 'object' || modo.itens === null) tudo.modos[MODO.chave] = { itens: {} };
  return tudo.modos[MODO.chave];
}

/** Anota o resultado de um item, guarda e redesenha (guardar antes de mostrar). */
function registrar(numero, estado, detalhe) {
  doModo().itens[numero] = { estado, detalhe };
  guardar();
  atualizar();
}

/** O resultado de um item: o anotado, ou "falta". O item 12 junta o link deste modo e a chegada, que é de todos. */
function estadoDoItem(numero) {
  const modo = doModo();
  if (numero !== 12) return modo.itens[numero] ?? { estado: 'falta', detalhe: '' };
  if (MODO.chave !== 'aba') return { estado: 'nao-se-aplica', detalhe: 'o link de exemplo se confere na aba do navegador' };
  const pessoal = modo.exemplo ? `o link pessoal teria ${formatar(modo.exemplo.pessoal)} caracteres` : '';
  if (tudo.chegada) return { estado: tudo.chegada.estado, detalhe: [tudo.chegada.detalhe, pessoal].filter(Boolean).join('; ') };
  return { estado: 'falta', detalhe: pessoal && `${pessoal}; falta mandar o de exemplo pelo WhatsApp e tocar nele` };
}

/** A passkey de teste deste modo: `{id, spki, transportes, carga}`, ou null. */
function credencial() {
  return doModo().credencial ?? null;
}

// ------------------------------------------------------------------- miudezas

const bytes = (buffer) => new Uint8Array(buffer);
const formatar = (numero) => numero.toLocaleString('pt-BR');
const zeroOuUm = (valor) => (valor ? '1' : '0');
const esperar = (ms) => new Promise((resolver) => { setTimeout(resolver, ms); });

/** "Nome: mensagem" de um erro, numa linha. */
function nomeEMensagem(erro) {
  const nome = erro?.name || 'Erro';
  const mensagem = String(erro?.message ?? erro ?? '').replace(/\s+/g, ' ').trim();
  return mensagem ? `${nome}: ${mensagem.slice(0, 240)}` : nome;
}

/** "3", "3 e 8", "6, 8 e 9". */
function listar(numeros) {
  return numeros.length < 2 ? numeros.join('') : `${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}`;
}

function iguais(a, b) {
  return a.length === b.length && a.every((valor, indice) => valor === b[indice]);
}

/** O mesmo base64url com um byte trocado. */
function trocarUmByte(texto, indice) {
  const lidos = deBase64Url(texto);
  lidos[indice] ^= 0x01;
  return paraBase64Url(lidos);
}

/** O domínio de cima do endereço (angelointj.github.io → github.io), ou null quando não há. */
function dominioDeCima(host) {
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':')) return null;
  return host.slice(host.indexOf('.') + 1);
}

/** Um GET à própria página, com limite de tempo: para ver se a rede responde. */
async function buscarAqui(rotulo) {
  const controle = new AbortController();
  const desistir = setTimeout(() => controle.abort(), LIMITE_DA_REDE);
  try {
    await fetch(`./?${rotulo}=${Date.now()}`, { cache: 'no-store', signal: controle.signal });
  } finally {
    clearTimeout(desistir);
  }
}

/** O desafio de uma prova, calculado com o domínio do app, como o app vai fazer no toque. */
async function desafioDaProva(tipo) {
  const nucleo = { prova: tipo, carga: CARGA, t: Date.now() };
  return desafio({ escala: ESCALA, tipo, itens: [[`prova/${tipo}`, await resumo(nucleo)]] });
}

function opcoesDeCriar(rpId, usuario, nome, challenge) {
  return {
    publicKey: {
      rp: { id: rpId, name: 'Sobreavisado' },
      user: { id: usuario, name: nome, displayName: nome },
      challenge,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required', authenticatorAttachment: 'platform' },
      attestation: 'none',
      timeout: TEMPO_DA_DIGITAL,
      extensions: { credProps: true },
    },
  };
}

/** As opções do get: com a passkey guardada, ou sem lista (o get descobrível). */
function opcoesDePegar(challenge, guardada) {
  const lista = guardada
    ? { allowCredentials: [{ type: 'public-key', id: deBase64Url(guardada.id), ...(guardada.transportes?.length ? { transports: guardada.transportes } : {}) }] }
    : {};
  return { publicKey: { challenge, rpId: location.hostname, userVerification: 'required', timeout: TEMPO_DA_DIGITAL, ...lista } };
}

/** A assinatura de passkey do formato 4 a partir da asserção do navegador. */
function assinaturaDe(assercao) {
  const resposta = assercao.response;
  return {
    tipo: 'prova',
    credencial: paraBase64Url(bytes(assercao.rawId)),
    autenticador: paraBase64Url(bytes(resposta.authenticatorData)),
    cliente: paraBase64Url(bytes(resposta.clientDataJSON)),
    assinatura: paraBase64Url(bytes(resposta.signature)),
  };
}

function conferirAqui(ass, chave, esperado) {
  return conferirPasskey({ ass, chave, desafio: esperado, rpId: location.hostname, origem: location.origin });
}

/** As bandeiras de cópia da passkey, em palavras. */
function sincronia({ be, bs }) {
  if (be) return bs ? 'BE 1, BS 1: sincronizada' : 'BE 1, BS 0: pode sincronizar, ainda não sincronizou';
  return bs ? 'BE 0, BS 1: incoerente' : 'BE 0, BS 0: presa a este aparelho';
}

// ------------------------------------------------------------ IndexedDB (item 11)

function abrirBanco() {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('chaves');
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
  });
}

async function noBanco(modo, fazer) {
  const banco = await abrirBanco();
  try {
    return await new Promise((resolver, rejeitar) => {
      const transacao = banco.transaction('chaves', modo);
      const pedido = fazer(transacao.objectStore('chaves'));
      transacao.oncomplete = () => resolver(pedido.result);
      transacao.onerror = () => rejeitar(transacao.error);
      transacao.onabort = () => rejeitar(transacao.error);
    });
  } finally {
    banco.close();
  }
}

const guardarChave = (nome, valor) => noBanco('readwrite', (loja) => loja.put(valor, nome));
const lerChave = (nome) => noBanco('readonly', (loja) => loja.get(nome));

// -------------------------------------------------------------------- os itens

/** Item 1. */
async function provaDoSuporte() {
  if (typeof window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
    registrar(1, 'falhou', 'este navegador não tem a WebAuthn');
    return;
  }
  try {
    const disponivel = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    registrar(1, disponivel ? 'passou' : 'falhou', `isUserVerifyingPlatformAuthenticatorAvailable deu ${disponivel}`);
  } catch (erro) {
    registrar(1, 'falhou', `isUserVerifyingPlatformAuthenticatorAvailable deu ${nomeEMensagem(erro)}`);
  }
}

/** Item 2: confere a passkey criada e a guarda para os outros passos. */
async function provaDaCriacao(criada, esperado) {
  const resposta = criada.response;
  const faltam = ['getPublicKey', 'getPublicKeyAlgorithm', 'getAuthenticatorData'].filter((metodo) => typeof resposta[metodo] !== 'function');
  if (faltam.length) {
    registrar(2, 'falhou', `a passkey nasceu, mas falta ${faltam.join(', ')} na resposta: o app precisaria ler a chave do COSE`);
    return;
  }
  let autenticador;
  let cliente;
  try {
    autenticador = lerAutenticador(resposta.getAuthenticatorData());
    cliente = lerCliente(resposta.clientDataJSON);
  } catch (erro) {
    registrar(2, 'falhou', `a resposta do create não se lê: ${nomeEMensagem(erro)}`);
    return;
  }
  const alg = resposta.getPublicKeyAlgorithm();
  const chave = resposta.getPublicKey();
  const spki = chave ? bytes(chave) : null;
  const id = bytes(criada.rawId);
  const transportes = typeof resposta.getTransports === 'function' ? resposta.getTransports() : [];
  const rk = criada.getClientExtensionResults?.().credProps?.rk;
  const rpIdCerto = iguais(autenticador.rpIdHash, bytes(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(location.hostname))));
  const clienteCerto = cliente.type === 'webauthn.create' && cliente.challenge === paraBase64Url(esperado) && cliente.origin === location.origin;
  const passou = alg === -7 && spki?.length === 91 && autenticador.up && autenticador.uv && rpIdCerto && clienteCerto;
  const detalhe = [
    `alg ${alg}`,
    `SPKI ${spki ? `${spki.length} B` : 'nula'}`,
    `UP ${zeroOuUm(autenticador.up)}, UV ${zeroOuUm(autenticador.uv)}`,
    sincronia(autenticador),
    `id ${id.length} B (${paraBase64Url(id).length} caracteres)`,
    `transportes ${transportes.join(', ') || 'nenhum'}`,
    `rk ${rk ?? 'sem resposta'}`,
    `anexo ${criada.authenticatorAttachment ?? 'sem resposta'}`,
    rpIdCerto ? '' : 'o rpIdHash não é o deste endereço',
    clienteCerto ? '' : `o clientDataJSON diz type ${cliente.type} e origin ${cliente.origin}`,
  ].filter(Boolean).join('; ');
  if (passou) {
    doModo().credencial = { id: paraBase64Url(id), spki: paraBase64Url(spki), transportes, carga: CARGA };
    try {
      sessionStorage.setItem(CHAVE_DA_SESSAO, CARGA);
    } catch {
      // Sem sessionStorage, o passo 3 só não sabe dizer se a sessão é nova.
    }
  }
  registrar(2, passou ? 'passou' : 'falhou', detalhe);
}

/** Item 3: o controle negativo. O domínio de cima tem de dar SecurityError. */
async function provaDoOutroDominio() {
  const cima = dominioDeCima(location.hostname);
  if (!cima) {
    registrar(3, 'nao-se-aplica', `${location.hostname} não tem domínio de cima`);
    return;
  }
  try {
    await navigator.credentials.create(opcoesDeCriar(cima, ID_DO_CONTROLE, `${NOME_DA_PASSKEY} (domínio errado)`, await desafioDaProva('controle')));
    registrar(3, 'falhou', `o navegador aceitou criar uma passkey para ${cima}: apague-a no gerenciador de senhas (veja Depois da prova)`);
  } catch (erro) {
    registrar(3, erro?.name === 'SecurityError' ? 'passou' : 'falhou', `rp.id ${cima} deu ${nomeEMensagem(erro)}`);
  }
}

/** Item 10: a chave de recuperação. */
async function provaDaRecuperacao() {
  try {
    const esperado = await desafioDaProva('recuperacao');
    const par = await crypto.subtle.generateKey(P256, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', par.privateKey);
    const spki = bytes(await crypto.subtle.exportKey('spki', par.publicKey));
    const importada = await crypto.subtle.importKey('jwk', jwk, P256, false, ['sign']);
    const ass = { tipo: 'raiz', chave: 'recuperacao', assinatura: paraBase64Url(bytes(await crypto.subtle.sign(ES256, importada, esperado))) };
    const confere = await conferirChave({ ass, chave: spki, desafio: esperado });
    const trocada = await conferirChave({ ass: { ...ass, assinatura: trocarUmByte(ass.assinatura, 10) }, chave: spki, desafio: esperado });
    registrar(10, confere && !trocada ? 'passou' : 'falhou', [
      `gerar, exportar a JWK, importar de volta, assinar e conferir: ${confere ? 'confere' : 'não confere'}`,
      `com um byte trocado: ${trocada ? 'confere (devia recusar)' : 'recusada'}`,
      `o d tem ${jwk.d?.length ?? 0} caracteres`,
    ].join('; '));
  } catch (erro) {
    registrar(10, 'falhou', `a chave de recuperação deu ${nomeEMensagem(erro)}`);
  }
}

/** A chave privada do convite a partir do escalar d, com x e y tirados da SPKI. */
function importarSegredo(d, spki) {
  const jwk = { kty: 'EC', crv: 'P-256', d, x: paraBase64Url(spki.subarray(27, 59)), y: paraBase64Url(spki.subarray(59, 91)) };
  return crypto.subtle.importKey('jwk', jwk, P256, false, ['sign']);
}

/** Item 11, a primeira parte: o segredo do convite, e uma chave não extraível guardada no IndexedDB. */
async function provaDoConvite() {
  try {
    const esperado = await desafioDaProva('registro');
    const par = await crypto.subtle.generateKey(P256, true, ['sign', 'verify']);
    const { d } = await crypto.subtle.exportKey('jwk', par.privateKey);
    const spki = bytes(await crypto.subtle.exportKey('spki', par.publicKey));
    const doSegredo = await importarSegredo(d, spki);
    const ass = { tipo: 'registro', chave: 'convite', assinatura: paraBase64Url(bytes(await crypto.subtle.sign(ES256, doSegredo, esperado))) };
    const confere = await conferirChave({ ass, chave: spki, desafio: esperado });

    // O d com a SPKI de outra chave: o app vai conferir assinando e verificando, caso a importação aceite.
    const outra = bytes(await crypto.subtle.exportKey('spki', (await crypto.subtle.generateKey(P256, true, ['sign'])).publicKey));
    let misturado;
    try {
      const errada = await importarSegredo(d, outra);
      const assErrada = { ...ass, assinatura: paraBase64Url(bytes(await crypto.subtle.sign(ES256, errada, esperado))) };
      misturado = await conferirChave({ ass: assErrada, chave: outra, desafio: esperado })
        ? 'a importação aceitou, e a assinatura conferiu com a outra chave'
        : 'a importação aceitou, e só a conferência recusou';
    } catch (erro) {
      misturado = `a importação recusou (${erro?.name ?? 'Erro'})`;
    }

    const guardada = await crypto.subtle.generateKey(P256, false, ['sign', 'verify']);
    let exporta;
    try {
      await crypto.subtle.exportKey('jwk', guardada.privateKey);
      exporta = 'exportou (devia recusar)';
    } catch (erro) {
      exporta = `não exporta (${erro?.name ?? 'Erro'})`;
    }
    await guardarChave(MODO.chave, { privada: guardada.privateKey, publica: guardada.publicKey, carga: CARGA });

    const passou = confere && exporta.startsWith('não exporta');
    const detalhe = `d com x e y da SPKI: ${confere ? 'assina e confere' : 'não confere'}; d com a SPKI de outra chave: ${misturado}; a chave não extraível ${exporta} e foi guardada no IndexedDB`;
    doModo().convite = { passou, detalhe };
    registrar(11, passou ? 'falta' : 'falhou', passou ? `${detalhe}; falta relê-la depois de reabrir (passo 3)` : detalhe);
  } catch (erro) {
    doModo().convite = { passou: false, detalhe: `o segredo do convite deu ${nomeEMensagem(erro)}` };
    registrar(11, 'falhou', doModo().convite.detalhe);
  }
}

/** Item 11, a segunda parte: a chave do IndexedDB, relida numa abertura nova, ainda assina. */
async function provaDaChaveGuardada() {
  const antes = doModo().convite ?? { passou: false, detalhe: 'o passo 1 não chegou ao segredo do convite' };
  try {
    const guardada = await lerChave(MODO.chave);
    if (!guardada?.privada) {
      registrar(11, 'falhou', `${antes.detalhe}; depois de reabrir, a chave do IndexedDB tinha sumido`);
      return;
    }
    const esperado = await desafioDaProva('guardada');
    const ass = { tipo: 'selo', chave: 'servico', assinatura: paraBase64Url(bytes(await crypto.subtle.sign(ES256, guardada.privada, esperado))) };
    const spki = bytes(await crypto.subtle.exportKey('spki', guardada.publica));
    const confere = await conferirChave({ ass, chave: spki, desafio: esperado });
    const mesma = guardada.carga === CARGA ? ' (na mesma abertura)' : ', relida numa abertura nova,';
    registrar(11, antes.passou && confere ? 'passou' : 'falhou', `${antes.detalhe}; a chave do IndexedDB${mesma} ${confere ? 'assina e confere' : 'não confere'}`);
  } catch (erro) {
    registrar(11, 'falhou', `${antes.detalhe}; reler a chave do IndexedDB deu ${nomeEMensagem(erro)}`);
  }
}

/**
 * O link pessoal de exemplo (item 12): o formato do link da 0.4.0, com os
 * tamanhos medidos aqui (o id da passkey, o clientDataJSON, o
 * authenticatorData e o DER) e enchimento no lugar de cada valor. Nada nele
 * é segredo. Ele aponta para esta página, com o tamanho total na frente (um
 * link cortado ainda diz quanto devia ter) e o resumo do código atrás.
 */
async function montarExemplo(tamanhos) {
  const encher = async (rotulo, quantos) => {
    const saida = new Uint8Array(quantos);
    for (let posicao = 0, bloco = 0; posicao < quantos; bloco += 1) {
      const parte = bytes(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${rotulo}/${bloco}`)));
      saida.set(parte.subarray(0, quantos - posicao), posicao);
      posicao += parte.length;
    }
    return paraBase64Url(saida);
  };
  const agora = Date.now();
  const app = new URL('../', location.href).href;
  const dados = {
    v: 2,
    dono: 'dono-de-exemplo',
    repo: 'repositorio-de-exemplo',
    caminho: 'escala.json',
    token: `github_pat_${'X'.repeat(82)}`,
    chave: await encher('chave', 32),
    app,
    raiz: await encher('raiz', 32),
    convite: {
      pessoa: 'pessoaExempl',
      chave: await encher('spki', 91),
      emitido: agora,
      vence: agora + 72 * 60 * 60 * 1000,
      ass: {
        convite: {
          tipo: 'convite',
          credencial: await encher('credencial', tamanhos.id),
          autenticador: await encher('autenticador', tamanhos.autenticador),
          cliente: await encher('cliente', tamanhos.cliente),
          assinatura: await encher('assinatura', tamanhos.assinatura),
        },
      },
    },
    segredo: await encher('segredo', 32),
  };
  const codigo = paraBase64Url(new TextEncoder().encode(JSON.stringify(dados)));
  const soma = await resumo(codigo);
  const inicio = `${location.origin}${location.pathname}#exemplo=`;
  let link = `${inicio}0.${codigo}.${soma}`;
  // O tamanho vai dentro do próprio link: acerta-se até ele parar de mudar.
  for (let tentativa = 0; tentativa < 4 && Number(link.slice(inicio.length, link.indexOf('.', inicio.length))) !== link.length; tentativa += 1) {
    link = `${inicio}${link.length}.${codigo}.${soma}`;
  }
  doModo().exemplo = { link, pessoal: `${app}#convite=${codigo}`.length };
}

/** O link de exemplo voltou, pelo WhatsApp: confere se chegou inteiro, e o tira da barra de endereço. */
async function conferirChegada() {
  const marca = '#exemplo=';
  if (!location.hash.startsWith(marca)) return false;
  const recebido = location.href;
  const [total, codigo, soma] = location.hash.slice(marca.length).split('.');
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  const esperado = Number(total);
  let inteiro = false;
  try {
    const lido = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(deBase64Url(codigo)));
    inteiro = recebido.length === esperado && soma === await resumo(codigo) && lido.v === 2;
  } catch {
    inteiro = false;
  }
  tudo.chegada = inteiro
    ? { estado: 'passou', detalhe: `o link de exemplo chegou inteiro, com ${formatar(recebido.length)} caracteres` }
    : { estado: 'falhou', detalhe: `o link de exemplo chegou cortado ou mudado: ${formatar(recebido.length)} caracteres${esperado > 0 ? `, de ${formatar(esperado)}` : ''}` };
  guardar();
  return true;
}

// -------------------------------------------------------------------- os passos

/**
 * Os desafios prontos antes do toque, um por tipo. Com eles, o pedido da
 * digital sai logo no gesto, sem espera antes: o Safari só pede a digital no
 * gesto de quem toca, e uma prova que perdesse o gesto não mediria mais nada.
 * Só o primeiro toque do passo 2 calcula o desafio no toque, como o app vai
 * fazer, para o item 7 dizer se o celular aceita isso.
 */
const prontos = new Map();

async function prepararDesafios() {
  for (const tipo of ['criar', 'assinar', 'reabrir', 'descobrir', 'aviao', 'cancelar']) {
    if (!prontos.has(tipo)) prontos.set(tipo, await desafioDaProva(tipo));
  }
}

/** O desafio pronto de um tipo, que serve uma vez; null se ainda não ficou pronto. */
function pegarPronto(tipo) {
  const pronto = prontos.get(tipo) ?? null;
  prontos.delete(tipo);
  return pronto;
}

/** Uma passkey nova substitui a anterior no celular: esquece a guardada e as provas que dependiam dela. */
function recomecar() {
  const modo = doModo();
  for (const numero of [4, 5, 6, 7, 8, 9]) delete modo.itens[numero];
  delete modo.credencial;
  delete modo.gesto;
  delete modo.reabrir;
}

/** Passo 1: itens 1, 2, 3, 10 e 11 (a primeira parte). */
async function criarPasskeyDeTeste() {
  const esperado = pegarPronto('criar') ?? await desafioDaProva('criar');
  let criada;
  try {
    criada = await navigator.credentials.create(opcoesDeCriar(location.hostname, ID_DO_USUARIO, NOME_DA_PASSKEY, esperado));
  } catch (erro) {
    registrar(2, 'falhou', `o create deu ${nomeEMensagem(erro)}`);
    await provaDoSuporte();
    return { tom: 'perigo', texto: `O celular não criou a passkey (${nomeEMensagem(erro)}). Toque de novo para tentar.` };
  }
  recomecar();
  await provaDaCriacao(criada, esperado);
  await provaDoSuporte();
  await provaDoOutroDominio();
  await provaDaRecuperacao();
  await provaDoConvite();
  return resumoDoPasso([1, 2, 3, 10, 11]);
}

/** Item 7, com o que se sabe do gesto: o desafio calculado no toque, o pronto antes dele, e o get depois da espera. */
function registrarGesto() {
  const { calculado, pronto, depois } = doModo().gesto ?? {};
  const partes = [`com o desafio calculado no toque: ${calculado ?? 'ainda não tentado'}`];
  if (pronto) partes.push(`com o desafio pronto antes do toque: ${pronto}`);
  if (depois) partes.push(`depois de ${depois}`);
  const estado = calculado === 'funcionou' ? (depois ? 'passou' : 'falta') : (calculado ? 'falhou' : 'falta');
  registrar(7, estado, partes.join('; '));
}

/**
 * Passo 2: itens 4, 5 e 7, e o tamanho do link de exemplo (item 12). O
 * primeiro toque calcula o desafio no toque, com as esperas do WebCrypto,
 * como o app vai fazer; se o celular recusar, o toque seguinte usa o desafio
 * pronto. Depois de uma assinatura, o get se repete depois de um fetch e de
 * 2 s, já fora do gesto.
 */
async function assinarEConferir(passo) {
  const guardada = credencial();
  const modo = doModo();
  modo.gesto ??= {};
  const gesto = modo.gesto;
  const comPronto = Boolean(gesto.calculado?.startsWith('falhou'));
  const forma = comPronto ? 'pronto' : 'calculado';
  const esperado = comPronto ? (pegarPronto('assinar') ?? await desafioDaProva('assinar')) : await desafioDaProva('assinar');
  let assercao;
  try {
    assercao = await navigator.credentials.get(opcoesDePegar(esperado, guardada));
  } catch (erro) {
    if (gesto[forma] !== 'funcionou') gesto[forma] = `falhou (${nomeEMensagem(erro)})`;
    registrar(4, 'falhou', `o get deu ${nomeEMensagem(erro)}`);
    registrarGesto();
    return {
      tom: 'perigo',
      texto: comPronto || gesto.calculado === 'funcionou'
        ? `A digital não foi confirmada (${nomeEMensagem(erro)}). Toque de novo para tentar.`
        : `A digital não foi confirmada (${nomeEMensagem(erro)}). Toque de novo: desta vez o desafio fica pronto antes do toque.`,
    };
  }
  gesto[forma] = 'funcionou';

  const ass = assinaturaDe(assercao);
  const resposta = assercao.response;
  try {
    const autenticador = lerAutenticador(resposta.authenticatorData);
    const cliente = lerCliente(resposta.clientDataJSON);
    const mesmaOrigem = cliente.origin === location.origin;
    const passou = autenticador.up && autenticador.uv && mesmaOrigem && cliente.type === 'webauthn.get'
      && cliente.challenge === paraBase64Url(esperado) && ass.credencial === guardada.id;
    registrar(4, passou ? 'passou' : 'falhou', [
      `UP ${zeroOuUm(autenticador.up)}, UV ${zeroOuUm(autenticador.uv)}`,
      `contador ${autenticador.contador}`,
      sincronia(autenticador),
      `origin ${cliente.origin} (${mesmaOrigem ? 'a desta página' : `a página é ${location.origin}`})`,
      `type ${cliente.type}`,
      `clientDataJSON ${resposta.clientDataJSON.byteLength} B`,
      `assinatura ${resposta.signature.byteLength} B em DER`,
      ass.credencial === guardada.id ? '' : 'veio outra passkey',
    ].filter(Boolean).join('; '));
    modo.tamanhos = {
      id: deBase64Url(guardada.id).length,
      cliente: resposta.clientDataJSON.byteLength,
      autenticador: resposta.authenticatorData.byteLength,
      assinatura: resposta.signature.byteLength,
    };
    await montarExemplo(modo.tamanhos);
  } catch (erro) {
    registrar(4, 'falhou', `a asserção não se lê: ${nomeEMensagem(erro)}`);
  }

  const motivo = await conferirAqui(ass, guardada.spki, esperado);
  const trocada = await conferirAqui({ ...ass, autenticador: trocarUmByte(ass.autenticador, 36) }, guardada.spki, esperado);
  registrar(5, motivo === null && trocada === 'assinatura' ? 'passou' : 'falhou', [
    `conferida com assinatura.js neste navegador: ${motivo === null ? 'vale' : `não vale (${motivo})`}`,
    `com um byte trocado no contador: ${trocada === null ? 'vale (devia recusar)' : `recusada (${trocada})`}`,
  ].join('; '));

  // Item 7: o get de novo, depois de um fetch e de 2 s, já fora do gesto.
  mostrar(passo, 'neutro', 'Agora o celular pede a digital de novo, depois de 2 segundos.');
  let rede;
  try {
    await buscarAqui('espera');
    rede = 'o fetch respondeu';
  } catch (erro) {
    rede = `o fetch falhou (${erro?.name ?? 'Erro'})`;
  }
  await esperar(ESPERA);
  let depois;
  try {
    const segundo = await desafioDaProva('esperar');
    const outra = await navigator.credentials.get(opcoesDePegar(segundo, guardada));
    const deNovo = await conferirAqui(assinaturaDe(outra), guardada.spki, segundo);
    depois = deNovo === null ? 'funcionou, e a assinatura confere' : `funcionou, mas a assinatura não confere (${deNovo})`;
  } catch (erro) {
    depois = `não funcionou (${nomeEMensagem(erro)})`;
  }
  gesto.depois = `um fetch (${rede}) e 2 s de espera: ${depois}`;
  registrarGesto();
  return resumoDoPasso([4, 5, 7]);
}

/** Como esta abertura da página começou, para o item 6. */
function comoAbriu() {
  const navegacao = performance.getEntriesByType?.('navigation')?.[0]?.type ?? 'desconhecida';
  let mesmaSessao = false;
  try {
    mesmaSessao = sessionStorage.getItem(CHAVE_DA_SESSAO) === credencial()?.carga;
  } catch {
    mesmaSessao = false;
  }
  const nome = { navigate: 'navegação', reload: 'recarga', back_forward: 'voltar' }[navegacao] ?? navegacao;
  return `aberta por ${nome}, ${mesmaSessao ? 'na mesma sessão da criação' : 'numa sessão nova'}`;
}

/** Item 6, com as duas partes: o get com o id guardado (passo 3) e o descobrível (passo 4). */
function registrarReabertura() {
  const { abertura, comId, lista } = doModo().reabrir ?? {};
  const partes = [
    abertura,
    `o get com o id guardado: ${comId?.texto ?? 'falta (passo 3)'}`,
    `o get sem a lista (descobrível): ${lista?.texto ?? 'falta (passo 4)'}`,
  ];
  const falhou = comId?.vale === false || lista?.vale === false;
  registrar(6, falhou ? 'falhou' : comId && lista ? 'passou' : 'falta', partes.filter(Boolean).join('; '));
}

/** Passo 3: o get com o id guardado (item 6) e a chave do IndexedDB (item 11), numa abertura depois da que criou a passkey. */
async function conferirDepoisDeReabrir() {
  const guardada = credencial();
  const esperado = pegarPronto('reabrir') ?? await desafioDaProva('reabrir');
  const modo = doModo();
  modo.reabrir ??= {};
  modo.reabrir.abertura = comoAbriu();
  try {
    const assercao = await navigator.credentials.get(opcoesDePegar(esperado, guardada));
    const motivo = await conferirAqui(assinaturaDe(assercao), guardada.spki, esperado);
    modo.reabrir.comId = { vale: motivo === null, texto: motivo === null ? 'funcionou, e a assinatura confere' : `funcionou, mas a assinatura não confere (${motivo})` };
  } catch (erro) {
    modo.reabrir.comId = { vale: false, texto: `falhou (${nomeEMensagem(erro)})` };
  }
  registrarReabertura();
  await provaDaChaveGuardada();
  return resumoDoPasso([6, 11]);
}

/** Passo 4: o get sem a lista tem de oferecer a passkey de teste (item 6). */
async function escolherNaLista() {
  const guardada = credencial();
  const esperado = pegarPronto('descobrir') ?? await desafioDaProva('descobrir');
  const modo = doModo();
  modo.reabrir ??= {};
  modo.reabrir.abertura ??= comoAbriu();
  try {
    const assercao = await navigator.credentials.get(opcoesDePegar(esperado, null));
    const ass = assinaturaDe(assercao);
    const usuario = assercao.response.userHandle;
    const daProva = usuario ? iguais(bytes(usuario), ID_DO_USUARIO) : false;
    if (ass.credencial === guardada.id) {
      const motivo = await conferirAqui(ass, guardada.spki, esperado);
      modo.reabrir.lista = {
        vale: motivo === null && daProva,
        texto: `ofereceu a passkey de teste${daProva ? '' : ', com outro userHandle'}${motivo === null ? ', e a assinatura confere' : `, mas a assinatura não confere (${motivo})`}`,
      };
    } else {
      modo.reabrir.lista = { vale: false, texto: daProva ? 'veio outra passkey da prova, talvez a criada no outro modo' : 'veio outra passkey' };
    }
  } catch (erro) {
    modo.reabrir.lista = { vale: false, texto: `falhou (${nomeEMensagem(erro)})` };
  }
  registrarReabertura();
  return resumoDoPasso([6]);
}

/**
 * Passo 5: item 8. Quem prova que não havia rede é a própria rede: depois de
 * assinar, a página pede um arquivo ao servidor, e a prova só vale se ele não
 * responder. navigator.onLine não decide: num Android 16 (2412DPC0AG, Chrome
 * 158, em 2026-12-04) ele continuou true no modo avião, com o Wi-Fi desligado.
 * O valor dele vai anotado. A conferência da rede vem depois do get, e não
 * antes, para não gastar o gesto que o Safari exige para pedir a digital.
 */
async function assinarEmModoAviao() {
  const online = navigator.onLine;
  const guardada = credencial();
  const esperado = pegarPronto('aviao') ?? await desafioDaProva('aviao');
  let resultado;
  let vale = false;
  try {
    const assercao = await navigator.credentials.get(opcoesDePegar(esperado, guardada));
    const motivo = await conferirAqui(assinaturaDe(assercao), guardada.spki, esperado);
    vale = motivo === null;
    resultado = vale ? 'o get funcionou, e a assinatura confere' : `o get funcionou, mas a assinatura não confere (${motivo})`;
  } catch (erro) {
    resultado = `o get falhou (${nomeEMensagem(erro)})`;
  }
  try {
    await buscarAqui('rede');
    return { tom: 'perigo', texto: 'A rede respondeu durante a prova: o celular ainda estava conectado. Ligue o modo avião, desligue o Wi-Fi e toque de novo.' };
  } catch {
    // A rede não respondeu: a prova valeu sem rede.
  }
  registrar(8, vale ? 'passou' : 'falhou', `a rede não respondeu (navigator.onLine ${online}); ${resultado}`);
  return vale
    ? { tom: 'positivo', texto: 'Feito: a passkey assinou sem rede. Pode desligar o modo avião.' }
    : { tom: 'perigo', texto: 'O item 8 falhou: o detalhe está na lista de resultados. Desligue o modo avião.' };
}

/** Passo 6: item 9. Quem cancela é a pessoa, no pedido da digital. */
async function cancelarDeProposito() {
  const guardada = credencial();
  const esperado = pegarPronto('cancelar') ?? await desafioDaProva('cancelar');
  try {
    await navigator.credentials.get(opcoesDePegar(esperado, guardada));
  } catch (erro) {
    registrar(9, 'passou', `o cancelamento deu ${nomeEMensagem(erro)}`);
    return { tom: 'positivo', texto: 'Feito: o nome do erro do cancelamento ficou anotado.' };
  }
  return { tom: 'perigo', texto: 'A digital foi confirmada, e esta prova é cancelar. Toque de novo e, quando o celular pedir a digital, toque em Cancelar.' };
}

/** Passo 8: item 13. */
async function copiarResultado(passo) {
  try {
    await navigator.clipboard.writeText(relatorio(true));
  } catch (erro) {
    registrar(13, 'falhou', `a cópia deu ${nomeEMensagem(erro)}`);
    preencher(passo.extra, h('div', { class: 'campo' },
      h('label', { for: 'texto-do-resultado' }, 'O resultado'),
      h('textarea', { id: 'texto-do-resultado', readonly: true, rows: 12 }, relatorio(false))));
    passo.extra.hidden = false;
    return { tom: 'perigo', texto: 'O celular não deixou copiar sozinho. Toque e segure no texto abaixo, escolha Selecionar tudo e depois Copiar.' };
  }
  preencher(passo.extra);
  passo.extra.hidden = true;
  registrar(13, 'passou', 'o relatório saiu por Copiar o resultado');
  return { tom: 'positivo', texto: 'O resultado foi copiado. Cole no WhatsApp, na conversa com quem pediu a prova.' };
}

// ---------------------------------------------------------------- o relatório

/** A situação de todos os itens: a frase e o tom do resumo. `copiando` conta o item 13 como feito. */
function situacaoGeral(copiando = false) {
  const estados = ITENS.map(([numero]) => [numero, copiando && numero === 13 ? 'passou' : estadoDoItem(numero).estado]);
  const falharam = estados.filter(([, estado]) => estado === 'falhou').map(([numero]) => numero);
  const faltam = estados.filter(([, estado]) => estado === 'falta').map(([numero]) => numero);
  const frases = [];
  if (falharam.length) frases.push(falharam.length === 1 ? `Uma prova falhou: a do item ${falharam[0]}.` : `${falharam.length} provas falharam: as dos itens ${listar(falharam)}.`);
  if (faltam.length) frases.push(faltam.length === 1 ? `Falta o item ${faltam[0]}.` : `Faltam ${faltam.length} itens: ${listar(faltam)}.`);
  if (!frases.length) return { tom: 'positivo', frase: 'Todas as provas passaram.' };
  return { tom: falharam.length ? 'perigo' : 'alerta', frase: frases.join(' ') };
}

/** O texto curto que vai pelo WhatsApp. */
function relatorio(copiando) {
  const linhas = [
    'Prova da passkey do Sobreavisado',
    `Quando: ${new Date().toLocaleString('pt-BR')}`,
    `Endereço: ${location.origin}${location.pathname}`,
    `Navegador: ${navigator.userAgent}`,
    sistema && `Sistema: ${sistema}`,
    `Modo: ${MODO.nome} (navigator.standalone: ${MODO.standalone ?? 'ausente'}; display-mode: ${MODO.exibicao})`,
  ];
  for (const [numero] of ITENS) {
    const { estado, detalhe } = copiando && numero === 13 ? { estado: 'passou', detalhe: 'o relatório saiu por Copiar o resultado' } : estadoDoItem(numero);
    linhas.push(`${numero} ${PALAVRA[estado]}${detalhe ? `: ${detalhe}` : ''}`);
  }
  linhas.push(`Resumo: ${situacaoGeral(copiando).frase}`);
  return linhas.filter(Boolean).join('\n');
}

/** A frase de um passo que terminou. */
function resumoDoPasso(numeros) {
  const falharam = numeros.filter((numero) => estadoDoItem(numero).estado === 'falhou');
  if (falharam.length) {
    return { tom: 'perigo', texto: `Terminou, mas ${falharam.length === 1 ? `o item ${falharam[0]} falhou` : `os itens ${listar(falharam)} falharam`}: o detalhe está na lista de resultados. Toque de novo para tentar.` };
  }
  return { tom: 'positivo', texto: 'Feito. O resultado de cada item está na lista de resultados.' };
}

// -------------------------------------------------------------------- a tela

/** Por que nenhum passo anda neste navegador, ou null. */
function semWebAuthn() {
  return window.isSecureContext && window.PublicKeyCredential && navigator.credentials
    ? null
    : 'Este navegador não confirma com a digital. Use o Chrome no Android ou o Safari no iPhone, com iOS 16 ou mais novo.';
}

const falta = (numero) => estadoDoItem(numero).estado === 'falta';
const semPasskey = () => (credencial() ? null : 'Faça o passo 1 antes.');
const naTela = MODO.chave === 'tela-de-inicio';

/** Por que os passos 3 e 4 ainda não andam: eles valem numa abertura depois da que criou a passkey. */
const semReabrir = () => (credencial().carga === CARGA
  ? `Este botão fica disponível depois que você fechar ${naTela ? 'o app' : 'o navegador'} e abrir esta página de novo.`
  : null);

const PASSOS = [
  {
    numero: 1,
    titulo: 'Criar a passkey de teste',
    texto: [
      'O celular pede a digital, o rosto ou a senha da tela, e guarda uma passkey chamada Prova do Sobreavisado. No Android ela aparece como chave de acesso; no iPhone, como chave-senha.',
    ],
    rotulo: 'Criar a passkey de teste',
    emCurso: 'Criando a passkey…',
    aviso: 'Confirme com a digital, o rosto ou a senha do celular.',
    acao: criarPasskeyDeTeste,
    bloqueio: () => semWebAuthn(),
    pendente: () => !credencial() || [1, 2, 3, 10].some(falta),
  },
  {
    numero: 2,
    titulo: 'Assinar e conferir',
    texto: ['O celular pede a digital duas vezes: agora e de novo depois de 2 segundos.'],
    rotulo: 'Assinar e conferir',
    emCurso: 'Assinando…',
    aviso: 'Confirme com a digital, o rosto ou a senha do celular.',
    acao: assinarEConferir,
    bloqueio: () => semWebAuthn() ?? semPasskey(),
    pendente: () => [4, 5, 7].some(falta),
  },
  {
    numero: 3,
    titulo: naTela ? 'Fechar o app e abrir de novo' : 'Fechar o navegador e abrir de novo',
    texto: [
      naTela
        ? 'Feche o app de vez: tire-o da lista de apps abertos. Depois abra esta página de novo, do mesmo jeito que abriu da primeira vez, toque no botão e confirme com a digital.'
        : 'Feche o navegador de vez: tire-o da lista de apps abertos. Depois abra esta página de novo, pelo mesmo link, toque no botão e confirme com a digital.',
    ],
    rotulo: 'Conferir depois de reabrir',
    emCurso: 'Conferindo…',
    aviso: 'Confirme com a digital, o rosto ou a senha do celular.',
    acao: conferirDepoisDeReabrir,
    bloqueio: () => semWebAuthn() ?? semPasskey() ?? semReabrir(),
    pendente: () => !doModo().reabrir?.comId || falta(11),
  },
  {
    numero: 4,
    titulo: 'Escolher a passkey na lista',
    texto: ['Toque no botão. O celular mostra as passkeys deste site: escolha Prova do Sobreavisado e confirme com a digital.'],
    rotulo: 'Escolher a passkey na lista',
    emCurso: 'Esperando a escolha…',
    aviso: 'Escolha Prova do Sobreavisado e confirme com a digital.',
    acao: escolherNaLista,
    bloqueio: () => semWebAuthn() ?? semPasskey() ?? semReabrir(),
    pendente: () => !doModo().reabrir?.lista,
  },
  {
    numero: 5,
    titulo: 'Assinar em modo avião',
    texto: ['Ligue o modo avião e confira que o Wi-Fi também desligou. Com esta página aberta, toque no botão e confirme com a digital. Depois, desligue o modo avião.'],
    rotulo: 'Assinar em modo avião',
    emCurso: 'Assinando…',
    aviso: 'Confirme com a digital, o rosto ou a senha do celular.',
    acao: assinarEmModoAviao,
    bloqueio: () => semWebAuthn() ?? semPasskey(),
    pendente: () => falta(8),
  },
  {
    numero: 6,
    titulo: 'Cancelar a digital de propósito',
    texto: ['Toque no botão e, quando o celular pedir a digital, toque em Cancelar. A página anota o nome do erro que o celular dá, para o app saber dizer o que houve.'],
    rotulo: 'Pedir a digital para cancelar',
    emCurso: 'Esperando o cancelamento…',
    aviso: 'Quando o celular pedir a digital, toque em Cancelar.',
    acao: cancelarDeProposito,
    bloqueio: () => semWebAuthn() ?? semPasskey(),
    pendente: () => falta(9),
  },
  {
    numero: 7,
    titulo: 'Mandar o link de exemplo para você',
    texto: [
      'O dono vai mandar a cada pessoa um link pessoal, bem mais comprido que o de hoje. Mande este de exemplo para você mesmo no WhatsApp e toque nele quando chegar: a página confere se ele chegou inteiro. Ele não tem nenhum segredo.',
    ],
    rotulo: 'Mandar o link de exemplo para mim no WhatsApp',
    bloqueio: () => (naTela ? 'Faça este passo na aba do navegador.' : doModo().exemplo ? null : 'Faça o passo 2 antes: o tamanho do link sai da assinatura de verdade.'),
    pendente: () => falta(12),
  },
  {
    numero: 8,
    titulo: 'Mandar o resultado',
    texto: ['Toque no botão e cole o resultado no WhatsApp, na conversa com quem pediu a prova. Nada sai deste celular de outro jeito.'],
    rotulo: 'Copiar o resultado',
    emCurso: 'Copiando…',
    acao: copiarResultado,
    bloqueio: () => null,
    pendente: () => falta(13),
  },
];

/** O passo do link de exemplo, que é um link para o WhatsApp e não um botão. */
const PASSO_DO_LINK = 7;

/** O passo que está rodando, ou null: um de cada vez, porque o navegador só atende um pedido de digital. */
let emCurso = null;

/** Mostra o andamento ou o desfecho de um passo, na região viva dele. */
function mostrar(passo, tom, texto) {
  if (!texto) {
    preencher(passo.situacao);
    return;
  }
  preencher(passo.situacao, tom === 'neutro'
    ? h('p', { class: 'apoio-texto' }, texto)
    : h('div', { class: `faixa faixa-${tom}` }, h('div', { class: 'faixa-texto' }, texto)));
}

async function rodar(passo) {
  if (emCurso) return;
  emCurso = passo;
  mostrar(passo, 'neutro', passo.aviso);
  atualizar();
  // A ação começa sem espera nenhuma antes dela: o pedido da digital e a cópia precisam do gesto de quem tocou.
  try {
    const desfecho = await passo.acao(passo);
    mostrar(passo, desfecho.tom, desfecho.texto);
  } catch (erro) {
    mostrar(passo, 'perigo', `A prova parou com um erro inesperado (${nomeEMensagem(erro)}). Toque de novo para tentar.`);
  } finally {
    emCurso = null;
    atualizar();
    prepararDesafios();
    // O navegador tira o foco do botão desabilitado: ele volta para quem tocou, se não foi para outro lugar.
    if (!document.activeElement || document.activeElement === document.body) passo.controle.focus();
  }
}

/** Os elementos que `atualizar` muda. */
const tela = {};

function montar() {
  const raiz = document.getElementById('prova');
  tela.guardar = h('div', { role: 'status', hidden: true });
  tela.chegada = h('div', { role: 'status', id: 'chegada', hidden: true });
  tela.resumo = h('div', { role: 'status', id: 'resumo' });
  tela.linhas = new Map();
  tela.tamanho = h('p', { class: 'apoio-texto', hidden: true });

  const passos = PASSOS.map((passo) => {
    // O passo do link é um link para o WhatsApp (atualizarLink); até existir o exemplo, um botão desabilitado.
    passo.controle = passo.acao
      ? h('button', { class: 'botao botao-secundario', type: 'button', onclick: () => rodar(passo) }, passo.rotulo)
      : h('button', { class: 'botao botao-secundario', type: 'button', disabled: true }, passo.rotulo);
    passo.motivo = h('p', { class: 'apoio-texto', hidden: true });
    // A região viva fica no mesmo item da grade que as ações, como nos formulários do app (.faixa-viva):
    // vazia, ela não abre folga nenhuma; com uma mensagem, o vão até o botão é o da grade.
    passo.situacao = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
    passo.extra = h('div', { hidden: true });
    passo.acoes = h('div', { class: 'acoes' }, passo.controle);
    return h('li', { class: 'cartao', id: `passo-${passo.numero}` },
      h('h3', { class: 'cartao-titulo' }, `${passo.numero}. ${passo.titulo}`),
      passo.texto.map((paragrafo) => h('p', { class: 'corpo-texto' }, paragrafo)),
      passo.numero === PASSO_DO_LINK && tela.tamanho,
      h('div', {}, passo.situacao, passo.acoes),
      passo.motivo,
      passo.extra);
  });

  const itens = ITENS.map(([numero, titulo]) => {
    const selo = h('span', { class: 'selo' });
    const detalhe = h('p', { class: 'item-apoio' });
    tela.linhas.set(numero, { selo, detalhe });
    return h('li', { class: 'linha-saldo' },
      h('div', { class: 'linha-saldo-texto linha-resumo-nome' }, h('span', { class: 'item-titulo' }, `${numero}. ${titulo}`), detalhe),
      selo);
  });

  preencher(raiz,
    h('div', { class: 'faixa' }, h('div', { class: 'faixa-texto' }, naTela
      ? 'Aberta como app da tela de início. A prova vale para este modo; a da aba do navegador se faz lá.'
      : 'Aberta numa aba do navegador. A prova vale para este modo; a do app da tela de início se faz nele.')),
    tela.guardar,
    tela.chegada,
    h('section', { class: 'secao', 'aria-labelledby': 'titulo-passos' },
      h('h2', { class: 'secao-titulo', id: 'titulo-passos' }, 'Passos'),
      h('ol', { class: 'pilha' }, passos)),
    h('section', { class: 'secao', 'aria-labelledby': 'titulo-resultado' },
      h('h2', { class: 'secao-titulo', id: 'titulo-resultado' }, 'Resultado'),
      tela.resumo,
      h('div', { class: 'cartao' }, h('ol', { class: 'lista-simples' }, itens))),
    h('section', { class: 'secao', 'aria-labelledby': 'titulo-depois' },
      h('h2', { class: 'secao-titulo', id: 'titulo-depois' }, 'Depois da prova'),
      h('div', { class: 'cartao' },
        h('p', { class: 'corpo-texto' }, `A passkey de teste pode ser apagada no gerenciador de senhas do celular. Ela aparece como Prova do Sobreavisado, no site ${location.hostname}.`),
        h('p', { class: 'corpo-texto' }, `No Android: no Chrome, toque nos três pontinhos e em Gerenciador de senhas do Google, procure ${location.hostname} e apague a chave de acesso. Se o celular guarda as senhas em outro gerenciador, como o Samsung Pass, ela fica nele.`),
        h('p', { class: 'corpo-texto' }, `No iPhone: abra o app Senhas (no iOS 18) ou Ajustes > Senhas (no iOS 16 e 17), procure ${location.hostname} e apague a chave-senha.`),
        h('p', { class: 'corpo-texto' }, 'Se você pôs esta página na tela de início para a prova, pode tirar o ícone também.'))));
}

/** Põe na tela o estado de agora: botões, motivos, itens e resumo. */
function atualizar() {
  const primeiro = PASSOS.find((passo) => passo.pendente() && !passo.bloqueio());
  for (const passo of PASSOS) {
    const motivo = passo.bloqueio();
    const peso = passo === primeiro ? 'botao-primario' : 'botao-secundario';
    if (passo.numero === PASSO_DO_LINK) {
      atualizarLink(passo, motivo, peso);
    } else {
      passo.controle.className = `botao ${peso}`;
      passo.controle.disabled = Boolean(motivo) || emCurso !== null;
      passo.controle.textContent = emCurso === passo ? passo.emCurso : passo.rotulo;
    }
    passo.motivo.textContent = motivo ?? '';
    passo.motivo.hidden = !motivo;
  }

  for (const [numero, { selo, detalhe }] of tela.linhas) {
    const { estado, detalhe: texto } = estadoDoItem(numero);
    selo.className = TOM_DO_SELO[estado];
    selo.textContent = PALAVRA[estado];
    detalhe.textContent = texto;
    detalhe.hidden = !texto;
  }

  const { tom, frase } = situacaoGeral();
  preencher(tela.resumo, h('div', { class: `faixa faixa-${tom}` }, h('div', { class: 'faixa-texto' }, frase)));
  preencher(tela.guardar, !guardou && h('div', { class: 'faixa faixa-alerta' }, h('div', { class: 'faixa-texto' },
    'Este navegador não está guardando os resultados neste celular. Faça os passos sem fechar a página, e copie o resultado no fim.')));
  tela.guardar.hidden = guardou;
}

/** O controle do passo do link: um link para o WhatsApp quando o exemplo existe; senão, o botão desabilitado. */
function atualizarLink(passo, motivo, peso) {
  const exemplo = doModo().exemplo;
  const destino = !motivo && exemplo ? `https://wa.me/?text=${encodeURIComponent(exemplo.link)}` : null;
  const ehLink = passo.controle.tagName === 'A';
  if (destino && !ehLink) {
    passo.controle = h('a', { class: `botao ${peso}`, href: destino, target: '_blank', rel: 'noopener noreferrer' }, passo.rotulo);
    preencher(passo.acoes, passo.controle);
  } else if (!destino && ehLink) {
    passo.controle = h('button', { class: `botao ${peso}`, type: 'button', disabled: true }, passo.rotulo);
    preencher(passo.acoes, passo.controle);
  }
  passo.controle.className = `botao ${peso}`;
  if (destino) passo.controle.href = destino;
  else passo.controle.disabled = true;
  tela.tamanho.textContent = exemplo && !naTela
    ? `O link pessoal teria ${formatar(exemplo.pessoal)} caracteres. O de exemplo tem ${formatar(exemplo.link.length)}: leva também uma conferência.`
    : '';
  tela.tamanho.hidden = !tela.tamanho.textContent;
}

/** O aviso de que o link de exemplo voltou, no alto da página. */
function mostrarChegada() {
  const { estado, detalhe } = tudo.chegada;
  const frase = estado === 'passou'
    ? `O ${detalhe.slice(2)}. O item 12 passou.`
    : `O ${detalhe.slice(2)}. Mande de novo e toque no link que chegar.`;
  preencher(tela.chegada, h('div', { class: `faixa faixa-${estado === 'passou' ? 'positivo' : 'perigo'}` }, h('div', { class: 'faixa-texto' }, frase)));
  tela.chegada.hidden = false;
}

async function iniciar() {
  montar();
  prepararDesafios();
  lerSistema();
  if (await conferirChegada()) mostrarChegada();
  atualizar();
  // O link de exemplo pode voltar com a página já aberta (só o fragmento muda).
  addEventListener('hashchange', async () => {
    if (await conferirChegada()) {
      mostrarChegada();
      atualizar();
    }
  });
  // Outra aba ou o app da tela de início (no Android, o mesmo armazenamento) pode ter anotado algo.
  addEventListener('storage', (evento) => {
    if (evento.key !== CHAVE_LOCAL) return;
    tudo = lerTudo();
    atualizar();
  });
}

iniciar();
