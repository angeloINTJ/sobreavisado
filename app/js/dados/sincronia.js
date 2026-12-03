/**
 * sincronia.js — uma rodada de sincronia entre a cópia do aparelho e o
 * arquivo da escala no GitHub.
 *
 *   1. lê o arquivo e o `sha` dele;
 *   2. decifra e normaliza; mescla com a cópia local (dominio/mesclagem.js);
 *   3. se o resultado difere do que está lá, cifra e grava informando o `sha`
 *      lido; se outro aparelho gravou no meio (conflito), volta ao passo 1;
 *   4. devolve o resultado, que a tela guarda como a nova cópia local.
 *
 * QUANDO PARA SEM GRAVAR
 * ----------------------
 * Se o arquivo não decifra com a chave deste aparelho (ErroDeCifra), não é
 * um envelope, ou é de um formato mais novo (ErroDeFormato), a rodada lança o
 * erro ANTES de qualquer gravação. Gravar ali seria trocar a escala de todos
 * pela cópia de um aparelho só. Sem rede, a cópia local fica como estava e a
 * edição sobe na próxima rodada.
 *
 * Não guarda nada: quem chama decide onde pôr o resultado (app.js).
 */
import { ErroDeCifra, cifrar, decifrar } from './cripto.js';
import { documentoVazio, normalizarDocumento } from '../dominio/escala.js';
import { mesclar, mesmoConteudo } from '../dominio/mesclagem.js';

/**
 * @param {object} opcoes
 * @param {object} opcoes.documento a cópia local
 * @param {{ler: Function, gravar: Function}} opcoes.cliente de dados/github.js
 * @param {Uint8Array} opcoes.chave a chave da escala
 * @param {number} [opcoes.tentativas] quantas vezes ler de novo depois de um conflito
 * @returns {Promise<{documento: object, sha: string, enviado: boolean, recebido: boolean}>}
 *   `enviado`: este aparelho gravou no GitHub; `recebido`: a cópia local mudou com o que veio de lá
 */
export async function sincronizar({ documento, cliente, chave, tentativas = 3 }) {
  const local = normalizarDocumento(documento);

  for (let tentativa = 1; ; tentativa += 1) {
    const { sha, conteudo } = await cliente.ler();

    let remoto = documentoVazio();
    if (conteudo !== null) {
      let envelope;
      try {
        envelope = JSON.parse(conteudo);
      } catch {
        throw new ErroDeCifra('O arquivo da escala no GitHub não está no formato do app. Confira o caminho do arquivo em Ajustes.');
      }
      // Lança ErroDeCifra ou ErroDeFormato: nada abaixo roda, nada é gravado.
      remoto = normalizarDocumento(await decifrar(chave, envelope));
    }

    const mesclado = mesclar(local, remoto);
    const recebido = !mesmoConteudo(mesclado, local);
    if (conteudo !== null && mesmoConteudo(mesclado, remoto)) {
      return { documento: mesclado, sha, enviado: false, recebido };
    }

    try {
      const novoSha = await cliente.gravar(JSON.stringify(await cifrar(chave, mesclado)), sha);
      return { documento: mesclado, sha: novoSha, enviado: true, recebido };
    } catch (erro) {
      if (erro?.tipo !== 'conflito' || tentativa >= tentativas) throw erro;
    }
  }
}
