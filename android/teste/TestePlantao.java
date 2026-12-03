import br.com.angelo.sobreavisado.nucleo.Escala;
import br.com.angelo.sobreavisado.nucleo.Json;
import br.com.angelo.sobreavisado.nucleo.Plantao;
import br.com.angelo.sobreavisado.nucleo.Plantao.Agora;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * TestePlantao.java: quem está de sobreaviso agora, até quando, quem vem
 * depois e a semana: o Java dá as mesmas respostas que o JavaScript.
 *
 * Três blocos de prova. O primeiro são os casos escritos à mão, a escala de
 * referência de tests/plantao.test.mjs reproduzida aqui (as mesmas entradas e
 * as mesmas respostas esperadas). O segundo são os vetores de
 * tests/vetores/plantao.json, as respostas que o próprio plantao.js deu para
 * 14 instantes, com o limite de 62 dias à vista. Os dois juntos: o primeiro
 * prova que escrevi as regras certas; o segundo, que o JavaScript concorda.
 * O terceiro roda esses mesmos casos sobre `documentoFormato2`, o documento do
 * formato 2 (leitura 1) com as coleções que o widget não lê, entre elas uma
 * proposta pendente que mudaria respostas se alguém a lesse como escala (o
 * gerador confere isso): o widget o lê pela mesma porta de entrada que o
 * arquivo da escala (Escala.ler) e tem de dar as respostas do formato 1.
 */
final class TestePlantao {

    private static final DateTimeFormatter HORA_LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final LocalTime OITO = LocalTime.of(8, 0);

    private TestePlantao() {
    }

    /** A escala de referência: passagem às 08:00; ana 01-02/12, bruno 03-04, carla 05-06, 07 vazio, 08 ninguém explícito. */
    private static Map<String, Object> referencia() throws Exception {
        return doc("{'2026-12-01':'ana','2026-12-02':'ana','2026-12-03':'bruno','2026-12-04':'bruno',"
                + "'2026-12-05':'carla','2026-12-06':'carla','2026-12-08':null}");
    }

    /** Monta um documento a partir de { "AAAA-MM-DD": id ou null }. */
    private static Map<String, Object> doc(String dias) throws Exception {
        String bruto = dias.replaceAll("'([0-9-]+)':'([a-z]+)'", "'$1':{'p':'$2','t':1,'por':'teste'}")
                .replaceAll("'([0-9-]+)':null", "'$1':{'p':null,'t':1,'por':'teste'}");
        return Json.objeto(Json.ler(("{'formato':1,'pessoas':{},'dias':" + bruto + ",'ajustes':null,'modelo':null}").replace('\'', '"')));
    }

    private static LocalDateTime em(String texto) {
        return LocalDateTime.parse(texto);
    }

    private static LocalDate dia(String texto) {
        return LocalDate.parse(texto);
    }

    static void executar() {
        Teste.grupo("Plantão: dia de sobreaviso e pessoa do dia");
        Teste.caso("diaDePlantao devolve o dia anterior antes da hora da passagem", () -> {
            Teste.igual("07:59", dia("2026-12-02"), Plantao.diaDePlantao(em("2026-12-03T07:59"), OITO));
            Teste.igual("08:00", dia("2026-12-03"), Plantao.diaDePlantao(em("2026-12-03T08:00"), OITO));
            Teste.igual("07:59:59.999", dia("2026-12-02"), Plantao.diaDePlantao(em("2026-12-03T07:59:59.999"), OITO));
            Teste.igual("passagem à meia-noite coincide com o calendário", dia("2026-12-03"),
                    Plantao.diaDePlantao(em("2026-12-03T00:00"), LocalTime.MIDNIGHT));
            Teste.igual("23:59 com passagem à meia-noite", dia("2026-12-02"),
                    Plantao.diaDePlantao(em("2026-12-02T23:59"), LocalTime.MIDNIGHT));
            Teste.igual("atravessa o ano", dia("2026-12-31"), Plantao.diaDePlantao(em("2027-01-01T06:00"), LocalTime.of(7, 0)));
            Teste.igual("atravessa o mês", dia("2026-11-30"), Plantao.diaDePlantao(em("2026-12-01T02:00"), OITO));
            Teste.igual("29 de fevereiro", dia("2028-02-29"), Plantao.diaDePlantao(em("2028-03-01T07:00"), OITO));
        });
        Teste.caso("pessoaDoDia devolve o id, ou null sem registro e com registro de ninguém", () -> {
            Map<String, Object> d = referencia();
            Teste.igual("com registro", "bruno", Plantao.pessoaDoDia(d, dia("2026-12-03")));
            Teste.igual("sem registro", null, Plantao.pessoaDoDia(d, dia("2026-12-07")));
            Teste.igual("registro de ninguém", null, Plantao.pessoaDoDia(d, dia("2026-12-08")));
        });

        Teste.grupo("Plantão: plantaoAgora (os casos de tests/plantao.test.mjs)");
        Teste.caso("antes da passagem, quem responde ainda é o do dia anterior", () -> {
            Agora a = Plantao.plantaoAgora(referencia(), em("2026-12-03T07:59"), OITO, Plantao.LIMITE_PADRAO);
            Teste.igual("dia", dia("2026-12-02"), a.dia);
            Teste.igual("pessoa", "ana", a.pessoa);
            Teste.igual("desde", dia("2026-12-01"), a.desde);
            Teste.igual("ate", dia("2026-12-03"), a.ate);
            Teste.igual("fimEm", em("2026-12-03T08:00"), a.fimEm);
            Teste.igual("proxima", "bruno", a.proxima);
        });
        Teste.caso("na hora da passagem o celular já é do próximo", () -> {
            Agora a = Plantao.plantaoAgora(referencia(), em("2026-12-03T08:00"), OITO, Plantao.LIMITE_PADRAO);
            Teste.igual("dia", dia("2026-12-03"), a.dia);
            Teste.igual("pessoa", "bruno", a.pessoa);
            Teste.igual("desde", dia("2026-12-03"), a.desde);
            Teste.igual("ate", dia("2026-12-05"), a.ate);
            Teste.igual("proxima", "carla", a.proxima);
            Teste.igual("fimEm", em("2026-12-05T08:00"), a.fimEm);
        });
        Teste.caso("o bloco seguinte sem ninguém dá proxima null", () -> {
            Agora a = Plantao.plantaoAgora(referencia(), em("2026-12-06T20:00"), OITO, Plantao.LIMITE_PADRAO);
            Teste.igual("pessoa", "carla", a.pessoa);
            Teste.igual("desde", dia("2026-12-05"), a.desde);
            Teste.igual("ate", dia("2026-12-07"), a.ate);
            Teste.igual("proxima", null, a.proxima);
            Teste.igual("fimEm continua sendo a passagem", em("2026-12-07T08:00"), a.fimEm);
        });
        Teste.caso("um dia sem ninguém forma bloco com os dias vazios seguintes", () -> {
            Agora a = Plantao.plantaoAgora(referencia(), em("2026-12-07T09:00"), OITO, Plantao.LIMITE_PADRAO);
            Teste.igual("dia", dia("2026-12-07"), a.dia);
            Teste.igual("pessoa", null, a.pessoa);
            Teste.igual("desde", dia("2026-12-07"), a.desde);
            Teste.igual("ate", null, a.ate);
            Teste.igual("fimEm", null, a.fimEm);
            Teste.igual("proxima", null, a.proxima);
        });
        Teste.caso("a procura para no limite de dias, para trás e para a frente", () -> {
            StringBuilder dias = new StringBuilder("{");
            for (int d = 1; d <= 31; d++) {
                dias.append(d > 1 ? "," : "").append(String.format("'2026-12-%02d':'ana'", d));
            }
            Map<String, Object> longa = doc(dias.append('}').toString());

            Agora semLimite = Plantao.plantaoAgora(longa, em("2026-12-10T12:00"), OITO, Plantao.LIMITE_PADRAO);
            Teste.igual("desde sem limite", dia("2026-12-01"), semLimite.desde);
            Teste.igual("ate é o primeiro dia sem ana", dia("2027-01-01"), semLimite.ate);
            Teste.igual("proxima", null, semLimite.proxima);

            Agora curta = Plantao.plantaoAgora(longa, em("2026-12-10T12:00"), OITO, 5);
            Teste.igual("no máximo 5 dias para trás", dia("2026-12-05"), curta.desde);
            Teste.igual("nenhuma troca nos 5 dias seguintes", null, curta.ate);
            Teste.igual("fimEm", null, curta.fimEm);

            Agora justa = Plantao.plantaoAgora(longa, em("2026-12-10T12:00"), OITO, 22);
            Teste.igual("a troca no 22º passo ainda é achada", dia("2027-01-01"), justa.ate);
            Agora curtaDemais = Plantao.plantaoAgora(longa, em("2026-12-10T12:00"), OITO, 21);
            Teste.igual("e no 21º não", null, curtaDemais.ate);
            Teste.igual("limite 0 não anda", dia("2026-12-10"), Plantao.plantaoAgora(longa, em("2026-12-10T12:00"), OITO, 0).desde);
        });
        Teste.caso("hora da passagem diferente de 08:00", () -> {
            Agora a = Plantao.plantaoAgora(referencia(), em("2026-12-05T06:30"), LocalTime.of(6, 30), Plantao.LIMITE_PADRAO);
            Teste.igual("às 06:30 com passagem às 06:30 já é o dia 05", dia("2026-12-05"), a.dia);
            Teste.igual("fimEm na hora da passagem", em("2026-12-07T06:30"), a.fimEm);
        });

        Teste.grupo("Plantão: semana");
        Teste.caso("sete dias com hoje marcado, a semana começando na segunda", () -> {
            List<Plantao.Dia> dias = Plantao.semana(referencia(), dia("2026-12-03"), dia("2026-12-03"), 1);
            Teste.igual("sete dias", 7, dias.size());
            Teste.igual("chaves", List.of("2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"),
                    chaves(dias));
            Teste.igual("pessoas", java.util.Arrays.asList(null, "ana", "ana", "bruno", "bruno", "carla", "carla"), pessoas(dias));
            Teste.igual("hoje", List.of(false, false, false, true, false, false, false), hoje(dias));
        });
        Teste.caso("a semana começando no domingo", () -> {
            List<Plantao.Dia> dias = Plantao.semana(referencia(), dia("2026-12-03"), dia("2026-12-03"), 0);
            Teste.igual("primeiro", dia("2026-11-29"), dias.get(0).chave);
            Teste.igual("último", dia("2026-12-05"), dias.get(6).chave);
        });
        Teste.caso("o dia de calendário de hoje é o do relógio, mesmo antes da passagem", () -> {
            // 07:00 de quinta: quem responde é o de quarta, mas "hoje" na semana é a quinta.
            LocalDateTime agora = em("2026-12-03T07:00");
            List<Plantao.Dia> dias = Plantao.semana(referencia(), agora.toLocalDate(), agora.toLocalDate(), 1);
            Teste.igual("hoje", List.of(false, false, false, true, false, false, false), hoje(dias));
        });
        Teste.caso("o começo da semana em cada dia da semana e em cada primeiro dia", () -> {
            for (int primeiroDia = 0; primeiroDia <= 1; primeiroDia++) {
                for (int n = 0; n < 14; n++) {
                    LocalDate qualquer = dia("2026-12-01").plusDays(n);
                    List<Plantao.Dia> dias = Plantao.semana(referencia(), qualquer, qualquer, primeiroDia);
                    int diaDaSemana = dias.get(0).chave.getDayOfWeek().getValue() % 7;
                    Teste.igual("a semana de " + qualquer + " começa no dia " + primeiroDia, primeiroDia, diaDaSemana);
                    Teste.verdadeiro(qualquer + " está na própria semana", chaves(dias).contains(qualquer.toString()));
                    Teste.igual("exatamente um hoje em " + qualquer, 1L, hoje(dias).stream().filter(h -> h).count());
                }
            }
            Teste.igual("primeiroDia fora de 0 e 1 vale 1", dia("2026-11-30"),
                    Plantao.semana(referencia(), dia("2026-12-03"), dia("2026-12-03"), 5).get(0).chave);
        });
        Teste.caso("hoje fora da semana pedida não marca ninguém", () -> {
            List<Plantao.Dia> dias = Plantao.semana(referencia(), dia("2026-12-03"), dia("2026-12-25"), 1);
            Teste.igual("hoje", List.of(false, false, false, false, false, false, false), hoje(dias));
        });

        Teste.grupo("Plantão: proximoRedesenho");
        Teste.caso("o menor entre a passagem e a próxima meia-noite", () -> {
            Teste.igual("passagem antes da meia-noite", em("2026-12-03T08:00"),
                    Plantao.proximoRedesenho(em("2026-12-03T07:59"), em("2026-12-03T08:00")));
            Teste.igual("passagem em outro dia: vale a meia-noite", em("2026-12-04T00:00"),
                    Plantao.proximoRedesenho(em("2026-12-03T12:00"), em("2026-12-05T08:00")));
            Teste.igual("sem passagem: a meia-noite", em("2026-12-04T00:00"), Plantao.proximoRedesenho(em("2026-12-03T12:00"), null));
            Teste.igual("passagem à meia-noite em ponto do dia seguinte", em("2026-12-04T00:00"),
                    Plantao.proximoRedesenho(em("2026-12-03T12:00"), em("2026-12-04T00:00")));
            Teste.igual("virada de ano", em("2027-01-01T00:00"), Plantao.proximoRedesenho(em("2026-12-31T23:59"), null));
            Teste.igual("virada de mês", em("2026-12-01T00:00"), Plantao.proximoRedesenho(em("2026-11-30T10:00"), null));
        });
        Teste.caso("uma passagem que já passou, ou é agora, nunca vira alarme no passado", () -> {
            Teste.igual("passagem no passado", em("2026-12-04T00:00"),
                    Plantao.proximoRedesenho(em("2026-12-03T12:00"), em("2026-12-03T08:00")));
            Teste.igual("passagem agora", em("2026-12-04T00:00"),
                    Plantao.proximoRedesenho(em("2026-12-03T08:00"), em("2026-12-03T08:00")));
        });

        Teste.grupo("Plantão: documentos fora do formato");
        Teste.caso("nenhuma pergunta lança exceção, e o resultado é escala vazia", () -> {
            List<Map<String, Object>> estranhos = new ArrayList<>();
            estranhos.add(null);
            estranhos.add(Json.objeto(Json.ler("{}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":null}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":[]}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":\"x\"}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":{\"2026-12-03\":\"bruno\"}}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":{\"2026-12-03\":{\"p\":5}}}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":{\"2026-12-03\":{\"p\":[\"bruno\"]}}}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":{\"2026-12-03\":{}}}")));
            estranhos.add(Json.objeto(Json.ler("{\"dias\":{\"2026-12-03\":null}}")));
            int n = 0;
            for (Map<String, Object> estranho : estranhos) {
                Agora a = Plantao.plantaoAgora(estranho, em("2026-12-03T09:00"), OITO, Plantao.LIMITE_PADRAO);
                Teste.igual("pessoa do estranho " + n, null, a.pessoa);
                Teste.igual("ate do estranho " + n, null, a.ate);
                Teste.igual("desde do estranho " + n + " (anda o limite inteiro: todo dia é ninguém)", dia("2026-12-03").minusDays(Plantao.LIMITE_PADRAO), a.desde);
                Teste.igual("semana do estranho " + n, 7, Plantao.semana(estranho, dia("2026-12-03"), dia("2026-12-03"), 1).size());
                n++;
            }
        });
        Teste.caso("nenhuma função altera o documento recebido", () -> {
            Map<String, Object> d = referencia();
            String antes = d.toString();
            Plantao.plantaoAgora(d, em("2026-12-03T09:00"), OITO, Plantao.LIMITE_PADRAO);
            Plantao.semana(d, dia("2026-12-03"), dia("2026-12-03"), 1);
            Plantao.pessoaDoDia(d, dia("2026-12-03"));
            Teste.igual("documento intacto", antes, d.toString());
            Teste.lanca("a semana devolvida não se altera", UnsupportedOperationException.class,
                    () -> Plantao.semana(d, dia("2026-12-03"), dia("2026-12-03"), 1).clear());
        });
    }

    /**
     * Os vetores do JavaScript: documento, instantes e respostas esperadas; e os mesmos casos sobre o
     * documento do formato 2, que tem de dar as mesmas respostas.
     */
    static void executarVetores(Map<String, Object> vetor) {
        Teste.grupo("Plantão: vetores do JavaScript");
        Teste.caso("cada caso de tests/vetores/plantao.json", () -> {
            Map<String, Object> documento = Json.objeto(vetor.get("documento"));
            int limite = Json.inteiro(vetor.get("limite")).intValue();
            List<Object> casos = Json.lista(vetor.get("casos"));
            Teste.verdadeiro("há casos nos vetores", casos != null && casos.size() >= 14);
            conferirCasos("", documento, limite, casos);
        });

        Teste.grupo("Plantão: o documento do formato 2 dá as respostas do documento do formato 1");
        Teste.caso("documentoFormato2 de tests/vetores/plantao.json, lido pela porta de entrada do widget", () -> {
            Map<String, Object> documento = Json.objeto(vetor.get("documento"));
            Map<String, Object> formato2 = Json.objeto(vetor.get("documentoFormato2"));
            if (formato2 == null) {
                Teste.falha("documentoFormato2", "ausente em plantao.json; rode: node tools/gen_vetores.mjs");
                return;
            }
            int limite = Json.inteiro(vetor.get("limite")).intValue();
            List<Object> casos = Json.lista(vetor.get("casos"));

            // O vetor é o que diz ser: formato 2 com leitura 1, as mesmas partes que o widget lê e as coleções novas cheias.
            Teste.igual("formato", 2.0, formato2.get("formato"));
            Teste.igual("leitura", 1.0, formato2.get("leitura"));
            for (String parte : new String[] {"pessoas", "dias", "ajustes", "modelo"}) {
                Teste.igual(parte + " são as do documento do formato 1", documento.get(parte), formato2.get(parte));
            }
            for (String colecao : new String[] {"pedidos", "propostas", "aceites", "ausencias"}) {
                Map<String, Object> registros = Json.objeto(formato2.get(colecao));
                Teste.verdadeiro(colecao + " tem registros", registros != null && !registros.isEmpty());
            }
            Map<String, Object> propostas = Json.objeto(formato2.get("propostas"));
            Map<String, Object> dezembro = propostas == null ? null : Json.objeto(propostas.get("2026-12"));
            Teste.igual("há uma proposta pendente de 2026-12", "pendente", dezembro == null ? null : dezembro.get("estado"));

            // O widget lê o documento pela mesma porta de entrada que o arquivo da escala (Escala.ler, no texto)
            // e responde o que responde ao documento do formato 1: a proposta pendente não conta.
            String texto = Apoio.json(formato2);
            Teste.igual("o texto montado volta ao documento do vetor", formato2, Json.ler(texto));
            Map<String, Object> lido = Escala.ler(texto);
            conferirCasos("formato 2: ", lido, limite, casos);
        });
    }

    /** Roda cada caso dos vetores sobre o documento e compara com a resposta que o JavaScript deu. */
    private static void conferirCasos(String quem, Map<String, Object> documento, int limite, List<Object> casos) {
        for (Object item : casos) {
            Map<String, Object> caso = Json.objeto(item);
            Map<String, Object> esperado = Json.objeto(caso.get("esperado"));
            String agoraTexto = (String) caso.get("agora");
            String rotulo = quem + agoraTexto + " passagem " + caso.get("horaPassagem") + " semana desde " + caso.get("primeiroDia");

            LocalDateTime agora = LocalDateTime.parse(agoraTexto);
            Agora obtido = Plantao.plantaoAgora(documento, agora, LocalTime.parse((String) caso.get("horaPassagem")), limite);
            Teste.igual(rotulo + ": dia", esperado.get("dia"), obtido.dia.toString());
            Teste.igual(rotulo + ": pessoa", esperado.get("pessoa"), obtido.pessoa);
            Teste.igual(rotulo + ": desde", esperado.get("desde"), obtido.desde.toString());
            Teste.igual(rotulo + ": ate", esperado.get("ate"), obtido.ate == null ? null : obtido.ate.toString());
            Teste.igual(rotulo + ": fimEm", esperado.get("fimEm"), obtido.fimEm == null ? null : HORA_LOCAL.format(obtido.fimEm));
            Teste.igual(rotulo + ": proxima", esperado.get("proxima"), obtido.proxima);

            List<Object> semanaEsperada = Json.lista(esperado.get("semana"));
            List<Plantao.Dia> semana = Plantao.semana(documento, agora.toLocalDate(), agora.toLocalDate(),
                    Json.inteiro(caso.get("primeiroDia")).intValue());
            Teste.igual(rotulo + ": dias da semana", semanaEsperada.size(), semana.size());
            for (int i = 0; i < semana.size() && i < semanaEsperada.size(); i++) {
                Map<String, Object> dia = Json.objeto(semanaEsperada.get(i));
                Teste.igual(rotulo + ": semana[" + i + "].chave", dia.get("chave"), semana.get(i).chave.toString());
                Teste.igual(rotulo + ": semana[" + i + "].pessoa", dia.get("pessoa"), semana.get(i).pessoa);
                Teste.igual(rotulo + ": semana[" + i + "].hoje", dia.get("hoje"), semana.get(i).hoje);
            }
        }
    }

    private static List<String> chaves(List<Plantao.Dia> dias) {
        List<String> chaves = new ArrayList<>();
        for (Plantao.Dia dia : dias) {
            chaves.add(dia.chave.toString());
        }
        return chaves;
    }

    private static List<String> pessoas(List<Plantao.Dia> dias) {
        List<String> pessoas = new ArrayList<>();
        for (Plantao.Dia dia : dias) {
            pessoas.add(dia.pessoa);
        }
        return pessoas;
    }

    private static List<Boolean> hoje(List<Plantao.Dia> dias) {
        List<Boolean> marcas = new ArrayList<>();
        for (Plantao.Dia dia : dias) {
            marcas.add(dia.hoje);
        }
        return marcas;
    }
}
