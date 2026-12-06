/**
 * decisao.js — o que as telas dizem quando uma decisão (estado.decidir) não é
 * feita: aceitar, recusar ou cancelar um pedido, ficar com um dia, tirar do
 * revezamento, aceitar ou descartar a proposta do mês.
 *
 * O MOTIVO DE DECIDIR
 * -------------------
 * Vem de três jeitos (estado.js):
 *   - uma falha de conexão ou de acesso ('sem-rede', 'conflito', o tipo de
 *     um erro do GitHub, uma parada da sincronia), que aqui vira uma frase
 *     com o que fazer (fraseDaFalha);
 *   - o motivo do domínio, que a tela mostra como veio (pedidos.js e
 *     edicao.js já devolvem a frase) ou traduz (propostas.js devolve
 *     códigos);
 *   - null, quando quem falhou foi este aparelho (guardar), que cada tela diz
 *     do seu jeito, porque o que conferir depois depende dela.
 *
 * 'sem-rede' não diz "nada mudou": se o PUT foi aceito e só a resposta se
 * perdeu, o GitHub já tem a decisão, e tentar de novo responde o motivo do
 * domínio ("Este pedido já foi aceito."). Depois de uma decisão recusada, a
 * cópia local não se atualiza sozinha: a tela pede uma sincronia.
 */

/** Os motivos que são falha de conexão ou de acesso, e não a escala que mudou: a tela os mostra no tom de perigo. */
export const FALHAS = new Set(['sem-rede', 'conflito', 'token', 'permissao', 'limite', 'nao-encontrado', 'inesperado', 'ErroDeCifra', 'ErroDeFormato', 'ErroDeConviteRevogado', 'ErroDeConviteUsado']);

/** A frase de cada falha: o que houve e o que fazer (ANGULO.md §7). */
const FRASES = {
  'sem-rede': 'Não deu para confirmar sem conexão. Tente de novo com rede.',
  conflito: 'Outro aparelho gravou a escala ao mesmo tempo, e não deu para confirmar. Tente de novo.',
  token: 'O GitHub recusou o token da escala: ele venceu ou foi revogado. Troque o token em Ajustes e tente de novo.',
  permissao: 'O token da escala não tem permissão para gravar. Troque o token em Ajustes e tente de novo.',
  limite: 'O GitHub pediu uma pausa nos pedidos. Tente de novo em alguns minutos.',
  'nao-encontrado': 'O GitHub não achou o repositório da escala. Confira a sincronia em Ajustes.',
  inesperado: 'O GitHub respondeu com um erro. Tente de novo em alguns minutos.',
  ErroDeCifra: 'A escala do GitHub não abre com a chave deste aparelho. Peça um convite novo a quem cuida da escala.',
  ErroDeFormato: 'A escala foi gravada por uma versão mais nova do app. Atualize o app e tente de novo.',
  ErroDeConviteRevogado: 'Este convite foi revogado. O acesso neste aparelho foi encerrado.',
  ErroDeConviteUsado: 'Este convite já foi usado. Peça um novo convite a quem administra a equipe.',
};

/**
 * A frase de uma falha de conexão ou de acesso de estado.decidir.
 * @param {string|null} motivo
 * @returns {string|null} null quando o motivo não é uma dessas falhas (é do domínio, ou é null)
 */
export function fraseDaFalha(motivo) {
  return typeof motivo === 'string' && Object.hasOwn(FRASES, motivo) ? FRASES[motivo] : null;
}

/**
 * O tom da faixa que diz por que a decisão não foi feita: perigo para a falha
 * (de conexão, de acesso ou deste aparelho), alerta para o motivo do domínio,
 * que é a escala que mudou.
 * @param {string|null} motivo
 * @returns {'perigo'|'alerta'}
 */
export function tomDaRecusa(motivo) {
  return motivo === null || FALHAS.has(motivo) ? 'perigo' : 'alerta';
}
