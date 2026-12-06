package br.com.angelo.sobreavisado.nucleo;

import java.net.URI;
import java.net.URISyntaxException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Convite.java: o que o PWA entrega ao widget para ele ler a escala.
 *
 * É o espelho de lerConvite/camposConferidos em app/js/dominio/convite.js (a
 * referência). O código do convite é o base64 de URL, sem "=", de um JSON
 * { v, dono, repo, caminho, token, chave, app, equipe?, ver? }. O PWA o entrega
 * ao app por um link intent:// que vira uma Intent VIEW com data
 * sobreavisado://convite/<codigo>.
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
 * http só para localhost e 127.0.0.1, terminando em "/").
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
    private static final int MAXIMO_DO_CODIGO = 8192;
    private static final int MAXIMO_DE_VER = 10;
    private static final int MAXIMO_DA_EQUIPE = 40;
    private static final Pattern ID_CONVITE = Pattern.compile("[A-Za-z0-9_-]{1,40}");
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
    /** Nome da equipe, ou "" quando não informado. */
    public final String equipe;
    /** Identificador único do convite para revogação individual, ou "" quando ausente. */
    public final String id;
    /** Todas as equipes do convite (a principal seguida das extras de `ver`), nunca vazia. */
    public final List<Convite> equipes;

    private Convite(String dono, String repo, String caminho, String token, String chave, String app, String equipe,
            String id, List<Convite> extras) {
        this.dono = dono;
        this.repo = repo;
        this.caminho = caminho;
        this.token = token;
        this.chave = chave;
        this.app = app;
        this.equipe = equipe;
        this.id = idValido(id) ? id : "";
        List<Convite> todas = new ArrayList<>();
        todas.add(this);
        if (extras != null) {
            Set<String> vistas = new HashSet<>();
            vistas.add(chaveUnica());
            for (Convite extra : extras) {
                if (extra == null) {
                    continue;
                }
                if (todas.size() - 1 >= MAXIMO_DE_VER) {
                    break;
                }
                if (vistas.add(extra.chaveUnica())) {
                    String extraId = !extra.id.isEmpty() ? extra.id : this.id;
                    todas.add(new Convite(extra.dono, extra.repo, extra.caminho, extra.token, extra.chave, app, extra.equipe, extraId, null));
                }
            }
        }
        this.equipes = Collections.unmodifiableList(todas);
    }

    /**
     * Monta um convite de equipe única a partir dos campos, com as mesmas conferências da leitura.
     *
     * @throws ErroDeConvite se algum campo não formaria um convite válido
     */
    public static Convite criar(String dono, String repo, String caminho, String token, String chave, String app)
            throws ErroDeConvite {
        return criar(dono, repo, caminho, token, chave, app, "", "", null);
    }

    /**
     * Monta um convite a partir dos campos (com nome de equipe e equipes extras opcionais).
     *
     * @throws ErroDeConvite se algum campo não formaria um convite válido
     */
    public static Convite criar(String dono, String repo, String caminho, String token, String chave, String app,
            String equipe, List<Convite> extras) throws ErroDeConvite {
        return criar(dono, repo, caminho, token, chave, app, equipe, "", extras);
    }

    /**
     * Monta um convite a partir dos campos (com nome de equipe, id opcional e equipes extras).
     *
     * @throws ErroDeConvite se algum campo não formaria um convite válido
     */
    public static Convite criar(String dono, String repo, String caminho, String token, String chave, String app,
            String equipe, String id, List<Convite> extras) throws ErroDeConvite {
        if (!camposValidos(dono, repo, caminho, token, chave, app)) {
            throw new ErroDeConvite(INCOMPLETO);
        }
        return new Convite(dono, repo, caminho, token, chave, app, textoCurto(equipe, MAXIMO_DA_EQUIPE), id, extras);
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

        String dono = Json.texto(dados.get("dono"));
        String repo = Json.texto(dados.get("repo"));
        String caminho = Json.texto(dados.get("caminho"));
        String token = Json.texto(dados.get("token"));
        String chave = Json.texto(dados.get("chave"));
        String app = Json.texto(dados.get("app"));
        String equipe = textoCurto(Json.texto(dados.get("equipe")), MAXIMO_DA_EQUIPE);
        String id = Json.texto(dados.get("id"));
        if (!camposValidos(dono, repo, caminho, token, chave, app)) {
            throw new ErroDeConvite(INCOMPLETO);
        }

        List<Convite> extras = null;
        List<Object> ver = Json.lista(dados.get("ver"));
        if (ver != null) {
            extras = new ArrayList<>();
            Set<String> vistas = new HashSet<>();
            vistas.add(dono + "/" + repo + "/" + caminho);
            for (Object item : ver) {
                if (extras.size() >= MAXIMO_DE_VER) {
                    break;
                }
                Map<String, Object> mapa = Json.objeto(item);
                if (mapa == null) {
                    continue;
                }
                String extraDono = Json.texto(mapa.get("dono"));
                String extraRepo = Json.texto(mapa.get("repo"));
                String extraCaminho = Json.texto(mapa.get("caminho"));
                String extraToken = Json.texto(mapa.get("token"));
                String extraChave = Json.texto(mapa.get("chave"));
                if (!camposConexaoValidos(extraDono, extraRepo, extraCaminho, extraToken, extraChave)) {
                    continue;
                }
                String chaveUnica = extraDono + "/" + extraRepo + "/" + extraCaminho;
                if (!vistas.add(chaveUnica)) {
                    continue;
                }
                String extraEquipe = textoCurto(Json.texto(mapa.get("equipe")), MAXIMO_DA_EQUIPE);
                String extraId = Json.texto(mapa.get("id"));
                extras.add(new Convite(extraDono, extraRepo, extraCaminho, extraToken, extraChave, app, extraEquipe, extraId, null));
            }
        }
        return new Convite(dono, repo, caminho, token, chave, app, equipe, id, extras);
    }

    /** Identificador único do arquivo da escala no GitHub. */
    public String chaveUnica() {
        return dono + "/" + repo + "/" + caminho;
    }

    /** Nome legível da equipe (explícito ou derivado do caminho do arquivo, como nomeSugeridoDoCaminho no PWA). */
    public String nomeExibicao() {
        if (!equipe.isEmpty()) {
            return equipe;
        }
        int barra = caminho.lastIndexOf('/');
        String ultimo = barra >= 0 ? caminho.substring(barra + 1) : caminho;
        if (ultimo.length() >= 5 && ultimo.substring(ultimo.length() - 5).equalsIgnoreCase(".json")) {
            ultimo = ultimo.substring(0, ultimo.length() - 5);
        }
        String palavras = textoCurto(ultimo.replace('-', ' ').replace('_', ' '), MAXIMO_DA_EQUIPE);
        if (palavras.isEmpty() || palavras.equalsIgnoreCase("escala")) {
            return "Principal";
        }
        String capitalizado = Character.toUpperCase(palavras.charAt(0)) + palavras.substring(1);
        return capitalizado.length() > MAXIMO_DA_EQUIPE ? capitalizado.substring(0, MAXIMO_DA_EQUIPE) : capitalizado;
    }

    /** Sem o token e sem a chave: um convite que cai num log não vaza a senha. */
    @Override
    public String toString() {
        return "Convite{dono=" + dono + ", repo=" + repo + ", caminho=" + caminho
                + (equipe.isEmpty() ? "" : ", equipe=" + equipe)
                + ", equipes=" + equipes.size()
                + ", token=***, chave=***, app=" + app + "}";
    }

    // ---- Conferências (as mesmas de validarConexao e camposConferidos do JavaScript) ----

    private static boolean idValido(String id) {
        return id != null && ID_CONVITE.matcher(id).matches()
                && !"__proto__".equals(id) && !"constructor".equals(id) && !"toString".equals(id)
                && !"valueOf".equals(id) && !"hasOwnProperty".equals(id);
    }

    private static boolean camposValidos(String dono, String repo, String caminho, String token, String chave, String app) {
        return camposConexaoValidos(dono, repo, caminho, token, chave) && appValido(app);
    }

    private static boolean camposConexaoValidos(String dono, String repo, String caminho, String token, String chave) {
        return dono != null && DONO.matcher(dono).matches()
                && repo != null && REPO.matcher(repo).matches() && !repo.equals(".") && !repo.equals("..")
                && caminhoValido(caminho)
                && token != null && TOKEN.matcher(token).matches()
                && chave != null && CHAVE.matcher(chave).matches() && Base64.getUrlDecoder().decode(chave).length == 32;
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

    private static String textoCurto(String valor, int maximo) {
        if (valor == null) {
            return "";
        }
        StringBuilder limpo = new StringBuilder();
        boolean espacoPendente = false;
        for (int i = 0; i < valor.length(); i++) {
            char c = valor.charAt(i);
            if (Character.isWhitespace(c) || Character.isSpaceChar(c)) {
                if (limpo.length() > 0) {
                    espacoPendente = true;
                }
            } else {
                if (espacoPendente) {
                    if (limpo.length() >= maximo) {
                        break;
                    }
                    limpo.append(' ');
                    espacoPendente = false;
                }
                if (limpo.length() >= maximo) {
                    break;
                }
                limpo.append(c);
            }
        }
        return limpo.toString();
    }

    /** Tira todo espaço em branco, como o replace(/\s+/g, '') do JavaScript. */
    private static String semEspacos(String texto) {
        StringBuilder limpo = new StringBuilder(texto.length());
        for (int i = 0; i < texto.length(); i++) {
            char c = texto.charAt(i);
            if (!Character.isWhitespace(c) && !Character.isSpaceChar(c) && c != '\uFEFF') {
                limpo.append(c);
            }
        }
        return limpo.toString();
    }
}
