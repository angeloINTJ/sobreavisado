import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.Cripto;
import br.com.angelo.sobreavisado.nucleo.GitHub;
import br.com.angelo.sobreavisado.nucleo.Json;
import br.com.angelo.sobreavisado.nucleo.Sincronia;
import br.com.angelo.sobreavisado.nucleo.Sincronia.Resultado;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * TesteSincronia.java: a regra que importa do widget, provada pelo efeito.
 *
 * O widget nunca apaga a última escala boa por causa de uma falha. Aqui cada
 * falha possível (rede, 401, 403, 404, 5xx, redirecionamento, chave trocada,
 * byte trocado, arquivo estranho, formato mais novo, falta de espaço, defeito
 * interno) é provocada num GitHub de mentira, com um armazém em memória que já
 * começa com uma escala boa; depois de cada uma, a escala tem de estar
 * intacta, a hora da última sincronia também, e `guardarEscala` não pode ter
 * sido chamado nem uma vez. O caminho feliz prova o contrário: a escala nova
 * entra, a hora anda e a falha antiga some.
 *
 * A chave e o envelope vêm dos vetores do JavaScript: o que o widget baixa
 * aqui é um envelope que a WebCrypto cifrou.
 */
final class TesteSincronia {

    private static final String ESCALA_BOA = "{\"formato\":1,\"pessoas\":{},\"dias\":{}}";
    private static final long ANTES = 1_000L;
    private static final long AGORA = 2_000_000L;

    private TesteSincronia() {
    }

    /** Um armazém em memória que lembra cada chamada. */
    private static final class ArmazemDeMemoria implements Sincronia.Armazem {
        String escala = ESCALA_BOA;
        long ultima = ANTES;
        Resultado falha;
        int gravacoes;
        int revogacoes;
        boolean semEspaco;

        @Override
        public void guardarEscala(String escalaJson, long agoraMs) throws IOException {
            if (semEspaco) {
                throw new IOException("sem espaço");
            }
            gravacoes++;
            escala = escalaJson;
            ultima = agoraMs;
            falha = null;
        }

        @Override
        public void guardarFalha(Resultado motivo, long agoraMs) {
            falha = motivo;
        }

        @Override
        public void revogar(Resultado motivo, long agoraMs) {
            revogacoes++;
            escala = null;
            ultima = 0L;
            falha = motivo;
        }
    }

    /** Roda uma rodada contra o servidor e confere que a escala boa ficou intacta e o motivo foi anotado. */
    private static void falhaSemTocarNaEscala(String rotulo, ServidorFalso servidor, Convite convite, Resultado esperado) {
        ArmazemDeMemoria armazem = new ArmazemDeMemoria();
        Resultado obtido = Sincronia.executar(convite, new GitHub(servidor.endereco()), armazem, AGORA);
        Teste.igual(rotulo + ": resultado", esperado, obtido);
        Teste.igual(rotulo + ": a falha foi anotada", esperado, armazem.falha);
        Teste.igual(rotulo + ": a escala boa continua intacta", ESCALA_BOA, armazem.escala);
        Teste.igual(rotulo + ": a hora da última sincronia não andou", ANTES, armazem.ultima);
        Teste.igual(rotulo + ": guardarEscala não foi chamado", 0, armazem.gravacoes);
    }

    static void executar(Map<String, Object> vetor) {
        Teste.grupo("Sincronia: o caminho feliz");
        Teste.caso("baixa, decifra, confere e guarda", () -> {
            Convite convite = convite((String) vetor.get("chave"));
            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(Json.objeto(vetor.get("envelope"))), "abc123"));
                ArmazemDeMemoria armazem = new ArmazemDeMemoria();
                armazem.falha = Resultado.SEM_REDE; // uma falha antiga, que o sucesso tem de limpar
                Resultado resultado = Sincronia.executar(convite, new GitHub(servidor.endereco()), armazem, AGORA);
                Teste.igual("resultado", Resultado.OK, resultado);
                Teste.igual("a escala guardada é o texto que o JavaScript cifrou", vetor.get("texto"), armazem.escala);
                Teste.igual("a hora da sincronia", AGORA, armazem.ultima);
                Teste.igual("a falha antiga some", null, armazem.falha);
                Teste.igual("guardou uma vez só", 1, armazem.gravacoes);
                Teste.igual("um pedido só", 1, servidor.pedidos.size());
            }
        });
        Teste.caso("uma falha seguida de um sucesso: a escala nova substitui a antiga", () -> {
            Convite convite = convite((String) vetor.get("chave"));
            try (ServidorFalso servidor = new ServidorFalso()) {
                ArmazemDeMemoria armazem = new ArmazemDeMemoria();
                servidor.responder(503, "");
                Teste.igual("primeiro falha", Resultado.ERRO_DO_GITHUB, Sincronia.executar(convite, new GitHub(servidor.endereco()), armazem, AGORA));
                Teste.igual("e a escala boa fica", ESCALA_BOA, armazem.escala);
                servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(Json.objeto(vetor.get("envelope"))), "abc123"));
                Teste.igual("depois dá certo", Resultado.OK, Sincronia.executar(convite, new GitHub(servidor.endereco()), armazem, AGORA + 5));
                Teste.igual("e a escala é a nova", vetor.get("texto"), armazem.escala);
                Teste.igual("sem falha anotada", null, armazem.falha);
            }
        });

        Teste.grupo("Sincronia: nenhuma falha toca na escala guardada");
        Teste.caso("falhas do GitHub e da rede", () -> {
            Convite convite = convite((String) vetor.get("chave"));
            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responder(401, "{\"message\":\"Bad credentials\"}");
                falhaSemTocarNaEscala("401", servidor, convite, Resultado.TOKEN_RECUSADO);
                servidor.responder(403, "{}");
                falhaSemTocarNaEscala("403", servidor, convite, Resultado.SEM_PERMISSAO);
                servidor.responder(403, "{}", "X-RateLimit-Remaining", "0");
                falhaSemTocarNaEscala("403 de limite", servidor, convite, Resultado.LIMITE);
                servidor.responder(429, "{}");
                falhaSemTocarNaEscala("429", servidor, convite, Resultado.LIMITE);
                servidor.responder(404, "{}");
                falhaSemTocarNaEscala("404", servidor, convite, Resultado.NAO_ENCONTRADO);
                servidor.responder(500, "{}");
                falhaSemTocarNaEscala("500", servidor, convite, Resultado.ERRO_DO_GITHUB);
                servidor.responder(301, "", "Location", "http://127.0.0.1:1/");
                falhaSemTocarNaEscala("301", servidor, convite, Resultado.ERRO_DO_GITHUB);
                servidor.responder(200, "isto não é json");
                falhaSemTocarNaEscala("200 que não é JSON", servidor, convite, Resultado.ERRO_DO_GITHUB);
            }
            ArmazemDeMemoria semRede = new ArmazemDeMemoria();
            Resultado resultado = Sincronia.executar(convite, new GitHub(ServidorFalso.enderecoSemServidor()), semRede, AGORA);
            Teste.igual("sem rede: resultado", Resultado.SEM_REDE, resultado);
            Teste.igual("sem rede: falha anotada", Resultado.SEM_REDE, semRede.falha);
            Teste.igual("sem rede: escala intacta", ESCALA_BOA, semRede.escala);
            Teste.igual("sem rede: nada gravado", 0, semRede.gravacoes);
        });
        Teste.caso("chave trocada, byte trocado e arquivo que não é envelope", () -> {
            Convite certo = convite((String) vetor.get("chave"));
            Convite chaveErrada = convite("CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk");
            Map<String, Object> envelope = Json.objeto(vetor.get("envelope"));
            Map<String, Object> adulterado = Json.objeto(Json.lista(vetor.get("recusados")).stream()
                    .map(Json::objeto).filter(r -> "byte trocado".equals(r.get("motivo"))).findFirst().get().get("envelope"));
            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(envelope), "abc123"));
                falhaSemTocarNaEscala("a chave do convite não abre", servidor, chaveErrada, Resultado.CHAVE_TROCADA);
                servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(adulterado), "abc123"));
                falhaSemTocarNaEscala("um byte trocado no envelope", servidor, certo, Resultado.CHAVE_TROCADA);
                for (String conteudo : new String[] {"", "isto não é json", "[]", "{}", "{\"formato\":1}", "{\"formato\":2,\"iv\":\"AAAA\",\"dados\":\"AAAA\"}", "null"}) {
                    servidor.responder(200, Apoio.respostaDaApi(conteudo, "abc123"));
                    falhaSemTocarNaEscala("arquivo <" + conteudo + ">", servidor, certo, Resultado.ARQUIVO_INVALIDO);
                }
            }
        });
        Teste.caso("envelope que abre, mas a escala não serve", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Convite convite = convite((String) vetor.get("chave"));
            Object[][] casos = {
                {"formato mais novo", "{\"formato\":2,\"dias\":{}}", Resultado.FORMATO_NOVO},
                {"formato muito mais novo", "{\"formato\":99,\"pessoas\":{}}", Resultado.FORMATO_NOVO},
                {"formato 2 que exige a leitura 2", "{\"formato\":2,\"leitura\":2,\"dias\":{}}", Resultado.FORMATO_NOVO},
                {"leitura 0 não destrava o formato 99", "{\"formato\":99,\"leitura\":0,\"dias\":{}}", Resultado.FORMATO_NOVO},
                {"não é JSON", "isto não é json", Resultado.ARQUIVO_INVALIDO},
                {"JSON que é uma lista", "[]", Resultado.ARQUIVO_INVALIDO},
                {"JSON que é um texto", "\"escala\"", Resultado.ARQUIVO_INVALIDO},
                {"JSON truncado", "{\"formato\":1,\"dias\":{", Resultado.ARQUIVO_INVALIDO},
                {"vazio", "", Resultado.ARQUIVO_INVALIDO},
            };
            try (ServidorFalso servidor = new ServidorFalso()) {
                for (Object[] caso : casos) {
                    Map<String, Object> envelope = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, ((String) caso[1]).getBytes(StandardCharsets.UTF_8));
                    servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(envelope), "abc123"));
                    falhaSemTocarNaEscala((String) caso[0], servidor, convite, (Resultado) caso[2]);
                }
                Map<String, Object> invalido = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, new byte[] {(byte) 0xC3, 0x28});
                servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(invalido), "abc123"));
                falhaSemTocarNaEscala("UTF-8 inválido", servidor, convite, Resultado.ARQUIVO_INVALIDO);
            }
        });
        Teste.caso("formato 1, sem formato, ou formato 2 com leitura 1 é guardado", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Convite convite = convite((String) vetor.get("chave"));
            try (ServidorFalso servidor = new ServidorFalso()) {
                // O formato 2 com leitura 1 é o que o PWA do aceite grava: este é o
                // caminho que o widget percorre para guardá-lo, não só o Escala.ler.
                for (String escala : new String[] {"{\"formato\":1}", "{}", "{\"dias\":{}}", "{\"formato\":2,\"leitura\":1,\"pessoas\":{},\"dias\":{}}"}) {
                    Map<String, Object> envelope = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, escala.getBytes(StandardCharsets.UTF_8));
                    servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(envelope), "abc123"));
                    ArmazemDeMemoria armazem = new ArmazemDeMemoria();
                    Teste.igual("resultado de " + escala, Resultado.OK, Sincronia.executar(convite, new GitHub(servidor.endereco()), armazem, AGORA));
                    Teste.igual("escala guardada de " + escala, escala, armazem.escala);
                }
            }
        });
        Teste.caso("falta de espaço para guardar: a escala boa fica e o motivo é anotado", () -> {
            Convite convite = convite((String) vetor.get("chave"));
            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responder(200, Apoio.respostaDaApi(Apoio.envelopeJson(Json.objeto(vetor.get("envelope"))), "abc123"));
                ArmazemDeMemoria armazem = new ArmazemDeMemoria();
                armazem.semEspaco = true;
                Resultado resultado = Sincronia.executar(convite, new GitHub(servidor.endereco()), armazem, AGORA);
                Teste.igual("resultado", Resultado.ERRO_AO_GRAVAR, resultado);
                Teste.igual("falha anotada", Resultado.ERRO_AO_GRAVAR, armazem.falha);
                Teste.igual("escala intacta", ESCALA_BOA, armazem.escala);
                Teste.igual("hora intacta", ANTES, armazem.ultima);
            }
        });
        Teste.caso("um defeito interno não derruba a rodada nem toca na escala", () -> {
            ArmazemDeMemoria armazem = new ArmazemDeMemoria();
            Resultado resultado = Sincronia.executar(null, new GitHub(ServidorFalso.enderecoSemServidor()), armazem, AGORA);
            Teste.igual("resultado", Resultado.ERRO_INESPERADO, resultado);
            Teste.igual("falha anotada", Resultado.ERRO_INESPERADO, armazem.falha);
            Teste.igual("escala intacta", ESCALA_BOA, armazem.escala);
            Teste.igual("nada gravado", 0, armazem.gravacoes);
        });

        Teste.grupo("Sincronia: os textos de cada resultado");
        Teste.caso("todo motivo tem texto curto e longo, em português, sem o token", () -> {
            for (Resultado resultado : Resultado.values()) {
                if (resultado == Resultado.OK) {
                    Teste.igual("OK não tem texto de falha", "", resultado.curto + resultado.longo);
                    continue;
                }
                Teste.verdadeiro(resultado + ": texto curto", !resultado.curto.isEmpty() && resultado.curto.length() <= 48);
                Teste.verdadeiro(resultado + ": texto longo", resultado.longo.length() > resultado.curto.length());
                Teste.verdadeiro(resultado + ": uma linha só", !resultado.curto.contains("\n") && !resultado.longo.contains("\n"));
                Teste.verdadeiro(resultado + ": o texto curto termina em ponto", resultado.curto.endsWith("."));
                Teste.verdadeiro(resultado + ": sem o token", !resultado.longo.contains("github_pat_") && !resultado.curto.contains("github_pat_"));
            }
            Teste.igual("formato novo: o texto exato do widget", "Atualize o app do widget.", Resultado.FORMATO_NOVO.curto);
            Teste.verdadeiro("só as falhas passageiras pedem nova tentativa",
                    Resultado.SEM_REDE.tentarDeNovo && Resultado.LIMITE.tentarDeNovo && Resultado.ERRO_DO_GITHUB.tentarDeNovo
                            && !Resultado.TOKEN_RECUSADO.tentarDeNovo && !Resultado.CHAVE_TROCADA.tentarDeNovo
                            && !Resultado.FORMATO_NOVO.tentarDeNovo && !Resultado.NAO_ENCONTRADO.tentarDeNovo);
        });

        Teste.grupo("Sincronia: múltiplas equipes");
        Teste.caso("convite revogado apaga a escala local e propaga para equipes com o mesmo id", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            String escalaRevogada = "{\"formato\":5,\"leitura\":1,\"pessoas\":{},\"dias\":{},\"convites\":{\"cid-1\":{\"revogado\":true}}}";
            String escalaLimpa = "{\"formato\":5,\"leitura\":1,\"pessoas\":{},\"dias\":{}}";
            Map<String, Object> envA = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, escalaRevogada.getBytes(StandardCharsets.UTF_8));
            Map<String, Object> envB = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, escalaLimpa.getBytes(StandardCharsets.UTF_8));

            Convite extra = Convite.criar("dono", "repo", "predial.json", TesteGitHub.TOKEN, (String) vetor.get("chave"),
                    "https://exemplo.github.io/sobreavisado/", "Predial", "cid-1", null);
            Convite multi = Convite.criar("dono", "repo", "eletronica.json", TesteGitHub.TOKEN, (String) vetor.get("chave"),
                    "https://exemplo.github.io/sobreavisado/", "Eletrônica", "cid-1", Collections.singletonList(extra));

            Map<String, ArmazemDeMemoria> armazens = new HashMap<>();
            armazens.put("dono/repo/eletronica.json", new ArmazemDeMemoria());
            armazens.put("dono/repo/predial.json", new ArmazemDeMemoria());

            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responderCaminho("/repos/dono/repo/contents/eletronica.json", 200,
                        Apoio.respostaDaApi(Apoio.envelopeJson(envA), "shaA"));
                servidor.responderCaminho("/repos/dono/repo/contents/predial.json", 200,
                        Apoio.respostaDaApi(Apoio.envelopeJson(envB), "shaB"));

                Resultado resultado = Sincronia.executarTodas(multi, new GitHub(servidor.endereco()),
                        eq -> armazens.get(eq.chaveUnica()), AGORA);
                Teste.igual("resultado CONVITE_REVOGADO", Resultado.CONVITE_REVOGADO, resultado);
                Teste.igual("equipe A teve escala apagada", null, armazens.get("dono/repo/eletronica.json").escala);
                Teste.igual("equipe B com mesmo id também foi revogada", null, armazens.get("dono/repo/predial.json").escala);
                Teste.igual("equipe A registrou falha", Resultado.CONVITE_REVOGADO, armazens.get("dono/repo/eletronica.json").falha);
                Teste.igual("equipe B registrou falha", Resultado.CONVITE_REVOGADO, armazens.get("dono/repo/predial.json").falha);
            }
        });
        Teste.caso("executarTodas sincroniza cada equipe de forma independente", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            String escalaA = "{\"formato\":1,\"pessoas\":{\"a\":{\"nome\":\"Ana\",\"ordem\":0}},\"dias\":{}}";
            String escalaB = "{\"formato\":1,\"pessoas\":{\"b\":{\"nome\":\"Bruno\",\"ordem\":0}},\"dias\":{}}";
            Map<String, Object> envA = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, escalaA.getBytes(StandardCharsets.UTF_8));
            Map<String, Object> envB = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, escalaB.getBytes(StandardCharsets.UTF_8));

            Convite extra = Convite.criar("dono", "repo", "predial.json", TesteGitHub.TOKEN, (String) vetor.get("chave"),
                    "https://exemplo.github.io/sobreavisado/", "Predial", null);
            Convite multi = Convite.criar("dono", "repo", "eletronica.json", TesteGitHub.TOKEN, (String) vetor.get("chave"),
                    "https://exemplo.github.io/sobreavisado/", "Eletrônica", Collections.singletonList(extra));

            Map<String, ArmazemDeMemoria> armazens = new HashMap<>();
            armazens.put("dono/repo/eletronica.json", new ArmazemDeMemoria());
            armazens.put("dono/repo/predial.json", new ArmazemDeMemoria());

            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responderCaminho("/repos/dono/repo/contents/eletronica.json", 200,
                        Apoio.respostaDaApi(Apoio.envelopeJson(envA), "shaA"));
                servidor.responderCaminho("/repos/dono/repo/contents/predial.json", 200,
                        Apoio.respostaDaApi(Apoio.envelopeJson(envB), "shaB"));

                Resultado ok = Sincronia.executarTodas(multi, new GitHub(servidor.endereco()),
                        eq -> armazens.get(eq.chaveUnica()), AGORA);
                Teste.igual("todas ok", Resultado.OK, ok);
                Teste.igual("escala A", escalaA, armazens.get("dono/repo/eletronica.json").escala);
                Teste.igual("escala B", escalaB, armazens.get("dono/repo/predial.json").escala);
                Teste.igual("2 pedidos", 2, servidor.pedidos.size());

                // Equipe B falha com 404 enquanto equipe A continua atualizando normalmente.
                String escalaA2 = "{\"formato\":1,\"pessoas\":{\"a\":{\"nome\":\"Ana\",\"ordem\":0},\"c\":{\"nome\":\"Carla\",\"ordem\":1}},\"dias\":{}}";
                Map<String, Object> envA2 = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, escalaA2.getBytes(StandardCharsets.UTF_8));
                servidor.responderCaminho("/repos/dono/repo/contents/eletronica.json", 200,
                        Apoio.respostaDaApi(Apoio.envelopeJson(envA2), "shaA2"));
                servidor.responderCaminho("/repos/dono/repo/contents/predial.json", 404, "{}");

                Resultado parcial404 = Sincronia.executarTodas(multi, new GitHub(servidor.endereco()),
                        eq -> armazens.get(eq.chaveUnica()), AGORA + 10);
                Teste.igual("falha 404 retornada", Resultado.NAO_ENCONTRADO, parcial404);
                Teste.igual("equipe A atualizada mesmo com B falhando", escalaA2, armazens.get("dono/repo/eletronica.json").escala);
                Teste.igual("equipe B mantém última escala boa", escalaB, armazens.get("dono/repo/predial.json").escala);
                Teste.igual("equipe B registra falha", Resultado.NAO_ENCONTRADO, armazens.get("dono/repo/predial.json").falha);

                // Falha transiente (503) tem tentarDeNovo == true.
                servidor.responderCaminho("/repos/dono/repo/contents/predial.json", 503, "");
                Resultado parcial503 = Sincronia.executarTodas(multi, new GitHub(servidor.endereco()),
                        eq -> armazens.get(eq.chaveUnica()), AGORA + 20);
                Teste.igual("falha 503 retornada", Resultado.ERRO_DO_GITHUB, parcial503);
                Teste.verdadeiro("falha 503 pede nova tentativa", parcial503.tentarDeNovo);
            }
        });
    }

    private static Convite convite(String chave) throws Exception {
        return Convite.criar("dono", "repo", "escala.json", TesteGitHub.TOKEN, chave, "https://exemplo.github.io/sobreavisado/");
    }
}
