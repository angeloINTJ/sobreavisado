package br.com.angelo.sobreavisado;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.GitHub;
import br.com.angelo.sobreavisado.nucleo.Sincronia;
import br.com.angelo.sobreavisado.nucleo.Sincronia.Resultado;

/**
 * Sincronizador.java: o JobService que baixa a escala do GitHub (JobScheduler do framework).
 *
 * DOIS JOBS
 * ---------
 * - Periódico (ID_PERIODICO): de 60 em 60 minutos, só com rede, persistido (sobrevive a
 *   um reinício; por isso o manifesto pede RECEIVE_BOOT_COMPLETED).
 * - Avulso (ID_AGORA): no toque em Atualizar e logo depois de receber um convite. Também
 *   só com rede, mas com prazo de 30 segundos: sem rede ele roda no prazo e termina com
 *   "Sem conexão", em vez de deixar o widget dizendo "Atualizando…" para sempre.
 *
 * O QUE UMA RODADA FAZ
 * --------------------
 * Tudo está em Sincronia.executar (núcleo, com testes no JVM): baixa, decifra, confere
 * que é JSON e que a leitura exigida (o campo `leitura`; sem ele, o `formato`) é menor ou
 * igual a 1 (uma leitura maior não é gravada, e o widget diz "Atualize o app do widget."),
 * guarda a escala decifrada e a hora no armazenamento privado. Qualquer falha (rede, 401,
 * 403, 404, chave trocada, arquivo estranho) só anota o motivo, que vira um texto curto no
 * rodapé do widget: a última escala boa fica. Aqui só entram o que é do Android: trabalho
 * de rede fora da thread principal, o job pedir nova tentativa, o redesenho dos widgets e
 * o aviso à tela do app.
 *
 * Duas rodadas ao mesmo tempo (o periódico e o avulso podem coincidir) esperam uma pela
 * outra: o arquivo da escala só tem um escritor por vez.
 */
public class Sincronizador extends JobService {

    /** O aviso, só dentro do app, de que uma rodada terminou: a tela aberta se atualiza. */
    static final String ACAO_SINCRONIZADO = "br.com.angelo.sobreavisado.SINCRONIZADO";

    private static final int ID_PERIODICO = 1;
    private static final int ID_AGORA = 2;
    private static final long PERIODO_MS = 60L * 60L * 1000L;
    private static final long PRAZO_DO_AVULSO_MS = 30_000L;
    private static final Object TRAVA = new Object();

    /** Agenda o job de 60 em 60 minutos se ainda não está agendado e há um convite. */
    static void garantirPeriodico(Context contexto) {
        JobScheduler agendador = contexto.getSystemService(JobScheduler.class);
        if (agendador == null || agendador.getPendingJob(ID_PERIODICO) != null
                || new Armazenamento(contexto).convite() == null) {
            return;
        }
        agendador.schedule(new JobInfo.Builder(ID_PERIODICO, componente(contexto))
                .setPeriodic(PERIODO_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build());
    }

    /** Tira o job periódico (o último widget saiu da tela inicial). */
    static void cancelarPeriodico(Context contexto) {
        JobScheduler agendador = contexto.getSystemService(JobScheduler.class);
        if (agendador != null) {
            agendador.cancel(ID_PERIODICO);
        }
    }

    /** Pede uma sincronia já: um job avulso, com rede e com prazo de 30 segundos. */
    static void agendarAgora(Context contexto) {
        JobScheduler agendador = contexto.getSystemService(JobScheduler.class);
        if (agendador == null) {
            return;
        }
        agendador.schedule(new JobInfo.Builder(ID_AGORA, componente(contexto))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setOverrideDeadline(PRAZO_DO_AVULSO_MS)
                .build());
    }

    private static ComponentName componente(Context contexto) {
        return new ComponentName(contexto, Sincronizador.class);
    }

    @Override
    public boolean onStartJob(final JobParameters parametros) {
        final Context contexto = getApplicationContext();
        final boolean periodico = parametros.getJobId() == ID_PERIODICO;
        // onStartJob roda na thread principal: a rede e o disco ficam numa thread própria.
        new Thread(() -> {
            boolean repetir = false;
            try {
                Resultado resultado = sincronizar(contexto);
                // Só o periódico pede nova tentativa: o avulso já tem a próxima oportunidade no toque do usuário.
                repetir = periodico && resultado != null && resultado.tentarDeNovo;
            } finally {
                jobFinished(parametros, repetir);
            }
        }, "sobreavisado-sincronia").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters parametros) {
        // O sistema parou o job antes de terminar (a rede caiu, por exemplo): o periódico tenta de novo.
        return parametros.getJobId() == ID_PERIODICO;
    }

    /**
     * O armazenamento visto por uma rodada: grava a escala (ou a falha) só se o convite
     * guardado ainda é o que a rodada usou. Se um convite novo chegou no meio da rodada, o
     * que ela baixou é da escala antiga e fica de fora; a rodada do convite novo já foi pedida.
     */
    private static Sincronia.Armazem soDoMesmoConvite(Armazenamento armazenamento, String codigoUsado, Convite equipe) {
        final Sincronia.Armazem destino = armazenamento.paraEquipe(equipe);
        return new Sincronia.Armazem() {
            @Override
            public void guardarEscala(String escalaJson, long agoraMs) throws java.io.IOException {
                synchronized (Armazenamento.TRAVA_DO_CONVITE) {
                    if (codigoUsado != null && codigoUsado.equals(armazenamento.codigoDoConvite())) {
                        destino.guardarEscala(escalaJson, agoraMs);
                    }
                }
            }

            @Override
            public void guardarFalha(Sincronia.Resultado falha, long agoraMs) {
                synchronized (Armazenamento.TRAVA_DO_CONVITE) {
                    if (codigoUsado != null && codigoUsado.equals(armazenamento.codigoDoConvite())) {
                        destino.guardarFalha(falha, agoraMs);
                    }
                }
            }

            @Override
            public void revogar(Sincronia.Resultado falha, long agoraMs) {
                synchronized (Armazenamento.TRAVA_DO_CONVITE) {
                    if (codigoUsado != null && codigoUsado.equals(armazenamento.codigoDoConvite())) {
                        destino.revogar(falha, agoraMs);
                    }
                }
            }
        };
    }

    /** Uma rodada completa, com o redesenho e o aviso à tela no fim. Devolve o resultado, ou null sem convite. */
    private static Resultado sincronizar(Context contexto) {
        Armazenamento armazenamento = new Armazenamento(contexto);
        Resultado resultado = null;
        try {
            String codigoUsado = armazenamento.codigoDoConvite();
            Convite convite = armazenamento.convite();
            if (convite == null) {
                armazenamento.marcarSincronizando(0L);
            } else {
                try {
                    synchronized (TRAVA) {
                        resultado = Sincronia.executarTodas(convite, new GitHub(),
                                equipe -> soDoMesmoConvite(armazenamento, codigoUsado, equipe),
                                System.currentTimeMillis());
                    }
                } finally {
                    synchronized (Armazenamento.TRAVA_DO_CONVITE) {
                        if (codigoUsado != null && codigoUsado.equals(armazenamento.codigoDoConvite())) {
                            armazenamento.marcarSincronizando(0L);
                        }
                    }
                }
            }
        } catch (RuntimeException erro) {
            // Um defeito nosso não derruba o app em segundo plano: vira o texto "Erro inesperado" no widget.
            resultado = Resultado.ERRO_INESPERADO;
            armazenamento.marcarSincronizando(0L);
        }
        WidgetSobreaviso.redesenhar(contexto);
        contexto.sendBroadcast(new Intent(ACAO_SINCRONIZADO).setPackage(contexto.getPackageName()));
        return resultado;
    }
}
