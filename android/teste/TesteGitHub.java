import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.GitHub;
import br.com.angelo.sobreavisado.nucleo.GitHub.ErroDoGitHub;
import br.com.angelo.sobreavisado.nucleo.GitHub.Tipo;

/**
 * TesteGitHub.java: o cliente HTTP do widget, exercitado contra um servidor
 * de mentira no localhost (ServidorFalso).
 *
 * Prova o que sai (método, caminho, os quatro cabeçalhos do PWA mais o
 * User-Agent), o que entra (o base64 quebrado em linhas que a API devolve) e
 * cada erro, com o tipo que o widget sabe explicar. Duas provas são de
 * segurança: o pedido que leva o token NÃO é refeito num redirecionamento, e
 * nenhuma mensagem de erro repete o token.
 */
final class TesteGitHub {

    static final String TOKEN = "github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ";
    static final String CHAVE = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";

    private TesteGitHub() {
    }

    static Convite convite() throws Exception {
        return Convite.criar("dono", "repo", "dados/escala.json", TOKEN, CHAVE, "https://exemplo.github.io/sobreavisado/");
    }

    private static void erro(String rotulo, ServidorFalso servidor, int status, String corpo, Tipo tipo, String... cabecalhos) throws Exception {
        servidor.responder(status, corpo, cabecalhos);
        ErroDoGitHub erro = Teste.lanca(rotulo, ErroDoGitHub.class, () -> new GitHub(servidor.endereco()).ler(convite()));
        if (erro != null) {
            Teste.igual(rotulo + ": tipo", tipo, erro.tipo);
            Teste.igual(rotulo + ": status", tipo == Tipo.REDE ? 0 : status, erro.status);
            Teste.verdadeiro(rotulo + ": a mensagem não repete o token", !erro.getMessage().contains(TOKEN) && !erro.getMessage().contains("github_pat_"));
        }
    }

    static void executar() {
        Teste.grupo("GitHub: o pedido e a resposta");
        Teste.caso("o pedido leva o que o PWA leva", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responder(200, Apoio.respostaDaApi("conteúdo", "abc123"));
                new GitHub(servidor.endereco()).ler(convite());
                Teste.igual("um pedido só", 1, servidor.pedidos.size());
                ServidorFalso.Pedido pedido = servidor.pedidos.get(0);
                Teste.igual("método", "GET", pedido.metodo);
                Teste.igual("caminho", "/repos/dono/repo/contents/dados/escala.json", pedido.caminho);
                Teste.igual("Authorization", "Bearer " + TOKEN, pedido.cabecalhos.get("authorization"));
                Teste.igual("Accept", "application/vnd.github+json", pedido.cabecalhos.get("accept"));
                Teste.igual("X-GitHub-Api-Version", "2022-11-28", pedido.cabecalhos.get("x-github-api-version"));
                Teste.igual("sem cache", "no-cache", pedido.cabecalhos.get("cache-control"));
                Teste.igual("User-Agent genérico", "Sobreavisado-widget", pedido.cabecalhos.get("user-agent"));
                Teste.verdadeiro("não manda condicional (sempre baixa)", !pedido.cabecalhos.containsKey("if-none-match") && !pedido.cabecalhos.containsKey("if-modified-since"));
            }
        });
        Teste.caso("lê o arquivo: o base64 em linhas vira o texto UTF-8", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                String conteudo = "{\"formato\":1,\"nome\":\"Conceição Araújo\"}" + "x".repeat(500);
                servidor.responder(200, Apoio.respostaDaApi(conteudo, "abc123"));
                GitHub.Arquivo arquivo = new GitHub(servidor.endereco()).ler(convite());
                Teste.igual("conteúdo", conteudo, arquivo.conteudo);
                Teste.igual("sha", "abc123", arquivo.sha);
                Teste.verdadeiro("a resposta do teste de fato quebra o base64 em linhas", servidor.corpo.contains("\\n"));
            }
        });
        Teste.caso("um arquivo grande (500 KB) chega inteiro", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                String conteudo = "y".repeat(500_000);
                servidor.responder(200, Apoio.respostaDaApi(conteudo, "abc123"));
                Teste.igual("conteúdo", conteudo, new GitHub(servidor.endereco()).ler(convite()).conteudo);
            }
        });
        Teste.caso("a raiz da API aceita barra no fim", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                servidor.responder(200, Apoio.respostaDaApi("ok", "abc123"));
                new GitHub(servidor.endereco() + "/").ler(convite());
                Teste.igual("caminho sem barra dupla", "/repos/dono/repo/contents/dados/escala.json", servidor.pedidos.get(0).caminho);
            }
        });

        Teste.grupo("GitHub: erros");
        Teste.caso("cada status vira o tipo que o widget explica", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                erro("401", servidor, 401, "{\"message\":\"Bad credentials\"}", Tipo.TOKEN);
                erro("403 sem limite", servidor, 403, "{\"message\":\"Resource not accessible\"}", Tipo.PERMISSAO);
                erro("403 com limite esgotado", servidor, 403, "{}", Tipo.LIMITE, "X-RateLimit-Remaining", "0");
                erro("403 com limite que ainda tem", servidor, 403, "{}", Tipo.PERMISSAO, "X-RateLimit-Remaining", "12");
                erro("403 com retry-after", servidor, 403, "{}", Tipo.LIMITE, "Retry-After", "60");
                erro("429", servidor, 429, "{}", Tipo.LIMITE);
                erro("404", servidor, 404, "{\"message\":\"Not Found\"}", Tipo.NAO_ENCONTRADO);
                erro("500", servidor, 500, "{}", Tipo.INESPERADO);
                erro("502 sem corpo", servidor, 502, "", Tipo.INESPERADO);
                erro("503", servidor, 503, "<html>x</html>", Tipo.INESPERADO);
                erro("422", servidor, 422, "{}", Tipo.INESPERADO);
                erro("204 sem conteúdo", servidor, 204, "", Tipo.INESPERADO);
            }
        });
        Teste.caso("um redirecionamento não é seguido, para o token não ir junto", () -> {
            try (ServidorFalso servidor = new ServidorFalso(); ServidorFalso outro = new ServidorFalso()) {
                outro.responder(200, Apoio.respostaDaApi("segredo", "abc123"));
                erro("301", servidor, 301, "", Tipo.INESPERADO, "Location", outro.endereco() + "/repositories/1/contents/escala.json");
                erro("307", servidor, 307, "", Tipo.INESPERADO, "Location", outro.endereco() + "/outro");
                Teste.igual("o servidor de destino não recebeu pedido nenhum", 0, outro.pedidos.size());
                Teste.igual("o primeiro recebeu um por tentativa, sem repetir", 2, servidor.pedidos.size());
            }
        });
        Teste.caso("sem servidor é erro de rede", () -> {
            String semServidor = ServidorFalso.enderecoSemServidor();
            ErroDoGitHub erro = Teste.lanca("conexão recusada", ErroDoGitHub.class, () -> new GitHub(semServidor).ler(convite()));
            if (erro != null) {
                Teste.igual("tipo", Tipo.REDE, erro.tipo);
                Teste.igual("status", 0, erro.status);
                Teste.verdadeiro("a mensagem não repete o token", !erro.getMessage().contains(TOKEN));
            }
        });
        Teste.caso("resposta de 200 fora do formato é inesperada", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                String[] ruins = {
                    "isto não é json", "[]", "null", "{}", "\"texto\"",
                    "{\"type\":\"dir\",\"encoding\":\"base64\",\"content\":\"AAAA\"}",
                    "{\"type\":\"file\",\"encoding\":\"none\",\"content\":\"\"}",
                    "{\"type\":\"file\",\"content\":\"AAAA\"}",
                    "{\"type\":\"file\",\"encoding\":\"base64\"}",
                    "{\"type\":\"file\",\"encoding\":\"base64\",\"content\":5}",
                    "{\"type\":\"file\",\"encoding\":\"base64\",\"content\":\"não é base64!\"}",
                    "{\"type\":\"file\",\"encoding\":\"base64\",\"content\":\"A\"}",
                };
                for (int i = 0; i < ruins.length; i++) {
                    erro("200 ruim " + i, servidor, 200, ruins[i], Tipo.INESPERADO);
                }
            }
        });
        Teste.caso("um corpo grande demais é recusado, mesmo sendo uma resposta válida", () -> {
            try (ServidorFalso servidor = new ServidorFalso()) {
                // Válido em tudo menos no tamanho: sem o limite de 8 MiB, este arquivo seria aceito.
                String grande = "{\"type\":\"file\",\"encoding\":\"base64\",\"content\":\"" + "A".repeat(9 * 1024 * 1024) + "\"}";
                erro("corpo de 9 MiB", servidor, 200, grande, Tipo.INESPERADO);
                String cabe = "{\"type\":\"file\",\"encoding\":\"base64\",\"content\":\"" + "A".repeat(1024 * 1024) + "\"}";
                servidor.responder(200, cabe);
                Teste.igual("um de 1 MiB passa", 1024 * 1024 / 4 * 3, new GitHub(servidor.endereco()).ler(convite()).conteudo.length());
            }
        });
    }
}
