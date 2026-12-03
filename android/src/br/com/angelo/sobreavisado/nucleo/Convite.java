package br.com.angelo.sobreavisado.nucleo;

import java.net.URI;
import java.net.URISyntaxException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Convite.java: o que o PWA entrega ao widget para ele ler a escala.
 *
 * É o espelho de lerConvite/camposConferidos em app/js/dominio/convite.js (a
 * referência). O código do convite é o base64 de URL, sem "=", de um JSON
 * { v, dono, repo, caminho, token, chave, app }. O PWA o entrega ao app por um
 * link intent:// que vira uma Intent VIEW com data sobreavisado://convite/<codigo>.
 *
 * O CONVITE É UMA SENHA: quem o tem lê e edita a escala. Por isso:
 * - toString() nunca imprime o token nem a chave, e as mensagens de erro
 *   nunca repetem o que foi lido;
 * - campos a mais no JSON são ignorados, nunca repassados: um convite forjado
 *   não aponta a sincronia para outro servidor (a API é sempre a do GitHub);
 * - um convite de versão maior que a deste app é recusado, com a instrução de
 *   atualizar o app do widget.
 *
 * As regras de cada campo são as mesmas do JavaScript (dono, repo, caminho
 * sem ".." e sem barra no começo, token github_pat_ ou gh[pousr]_, chave de
 * 43 caracteres que decodifica para 32 bytes, endereço do app em https, ou em
 * http só para localhost e 127.0.0.1, terminando em "/"). Um campo que não é
 * texto é recusado; o JavaScript, ao contrário, converteria um número em texto
 * antes de testar. O PWA nunca gera um convite assim.
 */
public final class Convite {

    /** A versão do formato do convite que este app lê. */
    public static final int VERSAO = 1;

    private static final Pattern DONO = Pattern.compile("[A-Za-z0-9][A-Za-z0-9-]{0,38}");
    private static final Pattern REPO = Pattern.compile("[A-Za-z0-9._-]{1,100}");
    /**
     * Um pedaço do caminho entre barras. O caminho é conferido pedaço a pedaço, num laço: o
     * padrão de grupo repetido que havia aqui estourava a pilha com um caminho de milhares de
     * pastas, e um link forjado fechava o app (revisão de 2026-12-03). O JavaScript segue a
     * mesma regra (app/js/dominio/convite.js), e os vetores conferem as duas.
     */
    private static final Pattern SEGMENTO = Pattern.compile("[A-Za-z0-9._-]+");
    /** Tamanho máximo do caminho e do código do convite, os mesmos do JavaScript. */
    private static final int MAXIMO_DO_CAMINHO = 255;
    private static final int MAXIMO_DO_CODIGO = 4096;
    private static final Pattern TOKEN =
            Pattern.compile("(?:github_pat_[A-Za-z0-9_]{20,255}|gh[pousr]_[A-Za-z0-9]{30,255})");
    private static final Pattern CHAVE = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final Pattern CODIGO = Pattern.compile("[A-Za-z0-9_-]+");
    private static final String MARCA = "#convite=";

    private static final String INCOMPLETO = "O convite está incompleto. Peça o link de novo a quem o enviou.";
    private static final String NAO_EH_CONVITE =
            "Este texto não é um convite do Sobreavisado. Abra o link inteiro que chegou pelo WhatsApp.";
    private static final String VERSAO_NOVA =
            "Este convite é de uma versão mais nova do app. Atualize o app do widget e abra o link de novo.";

    /** O convite foi recusado; a mensagem diz o que fazer. */
    public static final class ErroDeConvite extends Exception {
        private static final long serialVersionUID = 1L;

        public ErroDeConvite(String mensagem) {
            super(mensagem);
        }
    }

    public final String dono;
    public final String repo;
    public final String caminho;
    public final String token;
    /** A chave da escala, em base64 de URL (32 bytes). */
    public final String chave;
    /** O endereço do app (PWA), sempre terminado em "/". */
    public final String app;

    private Convite(String dono, String repo, String caminho, String token, String chave, String app) {
        this.dono = dono;
        this.repo = repo;
        this.caminho = caminho;
        this.token = token;
        this.chave = chave;
        this.app = app;
    }

    /**
     * Monta um convite a partir dos campos, com as mesmas conferências da leitura.
     *
     * @throws ErroDeConvite se algum campo não formaria um convite válido
     */
    public static Convite criar(String dono, String repo, String caminho, String token, String chave, String app)
            throws ErroDeConvite {
        if (!camposValidos(dono, repo, caminho, token, chave, app)) {
            throw new ErroDeConvite(INCOMPLETO);
        }
        return new Convite(dono, repo, caminho, token, chave, app);
    }

    /**
     * Lê um convite: o link inteiro, só o fragmento ou só o código. Espaços e
     * quebras de linha no meio (um app de mensagem que quebrou o link) são
     * ignorados. O código é base64 de URL sem "=", como o PWA o gera.
     *
     * @throws ErroDeConvite com uma frase que diz o que fazer
     */
    public static Convite ler(String texto) throws ErroDeConvite {
        if (texto == null) {
            throw new ErroDeConvite(NAO_EH_CONVITE);
        }
        String limpo = semEspacos(texto);
        int marca = limpo.indexOf(MARCA);
        String codigo = marca >= 0 ? limpo.substring(marca + MARCA.length()) : limpo;
        if (codigo.isEmpty() || codigo.length() > MAXIMO_DO_CODIGO || !CODIGO.matcher(codigo).matches()) {
            throw new ErroDeConvite(NAO_EH_CONVITE);
        }

        Map<String, Object> dados;
        try {
            byte[] bytes = Base64.getUrlDecoder().decode(codigo);
            String json = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes))
                    .toString();
            dados = Json.objeto(Json.ler(json));
        } catch (IllegalArgumentException | CharacterCodingException | Json.ErroDeJson e) {
            throw new ErroDeConvite(NAO_EH_CONVITE);
        }
        Long versao = dados == null ? null : Json.inteiro(dados.get("v"));
        if (versao == null) {
            throw new ErroDeConvite(NAO_EH_CONVITE);
        }
        if (versao > VERSAO) {
            throw new ErroDeConvite(VERSAO_NOVA);
        }
        return criar(
                Json.texto(dados.get("dono")),
                Json.texto(dados.get("repo")),
                Json.texto(dados.get("caminho")),
                Json.texto(dados.get("token")),
                Json.texto(dados.get("chave")),
                Json.texto(dados.get("app")));
    }

    /** Sem o token e sem a chave: um convite que cai num log não vaza a senha. */
    @Override
    public String toString() {
        return "Convite{dono=" + dono + ", repo=" + repo + ", caminho=" + caminho + ", token=***, chave=***, app=" + app + "}";
    }

    // ---- Conferências (as mesmas de validarConexao e camposConferidos do JavaScript) ----

    private static boolean camposValidos(String dono, String repo, String caminho, String token, String chave, String app) {
        return dono != null && DONO.matcher(dono).matches()
                && repo != null && REPO.matcher(repo).matches() && !repo.equals(".") && !repo.equals("..")
                && caminhoValido(caminho)
                && token != null && TOKEN.matcher(token).matches()
                && chave != null && CHAVE.matcher(chave).matches() && Base64.getUrlDecoder().decode(chave).length == 32
                && appValido(app);
    }

    /** Diz se um caminho de arquivo é relativo e não sobe de pasta. */
    private static boolean caminhoValido(String caminho) {
        if (caminho == null || caminho.isEmpty() || caminho.length() > MAXIMO_DO_CAMINHO) {
            return false;
        }
        for (String parte : caminho.split("/", -1)) {
            if (!SEGMENTO.matcher(parte).matches() || parte.equals(".") || parte.equals("..")) {
                return false;
            }
        }
        return true;
    }

    /** Diz se o endereço do app é HTTPS (ou localhost, para desenvolver) e termina em barra. */
    private static boolean appValido(String app) {
        if (app == null || !app.endsWith("/")) {
            return false;
        }
        try {
            URI uri = new URI(app);
            String esquema = uri.getScheme();
            String host = uri.getHost();
            if (esquema == null || host == null) {
                return false;
            }
            boolean local = esquema.equalsIgnoreCase("http")
                    && (host.equalsIgnoreCase("localhost") || host.equals("127.0.0.1"));
            return (esquema.equalsIgnoreCase("https") || local)
                    && uri.getRawFragment() == null && uri.getRawQuery() == null && uri.getRawUserInfo() == null;
        } catch (URISyntaxException e) {
            return false;
        }
    }

    /** Tira todo espaço em branco, como o replace(/\s+/g, '') do JavaScript. */
    private static String semEspacos(String texto) {
        StringBuilder limpo = new StringBuilder(texto.length());
        for (int i = 0; i < texto.length(); i++) {
            char c = texto.charAt(i);
            if (!Character.isWhitespace(c) && !Character.isSpaceChar(c) && c != '﻿') {
                limpo.append(c);
            }
        }
        return limpo.toString();
    }
}
