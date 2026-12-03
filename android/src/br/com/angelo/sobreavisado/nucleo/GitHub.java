package br.com.angelo.sobreavisado.nucleo;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

/**
 * GitHub.java: lê o arquivo da escala pela API de conteúdo do GitHub.
 *
 * Espelha app/js/dados/github.js (ler): GET /repos/{dono}/{repo}/contents/{caminho}
 * com Authorization: Bearer <token>, Accept: application/vnd.github+json e
 * X-GitHub-Api-Version: 2022-11-28, sem cache. A resposta JSON traz `content`
 * em base64 com quebras de linha e `encoding: "base64"`. O widget só lê.
 *
 * DECISÕES
 * --------
 * - É HttpURLConnection puro (java.net), sem biblioteca: roda igual no
 *   Android e no JVM, e por isso os testes o exercitam contra um servidor
 *   local (o endereço da API é um parâmetro, só para isso).
 * - NÃO segue redirecionamento. O pedido leva o token no cabeçalho, e um
 *   redirecionamento para outro servidor o levaria junto. Um 301 (repositório
 *   renomeado) vira erro inesperado, e o remédio é um convite novo.
 * - Todo erro vira ErroDoGitHub com um `tipo` que o widget sabe explicar. Um
 *   arquivo que não existe (404) é erro aqui, ao contrário do PWA, que o
 *   trata como escala vazia: quem lê só tem o que mostrar se ele existir.
 * - O token só vai no cabeçalho do pedido. Nenhuma mensagem de erro o repete,
 *   e a resposta de erro nem é lida.
 * - Limita o corpo lido (8 MiB): a escala real tem poucas centenas de KB.
 * - Um arquivo grande demais para a API devolver em base64 (encoding "none",
 *   acima de 1 MB) é erro inesperado, como no PWA.
 */
public final class GitHub {

    /** A raiz da API do GitHub. */
    public static final String API = "https://api.github.com";

    private static final int TEMPO_PARA_CONECTAR_MS = 15_000;
    private static final int TEMPO_PARA_LER_MS = 30_000;
    private static final int LIMITE_DO_CORPO = 8 * 1024 * 1024;
    private static final char[] HEXA = "0123456789ABCDEF".toCharArray();

    /** O que deu errado, no vocabulário do widget. */
    public enum Tipo {
        /** Sem resposta: sem rede, DNS, tempo esgotado, TLS. */
        REDE,
        /** 401: token vencido ou revogado. */
        TOKEN,
        /** 403 que não é limite de uso: o token não alcança o repositório. */
        PERMISSAO,
        /** 429, ou 403 com limite de uso esgotado. */
        LIMITE,
        /** 404: repositório ou arquivo não encontrado (ou o token não o enxerga). */
        NAO_ENCONTRADO,
        /** Qualquer outra resposta, ou uma resposta fora do formato. */
        INESPERADO
    }

    /** Uma falha ao falar com o GitHub. */
    public static final class ErroDoGitHub extends Exception {
        private static final long serialVersionUID = 1L;

        public final Tipo tipo;
        /** O status HTTP, ou 0 se não houve resposta. */
        public final int status;

        public ErroDoGitHub(Tipo tipo, int status, String mensagem) {
            super(mensagem);
            this.tipo = tipo;
            this.status = status;
        }
    }

    /** O arquivo lido. */
    public static final class Arquivo {
        /** O sha do arquivo no repositório (o widget não grava, então só informa). */
        public final String sha;
        /** O conteúdo, já decodificado do base64 da API, como texto UTF-8. */
        public final String conteudo;

        Arquivo(String sha, String conteudo) {
            this.sha = sha;
            this.conteudo = conteudo;
        }
    }

    private final String api;

    /** Um cliente da API de verdade. */
    public GitHub() {
        this(API);
    }

    /** Um cliente de outra raiz de API; existe para os testes apontarem para um servidor local. */
    public GitHub(String api) {
        this.api = api.endsWith("/") ? api.substring(0, api.length() - 1) : api;
    }

    /**
     * Lê o arquivo da escala.
     *
     * @throws ErroDoGitHub se não houve rede, se o GitHub recusou ou se a resposta veio fora do formato
     */
    public Arquivo ler(Convite convite) throws ErroDoGitHub {
        URL url;
        try {
            url = URI.create(endereco(convite)).toURL();
        } catch (IOException | IllegalArgumentException e) {
            throw new ErroDoGitHub(Tipo.INESPERADO, 0, "O endereço do arquivo da escala não é válido.");
        }
        HttpURLConnection conexao = null;
        try {
            conexao = (HttpURLConnection) url.openConnection();
            conexao.setRequestMethod("GET");
            conexao.setConnectTimeout(TEMPO_PARA_CONECTAR_MS);
            conexao.setReadTimeout(TEMPO_PARA_LER_MS);
            conexao.setUseCaches(false);
            conexao.setInstanceFollowRedirects(false);
            conexao.setRequestProperty("Authorization", "Bearer " + convite.token);
            conexao.setRequestProperty("Accept", "application/vnd.github+json");
            conexao.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            conexao.setRequestProperty("Cache-Control", "no-cache");
            // A API recusa pedido sem User-Agent. Um nome genérico: nada do dono nem do repositório.
            conexao.setRequestProperty("User-Agent", "Sobreavisado-widget");

            int status = conexao.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                throw erroDoStatus(status, conexao);
            }
            return interpretar(lerCorpo(conexao.getInputStream()), status);
        } catch (IOException e) {
            throw new ErroDoGitHub(Tipo.REDE, 0, "Sem conexão com o GitHub.");
        } finally {
            if (conexao != null) {
                conexao.disconnect();
            }
        }
    }

    /** O endereço do arquivo: cada parte do caminho codificada, como o encodeURIComponent do PWA. */
    private String endereco(Convite convite) {
        StringBuilder endereco = new StringBuilder(api)
                .append("/repos/").append(codificar(convite.dono))
                .append('/').append(codificar(convite.repo))
                .append("/contents");
        for (String parte : convite.caminho.split("/")) {
            endereco.append('/').append(codificar(parte));
        }
        return endereco.toString();
    }

    /** Percent-encoding de tudo o que não é letra, dígito, '-', '.', '_' ou '~'. */
    private static String codificar(String parte) {
        StringBuilder codificada = new StringBuilder();
        for (byte b : parte.getBytes(StandardCharsets.UTF_8)) {
            int c = b & 0xff;
            boolean livre = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')
                    || c == '-' || c == '.' || c == '_' || c == '~';
            if (livre) {
                codificada.append((char) c);
            } else {
                codificada.append('%').append(HEXA[c >> 4]).append(HEXA[c & 15]);
            }
        }
        return codificada.toString();
    }

    /** O tipo de erro de uma resposta que não deu certo (tipoDoErro do PWA, mais o retry-after do limite secundário). */
    private static ErroDoGitHub erroDoStatus(int status, HttpURLConnection conexao) {
        switch (status) {
            case 401:
                return new ErroDoGitHub(Tipo.TOKEN, status, "O GitHub recusou o token (401).");
            case 403:
            case 429:
                boolean limite = status == 429
                        || "0".equals(conexao.getHeaderField("x-ratelimit-remaining"))
                        || conexao.getHeaderField("retry-after") != null;
                return limite
                        ? new ErroDoGitHub(Tipo.LIMITE, status, "O GitHub pediu uma pausa nos pedidos.")
                        : new ErroDoGitHub(Tipo.PERMISSAO, status, "O token não tem permissão para ler o repositório (403).");
            case 404:
                return new ErroDoGitHub(Tipo.NAO_ENCONTRADO, status, "Repositório ou arquivo não encontrado (404).");
            default:
                return inesperado(status);
        }
    }

    private static ErroDoGitHub inesperado(int status) {
        return new ErroDoGitHub(Tipo.INESPERADO, status, "O GitHub respondeu com erro " + status + ".");
    }

    private static String lerCorpo(InputStream entrada) throws IOException, ErroDoGitHub {
        try (InputStream corpo = entrada) {
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            byte[] bloco = new byte[8192];
            int lidos;
            while ((lidos = corpo.read(bloco)) != -1) {
                if (saida.size() + lidos > LIMITE_DO_CORPO) {
                    throw inesperado(HttpURLConnection.HTTP_OK);
                }
                saida.write(bloco, 0, lidos);
            }
            return new String(saida.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** Tira o arquivo do JSON da API: { type: "file", encoding: "base64", sha, content }. */
    private static Arquivo interpretar(String corpo, int status) throws ErroDoGitHub {
        Map<String, Object> resposta;
        try {
            resposta = Json.objeto(Json.ler(corpo));
        } catch (Json.ErroDeJson e) {
            throw inesperado(status);
        }
        if (resposta == null
                || !"file".equals(Json.texto(resposta.get("type")))
                || !"base64".equals(Json.texto(resposta.get("encoding")))
                || Json.texto(resposta.get("content")) == null) {
            throw inesperado(status);
        }
        try {
            // A API quebra o base64 em linhas; o decodificador estrito não as aceita.
            byte[] bytes = Base64.getDecoder().decode(Json.texto(resposta.get("content")).replaceAll("\\s+", ""));
            return new Arquivo(Json.texto(resposta.get("sha")), new String(bytes, StandardCharsets.UTF_8));
        } catch (IllegalArgumentException e) {
            throw inesperado(status);
        }
    }
}
