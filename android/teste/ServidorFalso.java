import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * ServidorFalso.java: um GitHub de mentira no localhost, para os testes de
 * GitHub e de Sincronia exercitarem o HttpURLConnection de verdade.
 *
 * Responde a qualquer caminho com o status, os cabeçalhos e o corpo que o
 * teste configurou, e guarda cada pedido que recebeu (método, caminho e
 * cabeçalhos em minúsculas) para o teste conferir o que o widget mandou.
 */
final class ServidorFalso implements AutoCloseable {

    /** Um pedido recebido. */
    static final class Pedido {
        final String metodo;
        final String caminho;
        final Map<String, String> cabecalhos;

        Pedido(String metodo, String caminho, Map<String, String> cabecalhos) {
            this.metodo = metodo;
            this.caminho = caminho;
            this.cabecalhos = cabecalhos;
        }
    }

    private static final class Resposta {
        final int status;
        final String corpo;
        final String[] cabecalhos;

        Resposta(int status, String corpo, String[] cabecalhos) {
            this.status = status;
            this.corpo = corpo;
            this.cabecalhos = cabecalhos;
        }
    }

    final List<Pedido> pedidos = Collections.synchronizedList(new ArrayList<>());
    private final Map<String, Resposta> porCaminho = Collections.synchronizedMap(new HashMap<>());
    volatile int status = 200;
    volatile String corpo = "{}";
    volatile String[] cabecalhosDaResposta = new String[0];

    private final HttpServer servidor;

    ServidorFalso() throws IOException {
        servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        servidor.createContext("/", this::atender);
        servidor.start();
    }

    /** A raiz da API falsa, como o `new GitHub(...)` a recebe. */
    String endereco() {
        return "http://127.0.0.1:" + servidor.getAddress().getPort();
    }

    /** Configura a próxima resposta (vale até a seguinte configuração). */
    void responder(int novoStatus, String novoCorpo, String... pares) {
        status = novoStatus;
        corpo = novoCorpo;
        cabecalhosDaResposta = pares;
    }

    /** Configura resposta específica para um caminho da URL. */
    void responderCaminho(String caminho, int novoStatus, String novoCorpo, String... pares) {
        porCaminho.put(caminho, new Resposta(novoStatus, novoCorpo, pares));
    }

    /** Um endereço em que nada escuta: abre uma porta e a fecha em seguida. */
    static String enderecoSemServidor() throws IOException {
        try (ServerSocket porta = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            return "http://127.0.0.1:" + porta.getLocalPort();
        }
    }

    private void atender(HttpExchange troca) throws IOException {
        Map<String, String> cabecalhos = new HashMap<>();
        troca.getRequestHeaders().forEach((nome, valores) -> cabecalhos.put(nome.toLowerCase(Locale.ROOT), String.join(",", valores)));
        String caminho = troca.getRequestURI().toString();
        pedidos.add(new Pedido(troca.getRequestMethod(), caminho, cabecalhos));

        Resposta especifica = porCaminho.get(caminho);
        int statusAtual = especifica != null ? especifica.status : status;
        String corpoAtual = especifica != null ? especifica.corpo : corpo;
        String[] pares = especifica != null ? especifica.cabecalhos : cabecalhosDaResposta;

        byte[] bytes = corpoAtual.getBytes(StandardCharsets.UTF_8);
        for (int i = 0; i + 1 < pares.length; i += 2) {
            troca.getResponseHeaders().add(pares[i], pares[i + 1]);
        }
        troca.sendResponseHeaders(statusAtual, bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) {
            try (OutputStream saida = troca.getResponseBody()) {
                saida.write(bytes);
            }
        }
        troca.close();
    }

    @Override
    public void close() {
        servidor.stop(0);
    }
}
