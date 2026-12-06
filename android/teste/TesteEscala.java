import br.com.angelo.sobreavisado.nucleo.Escala;
import br.com.angelo.sobreavisado.nucleo.Escala.Ajustes;
import br.com.angelo.sobreavisado.nucleo.Escala.ErroDeEscala;
import br.com.angelo.sobreavisado.nucleo.Escala.Pessoa;
import br.com.angelo.sobreavisado.nucleo.Json;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * TesteEscala.java: a leitura do documento da escala pelo widget.
 *
 * Confere o que o widget decide sobre o documento (recusa o que exige uma
 * leitura mais nova que a dele, e a exigida é o `leitura` do documento ou, sem
 * ele, o `formato`; JSON que não é objeto também), os ajustes com o padrão do
 * PWA, e os dados de uma pessoa: nome, telefone só com dígitos, foto só se for
 * um data: de imagem dentro do limite. Tudo o que está fora do formato vale
 * como ausente, sem exceção: o widget não pode cair por causa de um documento
 * estranho.
 *
 * Os casos de leitura vêm também de tests/vetores/leitura.json: o JavaScript
 * diz que documentos o widget lê e quais recusa.
 */
final class TesteEscala {

    private TesteEscala() {
    }

    private static Map<String, Object> doc(String json) throws Exception {
        return Json.objeto(Json.ler(json.replace('\'', '"')));
    }

    private static void recusa(String rotulo, String texto, boolean formatoNovo, String trecho) {
        ErroDeEscala erro = Teste.lanca(rotulo, ErroDeEscala.class, () -> Escala.ler(texto));
        if (erro != null) {
            Teste.igual(rotulo + ": formatoNovo", formatoNovo, erro.formatoNovo);
            Teste.verdadeiro(rotulo + ": a mensagem diz o que fazer", erro.getMessage().contains(trecho));
        }
    }

    /** Confere que o widget lê o texto. Devolve o documento lido, ou null depois de registrar a falha. */
    private static Map<String, Object> aceita(String rotulo, String texto) {
        try {
            Map<String, Object> lido = Escala.ler(texto);
            Teste.verdadeiro(rotulo + ": é lido", lido != null);
            return lido;
        } catch (ErroDeEscala erro) {
            Teste.falha(rotulo, "o widget recusou o que devia ler: " + erro.getMessage());
            return null;
        }
    }

    static void executar() {
        Teste.grupo("Escala: leitura e formato");
        Teste.caso("aceita documentos do formato atual ou sem formato", () -> {
            Teste.igual("vazio", true, Escala.ler("{}").isEmpty());
            for (String formato : new String[] {"1", "0", "-3", "1.5", "'9'", "null", "true", "[]", "{}"}) {
                Teste.verdadeiro("formato " + formato + " passa", Escala.ler(("{'formato':" + formato + "}").replace('\'', '"')) != null);
            }
            Map<String, Object> lido = Escala.ler("{\"formato\":1,\"dias\":{\"2026-12-01\":{\"p\":\"ana\"}}}");
            Teste.igual("devolve o documento lido", "ana", Json.texto(Json.objeto(Json.objeto(lido.get("dias")).get("2026-12-01")).get("p")));
        });
        Teste.caso("um formato mais novo é recusado e pede para atualizar o app", () -> {
            recusa("formato 2", "{\"formato\":2}", true, "Atualize o app do widget");
            recusa("formato 99", "{\"formato\":99,\"dias\":{}}", true, "Atualize o app do widget");
            recusa("formato 1e3 é um inteiro", "{\"formato\":1e3}", true, "Atualize o app do widget");
        });
        Teste.caso("um formato mais novo é lido quando a leitura exigida é a do widget", () -> {
            aceita("formato 2 com leitura 1", "{\"formato\":2,\"leitura\":1}");
            aceita("formato 3 com leitura 1", "{\"formato\":3,\"leitura\":1}");
            aceita("formato 99 com leitura 1.0 (inteiro)", "{\"formato\":99,\"leitura\":1.0}");
            aceita("leitura em texto não conta: vale o formato 1", "{\"formato\":1,\"leitura\":\"2\"}");
            aceita("leitura 1.5 não conta: vale o formato 1", "{\"formato\":1,\"leitura\":1.5}");
            recusa("formato 2 com leitura 2", "{\"formato\":2,\"leitura\":2}", true, "Atualize o app do widget");
            recusa("formato 1 com leitura 2: a leitura manda", "{\"formato\":1,\"leitura\":2}", true, "Atualize o app do widget");
            recusa("sem formato, com leitura 2", "{\"leitura\":2}", true, "Atualize o app do widget");
            recusa("leitura em texto não conta: vale o formato 2", "{\"formato\":2,\"leitura\":\"1\"}", true, "Atualize o app do widget");
            recusa("leitura 1.5 não conta: vale o formato 2", "{\"formato\":2,\"leitura\":1.5}", true, "Atualize o app do widget");
            recusa("leitura null não conta: vale o formato 2", "{\"formato\":2,\"leitura\":null}", true, "Atualize o app do widget");
        });
        Teste.caso("o que não é um objeto JSON é ilegível, e não vira escala vazia", () -> {
            for (String texto : new String[] {"[]", "\"x\"", "5", "null", "true", "", "{", "isto não é json", "{\"formato\":1,}"}) {
                recusa("ilegível <" + texto + ">", texto, false, "não é legível");
            }
            Teste.lanca("null", ErroDeEscala.class, () -> Escala.ler(null));
        });

        Teste.grupo("Escala: leitura exigida");
        Teste.caso("vale a leitura do documento, depois o formato, depois 1", () -> {
            Teste.igual("o widget é a leitura 1", 1, Escala.LEITURA);
            Teste.igual("formato 2 com leitura 1", 1L, Escala.leituraExigida(doc("{'formato':2,'leitura':1}")));
            Teste.igual("formato 3 com leitura 1", 1L, Escala.leituraExigida(doc("{'formato':3,'leitura':1}")));
            Teste.igual("formato 2 com leitura 2", 2L, Escala.leituraExigida(doc("{'formato':2,'leitura':2}")));
            Teste.igual("sem formato, com leitura 4", 4L, Escala.leituraExigida(doc("{'leitura':4}")));
            Teste.igual("a leitura manda, mesmo maior que o formato", 3L, Escala.leituraExigida(doc("{'formato':1,'leitura':3}")));
            Teste.igual("leitura 1.0 é inteiro", 1L, Escala.leituraExigida(doc("{'formato':2,'leitura':1.0}")));
            Teste.igual("sem leitura vale o formato 1", 1L, Escala.leituraExigida(doc("{'formato':1}")));
            Teste.igual("sem leitura vale o formato 2", 2L, Escala.leituraExigida(doc("{'formato':2}")));
            Teste.igual("sem leitura vale o formato 99", 99L, Escala.leituraExigida(doc("{'formato':99,'pessoas':{}}")));
            Teste.igual("sem nenhum dos dois vale 1", 1L, Escala.leituraExigida(doc("{}")));
            Teste.igual("documento null vale 1", 1L, Escala.leituraExigida(null));
        });
        Teste.caso("texto, número quebrado e o que não é número não contam como inteiros", () -> {
            for (String ruim : new String[] {"'1'", "1.5", "null", "true", "[1]", "{}", "1e999", "9007199254740992"}) {
                Teste.igual("leitura " + ruim + " cai no formato 2", 2L, Escala.leituraExigida(doc("{'formato':2,'leitura':" + ruim + "}")));
                Teste.igual("formato " + ruim + " cai no 1", 1L, Escala.leituraExigida(doc("{'formato':" + ruim + "}")));
            }
            Teste.igual("o texto '2' não vira a leitura exigida", 1L, Escala.leituraExigida(doc("{'formato':1,'leitura':'2'}")));
            Teste.igual("o 1.5 não vira a leitura exigida", 1L, Escala.leituraExigida(doc("{'formato':1,'leitura':1.5}")));
        });

        Teste.grupo("Escala: ajustes");
        Teste.caso("padrão quando faltam ou estão fora do formato", () -> {
            for (String texto : new String[] {
                "{}", "{'ajustes':null}", "{'ajustes':[]}", "{'ajustes':'x'}", "{'ajustes':{}}",
                "{'ajustes':{'horaPassagem':'06:30'}}", "{'ajustes':{'primeiroDia':0}}",
                "{'ajustes':{'horaPassagem':'8:00','primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':'24:00','primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':'08:60','primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':'08:00:30','primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':' 08:00','primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':'','primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':800,'primeiroDia':1}}",
                "{'ajustes':{'horaPassagem':'06:30','primeiroDia':2}}",
                "{'ajustes':{'horaPassagem':'06:30','primeiroDia':'1'}}",
                "{'ajustes':{'horaPassagem':'06:30','primeiroDia':1.5}}",
                "{'ajustes':{'horaPassagem':'06:30','primeiroDia':null}}",
            }) {
                Ajustes ajustes = Escala.ajustes(doc(texto));
                Teste.igual("hora padrão para " + texto, LocalTime.of(8, 0), ajustes.horaPassagem);
                Teste.igual("primeiro dia padrão para " + texto, 1, ajustes.primeiroDia);
            }
            Ajustes semDocumento = Escala.ajustes(null);
            Teste.igual("documento null: hora", LocalTime.of(8, 0), semDocumento.horaPassagem);
            Teste.igual("documento null: primeiro dia", 1, semDocumento.primeiroDia);
        });
        Teste.caso("valores válidos valem", () -> {
            Ajustes a = Escala.ajustes(doc("{'ajustes':{'horaPassagem':'06:30','primeiroDia':0,'t':1,'por':'x'}}"));
            Teste.igual("hora", LocalTime.of(6, 30), a.horaPassagem);
            Teste.igual("primeiro dia", 0, a.primeiroDia);
            Ajustes b = Escala.ajustes(doc("{'ajustes':{'horaPassagem':'00:00','primeiroDia':1}}"));
            Teste.igual("meia-noite", LocalTime.MIDNIGHT, b.horaPassagem);
            Ajustes c = Escala.ajustes(doc("{'ajustes':{'horaPassagem':'23:59','primeiroDia':1.0}}"));
            Teste.igual("23:59", LocalTime.of(23, 59), c.horaPassagem);
        });
        Teste.caso("hora(texto)", () -> {
            Teste.igual("08:05", LocalTime.of(8, 5), Escala.hora("08:05"));
            Teste.igual("00:00", LocalTime.MIDNIGHT, Escala.hora("00:00"));
            Teste.igual("19:59", LocalTime.of(19, 59), Escala.hora("19:59"));
            for (String ruim : new String[] {null, "", "8:00", "08:0", "24:00", "08:60", "08:00:00", "08.00", "0800", " 08:00", "08:00\n", "٠٨:٠٠"}) {
                Teste.igual("hora ruim <" + ruim + ">", null, Escala.hora(ruim));
            }
        });

        Teste.grupo("Escala: pessoas");
        Teste.caso("nome, telefone e foto de quem está no documento", () -> {
            Map<String, Object> d = doc("{'pessoas':{"
                    + "'ana':{'nome':'  Ana Souza ','telefone':'+55 (11) 91111-0001','foto':'data:image/jpeg;base64,/9j/4AAQ','removida':false},"
                    + "'velho':{'nome':'Velho','telefone':'','foto':null,'removida':true}}}");
            Pessoa ana = Escala.pessoa(d, "ana");
            Teste.igual("id", "ana", ana.id);
            Teste.igual("nome aparado", "Ana Souza", ana.nome);
            Teste.igual("telefone só com dígitos", "5511911110001", ana.telefone);
            Teste.igual("foto válida", "data:image/jpeg;base64,/9j/4AAQ", ana.foto);
            Pessoa velho = Escala.pessoa(d, "velho");
            Teste.igual("quem saiu da escala continua com nome", "Velho", velho.nome);
            Teste.igual("sem telefone", "", velho.telefone);
            Teste.igual("sem foto", null, velho.foto);
            Teste.igual("id null não é ninguém", null, Escala.pessoa(d, null));
        });
        Teste.caso("quem o documento não conhece vira Pessoa desconhecida", () -> {
            Map<String, Object> d = doc("{'pessoas':{'ana':{'nome':'Ana'}}}");
            List<Map<String, Object>> documentos = List.of(d, doc("{}"), doc("{'pessoas':[]}"), doc("{'pessoas':{'x':'texto'}}"),
                doc("{'pessoas':{'x':{'nome':5}}}"), doc("{'pessoas':{'x':{'nome':'   '}}}"), doc("{'pessoas':{'x':{}}}"));
            for (Map<String, Object> documento : documentos) {
                Pessoa desconhecida = Escala.pessoa(documento, "x");
                Teste.igual("nome", Escala.PESSOA_DESCONHECIDA, desconhecida.nome);
                Teste.igual("telefone", "", desconhecida.telefone);
                Teste.igual("foto", null, desconhecida.foto);
            }
            Teste.igual("documento null", Escala.PESSOA_DESCONHECIDA, Escala.pessoa(null, "x").nome);
        });
        Teste.caso("telefone: só dígitos, no máximo 15", () -> {
            Teste.igual("pontuação sai", "5511911110001", Escala.pessoa(doc("{'pessoas':{'p':{'telefone':'55-11 9.1111/0001'}}}"), "p").telefone);
            Teste.igual("corta em 15 dígitos", "123456789012345", Escala.pessoa(doc("{'pessoas':{'p':{'telefone':'12345678901234567890'}}}"), "p").telefone);
            Teste.igual("telefone que não é texto", "", Escala.pessoa(doc("{'pessoas':{'p':{'telefone':5511911110001}}}"), "p").telefone);
            Teste.igual("letras saem", "11", Escala.pessoa(doc("{'pessoas':{'p':{'telefone':'a1b1c'}}}"), "p").telefone);
        });
        Teste.caso("foto só vale se for data: de imagem dentro do limite", () -> {
            String prefixo = "data:image/jpeg;base64,";
            String noLimite = prefixo + "A".repeat(200_000 - prefixo.length());
            String passaDoLimite = prefixo + "A".repeat(200_001 - prefixo.length());
            Teste.igual("jpeg", prefixo + "AQID", fotoDe(prefixo + "AQID"));
            Teste.igual("png", "data:image/png;base64,AQID", fotoDe("data:image/png;base64,AQID"));
            Teste.igual("webp", "data:image/webp;base64,AQID", fotoDe("data:image/webp;base64,AQID"));
            Teste.igual("com preenchimento", prefixo + "AQI=", fotoDe(prefixo + "AQI="));
            Teste.igual("exatamente no limite", noLimite, fotoDe(noLimite));
            Teste.igual("um acima do limite", null, fotoDe(passaDoLimite));
            for (String ruim : new String[] {"", "AQID", "data:image/gif;base64,AQID", "data:text/html;base64,AQID", "data:image/jpeg;base64,",
                "data:image/jpeg;base64, AQID", "data:image/jpeg,AQID", "javascript:alert(1)", "https://exemplo.com/foto.jpg",
                "data:image/jpeg;base64,AQ=ID", "data:image/jpeg;base64,AQID\n", "DATA:image/jpeg;base64,AQID", "data:image/jpeg;base64,AQ-_"}) {
                Teste.igual("foto ruim <" + ruim + ">", null, fotoDe(ruim));
            }
            Teste.igual("foto que não é texto", null, Escala.pessoa(doc("{'pessoas':{'p':{'foto':5}}}"), "p").foto);
            Teste.igual("foto null", null, Escala.pessoa(doc("{'pessoas':{'p':{'foto':null}}}"), "p").foto);
        });
        Teste.caso("fotoEmBytes", () -> {
            Teste.igual("bytes do jpeg", new byte[] {1, 2, 3}, Escala.fotoEmBytes("data:image/jpeg;base64,AQID"));
            Teste.igual("bytes do png com preenchimento", new byte[] {1, 2}, Escala.fotoEmBytes("data:image/png;base64,AQI="));
            Teste.igual("null", null, Escala.fotoEmBytes(null));
            Teste.igual("outro tipo", null, Escala.fotoEmBytes("data:image/gif;base64,AQID"));
            Teste.igual("base64 que não decodifica (um caractere só)", null, Escala.fotoEmBytes("data:image/jpeg;base64,A"));
            String prefixo = "data:image/jpeg;base64,";
            byte[] grande = Escala.fotoEmBytes(prefixo + "A".repeat(200_000 - prefixo.length() - 3));
            Teste.verdadeiro("uma foto no limite decodifica sem estourar a pilha", grande != null && grande.length > 140_000);
        });
    }

    /** Os vetores do JavaScript: cada documento de tests/vetores/leitura.json é lido ou recusado como lá. */
    static void executarVetores(Map<String, Object> vetor) {
        Teste.grupo("Escala: vetores de leitura do JavaScript");
        Teste.caso("Apoio.json monta o texto exato, e Json.ler o devolve igual", () -> {
            Map<String, Object> valor = new LinkedHashMap<>();
            valor.put("formato", 2.0);
            valor.put("leitura", 1.5);
            valor.put("texto", "aspas \" barra \\ quebra \n tab \t acento é");
            List<Object> lista = new ArrayList<>();
            lista.add(1.0);
            lista.add("x");
            lista.add(null);
            lista.add(true);
            lista.add(new LinkedHashMap<String, Object>());
            valor.put("lista", lista);
            valor.put("nada", null);
            String esperado = "{\"formato\":2,\"leitura\":1.5,\"texto\":\"aspas \\\" barra \\\\ quebra \\n tab \\u0009 acento é\","
                    + "\"lista\":[1,\"x\",null,true,{}],\"nada\":null}";
            Teste.igual("o texto montado", esperado, Apoio.json(valor));
            Teste.igual("o texto lido de volta", valor, Json.ler(Apoio.json(valor)));
        });

        Teste.igual("os vetores valem para a leitura do widget", Json.inteiro(vetor.get("leituraDoWidget")), Long.valueOf(Escala.LEITURA));
        List<Object> casos = Json.lista(vetor.get("casos"));
        Teste.verdadeiro("há casos nos vetores", casos != null && casos.size() >= 8);
        for (int i = 0; casos != null && i < casos.size(); i++) {
            Map<String, Object> caso = Json.objeto(casos.get(i));
            String motivo = caso == null ? "caso " + i : String.valueOf(caso.get("motivo"));
            Teste.caso(motivo, () -> {
                Map<String, Object> documento = Json.objeto(caso.get("documento"));
                String texto = Apoio.json(documento);
                Teste.igual(motivo + ": o texto montado volta ao documento do vetor", documento, Json.ler(texto));
                Teste.igual(motivo + ": leitura exigida", Json.inteiro(caso.get("exigida")), Long.valueOf(Escala.leituraExigida(documento)));
                if ((Boolean) caso.get("aceito")) {
                    Map<String, Object> lido = aceita(motivo, texto);
                    if (lido != null) {
                        Teste.igual(motivo + ": devolve o documento do vetor", documento, lido);
                    }
                } else {
                    recusa(motivo, texto, true, "Atualize o app do widget");
                }
            });
        }

        Teste.grupo("Escala: conviteRevogado");
        Teste.caso("detecta revogação apenas quando convites[id].revogado é true", () -> {
            Map<String, Object> documento = doc("{'formato':5,'leitura':1,'convites':{'c1':{'revogado':true},'c2':{'revogado':false}}}");
            Teste.igual("c1 revogado", true, Escala.conviteRevogado(documento, "c1"));
            Teste.igual("c2 ativo", false, Escala.conviteRevogado(documento, "c2"));
            Teste.igual("c3 ausente", false, Escala.conviteRevogado(documento, "c3"));
            Teste.igual("id vazio", false, Escala.conviteRevogado(documento, ""));
            Teste.igual("id null", false, Escala.conviteRevogado(documento, null));
        });
    }

    private static String fotoDe(String foto) throws Exception {
        String json = "{\"pessoas\":{\"p\":{\"nome\":\"P\",\"foto\":\"" + foto.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"}}}";
        return Escala.pessoa(Json.objeto(Json.ler(json)), "p").foto;
    }
}
