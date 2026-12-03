package br.com.angelo.sobreavisado;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/**
 * WidgetSobreaviso.java: o widget da tela inicial (AppWidgetProvider) e o relógio que o
 * mantém certo.
 *
 * O QUE O WIDGET FAZ
 * ------------------
 * Desenha a última escala decifrada que o app guardou (Desenho.java) e nada mais: quem
 * baixa a escala é o Sincronizador. Dois tamanhos, escolhidos pela largura (e pela altura)
 * mínima que o lançador informa em onUpdate e em onAppWidgetOptionsChanged.
 *
 * REDESENHO NO TEMPO CERTO
 * ------------------------
 * Quem está de sobreaviso muda na hora da passagem, e "hoje" anda na semana à meia-noite;
 * nenhum dos dois é uma sincronia. Depois de cada desenho o widget agenda UM alarme
 * (AlarmManager.setAndAllowWhileIdle, tipo RTC, inexato: não pede permissão e não acorda
 * o aparelho só para isto) para o menor entre a passagem e a próxima meia-noite. Quando o
 * alarme dispara, o broadcast ACAO_REDESENHAR só redesenha, sem rede, e agenda o seguinte.
 * Um alarme que o sistema atrase (soneca) dispara quando o aparelho acordar, e o desenho
 * recalcula tudo a partir do relógio. Enquanto o alarme atrasa, porém, o widget fica
 * velho: logo depois da passagem ele pode mostrar, por alguns minutos (mais, com o
 * aparelho em soneca), a pessoa anterior com um "Até" que já passou. É o preço do alarme
 * inexato, que não pede permissão especial; o app e o PWA sempre mostram a hora certa.
 *
 * O alarme não sobrevive a um reinício e o relógio pode mudar sob ele, então o widget
 * também redesenha (e rearma o alarme) no boot, quando a hora ou o fuso mudam e quando o
 * app é atualizado. A virada do dia vem do próprio alarme da meia-noite: o DATE_CHANGED
 * não chega a receptor de manifesto desde o Android 8.
 *
 * ATUALIZAR
 * ---------
 * O toque no rodapé chega aqui como ACAO_ATUALIZAR: marca "atualizando", agenda a
 * sincronia avulsa (Sincronizador.agendarAgora) e redesenha para o rodapé já dizer
 * "Atualizando…". O resultado volta quando o job termina.
 *
 * QUEM PODE MANDAR O QUÊ
 * ----------------------
 * O receptor é exportado (o lançador e o sistema precisam alcançá-lo), então qualquer app
 * pode lhe mandar ACAO_REDESENHAR ou ACAO_ATUALIZAR. As duas não levam parâmetro e só
 * fazem o que o próprio widget já faz sozinho: redesenhar, ou pedir uma sincronia que o
 * JobScheduler junta com a que já estiver pendente.
 */
public class WidgetSobreaviso extends AppWidgetProvider {

    /** O alarme de redesenho (passagem do celular ou meia-noite). */
    static final String ACAO_REDESENHAR = "br.com.angelo.sobreavisado.REDESENHAR";
    /** O toque em Atualizar. */
    static final String ACAO_ATUALIZAR = "br.com.angelo.sobreavisado.ATUALIZAR";

    private static final int PEDIDO_DO_ALARME = 0;
    /** Se o desenho falhar por inteiro, tenta de novo neste prazo, para o alarme nunca morrer. */
    private static final long REPETIR_SE_FALHAR_MS = 15 * 60 * 1000L;

    @Override
    public void onReceive(Context contexto, Intent intent) {
        String acao = intent.getAction();
        if (ACAO_ATUALIZAR.equals(acao)) {
            pedirSincronia(contexto);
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
            Desenho.Estado estado = Desenho.Estado.carregar(contexto);
            for (int id : ids) {
                Bundle opcoes = gerente.getAppWidgetOptions(id);
                boolean largo = Desenho.ehLargo(
                        opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0),
                        opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0));
                gerente.updateAppWidget(id, Desenho.montarSeguro(contexto, estado, largo));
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
