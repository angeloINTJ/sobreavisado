import br.com.angelo.sobreavisado.nucleo.Json;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * TesteJson.java: o leitor de JSON aceita o que o JSON.parse do JavaScript
 * aceita, devolve os mesmos valores e recusa o que ele recusa.
 *
 * Os textos usam aspas simples no lugar das duplas (aspa(...)) para ficarem
 * legíveis; os casos que precisam de aspa simples de verdade passam por
 * Json.ler direto.
 */
final class TesteJson {

    private TesteJson() {
    }

    private static Object ler(String texto) throws Exception {
        return Json.ler(aspa(texto));
    }

    private static String aspa(String texto) {
        return texto.replace('\'', '"');
    }

    static void executar() {
        Teste.grupo("Json: valores");
        Teste.caso("escalares", () -> {
            Teste.igual("null", null, ler("null"));
            Teste.igual("true", Boolean.TRUE, ler("true"));
            Teste.igual("false", Boolean.FALSE, ler("false"));
            Teste.igual("inteiro", 42.0, ler("42"));
            Teste.igual("negativo", -7.0, ler("-7"));
            Teste.igual("zero", 0.0, ler("0"));
            Teste.igual("zero negativo guarda o sinal", -0.0, ler("-0"));
            Teste.igual("fração", 0.5, ler("0.5"));
            Teste.igual("expoente", 1500.0, ler("1.5e3"));
            Teste.igual("expoente maiúsculo e negativo", 0.01, ler("1E-2"));
            Teste.igual("expoente com sinal", -125.0, ler("-1.25E+2"));
            Teste.igual("o maior inteiro seguro", 9007199254740991.0, ler("9007199254740991"));
            Teste.igual("estouro vira infinito, como no JavaScript", Double.POSITIVE_INFINITY, ler("1e999"));
            Teste.igual("espaços em volta", 1.0, ler(" \t\r\n 1 \n"));
        });
        Teste.caso("strings", () -> {
            Teste.igual("vazia", "", ler("''"));
            Teste.igual("acentos crus", "Conceição Araújo", ler("'Conceição Araújo'"));
            Teste.igual("escapes simples", "a\"b\\c/d\be\ff\ng\rh\ti", ler("'a\\\"b\\\\c\\/d\\be\\ff\\ng\\rh\\ti'"));
            Teste.igual("\\u minúsculo", "ç", ler("'\\u00e7'"));
            Teste.igual("\\u maiúsculo", "ç", ler("'\\u00E7'"));
            Teste.igual("\\u0000 é aceito dentro de string", "\u0000", ler("'\\u0000'"));
            String sorriso = new String(Character.toChars(0x1F600));
            Teste.igual("par substituto", sorriso, ler("'\\ud83d\\ude00'"));
            Teste.igual("par substituto no meio do texto", "a" + sorriso + "b", ler("'a\\uD83D\\uDE00b'"));
            Teste.igual("caractere fora do plano básico, cru", sorriso, ler("'" + sorriso + "'"));
            Teste.igual("substituto solto é mantido", "\ud800", ler("'\\ud800'"));
            Teste.igual("U+2028 cru é aceito", "\u2028", ler("'\u2028'"));
            Teste.igual("texto depois de um escape", "a\nb", ler("'a\\nb'"));
            Teste.igual("escape no começo e no fim", "\n\n", ler("'\\n\\n'"));
        });
        Teste.caso("listas e objetos", () -> {
            Teste.igual("lista vazia", new ArrayList<Object>(), ler("[]"));
            Teste.igual("objeto vazio", new LinkedHashMap<String, Object>(), ler("{}"));
            Teste.igual("lista mista", Arrays.asList(1.0, 2.0, null, "x", Boolean.TRUE, Boolean.FALSE), ler("[1, 2,null,'x' ,true,false]"));
            Teste.igual("objeto", Map.of("a", 1.0, "b", "x"), ler("{'a':1,'b':'x'}"));
            Teste.igual("aninhado", Map.of("a", List.of(1.0, Map.of("b", Arrays.asList((Object) null)))), ler("{'a':[1,{'b':[null]}]}"));
            Teste.igual("espaços entre tudo", Map.of("a", List.of(1.0)), ler(" { 'a' : [ 1 ] } "));
            Teste.igual("chave repetida vale a última", Map.of("a", 2.0), ler("{'a':1,'a':2}"));
            Object objeto = ler("{'b':1,'a':2,'c':3}");
            Teste.igual("a ordem das chaves é a do texto", List.of("b", "a", "c"), new ArrayList<>(Json.objeto(objeto).keySet()));
            Teste.igual("chave com escape", Map.of("a\"b", 1.0), ler("{'a\\\"b':1}"));
        });
        Teste.caso("profundidade", () -> {
            Teste.verdadeiro("200 níveis passam", Json.ler("[".repeat(200) + "]".repeat(200)) instanceof List);
            Teste.lanca("300 níveis são recusados, sem estourar a pilha", Json.ErroDeJson.class,
                    () -> Json.ler("[".repeat(300) + "]".repeat(300)));
            Teste.lanca("objetos aninhados demais", Json.ErroDeJson.class,
                    () -> Json.ler("{\"a\":".repeat(300) + "1" + "}".repeat(300)));
        });
        Teste.caso("texto grande", () -> {
            // O tamanho de uma foto em base64 dentro de uma escala.
            String grande = "A".repeat(1_500_000);
            Object lido = Json.ler("{\"foto\":\"" + grande + "\",\"n\":[1,2]}");
            Teste.igual("o texto grande volta inteiro", grande, Json.objeto(lido).get("foto"));
            String comEscapes = "ab\\n".repeat(300_000);
            Teste.igual("e com escapes também", "ab\n".repeat(300_000), Json.ler("\"" + comEscapes + "\""));
        });

        Teste.grupo("Json: o que é recusado");
        String[] recusados = {
            "", "   ", "{", "}", "[", "]", ",", ":",
            "{'a'}", "{'a':}", "{'a' 1}", "{a:1}", "{1:1}", "{'a':1,}", "{,}", "{'a':1 'b':2}", "{'a':1,,'b':2}",
            "[1,]", "[,1]", "[1 2]", "[1,,2]", "[1}", "{'a':1]",
            "01", "00", "-", "-a", ".5", "1.", "1.e3", "1e", "1e+", "1e+x", "+1", "0x10", "--1", "1-",
            "NaN", "Infinity", "-Infinity", "undefined",
            "1 2", "{} x", "[] []", "true false", "nullx",
            "tru", "nul", "fals", "True", "NULL", "truee",
            "'abc", "'a\nb'", "'a\tb'", "'a\rb'", "'a\u0001b'", "'\\x41'", "'\\u12'", "'\\u12G4'", "'\\u00e'", "'\\", "'\\'",
            "\uFEFF{}", "/* c */ 1", "// c\n1", "[1, /* c */ 2]",
        };
        for (String texto : recusados) {
            String rotulo = "recusa <" + texto.replace("\n", "\\n").replace("\t", "\\t").replace("\r", "\\r") + ">";
            Teste.lanca(rotulo, Json.ErroDeJson.class, () -> ler(texto));
        }
        Teste.lanca("aspas simples de verdade", Json.ErroDeJson.class, () -> Json.ler("{'a':1}"));
        Teste.lanca("texto null", Json.ErroDeJson.class, () -> Json.ler(null));
        Teste.caso("a mensagem diz a posição e não copia o texto lido", () -> {
            Json.ErroDeJson erro = Teste.lanca("erro", Json.ErroDeJson.class, () -> Json.ler("{\"token\":\"segredo123\",}"));
            Teste.verdadeiro("diz a posição", erro != null && erro.getMessage().contains("posição 22"));
            Teste.verdadeiro("não copia o conteúdo", erro != null && !erro.getMessage().contains("segredo123"));
        });

        Teste.grupo("Json: acesso sem exceção");
        Teste.caso("objeto, lista e texto", () -> {
            Object objeto = ler("{'a':1}");
            Teste.igual("objeto de um objeto", Map.of("a", 1.0), Json.objeto(objeto));
            Teste.igual("objeto de uma lista", null, Json.objeto(ler("[]")));
            Teste.igual("objeto de null", null, Json.objeto(null));
            Teste.igual("lista de uma lista", List.of(), Json.lista(ler("[]")));
            Teste.igual("lista de um objeto", null, Json.lista(objeto));
            Teste.igual("texto de um texto", "x", Json.texto("x"));
            Teste.igual("texto de um número", null, Json.texto(1.0));
            Teste.igual("texto de null", null, Json.texto(null));
        });
        Teste.caso("inteiro seguro", () -> {
            Teste.igual("1.0", 1L, Json.inteiro(1.0));
            Teste.igual("-3.0", -3L, Json.inteiro(-3.0));
            Teste.igual("0.0", 0L, Json.inteiro(0.0));
            Teste.igual("1.5", null, Json.inteiro(1.5));
            Teste.igual("texto", null, Json.inteiro("1"));
            Teste.igual("null", null, Json.inteiro(null));
            Teste.igual("boolean", null, Json.inteiro(Boolean.TRUE));
            Teste.igual("infinito", null, Json.inteiro(Double.POSITIVE_INFINITY));
            Teste.igual("NaN", null, Json.inteiro(Double.NaN));
            Teste.igual("o maior seguro", 9007199254740991L, Json.inteiro(9007199254740991.0));
            Teste.igual("um acima do maior seguro", null, Json.inteiro(9007199254740992.0));
        });
    }
}
