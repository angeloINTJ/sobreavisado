package br.com.angelo.sobreavisado;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;

import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.Sincronia;
import br.com.angelo.sobreavisado.nucleo.Sincronia.Resultado;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.Set;

/**
 * Armazenamento.java: tudo o que o app guarda, e só no armazenamento privado dele.
 *
 * O QUE FICA ONDE
 * ---------------
 * - SharedPreferences "sobreavisado" (MODE_PRIVATE): o código do convite (que traz
 *   token, chave e equipes), a hora da última sincronia que deu certo e o motivo da
 *   última falha por equipe (`ultima_sincronia_<hash>`, `falha_<hash>`), a marca de
 *   "atualizando" (`sincronizando_desde`) e o modo de exibição de cada widget
 *   (`widget_modo_<id>`).
 * - Os arquivos `escala_<hash>.json` em filesDir: a última escala decifrada de cada
 *   equipe (com fallback de leitura para o legado `escala.json` da 0.1.1).
 *
 * Os dois ficam em /data/data/<pacote>/, que só o próprio app lê. Nada vai para o
 * cartão de memória, para o log ou para a cópia de segurança (allowBackup está
 * desligado no manifesto). Aqui não há Log.* nem texto montado com o token ou a chave.
 */
final class Armazenamento {

    static final String MODO_TODAS = "";

    private static final String PREFERENCIAS = "sobreavisado";
    private static final String CONVITE = "convite";
    private static final String ULTIMA_SINCRONIA = "ultima_sincronia";
    private static final String FALHA = "falha";
    private static final String SINCRONIZANDO_DESDE = "sincronizando_desde";
    private static final String ARQUIVO_LEGADO = "escala.json";
    private static final String PREFIXO_ARQUIVO = "escala_";
    private static final String SUFIXO_ARQUIVO = ".json";
    private static final String PREFIXO_ULTIMA = "ultima_sincronia_";
    private static final String PREFIXO_FALHA = "falha_";
    private static final String PREFIXO_WIDGET_MODO = "widget_modo_";
    private static final char[] HEXA = "0123456789abcdef".toCharArray();

    private final File pasta;
    private final SharedPreferences preferencias;

    Armazenamento(Context contexto) {
        Context aplicacao = contexto.getApplicationContext();
        pasta = aplicacao.getFilesDir();
        preferencias = aplicacao.getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE);
    }

    /**
     * A trava do par convite e escala. Quem troca o convite (ConviteActivity) e quem grava a
     * escala de uma sincronia (Sincronizador) a seguram: uma rodada que começou com o convite
     * antigo não grava a escala antiga por cima de uma troca (revisão de 2026-12-03).
     */
    static final Object TRAVA_DO_CONVITE = new Object();

    /** O código do convite guardado, como chegou, ou null. */
    String codigoDoConvite() {
        return preferencias.getString(CONVITE, null);
    }

    /** O convite guardado, ou null se não há nenhum (ou se o guardado deixou de valer). */
    Convite convite() {
        String codigo = preferencias.getString(CONVITE, null);
        if (codigo == null) {
            return null;
        }
        try {
            return Convite.ler(codigo);
        } catch (Convite.ErroDeConvite e) {
            return null;
        }
    }

    /** Primeiros 16 caracteres hex do SHA-256 de `equipe.chaveUnica()`. */
    static String chaveDeArquivo(Convite equipe) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(equipe.chaveUnica().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(16);
            for (int i = 0; i < 8; i++) {
                int b = digest[i] & 0xff;
                hex.append(HEXA[b >>> 4]).append(HEXA[b & 0x0f]);
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 ausente", e);
        }
    }

    private AtomicFile arquivoDaEquipe(String hash) {
        return new AtomicFile(new File(pasta, PREFIXO_ARQUIVO + hash + SUFIXO_ARQUIVO));
    }

    private AtomicFile arquivoLegado() {
        return new AtomicFile(new File(pasta, ARQUIVO_LEGADO));
    }

    /** Apaga escalas e estados de sincronia que não pertencem ao novo convite. */
    void apagarEscalasForaDe(Convite novo) {
        Set<String> validas = new HashSet<>();
        for (Convite eq : novo.equipes) {
            validas.add(chaveDeArquivo(eq));
        }

        File[] arquivos = pasta.listFiles();
        if (arquivos != null) {
            for (File f : arquivos) {
                String nome = f.getName();
                if (nome.startsWith(PREFIXO_ARQUIVO) && nome.endsWith(SUFIXO_ARQUIVO)) {
                    String hash = nome.substring(PREFIXO_ARQUIVO.length(), nome.length() - SUFIXO_ARQUIVO.length());
                    if (!validas.contains(hash)) {
                        new AtomicFile(f).delete();
                    }
                }
            }
        }

        Convite anterior = convite();
        boolean mesmaPrincipal = anterior != null && anterior.chaveUnica().equals(novo.chaveUnica());
        SharedPreferences.Editor editor = preferencias.edit();
        if (!mesmaPrincipal) {
            arquivoLegado().delete();
            editor.remove(ULTIMA_SINCRONIA).remove(FALHA);
        }
        for (String chave : preferencias.getAll().keySet()) {
            if (chave.startsWith(PREFIXO_ULTIMA)) {
                String hash = chave.substring(PREFIXO_ULTIMA.length());
                if (!validas.contains(hash)) {
                    editor.remove(chave);
                }
            } else if (chave.startsWith(PREFIXO_FALHA)) {
                String hash = chave.substring(PREFIXO_FALHA.length());
                if (!validas.contains(hash)) {
                    editor.remove(chave);
                }
            }
        }
        editor.putLong(SINCRONIZANDO_DESDE, 0L).apply();
    }

    /** Guarda o código de um convite que já foi conferido por Convite.ler. */
    void guardarConvite(String codigo) {
        preferencias.edit().putString(CONVITE, codigo).apply();
    }

    /** O texto da última escala guardada para a equipe, ou null se ainda não há. */
    String escala(Convite equipe, boolean principal) {
        AtomicFile arquivo = arquivoDaEquipe(chaveDeArquivo(equipe));
        if (!arquivo.getBaseFile().exists() && principal) {
            arquivo = arquivoLegado();
        }
        if (!arquivo.getBaseFile().exists()) {
            return null;
        }
        try {
            return new String(arquivo.readFully(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    /** A hora (epoch ms) da última sincronia da equipe que deu certo, ou 0 se nunca deu. */
    long ultimaSincronia(Convite equipe, boolean principal) {
        String chave = PREFIXO_ULTIMA + chaveDeArquivo(equipe);
        if (preferencias.contains(chave)) {
            return preferencias.getLong(chave, 0L);
        }
        return principal ? preferencias.getLong(ULTIMA_SINCRONIA, 0L) : 0L;
    }

    /** O motivo da última tentativa da equipe que falhou, ou null se a última deu certo. */
    Resultado falha(Convite equipe, boolean principal) {
        String chave = PREFIXO_FALHA + chaveDeArquivo(equipe);
        String nome = preferencias.contains(chave)
                ? preferencias.getString(chave, null)
                : (principal ? preferencias.getString(FALHA, null) : null);
        if (nome == null) {
            return null;
        }
        try {
            return Resultado.valueOf(nome);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Desde quando há uma sincronia pedida e ainda não terminada (epoch ms), ou 0. */
    long sincronizandoDesde() {
        return preferencias.getLong(SINCRONIZANDO_DESDE, 0L);
    }

    /** Marca que uma sincronia foi pedida agora (ou, com 0, que não há nenhuma pendente). */
    void marcarSincronizando(long agoraMs) {
        preferencias.edit().putLong(SINCRONIZANDO_DESDE, agoraMs).apply();
    }

    /** Armazém isolado de uma equipe para `Sincronia.executarTodas` (não zera `SINCRONIZANDO_DESDE`). */
    Sincronia.Armazem paraEquipe(Convite equipe) {
        final String hash = chaveDeArquivo(equipe);
        final AtomicFile arquivo = arquivoDaEquipe(hash);
        final String chaveUltima = PREFIXO_ULTIMA + hash;
        final String chaveFalha = PREFIXO_FALHA + hash;
        return new Sincronia.Armazem() {
            @Override
            public void guardarEscala(String escalaJson, long agoraMs) throws IOException {
                FileOutputStream saida = arquivo.startWrite();
                try {
                    saida.write(escalaJson.getBytes(StandardCharsets.UTF_8));
                    arquivo.finishWrite(saida);
                } catch (IOException e) {
                    arquivo.failWrite(saida);
                    throw e;
                }
                preferencias.edit()
                        .putLong(chaveUltima, agoraMs)
                        .remove(chaveFalha)
                        .apply();
            }

            @Override
            public void guardarFalha(Resultado falha, long agoraMs) {
                preferencias.edit()
                        .putString(chaveFalha, falha.name())
                        .apply();
            }

            @Override
            public void revogar(Resultado falha, long agoraMs) {
                arquivo.delete();
                Convite principal = convite();
                boolean ehPrincipal = principal != null && principal.chaveUnica().equals(equipe.chaveUnica());
                if (ehPrincipal) {
                    arquivoLegado().delete();
                }
                SharedPreferences.Editor editor = preferencias.edit()
                        .remove(chaveUltima)
                        .putString(chaveFalha, falha.name());
                if (ehPrincipal) {
                    editor.remove(ULTIMA_SINCRONIA).remove(FALHA);
                }
                editor.apply();
            }
        };
    }

    /** O modo salvo para uma instância de widget (`MODO_TODAS` ou `chaveUnica()`). */
    String modoDoWidget(int appWidgetId) {
        return preferencias.getString(PREFIXO_WIDGET_MODO + appWidgetId, MODO_TODAS);
    }

    /** Salva o modo de exibição de uma instância de widget. */
    void definirModoDoWidget(int appWidgetId, String modo) {
        preferencias.edit().putString(PREFIXO_WIDGET_MODO + appWidgetId, modo == null ? MODO_TODAS : modo).apply();
    }

    /** Remove o estado salvo de uma instância de widget apagada da tela inicial. */
    void removerWidget(int appWidgetId) {
        preferencias.edit().remove(PREFIXO_WIDGET_MODO + appWidgetId).apply();
    }
}
