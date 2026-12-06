import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.Convite.ErroDeConvite;
import br.com.angelo.sobreavisado.nucleo.Json;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * TesteConvite.java: o Java lê os convites que o JavaScript gera e recusa os
 * que o JavaScript recusa, com as mesmas regras campo a campo.
 *
 * Os vetores de tests/vetores/convite.json dão o convite válido e os
 * recusados do PWA. Os casos extras cobrem as regras de convite.js uma a uma
 * (dono, repo, caminho, token, chave, endereço do app, versão, forma do
 * código) e o que é de segurança: o convite é uma senha, então nem toString
 * nem as mensagens de erro podem repetir o token ou a chave.
 */
final class TesteConvite {

    private static final String TOKEN = "github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ";
    private static final String CHAVE = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
    private static final String APP = "https://angelointj.github.io/sobreavisado/";

    private TesteConvite() {
    }

    /** Os campos de um convite válido, na ordem em que o PWA os grava, com `v` na frente. */
    private static Map<String, Object> bom() {
        Map<String, Object> campos = new LinkedHashMap<>();
        campos.put("v", 1.0);
        campos.put("dono", "angeloINTJ");
        campos.put("repo", "sobreavisado-dados");
        campos.put("caminho", "escala.json");
        campos.put("token", TOKEN);
        campos.put("chave", CHAVE);
        campos.put("app", APP);
        return campos;
    }

    /** O convite bom com um campo trocado (valor null grava null; um Double grava número). */
    private static String codigoCom(String campo, Object valor) {
        Map<String, Object> campos = bom();
        campos.put(campo, valor);
        return Apoio.codigoDoConvite(serializar(campos));
    }

    private static String serializar(Map<String, Object> campos) {
        StringBuilder json = new StringBuilder("{");
        for (Map.Entry<String, Object> campo : campos.entrySet()) {
            if (json.length() > 1) {
                json.append(',');
            }
            Object valor = campo.getValue();
            String texto = valor == null ? "null"
                    : valor instanceof Double ? String.valueOf(((Double) valor).longValue())
                    : "\"" + String.valueOf(valor).replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
            json.append('"').append(campo.getKey()).append("\":").append(texto);
        }
        return json.append('}').toString();
    }

    private static void recusa(String rotulo, String texto, String trechoDaMensagem) {
        ErroDeConvite erro = Teste.lanca(rotulo, ErroDeConvite.class, () -> Convite.ler(texto));
        Teste.verdadeiro(rotulo + ": a mensagem diz o que fazer (" + trechoDaMensagem + ")",
                erro != null && erro.getMessage().contains(trechoDaMensagem));
        if (erro != null) {
            Teste.verdadeiro(rotulo + ": a mensagem não repete o token nem a chave",
                    !erro.getMessage().contains(TOKEN) && !erro.getMessage().contains(CHAVE));
        }
    }

    static void executar(Map<String, Object> vetor) {
        Teste.grupo("Convite: vetores do JavaScript");
        Teste.caso("válidos", () -> {
            List<Object> validos = Json.lista(vetor.get("validos"));
            Teste.verdadeiro("há convites válidos nos vetores", validos != null && !validos.isEmpty());
            for (Object item : validos) {
                Map<String, Object> caso = Json.objeto(item);
                Map<String, Object> esperado = Json.objeto(caso.get("esperado"));
                Convite lido = Convite.ler((String) caso.get("codigo"));
                Teste.igual("dono", esperado.get("dono"), lido.dono);
                Teste.igual("repo", esperado.get("repo"), lido.repo);
                Teste.igual("caminho", esperado.get("caminho"), lido.caminho);
                Teste.igual("token", esperado.get("token"), lido.token);
                Teste.igual("chave", esperado.get("chave"), lido.chave);
                Teste.igual("app", esperado.get("app"), lido.app);
                String equipeEsperada = esperado.get("equipe") == null ? "" : (String) esperado.get("equipe");
                Teste.igual("equipe", equipeEsperada, lido.equipe);
                String idEsperado = esperado.get("id") == null ? "" : (String) esperado.get("id");
                Teste.igual("id", idEsperado, lido.id);
                List<Object> verEsperado = Json.lista(esperado.get("ver"));
                int totalEsperado = 1 + (verEsperado == null ? 0 : verEsperado.size());
                Teste.igual("total de equipes", totalEsperado, lido.equipes.size());
                if (verEsperado != null && !verEsperado.isEmpty()) {
                    Map<String, Object> extraEsperada = Json.objeto(verEsperado.get(0));
                    Convite extraLida = lido.equipes.get(1);
                    Teste.igual("extra caminho", extraEsperada.get("caminho"), extraLida.caminho);
                    Teste.igual("extra equipe", extraEsperada.get("equipe"), extraLida.equipe);
                    Teste.igual("extra id", extraEsperada.get("id") == null ? idEsperado : (String) extraEsperada.get("id"), extraLida.id);
                    Teste.igual("extra herda app", lido.app, extraLida.app);
                }
            }
        });
        Teste.caso("recusados", () -> {
            List<Object> recusados = Json.lista(vetor.get("recusados"));
            Teste.verdadeiro("há recusados nos vetores", recusados != null && !recusados.isEmpty());
            for (Object item : recusados) {
                Map<String, Object> caso = Json.objeto(item);
                String motivo = (String) caso.get("motivo");
                Teste.lanca("recusa: " + motivo, ErroDeConvite.class, () -> Convite.ler((String) caso.get("codigo")));
            }
        });

        Teste.grupo("Convite: formas do código");
        Teste.caso("link inteiro, fragmento, código puro, espaços e quebras de linha", () -> {
            String codigo = Apoio.codigoDoConvite(serializar(bom()));
            Convite esperado = Convite.criar("angeloINTJ", "sobreavisado-dados", "escala.json", TOKEN, CHAVE, APP);
            for (String forma : new String[] {
                codigo,
                APP + "#convite=" + codigo,
                "#convite=" + codigo,
                "  " + codigo.substring(0, 40) + "\n" + codigo.substring(40) + "  ",
                APP + "#convite=" + codigo.substring(0, 30) + " \r\n " + codigo.substring(30),
            }) {
                Convite lido = Convite.ler(forma);
                Teste.igual("token de <" + forma.substring(0, Math.min(25, forma.length())) + "...>", esperado.token, lido.token);
                Teste.igual("chave", esperado.chave, lido.chave);
                Teste.igual("app", esperado.app, lido.app);
            }
        });
        Teste.caso("o que não é convite", () -> {
            String nao = "Este texto não é um convite";
            for (String ruim : new String[] {"", "   ", "https://exemplo.com/", "oi", "#convite=", "isto não é um convite",
                "convite com acento ç", "abc+def", "abc/def", "abc=", "eyJ", "e30", "W10", "bnVsbA", "MQ", "InRleHRvIg"}) {
                recusa("não é convite <" + ruim + ">", ruim, nao);
            }
            ErroDeConvite nulo = Teste.lanca("null", ErroDeConvite.class, () -> Convite.ler(null));
            Teste.verdadeiro("null diz que não é convite", nulo != null && nulo.getMessage().contains(nao));
            // base64 válido, mas UTF-8 inválido: bytes 0xC3 0x28.
            recusa("UTF-8 inválido", "wyg", nao);
            // sem o campo v, ou com v que não é inteiro: não é convite
            Map<String, Object> semVersao = bom();
            semVersao.remove("v");
            recusa("sem v", Apoio.codigoDoConvite(serializar(semVersao)), nao);
            recusa("v texto", codigoCom("v", "1"), nao);
            recusa("v null", codigoCom("v", null), nao);
        });
        Teste.caso("versão", () -> {
            recusa("versão 2", codigoCom("v", 2.0), "Atualize o app do widget");
            recusa("versão 99", codigoCom("v", 99.0), "Atualize o app do widget");
            Teste.igual("versão 1 passa", TOKEN, Convite.ler(codigoCom("v", 1.0)).token);
            Teste.igual("versão 0 passa, como no JavaScript (só > 1 é recusada)", TOKEN, Convite.ler(codigoCom("v", 0.0)).token);
        });
        Teste.caso("campos a mais são ignorados", () -> {
            Map<String, Object> campos = bom();
            campos.put("api", "https://malicioso.example/");
            campos.put("token2", "x");
            Convite lido = Convite.ler(Apoio.codigoDoConvite(serializar(campos)));
            Teste.igual("o convite lido é o mesmo", TOKEN, lido.token);
            Teste.igual("e o app continua o do convite", APP, lido.app);
        });

        Teste.grupo("Convite: regras de cada campo");
        Teste.caso("dono", () -> {
            String incompleto = "incompleto";
            for (String bom : new String[] {"a", "A1", "angelo-INTJ", "a".repeat(39)}) {
                Teste.igual("dono bom <" + bom + ">", bom, Convite.ler(codigoCom("dono", bom)).dono);
            }
            for (String ruim : new String[] {"", "-angelo", "a b", "a_b", "a.b", "ç", "a".repeat(40), "a/b"}) {
                recusa("dono ruim <" + ruim + ">", codigoCom("dono", ruim), incompleto);
            }
            recusa("dono null", codigoCom("dono", null), incompleto);
            recusa("dono número", codigoCom("dono", 123.0), incompleto);
        });
        Teste.caso("repo", () -> {
            for (String bom : new String[] {"r", "sobreavisado-dados", "a.b_c-d", "...", ".github", "a".repeat(100)}) {
                Teste.igual("repo bom <" + bom + ">", bom, Convite.ler(codigoCom("repo", bom)).repo);
            }
            for (String ruim : new String[] {"", ".", "..", "com espaço", "a/b", "ç", "a".repeat(101)}) {
                recusa("repo ruim <" + ruim + ">", codigoCom("repo", ruim), "incompleto");
            }
            recusa("repo null", codigoCom("repo", null), "incompleto");
        });
        Teste.caso("caminho", () -> {
            for (String bom : new String[] {"escala.json", "dados/escala.json", "a/b/c.json", ".escala", "a..b", "...x"}) {
                Teste.igual("caminho bom <" + bom + ">", bom, Convite.ler(codigoCom("caminho", bom)).caminho);
            }
            for (String ruim : new String[] {"", "../fora.json", "/abs.json", "a//b", "a/", "./a", "a/./b", "a/../b", "a/..", "..", ".",
                "com espaço.json", "a\\b", "ç.json"}) {
                recusa("caminho ruim <" + ruim + ">", codigoCom("caminho", ruim), "incompleto");
            }
            recusa("caminho null", codigoCom("caminho", null), "incompleto");
        });
        Teste.caso("token", () -> {
            for (String bom : new String[] {TOKEN, "ghp_" + "a".repeat(36), "gho_" + "A".repeat(30), "ghu_" + "0".repeat(255),
                "ghs_" + "a".repeat(40), "ghr_" + "b".repeat(40), "github_pat_" + "a".repeat(20), "github_pat_" + "a_".repeat(100)}) {
                Teste.igual("token bom <" + bom.substring(0, 8) + "...>", bom, Convite.ler(codigoCom("token", bom)).token);
            }
            for (String ruim : new String[] {"", "senha123", "ghp_" + "a".repeat(29), "ghp_" + "a".repeat(256), "ghp_" + "a_".repeat(20),
                "github_pat_" + "a".repeat(19), "github_pat_" + "a".repeat(256), "ghx_" + "a".repeat(36), "GHP_" + "a".repeat(36),
                " ghp_" + "a".repeat(36), "ghp_" + "a".repeat(36) + "\n", "github_pat_" + "a".repeat(20) + "ç"}) {
                recusa("token ruim <" + ruim.substring(0, Math.min(8, ruim.length())) + "...>", codigoCom("token", ruim), "incompleto");
            }
            recusa("token null", codigoCom("token", null), "incompleto");
        });
        Teste.caso("chave", () -> {
            String boa = "q83vEjRWeJq83vEjRWeJq83vEjRWeJq83vEjRWeJq80";
            Teste.igual("chave boa", boa, Convite.ler(codigoCom("chave", boa)).chave);
            String comTracos = "-_".repeat(21) + "-";
            Teste.igual("chave com - e _", comTracos, Convite.ler(codigoCom("chave", comTracos)).chave);
            for (String ruim : new String[] {"", "abc", boa.substring(1), boa + "A", boa.substring(0, 42) + "+", boa.substring(0, 42) + "=",
                boa.substring(0, 42) + "ç", boa.substring(0, 42) + " "}) {
                recusa("chave ruim <" + ruim + ">", codigoCom("chave", ruim), "incompleto");
            }
            recusa("chave null", codigoCom("chave", null), "incompleto");
        });
        Teste.caso("endereço do app", () -> {
            for (String bom : new String[] {APP, "https://exemplo.com/", "https://a.b/c/d/", "http://localhost/", "http://localhost:8080/",
                "http://127.0.0.1:8080/app/", "http://LOCALHOST:8080/", "https://localhost/"}) {
                Teste.igual("app bom <" + bom + ">", bom, Convite.ler(codigoCom("app", bom)).app);
            }
            for (String ruim : new String[] {"", "https://exemplo.com", "https://angelointj.github.io/sobreavisado", "http://exemplo.com/",
                "http://localhost.exemplo.com/", "http://10.0.0.1/", "ftp://exemplo.com/", "javascript:alert(1)//", "//exemplo.com/",
                "exemplo.com/", "/sobreavisado/", "https://exemplo.com/#/", "https://exemplo.com/?a=/", "https://usuario@exemplo.com/",
                "https://exemplo.com/a b/", "https:///", "https://"}) {
                recusa("app ruim <" + ruim + ">", codigoCom("app", ruim), "incompleto");
            }
            recusa("app null", codigoCom("app", null), "incompleto");
        });

        Teste.grupo("Convite: criar e proteger a senha");
        Teste.caso("criar usa as mesmas regras", () -> {
            Convite criado = Convite.criar("angeloINTJ", "sobreavisado-dados", "escala.json", TOKEN, CHAVE, APP);
            Teste.igual("dono", "angeloINTJ", criado.dono);
            Teste.lanca("repo com espaço", ErroDeConvite.class, () -> Convite.criar("angeloINTJ", "com espaço", "escala.json", TOKEN, CHAVE, APP));
            Teste.lanca("caminho que sobe", ErroDeConvite.class, () -> Convite.criar("angeloINTJ", "r", "../fora.json", TOKEN, CHAVE, APP));
            Teste.lanca("campo null", ErroDeConvite.class, () -> Convite.criar(null, "r", "a.json", TOKEN, CHAVE, APP));
        });
        Teste.caso("toString e mensagens nunca mostram o token nem a chave", () -> {
            Convite convite = Convite.criar("angeloINTJ", "sobreavisado-dados", "escala.json", TOKEN, CHAVE, APP);
            String texto = convite.toString();
            Teste.verdadeiro("toString sem o token", !texto.contains(TOKEN) && !texto.contains("github_pat_"));
            Teste.verdadeiro("toString sem a chave", !texto.contains(CHAVE));
            Teste.verdadeiro("toString ainda diz de que convite se trata", texto.contains("angeloINTJ") && texto.contains("sobreavisado-dados"));
        });

        Teste.grupo("Convite: múltiplas equipes");
        Teste.caso("lê equipe e ver, deduplica, ignora inválidas e herda app", () -> {
            String json = "{\"v\":1"
                    + ",\"dono\":\"angeloINTJ\",\"repo\":\"sobreavisado-dados\",\"caminho\":\"escala.json\""
                    + ",\"token\":\"" + TOKEN + "\",\"chave\":\"" + CHAVE + "\",\"app\":\"" + APP + "\""
                    + ",\"equipe\":\"  Eletrônica  \""
                    + ",\"ver\":["
                    + "{\"dono\":\"angeloINTJ\",\"repo\":\"sobreavisado-dados\",\"caminho\":\"predial.json\",\"token\":\"" + TOKEN + "\",\"chave\":\"" + CHAVE + "\",\"equipe\":\"Predial\"},"
                    + "{\"dono\":\"angeloINTJ\",\"repo\":\"sobreavisado-dados\",\"caminho\":\"predial.json\",\"token\":\"" + TOKEN + "\",\"chave\":\"" + CHAVE + "\",\"equipe\":\"Duplicada\"},"
                    + "{\"dono\":\"angeloINTJ\",\"repo\":\"sobreavisado-dados\",\"caminho\":\"escala.json\",\"token\":\"" + TOKEN + "\",\"chave\":\"" + CHAVE + "\",\"equipe\":\"Principal\"},"
                    + "{\"dono\":\"angeloINTJ\",\"repo\":\"sobreavisado-dados\",\"caminho\":\"../fora.json\",\"token\":\"" + TOKEN + "\",\"chave\":\"" + CHAVE + "\",\"equipe\":\"Inválida\"}"
                    + "]}";
            Convite lido = Convite.ler(Apoio.codigoDoConvite(json));
            Teste.igual("equipe principal", "Eletrônica", lido.equipe);
            Teste.igual("2 equipes válidas após deduplicação", 2, lido.equipes.size());
            Teste.igual("segunda equipe", "Predial", lido.equipes.get(1).equipe);
            Teste.igual("segunda herda app", APP, lido.equipes.get(1).app);
            Teste.igual("toString não vaza token nem chave", false,
                    lido.toString().contains(TOKEN) || lido.toString().contains(CHAVE));
        });
        Teste.caso("nomeExibicao e limite de código 8192", () -> {
            Convite semNome = Convite.criar("angeloINTJ", "sobreavisado-dados", "escala.json", TOKEN, CHAVE, APP);
            Teste.igual("escala.json -> Principal", "Principal", semNome.nomeExibicao());
            Convite porCaminho = Convite.criar("angeloINTJ", "sobreavisado-dados", "equipe-frota.json", TOKEN, CHAVE, APP);
            Teste.igual("equipe-frota.json -> Equipe frota", "Equipe frota", porCaminho.nomeExibicao());
            Convite comNome = Convite.criar("angeloINTJ", "sobreavisado-dados", "escala.json", TOKEN, CHAVE, APP, "Predial", null);
            Teste.igual("nome explícito vence", "Predial", comNome.nomeExibicao());

            String grande = "A".repeat(4500);
            Teste.lanca("código entre 4096 e 8192 é aceito como formato (falha na decodificação, não por tamanho)",
                    ErroDeConvite.class, () -> Convite.ler(grande));
            Teste.lanca("código > 8192 é recusado", ErroDeConvite.class, () -> Convite.ler("A".repeat(8193)));
        });
        Teste.caso("id do convite válido e inválido", () -> {
            Convite valido = Convite.ler(codigoCom("id", "conv-123"));
            Teste.igual("id válido é preservado", "conv-123", valido.id);
            Convite semId = Convite.ler(Apoio.codigoDoConvite(serializar(bom())));
            Teste.igual("sem id fica vazio", "", semId.id);
            Convite invalido = Convite.ler(codigoCom("id", "constructor"));
            Teste.igual("id reservado é ignorado", "", invalido.id);
            Convite comEspaco = Convite.ler(codigoCom("id", "id com espaco"));
            Teste.igual("id com espaço é ignorado", "", comEspaco.id);
        });
    }
}
