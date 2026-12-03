/**
 * contatos.js — o número do WhatsApp de cada pessoa.
 *
 * O link que abre a conversa (https://wa.me/<número>) pede só dígitos, com o
 * código do país. O número chega de dois jeitos: digitado no cadastro, como
 * a pessoa escreve ("(11) 99999-8888"), ou vindo da agenda do celular pelo
 * seletor de contatos, no formato que a agenda guardou ("+55 11 99999-8888",
 * às vezes com marcas invisíveis de direção do texto em volta, que o Android
 * põe em números). O documento guarda o número já normalizado; a tela o
 * mostra formatado.
 *
 * Sem código de país, vale o do Brasil (55): a escala é de colegas daqui, e um
 * número estrangeiro escrito com "+" ou "00" continua funcionando.
 *
 * Escrito pelo modelo local (delegação dominio-contatos) e ajustado na
 * revisão: guardas de tipo, marcas invisíveis e os comentários.
 */

/** Marcas de formatação invisíveis (direção do texto, espaço de largura zero). */
const MARCAS_INVISIVEIS = /\p{Cf}/gu;

/** Diz se a quantidade de dígitos cabe num número internacional (E.164 vai até 15). */
function cabeNoInternacional(digitos) {
  return digitos.length >= 10 && digitos.length <= 15;
}

/**
 * Normaliza um número de telefone para o link do WhatsApp.
 *
 * Com "+" ou "00" na frente, o número já é internacional e só perde o que
 * não é dígito. Sem eles, é nacional: perde o zero de discagem à esquerda e
 * ganha o código do país, a não ser que já comece com ele.
 *
 * @param {unknown} texto o número como foi digitado ou veio da agenda
 * @param {string} [ddiPadrao] o código do país dos números sem código (padrão: 55)
 * @returns {string|null} só dígitos, com o código do país; null se não é um número completo
 */
export function numeroParaWhatsApp(texto, ddiPadrao = '55') {
  if (typeof texto !== 'string') return null;
  const ddi = typeof ddiPadrao === 'string' && /^\d{1,3}$/.test(ddiPadrao) ? ddiPadrao : '55';
  const limpo = texto.replace(MARCAS_INVISIVEIS, '').trim();
  if (!/\d/.test(limpo)) return null;

  if (limpo.startsWith('+')) {
    const digitos = limpo.replace(/\D/g, '');
    return cabeNoInternacional(digitos) ? digitos : null;
  }

  const digitos = limpo.replace(/\D/g, '');
  if (digitos.startsWith('00')) {
    const internacional = digitos.slice(2);
    return cabeNoInternacional(internacional) ? internacional : null;
  }

  // Nacional: DDD + número (10 ou 11 dígitos), ou o número já com o código do país.
  const nacional = digitos.replace(/^0+/, '');
  if (nacional.length === 10 || nacional.length === 11) return ddi + nacional;
  const comCodigo = nacional.length === ddi.length + 10 || nacional.length === ddi.length + 11;
  if (comCodigo && nacional.startsWith(ddi)) return nacional;
  return null;
}

/**
 * O link que abre a conversa no WhatsApp, com uma mensagem já escrita se
 * houver texto.
 *
 * @param {unknown} numero só dígitos com o código do país (o que numeroParaWhatsApp devolve)
 * @param {string} [texto] a mensagem para começar a conversa
 * @returns {string|null} o link, ou null se o número não é um número normalizado
 */
export function linkDoWhatsApp(numero, texto) {
  if (typeof numero !== 'string' || !/^\d{10,15}$/.test(numero)) return null;
  const link = `https://wa.me/${numero}`;
  if (typeof texto !== 'string' || texto.length === 0) return link;
  // Um caractere partido ao meio (par substituto sozinho) faria encodeURIComponent lançar.
  const inteiro = typeof texto.toWellFormed === 'function' ? texto.toWellFormed() : texto;
  return `${link}?text=${encodeURIComponent(inteiro)}`;
}

/**
 * O número normalizado, escrito para leitura: "+55 11 99999-8888" no Brasil,
 * "+<dígitos>" nos outros países (cada um agrupa de um jeito, e o número
 * inteiro é o que importa para conferir).
 *
 * @param {unknown} numero só dígitos com o código do país
 * @returns {string} '' quando não há número
 */
export function formatarTelefone(numero) {
  if (typeof numero !== 'string' || numero === '') return '';
  if (numero.startsWith('55') && (numero.length === 12 || numero.length === 13)) {
    const ddd = numero.slice(2, 4);
    const resto = numero.slice(4);
    return `+55 ${ddd} ${resto.slice(0, -4)}-${resto.slice(-4)}`;
  }
  return `+${numero}`;
}
