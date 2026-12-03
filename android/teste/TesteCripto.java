import br.com.angelo.sobreavisado.nucleo.Cripto;
import br.com.angelo.sobreavisado.nucleo.Cripto.ErroDeCifra;
import br.com.angelo.sobreavisado.nucleo.Cripto.Motivo;
import br.com.angelo.sobreavisado.nucleo.Json;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * TesteCripto.java: o Java abre o que o JavaScript cifrou, e recusa tudo o que
 * o JavaScript recusaria.
 *
 * A prova principal são os vetores de tests/vetores/cripto.json: um envelope
 * gerado pela WebCrypto, com chave e iv fixos. Antes de usar o `cifrar` dos
 * testes para montar os casos extras, confere-se que ele reproduz o mesmo
 * envelope byte a byte (o instrumento primeiro, o alvo depois).
 */
final class TesteCripto {

    private TesteCripto() {
    }

    static void executar(Map<String, Object> vetor) {
        Teste.grupo("Cripto: vetores do JavaScript");
        Teste.caso("abre o envelope e recusa os adulterados", () -> {
            Teste.igual("dado adicional", vetor.get("dadoAdicional"), Cripto.DADO_ADICIONAL);
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Teste.igual("a chave tem 32 bytes", 32, chave.length);
            Teste.igual("abre o envelope do JavaScript e devolve o texto UTF-8", vetor.get("texto"),
                    Cripto.abrir(vetor.get("envelope"), chave));
            Teste.igual("abre também o envelope como texto", vetor.get("texto"),
                    Cripto.abrirTexto(Apoio.envelopeJson(Json.objeto(vetor.get("envelope"))), chave));

            List<Object> recusados = Json.lista(vetor.get("recusados"));
            Teste.verdadeiro("há recusados nos vetores", recusados != null && !recusados.isEmpty());
            for (Object item : recusados) {
                Map<String, Object> recusado = Json.objeto(item);
                String motivo = (String) recusado.get("motivo");
                byte[] chaveDoCaso = recusado.containsKey("chave") ? Cripto.chaveDe((String) recusado.get("chave")) : chave;
                ErroDeCifra erro = Teste.lanca("recusa: " + motivo, ErroDeCifra.class,
                        () -> Cripto.abrir(recusado.get("envelope"), chaveDoCaso));
                Teste.verdadeiro("recusa (" + motivo + ") é NAO_ABRE", erro != null && erro.motivo == Motivo.NAO_ABRE);
            }
        });

        Teste.grupo("Cripto: o instrumento dos testes");
        Teste.caso("cifrar reproduz o envelope do JavaScript byte a byte", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Map<String, Object> envelope = Json.objeto(vetor.get("envelope"));
            byte[] iv = Base64.getDecoder().decode((String) envelope.get("iv"));
            Map<String, Object> meu = Apoio.cifrar(chave, iv, (String) vetor.get("dadoAdicional"),
                    ((String) vetor.get("texto")).getBytes(StandardCharsets.UTF_8));
            Teste.igual("dados iguais aos do JavaScript", envelope.get("dados"), meu.get("dados"));
            Teste.igual("iv igual", envelope.get("iv"), meu.get("iv"));
        });

        Teste.grupo("Cripto: casos além dos vetores");
        Teste.caso("ida e volta", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            byte[] iv = new byte[12];
            for (String texto : new String[] {"", "{}", "Conceição Araújo, " + Apoio.SORRISO + " e \"aspas\"", "x".repeat(300_000)}) {
                Map<String, Object> envelope = Apoio.cifrar(chave, iv, Cripto.DADO_ADICIONAL, texto.getBytes(StandardCharsets.UTF_8));
                Teste.igual("ida e volta de " + Math.min(texto.length(), 20) + " caracteres", texto, Cripto.abrir(envelope, chave));
            }
        });
        Teste.caso("o dado adicional amarra o envelope ao propósito", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Map<String, Object> intruso = Apoio.cifrar(chave, new byte[12], "outra/coisa/1", "{}".getBytes(StandardCharsets.UTF_8));
            ErroDeCifra erro = Teste.lanca("outro dado adicional", ErroDeCifra.class, () -> Cripto.abrir(intruso, chave));
            Teste.verdadeiro("é NAO_ABRE", erro != null && erro.motivo == Motivo.NAO_ABRE);
        });
        Teste.caso("o que abre mas não é UTF-8 é ILEGIVEL", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Map<String, Object> envelope = Apoio.cifrar(chave, new byte[12], Cripto.DADO_ADICIONAL, new byte[] {(byte) 0xC3, 0x28});
            ErroDeCifra erro = Teste.lanca("UTF-8 inválido", ErroDeCifra.class, () -> Cripto.abrir(envelope, chave));
            Teste.verdadeiro("é ILEGIVEL", erro != null && erro.motivo == Motivo.ILEGIVEL);
        });
        Teste.caso("o que não é envelope é NAO_EH_ENVELOPE, sem tentar decifrar", () -> {
            byte[] chave = Cripto.chaveDe((String) vetor.get("chave"));
            Map<String, Object> bom = Json.objeto(vetor.get("envelope"));
            Object[] ruins = {
                null, "texto", 1.0, List.of(), Map.of(),
                comCampo(bom, "formato", 2.0), comCampo(bom, "formato", "1"), comCampo(bom, "formato", 1.5),
                comCampo(bom, "formato", null), semCampo(bom, "formato"),
                comCampo(bom, "iv", "não é base64!"), comCampo(bom, "iv", ""), comCampo(bom, "iv", 5.0), semCampo(bom, "iv"),
                comCampo(bom, "dados", "AA=A"), comCampo(bom, "dados", "AAAA===="), comCampo(bom, "dados", "AA-_"), semCampo(bom, "dados"),
            };
            for (int i = 0; i < ruins.length; i++) {
                Object ruim = ruins[i];
                Teste.igual("ehEnvelope(ruim " + i + ")", false, Cripto.ehEnvelope(ruim));
                ErroDeCifra erro = Teste.lanca("recusa ruim " + i, ErroDeCifra.class, () -> Cripto.abrir(ruim, chave));
                Teste.verdadeiro("ruim " + i + " é NAO_EH_ENVELOPE", erro != null && erro.motivo == Motivo.NAO_EH_ENVELOPE);
            }
            Teste.igual("ehEnvelope do bom", true, Cripto.ehEnvelope(bom));
            for (String texto : new String[] {"", "isto não é json", "[]", "{\"formato\":1}", "null"}) {
                ErroDeCifra erro = Teste.lanca("abrirTexto <" + texto + ">", ErroDeCifra.class, () -> Cripto.abrirTexto(texto, chave));
                Teste.verdadeiro("<" + texto + "> é NAO_EH_ENVELOPE", erro != null && erro.motivo == Motivo.NAO_EH_ENVELOPE);
            }
            ErroDeCifra nulo = Teste.lanca("abrirTexto(null)", ErroDeCifra.class, () -> Cripto.abrirTexto(null, chave));
            Teste.verdadeiro("null é NAO_EH_ENVELOPE", nulo != null && nulo.motivo == Motivo.NAO_EH_ENVELOPE);
        });
        Teste.caso("a chave tem de ter 32 bytes", () -> {
            Map<String, Object> bom = Json.objeto(vetor.get("envelope"));
            for (int tamanho : new int[] {0, 16, 31, 33}) {
                ErroDeCifra erro = Teste.lanca("chave de " + tamanho + " bytes", ErroDeCifra.class, () -> Cripto.abrir(bom, new byte[tamanho]));
                Teste.verdadeiro(tamanho + " bytes é CHAVE_INCOMPLETA", erro != null && erro.motivo == Motivo.CHAVE_INCOMPLETA);
            }
            ErroDeCifra nula = Teste.lanca("chave null", ErroDeCifra.class, () -> Cripto.abrir(bom, null));
            Teste.verdadeiro("null é CHAVE_INCOMPLETA", nula != null && nula.motivo == Motivo.CHAVE_INCOMPLETA);
            String boa = (String) vetor.get("chave");
            for (String ruim : new String[] {null, "", "abc", boa.substring(1), boa + "A", boa.substring(0, 42) + "+", boa.substring(0, 42) + "=", boa.substring(0, 42) + " "}) {
                ErroDeCifra erro = Teste.lanca("chaveDe <" + ruim + ">", ErroDeCifra.class, () -> Cripto.chaveDe(ruim));
                Teste.verdadeiro("chaveDe <" + ruim + "> é CHAVE_INCOMPLETA", erro != null && erro.motivo == Motivo.CHAVE_INCOMPLETA);
            }
        });
        Teste.caso("as mensagens estão em português, dizem o que fazer e não repetem a chave", () -> {
            String chaveTexto = (String) vetor.get("chave");
            byte[] chave = Cripto.chaveDe(chaveTexto);
            ErroDeCifra errada = Teste.lanca("chave errada", ErroDeCifra.class,
                    () -> Cripto.abrir(Json.objeto(vetor.get("envelope")), new byte[32]));
            Teste.verdadeiro("chave errada pede convite novo", errada != null && errada.getMessage().contains("convite novo"));
            ErroDeCifra estranho = Teste.lanca("não é envelope", ErroDeCifra.class, () -> Cripto.abrirTexto("{}", chave));
            Teste.verdadeiro("não é envelope manda avisar", estranho != null && estranho.getMessage().contains("Avise"));
            ErroDeCifra incompleta = Teste.lanca("chave curta", ErroDeCifra.class, () -> Cripto.chaveDe(chaveTexto.substring(1)));
            Teste.verdadeiro("chave curta manda abrir o convite", incompleta != null && incompleta.getMessage().contains("convite"));
            for (ErroDeCifra erro : new ErroDeCifra[] {errada, estranho, incompleta}) {
                Teste.verdadeiro("a mensagem não repete a chave", erro != null && !erro.getMessage().contains(chaveTexto));
            }
        });
    }

    private static Map<String, Object> comCampo(Map<String, Object> base, String campo, Object valor) {
        Map<String, Object> copia = new LinkedHashMap<>(base);
        copia.put(campo, valor);
        return copia;
    }

    private static Map<String, Object> semCampo(Map<String, Object> base, String campo) {
        Map<String, Object> copia = new LinkedHashMap<>(base);
        copia.remove(campo);
        return copia;
    }
}
