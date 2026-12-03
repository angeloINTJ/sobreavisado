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

/**
 * Armazenamento.java: tudo o que o app guarda, e só no armazenamento privado dele.
 *
 * O QUE FICA ONDE
 * ---------------
 * - SharedPreferences "sobreavisado" (MODE_PRIVATE): o código do convite (que traz o
 *   token e a chave), a hora da última sincronia que deu certo, o motivo da última
 *   falha e a marca de "atualizando".
 * - O arquivo escala.json em filesDir: a última escala decifrada, que o widget desenha.
 *
 * Os dois ficam em /data/data/<pacote>/, que só o próprio app lê. Nada vai para o
 * cartão de memória, para o log ou para a cópia de segurança (allowBackup está
 * desligado no manifesto). Aqui não há Log.* nem texto montado com o token ou a chave.
 *
 * A ESCALA NUNCA É APAGADA POR UMA FALHA
 * --------------------------------------
 * guardarEscala escreve com AtomicFile (grava num arquivo novo e só troca o antigo se a
 * escrita terminou), e só depois mexe nas preferências. guardarFalha só anota o motivo.
 * Quem garante que a sincronia só chama guardarEscala com uma escala conferida é o
 * núcleo (Sincronia.java), e o teste dele prova o efeito.
 *
 * É a implementação, no Android, do Sincronia.Armazem.
 */
final class Armazenamento implements Sincronia.Armazem {

    private static final String PREFERENCIAS = "sobreavisado";
    private static final String CONVITE = "convite";
    private static final String ULTIMA_SINCRONIA = "ultima_sincronia";
    private static final String FALHA = "falha";
    private static final String SINCRONIZANDO_DESDE = "sincronizando_desde";
    private static final String ARQUIVO_DA_ESCALA = "escala.json";

    private final SharedPreferences preferencias;
    private final AtomicFile arquivo;

    Armazenamento(Context contexto) {
        Context aplicacao = contexto.getApplicationContext();
        preferencias = aplicacao.getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE);
        arquivo = new AtomicFile(new File(aplicacao.getFilesDir(), ARQUIVO_DA_ESCALA));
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

    /**
     * Apaga a escala guardada e o estado da última sincronia. Usado quando um convite troca
     * a escala do widget: até a primeira sincronia da escala nova, o widget diz que ainda
     * não tem escala, em vez de mostrar a antiga como se fosse a nova.
     */
    void apagarEscala() {
        arquivo.delete();
        preferencias.edit()
                .remove(ULTIMA_SINCRONIA)
                .remove(FALHA)
                .putLong(SINCRONIZANDO_DESDE, 0L)
                .apply();
    }

    /** Guarda o código de um convite que já foi conferido por Convite.ler. */
    void guardarConvite(String codigo) {
        preferencias.edit().putString(CONVITE, codigo).apply();
    }

    /** O texto da última escala guardada, ou null se ainda não há (ou se não pôde ser lido). */
    String escala() {
        if (!arquivo.getBaseFile().exists()) {
            return null;
        }
        try {
            return new String(arquivo.readFully(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    /** A hora (epoch ms) da última sincronia que deu certo, ou 0 se nunca deu. */
    long ultimaSincronia() {
        return preferencias.getLong(ULTIMA_SINCRONIA, 0L);
    }

    /** O motivo da última tentativa que falhou, ou null se a última deu certo. */
    Resultado falha() {
        String nome = preferencias.getString(FALHA, null);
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
                .putLong(ULTIMA_SINCRONIA, agoraMs)
                .putLong(SINCRONIZANDO_DESDE, 0L)
                .remove(FALHA)
                .apply();
    }

    @Override
    public void guardarFalha(Resultado falha, long agoraMs) {
        preferencias.edit()
                .putString(FALHA, falha.name())
                .putLong(SINCRONIZANDO_DESDE, 0L)
                .apply();
    }
}
