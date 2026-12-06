package br.com.angelo.sobreavisado;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

import br.com.angelo.sobreavisado.nucleo.Convite;

/**
 * WidgetSobreaviso.java: o widget da tela inicial (AppWidgetProvider) e o relógio que o
 * mantém certo.
 */
public class WidgetSobreaviso extends AppWidgetProvider {

    /** O alarme de redesenho (passagem do celular ou meia-noite). */
    static final String ACAO_REDESENHAR = "br.com.angelo.sobreavisado.REDESENHAR";
    /** O toque em Atualizar. */
    static final String ACAO_ATUALIZAR = "br.com.angelo.sobreavisado.ATUALIZAR";
    /** O toque no cabeçalho para alternar entre Todas as equipes e cada equipe. */
    static final String ACAO_TROCAR_EQUIPE = "br.com.angelo.sobreavisado.TROCAR_EQUIPE";

    private static final int PEDIDO_DO_ALARME = 0;
    /** Se o desenho falhar por inteiro, tenta de novo neste prazo, para o alarme nunca morrer. */
    private static final long REPETIR_SE_FALHAR_MS = 15 * 60 * 1000L;

    @Override
    public void onReceive(Context contexto, Intent intent) {
        String acao = intent.getAction();
        if (ACAO_ATUALIZAR.equals(acao)) {
            pedirSincronia(contexto);
        } else if (ACAO_TROCAR_EQUIPE.equals(acao)) {
            int appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,
                    AppWidgetManager.INVALID_APPWIDGET_ID);
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                alternarEquipe(contexto, appWidgetId);
            }
        } else if (ACAO_REDESENHAR.equals(acao)
                || Intent.ACTION_BOOT_COMPLETED.equals(acao)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(acao)
                || Intent.ACTION_TIME_CHANGED.equals(acao)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(acao)) {
            // Depois de um boot ou de uma atualização do app, o job periódico pode ter sumido: confere.
            Sincronizador.garantirPeriodico(contexto);
            redesenhar(contexto);
        } else {
            super.onReceive(contexto, intent); // APPWIDGET_UPDATE e companhia
        }
    }

    @Override
    public void onUpdate(Context contexto, AppWidgetManager gerente, int[] ids) {
        Sincronizador.garantirPeriodico(contexto);
        desenhar(contexto, gerente, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context contexto, AppWidgetManager gerente, int id, Bundle opcoes) {
        desenhar(contexto, gerente, new int[] {id});
    }

    @Override
    public void onDeleted(Context contexto, int[] ids) {
        if (ids == null) {
            return;
        }
        Armazenamento armazenamento = new Armazenamento(contexto);
        for (int id : ids) {
            armazenamento.removerWidget(id);
        }
    }

    @Override
    public void onEnabled(Context contexto) {
        // O primeiro widget foi adicionado: já baixa a escala, para ele não nascer velho.
        Sincronizador.garantirPeriodico(contexto);
        Armazenamento armazenamento = new Armazenamento(contexto);
        if (armazenamento.convite() != null) {
            armazenamento.marcarSincronizando(System.currentTimeMillis());
            Sincronizador.agendarAgora(contexto);
        }
    }

    @Override
    public void onDisabled(Context contexto) {
        // O último widget saiu: sem ninguém para desenhar, nem alarme nem sincronia periódica.
        cancelarAlarme(contexto);
        Sincronizador.cancelarPeriodico(contexto);
    }

    /** Redesenha todos os widgets deste app (e agenda o próximo alarme). */
    static void redesenhar(Context contexto) {
        AppWidgetManager gerente = AppWidgetManager.getInstance(contexto);
        desenhar(contexto, gerente, gerente.getAppWidgetIds(new ComponentName(contexto, WidgetSobreaviso.class)));
    }

    private static void alternarEquipe(Context contexto, int appWidgetId) {
        Armazenamento armazenamento = new Armazenamento(contexto);
        Convite convite = armazenamento.convite();
        if (convite == null || convite.equipes.size() <= 1) {
            return;
        }
        String atual = armazenamento.modoDoWidget(appWidgetId);
        String proximo = proximoModo(convite, atual);
        armazenamento.definirModoDoWidget(appWidgetId, proximo);
        desenhar(contexto, AppWidgetManager.getInstance(contexto), new int[] {appWidgetId});
    }

    /** Cicla: MODO_TODAS -> eq[0] -> ... -> eq[n-1] -> MODO_TODAS. */
    static String proximoModo(Convite convite, String atual) {
        if (convite == null || convite.equipes.size() <= 1) {
            return Armazenamento.MODO_TODAS;
        }
        if (atual == null || atual.isEmpty()) {
            return convite.equipes.get(0).chaveUnica();
        }
        for (int i = 0; i < convite.equipes.size(); i++) {
            if (atual.equals(convite.equipes.get(i).chaveUnica())) {
                return i + 1 < convite.equipes.size()
                        ? convite.equipes.get(i + 1).chaveUnica()
                        : Armazenamento.MODO_TODAS;
            }
        }
        return Armazenamento.MODO_TODAS;
    }

    private static void pedirSincronia(Context contexto) {
        Armazenamento armazenamento = new Armazenamento(contexto);
        if (armazenamento.convite() == null) {
            return; // sem convite não há de onde baixar; o widget nem mostra o botão
        }
        armazenamento.marcarSincronizando(System.currentTimeMillis());
        Sincronizador.agendarAgora(contexto);
        redesenhar(contexto);
    }

    private static void desenhar(Context contexto, AppWidgetManager gerente, int[] ids) {
        if (ids == null || ids.length == 0) {
            cancelarAlarme(contexto);
            return;
        }
        long proximoMs;
        try {
            Armazenamento armazenamento = new Armazenamento(contexto);
            Desenho.Estado estado = Desenho.Estado.carregar(contexto);
            for (int id : ids) {
                Bundle opcoes = gerente.getAppWidgetOptions(id);
                boolean largo = Desenho.ehLargo(
                        opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0),
                        opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0));
                String modo = armazenamento.modoDoWidget(id);
                gerente.updateAppWidget(id, Desenho.montarSeguro(contexto, estado, largo, id, modo));
            }
            proximoMs = estado.proximoRedesenhoMs();
        } catch (RuntimeException erro) {
            proximoMs = System.currentTimeMillis() + REPETIR_SE_FALHAR_MS;
        }
        agendarAlarme(contexto, proximoMs);
    }

    private static void agendarAlarme(Context contexto, long quandoMs) {
        AlarmManager alarmes = contexto.getSystemService(AlarmManager.class);
        if (alarmes != null) {
            alarmes.setAndAllowWhileIdle(AlarmManager.RTC, quandoMs, pendenteDoAlarme(contexto));
        }
    }

    private static void cancelarAlarme(Context contexto) {
        AlarmManager alarmes = contexto.getSystemService(AlarmManager.class);
        if (alarmes != null) {
            alarmes.cancel(pendenteDoAlarme(contexto));
        }
    }

    private static PendingIntent pendenteDoAlarme(Context contexto) {
        Intent intent = new Intent(contexto, WidgetSobreaviso.class).setAction(ACAO_REDESENHAR);
        return PendingIntent.getBroadcast(contexto, PEDIDO_DO_ALARME, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
