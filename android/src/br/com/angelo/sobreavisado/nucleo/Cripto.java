package br.com.angelo.sobreavisado.nucleo;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;
import java.util.Map;
import java.util.regex.Pattern;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Cripto.java: abre o envelope em que a escala fica no GitHub.
 *
 * É o espelho de app/js/dados/cripto.js (a referência). O envelope é um JSON
 * { formato: 1, iv, dados } com iv e dados em base64 comum; a cifra é
 * AES-256-GCM, tag de 128 bits (no fim de `dados`, como a WebCrypto grava) e
 * dado adicional autenticado "sobreavisado/escala/1". A chave são 32 bytes em
 * base64 de URL, sem "=". Os vetores de tools/gen_vetores.mjs conferem que
 * este código abre o que o JavaScript cifrou.
 *
 * DECISÕES
 * --------
 * - O widget só lê: aqui não há `cifrar`. Quem grava é o app (PWA).
 * - Toda falha vira ErroDeCifra, com mensagem em português que diz o que
 *   fazer e um `motivo` que o resto do app usa para escolher o texto do
 *   widget. Chave errada, byte trocado e dado adicional diferente são a mesma
 *   falha (NAO_ABRE): o GCM não distingue, e não deve.
 * - A UTF-8 é estrita: um byte inválido é erro, não um "?" calado.
 * - Nenhuma mensagem de erro repete a chave nem o conteúdo do envelope.
 */
public final class Cripto {

    /** O dado adicional autenticado de todo envelope da escala. */
    public static final String DADO_ADICIONAL = "sobreavisado/escala/1";

    private static final int FORMATO_DO_ENVELOPE = 1;
    private static final int BITS_DA_TAG = 128;
    private static final int BYTES_DA_CHAVE = 32;
    private static final Pattern BASE64 = Pattern.compile("[A-Za-z0-9+/]+={0,2}");
    private static final Pattern CHAVE = Pattern.compile("[A-Za-z0-9_-]{43}");

    /** Por que o envelope não abriu. */
    public enum Motivo {
        /** O que veio não tem a forma de um envelope (não é JSON, falta campo, formato diferente). */
        NAO_EH_ENVELOPE,
        /** A chave não abre o envelope, ou o conteúdo foi alterado. */
        NAO_ABRE,
        /** A chave guardada neste aparelho não tem 32 bytes. */
        CHAVE_INCOMPLETA,
        /** O envelope abriu, mas o conteúdo não é um texto UTF-8 válido. */
        ILEGIVEL
    }

    /** O envelope não abriu com a chave dada, ou nem é envelope. */
    public static final class ErroDeCifra extends Exception {
        private static final long serialVersionUID = 1L;

        public final Motivo motivo;

        public ErroDeCifra(Motivo motivo, String mensagem) {
            super(mensagem);
            this.motivo = motivo;
        }
    }

    private Cripto() {
    }

    /**
     * A chave de 32 bytes a partir do texto do convite (base64 de URL, 43 caracteres).
     *
     * @throws ErroDeCifra (CHAVE_INCOMPLETA) se o texto não for uma chave
     */
    public static byte[] chaveDe(String base64Url) throws ErroDeCifra {
        if (base64Url == null || !CHAVE.matcher(base64Url).matches()) {
            throw chaveIncompleta();
        }
        byte[] chave = Base64.getUrlDecoder().decode(base64Url);
        if (chave.length != BYTES_DA_CHAVE) {
            throw chaveIncompleta();
        }
        return chave;
    }

    /** Diz se o valor tem a forma de um envelope (não diz se ele abre). */
    public static boolean ehEnvelope(Object valor) {
        Map<String, Object> envelope = Json.objeto(valor);
        if (envelope == null) {
            return false;
        }
        Long formato = Json.inteiro(envelope.get("formato"));
        String iv = Json.texto(envelope.get("iv"));
        String dados = Json.texto(envelope.get("dados"));
        return formato != null && formato == FORMATO_DO_ENVELOPE
                && iv != null && BASE64.matcher(iv).matches()
                && dados != null && BASE64.matcher(dados).matches();
    }

    /**
     * Abre um envelope que veio como texto (o conteúdo do arquivo no GitHub).
     *
     * @return o texto UTF-8 que estava cifrado
     * @throws ErroDeCifra se não for envelope, se a chave não abrir ou se o conteúdo foi alterado
     */
    public static String abrirTexto(String envelopeJson, byte[] chave) throws ErroDeCifra {
        Object envelope;
        try {
            envelope = Json.ler(envelopeJson);
        } catch (Json.ErroDeJson e) {
            throw naoEhEnvelope();
        }
        return abrir(envelope, chave);
    }

    /**
     * Abre um envelope que já foi lido como JSON.
     *
     * @param envelope o valor lido por Json.ler
     * @return o texto UTF-8 que estava cifrado
     * @throws ErroDeCifra se não for envelope, se a chave não abrir ou se o conteúdo foi alterado
     */
    public static String abrir(Object envelope, byte[] chave) throws ErroDeCifra {
        if (!ehEnvelope(envelope)) {
            throw naoEhEnvelope();
        }
        if (chave == null || chave.length != BYTES_DA_CHAVE) {
            throw chaveIncompleta();
        }
        Map<String, Object> campos = Json.objeto(envelope);
        byte[] aberto;
        try {
            byte[] iv = Base64.getDecoder().decode(Json.texto(campos.get("iv")));
            byte[] dados = Base64.getDecoder().decode(Json.texto(campos.get("dados")));
            Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
            cifra.init(Cipher.DECRYPT_MODE, new SecretKeySpec(chave, "AES"), new GCMParameterSpec(BITS_DA_TAG, iv));
            cifra.updateAAD(DADO_ADICIONAL.getBytes(StandardCharsets.UTF_8));
            aberto = cifra.doFinal(dados);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            // GCM: chave errada, byte trocado e dado adicional diferente caem aqui, sem distinção.
            throw new ErroDeCifra(Motivo.NAO_ABRE, "Não foi possível abrir a escala com a chave deste aparelho. "
                    + "A chave pode ter sido trocada: peça um convite novo a quem cuida da escala.");
        }
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(aberto))
                    .toString();
        } catch (CharacterCodingException e) {
            throw new ErroDeCifra(Motivo.ILEGIVEL,
                    "A escala abriu, mas o conteúdo não é legível. Avise quem cuida da escala.");
        }
    }

    private static ErroDeCifra naoEhEnvelope() {
        return new ErroDeCifra(Motivo.NAO_EH_ENVELOPE,
                "O arquivo da escala no GitHub não está no formato do app. Avise quem cuida da escala.");
    }

    private static ErroDeCifra chaveIncompleta() {
        return new ErroDeCifra(Motivo.CHAVE_INCOMPLETA,
                "A chave da escala está incompleta neste aparelho. Abra o convite de novo.");
    }
}
