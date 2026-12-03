package br.com.angelo.sobreavisado;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.Escala;
import br.com.angelo.sobreavisado.nucleo.Plantao;
import br.com.angelo.sobreavisado.nucleo.Sincronia.Resultado;
import br.com.angelo.sobreavisado.nucleo.Textos;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Desenho.java: do que o app guardou ao RemoteViews do widget.
 *
 * Duas peças. O Estado lê UMA vez tudo o que o desenho precisa (convite, última escala,
 * hora e falha da última sincronia, quem está de sobreaviso agora e a semana) e responde
 * quando o desenho precisa mudar de novo. O montar faz o RemoteViews de um estado em um
 * dos dois tamanhos: pequeno (foto, nome, "Até sex, 08:00", "Depois: Bruno") e largo (o
 * mesmo mais a semana, com hoje em destaque). A tela do app usa as duas peças para a
 * prévia, então a prévia e o widget nunca divergem.
 *
 * OS ESTADOS DO WIDGET
 * --------------------
 * 1. Sem convite: "Abra o Sobreavisado no Chrome e toque em Configurar o widget."; o
 *    toque abre a tela do app. Sem rodapé, porque não há o que atualizar.
 * 2. Com convite e sem escala ainda: "Ainda sem escala." e a instrução de tocar em
 *    Atualizar.
 * 3. Com escala e ninguém escalado agora: "Ninguém escalado agora." (e quem vem depois).
 * 4. Com escala e alguém escalado: foto, nome, "Até ..." e "Depois: ...".
 * Em 2, 3 e 4 o rodapé mostra, nesta ordem de prioridade, "Atualizando…", o erro curto da
 * última tentativa que falhou, ou a hora da última atualização. O erro nunca esconde a
 * escala: ela continua desenhada, porque falha não apaga a última escala boa.
 *
 * TOQUES (PendingIntent sempre com FLAG_IMMUTABLE)
 * ------------------------------------------------
 * - Na foto de quem está de sobreaviso: a conversa dele no WhatsApp (https://wa.me/<telefone>)
 *   quando há telefone; sem telefone, o app (PWA), como no resto do widget.
 * - No resto do widget: o endereço do app (PWA) do convite.
 * - No rodapé: pede uma sincronia já.
 *
 * FOTO
 * ----
 * Recortada em círculo no tamanho do avatar em pixels, pela densidade da tela (Foto.java).
 * Sem foto, as iniciais em tinta-2 sobre o círculo de superficie-2: o círculo e a cor do
 * texto vêm dos recursos (que o lançador resolve no tema claro ou escuro do momento), e
 * nunca de um Bitmap pronto com a cor assada.
 */
final class Desenho {

    /** O widget só vira largo a partir destas medidas mínimas (dp): a semana precisa de largura e de altura. */
    static final int LARGURA_DO_LARGO_DP = 272;
    static final int ALTURA_DO_LARGO_DP = 168;

    /** Uma sincronia pedida e não terminada há mais que isto deixa de aparecer como "Atualizando…". */
    private static final long PRAZO_DO_ATUALIZANDO_MS = 2 * 60 * 1000L;
    /** O alarme dispara um segundo depois do instante, para o desenho já cair do lado novo da passagem. */
    private static final long FOLGA_DO_ALARME_MS = 1_000L;
    private static final long MINIMO_DO_ALARME_MS = 1_000L;

    private static final int PEDIDO_ATUALIZAR = 1;
    private static final int PEDIDO_WHATSAPP = 2;
    private static final int PEDIDO_PWA = 3;
    private static final int PEDIDO_APP = 4;
    private static final int IMUTAVEL = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    private Desenho() {
    }

    /** Diz se um widget com estas medidas mínimas (dp) usa o layout largo. */
    static boolean ehLargo(int larguraMinimaDp, int alturaMinimaDp) {
        return larguraMinimaDp >= LARGURA_DO_LARGO_DP && alturaMinimaDp >= ALTURA_DO_LARGO_DP;
    }

    /** Tudo o que o desenho precisa, lido de uma vez. */
    static final class Estado {
        /** O convite guardado, ou null se o app ainda não foi configurado. */
        final Convite convite;
        /** O documento da última escala guardada, ou null se ainda não há (ou não pôde ser lida). */
        final Map<String, Object> escala;
        /** A hora (epoch ms) da última sincronia que deu certo, ou 0. */
        final long ultimaSincronia;
        /** O motivo da última tentativa que falhou, ou null. */
        final Resultado falha;
        /** Se há uma sincronia pedida há pouco e ainda não terminada. */
        final boolean sincronizando;
        final long agoraMs;
        /** O relógio de parede do aparelho. */
        final LocalDateTime agora;
        /** Quem está de sobreaviso agora; null sem escala. */
        final Plantao.Agora plantao;
        /** A semana que contém hoje; vazia sem escala. */
        final List<Plantao.Dia> semana;

        private Estado(Convite convite, Map<String, Object> escala, long ultimaSincronia, Resultado falha,
                boolean sincronizando, long agoraMs, LocalDateTime agora, Plantao.Agora plantao,
                List<Plantao.Dia> semana) {
            this.convite = convite;
            this.escala = escala;
            this.ultimaSincronia = ultimaSincronia;
            this.falha = falha;
            this.sincronizando = sincronizando;
            this.agoraMs = agoraMs;
            this.agora = agora;
            this.plantao = plantao;
            this.semana = semana;
        }

        static Estado carregar(Context contexto) {
            Armazenamento armazenamento = new Armazenamento(contexto);
            long agoraMs = System.currentTimeMillis();
            LocalDateTime agora = doRelogio(agoraMs);

            Map<String, Object> escala = null;
            String texto = armazenamento.escala();
            if (texto != null) {
                try {
                    escala = Escala.ler(texto);
                } catch (Escala.ErroDeEscala erro) {
                    escala = null; // uma cópia ilegível vale como ausente; a próxima sincronia a troca
                }
            }

            Plantao.Agora plantao = null;
            List<Plantao.Dia> semana = Collections.emptyList();
            if (escala != null) {
                Escala.Ajustes ajustes = Escala.ajustes(escala);
                plantao = Plantao.plantaoAgora(escala, agora, ajustes.horaPassagem, Plantao.LIMITE_PADRAO);
                // A semana é a do dia de calendário de hoje, e hoje é marcado nela.
                semana = Plantao.semana(escala, agora.toLocalDate(), agora.toLocalDate(), ajustes.primeiroDia);
            }

            long sincronizandoDesde = armazenamento.sincronizandoDesde();
            return new Estado(
                    armazenamento.convite(), escala, armazenamento.ultimaSincronia(), armazenamento.falha(),
                    // Um relógio que voltou (decorrido negativo) não deixa o "Atualizando…" eterno.
                    sincronizandoDesde > 0 && agoraMs >= sincronizandoDesde
                            && agoraMs - sincronizandoDesde < PRAZO_DO_ATUALIZANDO_MS,
                    agoraMs, agora, plantao, semana);
        }

        /** O instante (epoch ms) em que o desenho muda de novo sem ninguém mexer: a passagem ou a meia-noite. */
        long proximoRedesenhoMs() {
            LocalDateTime alvo = Plantao.proximoRedesenho(agora, plantao == null ? null : plantao.fimEm);
            long ms = alvo.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
            return Math.max(ms + FOLGA_DO_ALARME_MS, agoraMs + MINIMO_DO_ALARME_MS);
        }
    }

    /** Um epoch em ms como o relógio de parede do aparelho. */
    static LocalDateTime doRelogio(long epochMs) {
        return LocalDateTime.ofInstant(Instant.ofEpochMilli(epochMs), ZoneId.systemDefault());
    }

    /**
     * Como montar, mas um defeito de desenho nunca vira "Problema ao carregar o widget": o
     * widget mostra uma frase e abre o app ao toque.
     */
    static RemoteViews montarSeguro(Context contexto, Estado estado, boolean largo) {
        try {
            return montar(contexto, estado, largo);
        } catch (RuntimeException erro) {
            RemoteViews vista = new RemoteViews(contexto.getPackageName(), R.layout.widget_pequeno);
            vista.setViewVisibility(R.id.principal, View.GONE);
            vista.setViewVisibility(R.id.rodape, View.GONE);
            vista.setViewVisibility(R.id.mensagem, View.VISIBLE);
            vista.setTextViewText(R.id.mensagem, contexto.getString(R.string.widget_erro_de_desenho));
            vista.setOnClickPendingIntent(R.id.raiz, abrirApp(contexto));
            return vista;
        }
    }

    /** O RemoteViews de um estado, no tamanho pequeno ou largo. */
    static RemoteViews montar(Context contexto, Estado estado, boolean largo) {
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), largo ? R.layout.widget_largo : R.layout.widget_pequeno);
        PendingIntent abrirOApp = estado.convite == null ? abrirApp(contexto) : abrirPwa(contexto, estado.convite);
        vista.setOnClickPendingIntent(R.id.raiz, abrirOApp);
        vista.setOnClickPendingIntent(R.id.rodape, atualizar(contexto));

        if (estado.convite == null) {
            mensagem(vista, contexto.getString(R.string.widget_nao_configurado), null);
            vista.setViewVisibility(R.id.rodape, View.GONE);
        } else if (estado.escala == null || estado.plantao == null) {
            mensagem(vista, contexto.getString(R.string.widget_sem_escala), contexto.getString(R.string.widget_sem_escala_apoio));
            rodape(vista, contexto, estado);
        } else {
            Map<String, Bitmap> fotos = new HashMap<>();
            Escala.Pessoa agora = Escala.pessoa(estado.escala, estado.plantao.pessoa);
            Escala.Pessoa depois = Escala.pessoa(estado.escala, estado.plantao.proxima);
            if (agora == null) {
                mensagem(vista, contexto.getString(R.string.widget_ninguem),
                        depois == null ? null : contexto.getString(R.string.widget_depois, Textos.primeiroNome(depois.nome)));
            } else {
                principal(vista, contexto, estado, agora, depois, largo, fotos, abrirOApp);
            }
            if (largo) {
                semana(vista, contexto, estado, fotos);
            }
            rodape(vista, contexto, estado);
        }
        if (largo && (estado.convite == null || estado.escala == null)) {
            vista.setViewVisibility(R.id.semana, View.GONE);
        }
        return vista;
    }

    /** O bloco de quem está de sobreaviso agora. */
    private static void principal(RemoteViews vista, Context contexto, Estado estado, Escala.Pessoa pessoa,
            Escala.Pessoa depois, boolean largo, Map<String, Bitmap> fotos, PendingIntent abrirOApp) {
        vista.setViewVisibility(R.id.principal, View.VISIBLE);
        vista.setViewVisibility(R.id.mensagem, View.GONE);
        vista.setViewVisibility(R.id.mensagem_apoio, View.GONE);

        vista.setTextViewText(R.id.nome, pessoa.nome);
        Plantao.Agora plantao = estado.plantao;
        vista.setTextViewText(R.id.ate, plantao.fimEm == null
                ? contexto.getString(R.string.widget_sem_passagem)
                : Textos.ate(plantao.fimEm, estado.agora.toLocalDate()));
        if (depois == null) {
            vista.setViewVisibility(R.id.depois, View.GONE);
        } else {
            vista.setViewVisibility(R.id.depois, View.VISIBLE);
            vista.setTextViewText(R.id.depois, contexto.getString(R.string.widget_depois, Textos.primeiroNome(depois.nome)));
        }

        int lado = contexto.getResources().getDimensionPixelSize(largo ? R.dimen.avatar_principal_largo : R.dimen.avatar_principal);
        avatar(vista, R.id.foto_imagem, R.id.foto_iniciais, pessoa, lado, 2, fotos);
        if (pessoa.telefone.isEmpty()) {
            vista.setOnClickPendingIntent(R.id.foto, abrirOApp);
            vista.setContentDescription(R.id.foto, contexto.getString(R.string.widget_foto_app));
        } else {
            vista.setOnClickPendingIntent(R.id.foto, whatsapp(contexto, pessoa.telefone));
            vista.setContentDescription(R.id.foto, contexto.getString(R.string.widget_foto_whatsapp, pessoa.nome));
        }
    }

    /** Troca o bloco principal por uma mensagem (e, se houver, uma linha de apoio). */
    private static void mensagem(RemoteViews vista, String texto, String apoio) {
        vista.setViewVisibility(R.id.principal, View.GONE);
        vista.setViewVisibility(R.id.mensagem, View.VISIBLE);
        vista.setTextViewText(R.id.mensagem, texto);
        vista.setViewVisibility(R.id.mensagem_apoio, apoio == null ? View.GONE : View.VISIBLE);
        if (apoio != null) {
            vista.setTextViewText(R.id.mensagem_apoio, apoio);
        }
    }

    /** O rodapé: "Atualizando…", ou o erro curto da última tentativa, ou a hora da última atualização. */
    private static void rodape(RemoteViews vista, Context contexto, Estado estado) {
        vista.setViewVisibility(R.id.rodape, View.VISIBLE);
        String status;
        if (estado.sincronizando) {
            status = contexto.getString(R.string.widget_atualizando);
        } else if (estado.falha != null) {
            status = estado.falha.curto;
        } else if (estado.ultimaSincronia > 0) {
            status = Textos.atualizadoEm(doRelogio(estado.ultimaSincronia), estado.agora.toLocalDate());
        } else {
            status = "";
        }
        vista.setTextViewText(R.id.status, status);
        // Enquanto atualiza, o toque no rodapé não faz nada e o texto "Atualizar" esmaece (opacidade 0.45, a do desabilitado).
        vista.setBoolean(R.id.rodape, "setEnabled", !estado.sincronizando);
        vista.setFloat(R.id.atualizar, "setAlpha", estado.sincronizando ? 0.45f : 1f);
    }

    /** As sete colunas da semana (só no layout largo). */
    private static void semana(RemoteViews vista, Context contexto, Estado estado, Map<String, Bitmap> fotos) {
        vista.setViewVisibility(R.id.semana, View.VISIBLE);
        vista.removeAllViews(R.id.semana);
        int lado = contexto.getResources().getDimensionPixelSize(R.dimen.avatar_semana);
        for (Plantao.Dia dia : estado.semana) {
            RemoteViews coluna = new RemoteViews(contexto.getPackageName(), dia.hoje ? R.layout.widget_dia_hoje : R.layout.widget_dia);
            coluna.setTextViewText(R.id.dia_letra, Textos.letra(dia.chave));
            coluna.setTextViewText(R.id.dia_numero, String.valueOf(dia.chave.getDayOfMonth()));
            Escala.Pessoa pessoa = Escala.pessoa(estado.escala, dia.pessoa);
            if (pessoa == null) {
                // Sem ninguém no dia: o círculo fica vazio.
                coluna.setViewVisibility(R.id.dia_foto_imagem, View.GONE);
                coluna.setViewVisibility(R.id.dia_foto_iniciais, View.GONE);
            } else {
                avatar(coluna, R.id.dia_foto_imagem, R.id.dia_foto_iniciais, pessoa, lado, 1, fotos);
            }
            coluna.setContentDescription(R.id.dia, contexto.getString(
                    dia.hoje ? R.string.widget_dia_hoje : R.string.widget_dia,
                    Textos.sigla(dia.chave), dia.chave.getDayOfMonth(),
                    pessoa == null ? contexto.getString(R.string.widget_ninguem_no_dia) : pessoa.nome));
            vista.addView(R.id.semana, coluna);
        }
    }

    /** A foto em círculo, ou as iniciais quando a pessoa não tem foto que se leia. */
    private static void avatar(RemoteViews vista, int idDaImagem, int idDasIniciais, Escala.Pessoa pessoa, int ladoPx,
            int maximoDeIniciais, Map<String, Bitmap> fotos) {
        String chave = pessoa.id + "@" + ladoPx;
        if (!fotos.containsKey(chave)) {
            fotos.put(chave, Foto.circular(Escala.fotoEmBytes(pessoa.foto), ladoPx));
        }
        Bitmap foto = fotos.get(chave);
        if (foto != null) {
            vista.setImageViewBitmap(idDaImagem, foto);
            vista.setViewVisibility(idDaImagem, View.VISIBLE);
            vista.setViewVisibility(idDasIniciais, View.GONE);
        } else {
            vista.setViewVisibility(idDaImagem, View.GONE);
            vista.setViewVisibility(idDasIniciais, View.VISIBLE);
            vista.setTextViewText(idDasIniciais, Textos.iniciais(pessoa.nome, maximoDeIniciais));
        }
    }

    // ---- Toques ----

    /** Pede uma sincronia já: um broadcast explícito para o próprio widget. */
    private static PendingIntent atualizar(Context contexto) {
        Intent intent = new Intent(contexto, WidgetSobreaviso.class).setAction(WidgetSobreaviso.ACAO_ATUALIZAR);
        return PendingIntent.getBroadcast(contexto, PEDIDO_ATUALIZAR, intent, IMUTAVEL);
    }

    /** A conversa com a pessoa no WhatsApp. O telefone são só dígitos, com o código do país. */
    private static PendingIntent whatsapp(Context contexto, String telefone) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + telefone))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(contexto, PEDIDO_WHATSAPP, intent, IMUTAVEL);
    }

    /** O endereço do app (PWA) que veio no convite. */
    private static PendingIntent abrirPwa(Context contexto, Convite convite) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(convite.app))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(contexto, PEDIDO_PWA, intent, IMUTAVEL);
    }

    /** A tela deste app, que explica como configurar o widget. */
    private static PendingIntent abrirApp(Context contexto) {
        Intent intent = new Intent(contexto, ConviteActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(contexto, PEDIDO_APP, intent, IMUTAVEL);
    }
}
