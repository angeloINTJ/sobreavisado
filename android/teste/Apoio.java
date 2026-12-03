import br.com.angelo.sobreavisado.nucleo.Json;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Apoio.java: o que mais de um teste precisa.
 *
 * O núcleo do widget só ABRE envelopes; para montar casos (outro dado
 * adicional, bytes que não são UTF-8, um documento de formato mais novo) os
 * testes precisam também CIFRAR. O `cifrar` daqui é o instrumento, e por isso
 * TesteCripto o confere contra o vetor do JavaScript antes de usá-lo: um
 * instrumento que erra em silêncio faria todo teste concordar com ele.
 */
final class Apoio {

    /**
     * Um caractere de fora do plano básico (um par substituto em UTF-16), montado em tempo
     * de execução: o portão do Ângulo reprova emoji literal em qualquer arquivo de android/.
     */
    static final String SORRISO = new String(Character.toChars(0x1F600));

    private Apoio() {
    }

    /**
     * Lê um arquivo de vetores (tests/vetores/*.json).
     *
     * @return o JSON lido, ou null se o arquivo não existe (ausência não é falha de leitura)
     * @throws Exception se o arquivo existe e não pôde ser lido ou não é JSON
     */
    static Object lerVetor(Path pasta, String nome) throws Exception {
        Path arquivo = pasta.resolve(nome);
        if (!Files.exists(arquivo)) {
            return null;
        }
        return Json.ler(new String(Files.readAllBytes(arquivo), StandardCharsets.UTF_8));
    }

    /**
     * O texto JSON de um valor do tipo que Json.ler devolve (Map, List, String, Double, Boolean ou null).
     * O núcleo só LÊ JSON, e os testes precisam do texto de um documento que vem dos vetores. É um
     * instrumento: TesteEscala o confere contra um texto escrito à mão, e quem o usa confere que
     * Json.ler devolve o valor de partida.
     */
    static String json(Object valor) {
        StringBuilder texto = new StringBuilder();
        escreverJson(valor, texto);
        return texto.toString();
    }

    private static void escreverJson(Object valor, StringBuilder texto) {
        if (valor == null) {
            texto.append("null");
        } else if (valor instanceof Map) {
            texto.append('{');
            boolean primeiro = true;
            for (Map.Entry<?, ?> campo : ((Map<?, ?>) valor).entrySet()) {
                if (!primeiro) {
                    texto.append(',');
                }
                primeiro = false;
                escreverTexto(String.valueOf(campo.getKey()), texto);
                texto.append(':');
                escreverJson(campo.getValue(), texto);
            }
            texto.append('}');
        } else if (valor instanceof List) {
            texto.append('[');
            boolean primeiro = true;
            for (Object item : (List<?>) valor) {
                if (!primeiro) {
                    texto.append(',');
                }
                primeiro = false;
                escreverJson(item, texto);
            }
            texto.append(']');
        } else if (valor instanceof String) {
            escreverTexto((String) valor, texto);
        } else if (valor instanceof Double) {
            double numero = (Double) valor;
            if (Double.isNaN(numero) || Double.isInfinite(numero)) {
                throw new IllegalArgumentException("o JSON não tem número que não seja finito");
            }
            // 1.0 vira 1, como no JSON.stringify; o resto fica como o Java o escreve (1.5).
            texto.append(numero == Math.rint(numero) && Math.abs(numero) < 1e15 ? String.valueOf((long) numero) : String.valueOf(numero));
        } else if (valor instanceof Boolean) {
            texto.append(valor);
        } else {
            throw new IllegalArgumentException("o Json.ler não devolve " + valor.getClass().getName());
        }
    }

    private static void escreverTexto(String valor, StringBuilder texto) {
        texto.append('"');
        for (int i = 0; i < valor.length(); i++) {
            char c = valor.charAt(i);
            if (c == '"' || c == '\\') {
                texto.append('\\').append(c);
            } else if (c == '\n') {
                texto.append("\\n");
            } else if (c < 0x20) {
                texto.append(String.format("\\u%04x", (int) c));
            } else {
                texto.append(c);
            }
        }
        texto.append('"');
    }

    /** Cifra com AES-256-GCM (tag de 128 bits no fim) e devolve o envelope { formato, iv, dados }. */
    static Map<String, Object> cifrar(byte[] chave, byte[] iv, String dadoAdicional, byte[] claro) throws Exception {
        Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
        cifra.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(chave, "AES"), new GCMParameterSpec(128, iv));
        cifra.updateAAD(dadoAdicional.getBytes(StandardCharsets.UTF_8));
        byte[] cifrado = cifra.doFinal(claro);
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("formato", 1.0);
        envelope.put("iv", Base64.getEncoder().encodeToString(iv));
        envelope.put("dados", Base64.getEncoder().encodeToString(cifrado));
        return envelope;
    }

    /** O texto JSON de um envelope, como o arquivo no GitHub o guarda. */
    static String envelopeJson(Map<String, Object> envelope) {
        return "{\"formato\":1,\"iv\":\"" + envelope.get("iv") + "\",\"dados\":\"" + envelope.get("dados") + "\"}";
    }

    /** O código de um convite: o texto JSON em base64 de URL, sem preenchimento. */
    static String codigoDoConvite(String json) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }

    /** A resposta da API de conteúdo do GitHub para um arquivo, com o base64 quebrado em linhas como ela faz. */
    static String respostaDaApi(String conteudo, String sha) {
        String base64 = Base64.getEncoder().encodeToString(conteudo.getBytes(StandardCharsets.UTF_8));
        StringBuilder emLinhas = new StringBuilder();
        for (int i = 0; i < base64.length(); i += 60) {
            emLinhas.append(base64, i, Math.min(base64.length(), i + 60)).append("\\n");
        }
        return "{\"type\":\"file\",\"encoding\":\"base64\",\"sha\":\"" + sha + "\",\"size\":" + conteudo.length()
                + ",\"content\":\"" + emLinhas + "\"}";
    }

    static void escrever(Path arquivo, String texto) throws IOException {
        Files.write(arquivo, texto.getBytes(StandardCharsets.UTF_8));
    }
}
