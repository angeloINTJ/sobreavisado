package br.com.angelo.sobreavisado.nucleo;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Json.java: leitor de JSON mínimo e estrito, sem dependência.
 *
 * POR QUE EXISTE
 * --------------
 * O widget lê três textos JSON: o envelope cifrado, a resposta da API do
 * GitHub e a escala. O org.json do Android não existe no JVM dos testes, e o
 * núcleo (este pacote) tem de compilar sem android.jar. Um leitor de umas
 * duzentas linhas resolve. Os casos de teste (TesteJson) foram escritos pela
 * gramática do JSON, com a intenção de aceitar e recusar o mesmo que o
 * JSON.parse do JavaScript; um teste diferencial contra o próprio JSON.parse
 * ainda não foi feito (2026-12-03).
 *
 * DECISÕES
 * --------
 * - Estrito como o JSON.parse: sem vírgula sobrando, sem aspas simples, sem
 *   comentário, sem BOM, números pela gramática (nada de 01, .5, 1., +1, NaN)
 *   e nenhum caractere de controle solto dentro de string.
 * - Tipos devolvidos: Map (LinkedHashMap), List (ArrayList), String, Double,
 *   Boolean e null. Todo número é Double, como no JavaScript.
 * - Escapes unicode de quatro dígitos (barra invertida, u e quatro dígitos
 *   hexadecimais): cada um vira um char, e dois escapes de um par substituto
 *   (um emoji, por exemplo) se juntam sozinhos. Um substituto solto é
 *   mantido, como no JavaScript.
 * - A profundidade é limitada: um documento aninhado demais não pode estourar
 *   a pilha do widget. A escala real tem quatro níveis.
 * - As mensagens de erro dizem a posição e nunca copiam o texto lido: o
 *   texto pode ser um convite, com token e chave.
 */
public final class Json {

    /** Níveis de objeto e lista aninhados que o leitor aceita. */
    private static final int PROFUNDIDADE_MAXIMA = 200;

    /** O texto não é um JSON válido. */
    public static final class ErroDeJson extends Exception {
        private static final long serialVersionUID = 1L;

        public ErroDeJson(String mensagem) {
            super(mensagem);
        }
    }

    private final String texto;
    private int posicao;

    private Json(String texto) {
        this.texto = texto;
    }

    /**
     * Lê um texto JSON inteiro.
     *
     * @param texto o JSON
     * @return Map, List, String, Double, Boolean ou null
     * @throws ErroDeJson se o texto não é JSON, ou se sobra algo depois do valor
     */
    public static Object ler(String texto) throws ErroDeJson {
        if (texto == null) {
            throw new ErroDeJson("JSON inválido: não há texto para ler.");
        }
        Json leitor = new Json(texto);
        leitor.pularEspacos();
        Object valor = leitor.lerValor(0);
        leitor.pularEspacos();
        if (leitor.posicao < texto.length()) {
            throw leitor.erro("sobrou texto depois do valor");
        }
        return valor;
    }

    // ---- Acesso sem exceção: o que não tem a forma pedida volta null ----

    /** O valor como objeto, ou null se não for um. */
    @SuppressWarnings("unchecked")
    public static Map<String, Object> objeto(Object valor) {
        return valor instanceof Map ? (Map<String, Object>) valor : null;
    }

    /** O valor como lista, ou null se não for uma. */
    @SuppressWarnings("unchecked")
    public static List<Object> lista(Object valor) {
        return valor instanceof List ? (List<Object>) valor : null;
    }

    /** O valor como texto, ou null se não for um. */
    public static String texto(Object valor) {
        return valor instanceof String ? (String) valor : null;
    }

    /**
     * O valor como inteiro seguro (como Number.isSafeInteger do JavaScript):
     * 1 e 1.0 passam, 1.5 e "1" não.
     */
    public static Long inteiro(Object valor) {
        if (!(valor instanceof Double)) {
            return null;
        }
        double numero = (Double) valor;
        boolean inteiro = !Double.isInfinite(numero) && numero == Math.rint(numero);
        return inteiro && Math.abs(numero) <= 9007199254740991.0 ? Long.valueOf((long) numero) : null;
    }

    // ---- Leitura ----

    private Object lerValor(int nivel) throws ErroDeJson {
        if (nivel > PROFUNDIDADE_MAXIMA) {
            throw erro("estruturas aninhadas demais");
        }
        if (posicao >= texto.length()) {
            throw erro("o texto acabou antes do valor");
        }
        char c = texto.charAt(posicao);
        switch (c) {
            case '{':
                return lerObjeto(nivel);
            case '[':
                return lerLista(nivel);
            case '"':
                return lerString();
            case 't':
                lerPalavra("true");
                return Boolean.TRUE;
            case 'f':
                lerPalavra("false");
                return Boolean.FALSE;
            case 'n':
                lerPalavra("null");
                return null;
            default:
                if (c == '-' || ehDigito(c)) {
                    return lerNumero();
                }
                throw erro("caractere inesperado");
        }
    }

    private Map<String, Object> lerObjeto(int nivel) throws ErroDeJson {
        posicao++; // {
        Map<String, Object> objeto = new LinkedHashMap<>();
        pularEspacos();
        if (proximoEh('}')) {
            posicao++;
            return objeto;
        }
        while (true) {
            pularEspacos();
            if (!proximoEh('"')) {
                throw erro("esperava o nome de um campo entre aspas");
            }
            String chave = lerString();
            pularEspacos();
            exigir(':');
            pularEspacos();
            objeto.put(chave, lerValor(nivel + 1));
            pularEspacos();
            if (proximoEh(',')) {
                posicao++;
                continue;
            }
            exigir('}');
            return objeto;
        }
    }

    private List<Object> lerLista(int nivel) throws ErroDeJson {
        posicao++; // [
        List<Object> lista = new ArrayList<>();
        pularEspacos();
        if (proximoEh(']')) {
            posicao++;
            return lista;
        }
        while (true) {
            pularEspacos();
            lista.add(lerValor(nivel + 1));
            pularEspacos();
            if (proximoEh(',')) {
                posicao++;
                continue;
            }
            exigir(']');
            return lista;
        }
    }

    private String lerString() throws ErroDeJson {
        posicao++; // aspas que abrem
        StringBuilder montado = null; // só nasce se houver escape
        int inicio = posicao;
        while (true) {
            if (posicao >= texto.length()) {
                throw erro("string sem aspas de fechamento");
            }
            char c = texto.charAt(posicao);
            if (c == '"') {
                String valor = montado == null
                        ? texto.substring(inicio, posicao)
                        : montado.append(texto, inicio, posicao).toString();
                posicao++;
                return valor;
            }
            if (c < 0x20) {
                throw erro("caractere de controle dentro de string");
            }
            if (c != '\\') {
                posicao++;
                continue;
            }
            if (montado == null) {
                montado = new StringBuilder();
            }
            montado.append(texto, inicio, posicao);
            posicao++; // a barra
            if (posicao >= texto.length()) {
                throw erro("escape incompleto");
            }
            switch (texto.charAt(posicao)) {
                case '"':
                    montado.append('"');
                    break;
                case '\\':
                    montado.append('\\');
                    break;
                case '/':
                    montado.append('/');
                    break;
                case 'b':
                    montado.append('\b');
                    break;
                case 'f':
                    montado.append('\f');
                    break;
                case 'n':
                    montado.append('\n');
                    break;
                case 'r':
                    montado.append('\r');
                    break;
                case 't':
                    montado.append('\t');
                    break;
                case 'u':
                    montado.append(lerEscapeUnicode());
                    break;
                default:
                    throw erro("escape inválido");
            }
            posicao++;
            inicio = posicao;
        }
    }

    /** Lê os quatro dígitos depois de \\u; deixa a posição no último deles. */
    private char lerEscapeUnicode() throws ErroDeJson {
        if (posicao + 4 >= texto.length()) {
            throw erro("escape \\u incompleto");
        }
        int codigo = 0;
        for (int i = 1; i <= 4; i++) {
            int digito = valorHexa(texto.charAt(posicao + i));
            if (digito < 0) {
                throw erro("escape \\u pede quatro dígitos hexadecimais");
            }
            codigo = codigo * 16 + digito;
        }
        posicao += 4;
        return (char) codigo;
    }

    private Double lerNumero() throws ErroDeJson {
        int inicio = posicao;
        if (proximoEh('-')) {
            posicao++;
        }
        if (posicao >= texto.length() || !ehDigito(texto.charAt(posicao))) {
            throw erro("número inválido");
        }
        if (texto.charAt(posicao) == '0') {
            posicao++; // um zero à esquerda não pode ser seguido de outro dígito
        } else {
            pularDigitos();
        }
        if (proximoEh('.')) {
            posicao++;
            if (posicao >= texto.length() || !ehDigito(texto.charAt(posicao))) {
                throw erro("número inválido: faltam dígitos depois do ponto");
            }
            pularDigitos();
        }
        if (proximoEh('e') || proximoEh('E')) {
            posicao++;
            if (proximoEh('+') || proximoEh('-')) {
                posicao++;
            }
            if (posicao >= texto.length() || !ehDigito(texto.charAt(posicao))) {
                throw erro("número inválido: faltam dígitos no expoente");
            }
            pularDigitos();
        }
        return Double.valueOf(texto.substring(inicio, posicao));
    }

    private void lerPalavra(String palavra) throws ErroDeJson {
        if (!texto.startsWith(palavra, posicao)) {
            throw erro("caractere inesperado");
        }
        posicao += palavra.length();
    }

    // ---- Apoio ----

    private void pularEspacos() {
        while (posicao < texto.length()) {
            char c = texto.charAt(posicao);
            if (c != ' ' && c != '\t' && c != '\n' && c != '\r') {
                return;
            }
            posicao++;
        }
    }

    private void pularDigitos() {
        while (posicao < texto.length() && ehDigito(texto.charAt(posicao))) {
            posicao++;
        }
    }

    private boolean proximoEh(char esperado) {
        return posicao < texto.length() && texto.charAt(posicao) == esperado;
    }

    private void exigir(char esperado) throws ErroDeJson {
        if (!proximoEh(esperado)) {
            throw erro("esperava '" + esperado + "'");
        }
        posicao++;
    }

    private static boolean ehDigito(char c) {
        return c >= '0' && c <= '9';
    }

    private static int valorHexa(char c) {
        if (c >= '0' && c <= '9') {
            return c - '0';
        }
        if (c >= 'a' && c <= 'f') {
            return c - 'a' + 10;
        }
        if (c >= 'A' && c <= 'F') {
            return c - 'A' + 10;
        }
        return -1;
    }

    private ErroDeJson erro(String motivo) {
        return new ErroDeJson("JSON inválido na posição " + posicao + ": " + motivo + ".");
    }
}
