package br.com.angelo.sobreavisado;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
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
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Desenho.java: do que o app guardou ao RemoteViews do widget.
 *
 * Duas peças. O Estado lê UMA vez tudo o que o desenho precisa (convite, últimas escalas,
 * hora e falha da última sincronia de cada equipe, quem está de sobreaviso agora e a semana)
 * e responde quando o desenho precisa mudar de novo. O montar faz o RemoteViews de um estado
 * em um dos dois tamanhos (pequeno ou largo), em modo de equipe única, "Todas as equipes" ou
 * uma equipe selecionada. A tela do app usa as duas peças para a prévia, então a prévia e o
 * widget nunca divergem.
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
    private static final int PEDIDO_PWA = 3;
    private static final int PEDIDO_APP = 4;
    private static final int PEDIDO_WHATSAPP_BASE = 100;
    private static final int PEDIDO_TROCAR_BASE = 1000;
    private static final int IMUTAVEL = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    private Desenho() {
    }

    /** Diz se um widget com estas medidas mínimas (dp) usa o layout largo. */
    static boolean ehLargo(int larguraMinimaDp, int alturaMinimaDp) {
        return larguraMinimaDp >= LARGURA_DO_LARGO_DP && alturaMinimaDp >= ALTURA_DO_LARGO_DP;
    }

    /** Estado carregado de uma equipe individual. */
    static final class EstadoEquipe {
        final Convite convite;
        final Map<String, Object> escala;
        final long ultimaSincronia;
        final Resultado falha;
        final Plantao.Agora plantao;
        final List<Plantao.Dia> semana;

        private EstadoEquipe(Convite convite, Map<String, Object> escala, long ultimaSincronia, Resultado falha,
                Plantao.Agora plantao, List<Plantao.Dia> semana) {
            this.convite = convite;
            this.escala = escala;
            this.ultimaSincronia = ultimaSincronia;
            this.falha = falha;
            this.plantao = plantao;
            this.semana = semana;
        }
    }

    /** Tudo o que o desenho precisa, lido de uma vez. */
    static final class Estado {
        /** O convite principal guardado, ou null se o app ainda não foi configurado. */
        final Convite convite;
        /** Estado de cada equipe do convite (vazia quando `convite == null`). */
        final List<EstadoEquipe> equipes;
        /** Se há uma sincronia pedida há pouco e ainda não terminada. */
        final boolean sincronizando;
        final long agoraMs;
        /** O relógio de parede do aparelho. */
        final LocalDateTime agora;

        private Estado(Convite convite, List<EstadoEquipe> equipes, boolean sincronizando, long agoraMs,
                LocalDateTime agora) {
            this.convite = convite;
            this.equipes = equipes;
            this.sincronizando = sincronizando;
            this.agoraMs = agoraMs;
            this.agora = agora;
        }

        static Estado carregar(Context contexto) {
            Armazenamento armazenamento = new Armazenamento(contexto);
            long agoraMs = System.currentTimeMillis();
            LocalDateTime agora = doRelogio(agoraMs);
            Convite convite = armazenamento.convite();

            List<EstadoEquipe> equipes = new ArrayList<>();
            if (convite != null) {
                for (int i = 0; i < convite.equipes.size(); i++) {
                    Convite eq = convite.equipes.get(i);
                    boolean principal = i == 0;
                    Map<String, Object> escala = null;
                    String texto = armazenamento.escala(eq, principal);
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
                        semana = Plantao.semana(escala, agora.toLocalDate(), agora.toLocalDate(), ajustes.primeiroDia);
                    }
                    equipes.add(new EstadoEquipe(
                            eq, escala, armazenamento.ultimaSincronia(eq, principal),
                            armazenamento.falha(eq, principal), plantao, semana));
                }
            }

            long sincronizandoDesde = armazenamento.sincronizandoDesde();
            return new Estado(
                    convite,
                    Collections.unmodifiableList(equipes),
                    sincronizandoDesde > 0 && agoraMs >= sincronizandoDesde
                            && agoraMs - sincronizandoDesde < PRAZO_DO_ATUALIZANDO_MS,
                    agoraMs,
                    agora);
        }

        /** Busca uma equipe pelo `chaveUnica()`, ou null (inclui `MODO_TODAS`). */
        EstadoEquipe equipePorChave(String chave) {
            if (chave == null || chave.isEmpty()) {
                return null;
            }
            for (EstadoEquipe eq : equipes) {
                if (chave.equals(eq.convite.chaveUnica())) {
                    return eq;
                }
            }
            return null;
        }

        long ultimaSincroniaMaisRecente() {
            long maior = 0L;
            for (EstadoEquipe eq : equipes) {
                if (eq.ultimaSincronia > maior) {
                    maior = eq.ultimaSincronia;
                }
            }
            return maior;
        }

        Resultado primeiraFalha() {
            for (EstadoEquipe eq : equipes) {
                if (eq.falha != null) {
                    return eq.falha;
                }
            }
            return null;
        }

        boolean algumaEscala() {
            for (EstadoEquipe eq : equipes) {
                if (eq.escala != null) {
                    return true;
                }
            }
            return false;
        }

        /** O instante (epoch ms) em que o desenho muda de novo sem ninguém mexer: a próxima passagem ou meia-noite. */
        long proximoRedesenhoMs() {
            if (equipes.isEmpty()) {
                LocalDateTime alvo = Plantao.proximoRedesenho(agora, null);
                long ms = alvo.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
                return Math.max(ms + FOLGA_DO_ALARME_MS, agoraMs + MINIMO_DO_ALARME_MS);
            }
            long menor = Long.MAX_VALUE;
            for (EstadoEquipe eq : equipes) {
                LocalDateTime alvo = Plantao.proximoRedesenho(agora, eq.plantao == null ? null : eq.plantao.fimEm);
                long ms = alvo.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
                if (ms < menor) {
                    menor = ms;
                }
            }
            return Math.max(menor + FOLGA_DO_ALARME_MS, agoraMs + MINIMO_DO_ALARME_MS);
        }
    }

    /** Um epoch em ms como o relógio de parede do aparelho. */
    static LocalDateTime doRelogio(long epochMs) {
        return LocalDateTime.ofInstant(Instant.ofEpochMilli(epochMs), ZoneId.systemDefault());
    }

    static RemoteViews montarSeguro(Context contexto, Estado estado, boolean largo) {
        return montarSeguro(contexto, estado, largo, AppWidgetManager.INVALID_APPWIDGET_ID, Armazenamento.MODO_TODAS);
    }

    /**
     * Como montar, mas um defeito de desenho nunca vira "Problema ao carregar o widget": o
     * widget mostra uma frase e abre o app ao toque.
     */
    static RemoteViews montarSeguro(Context contexto, Estado estado, boolean largo, int appWidgetId, String modo) {
        try {
            return montar(contexto, estado, largo, appWidgetId, modo);
        } catch (RuntimeException erro) {
            RemoteViews vista = new RemoteViews(contexto.getPackageName(), R.layout.widget_pequeno);
            vista.setViewVisibility(R.id.cabecalho_equipe, View.GONE);
            vista.setViewVisibility(R.id.equipes_lista, View.GONE);
            vista.setViewVisibility(R.id.principal, View.GONE);
            vista.setViewVisibility(R.id.rodape, View.GONE);
            vista.setViewVisibility(R.id.mensagem, View.VISIBLE);
            vista.setTextViewText(R.id.mensagem, contexto.getString(R.string.widget_erro_de_desenho));
            vista.setOnClickPendingIntent(R.id.raiz, abrirApp(contexto));
            return vista;
        }
    }

    /** O RemoteViews de um estado, no tamanho pequeno ou largo. */
    static RemoteViews montar(Context contexto, Estado estado, boolean largo, int appWidgetId, String modo) {
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), largo ? R.layout.widget_largo : R.layout.widget_pequeno);
        PendingIntent abrirOApp = estado.convite == null ? abrirApp(contexto) : abrirPwa(contexto, estado.convite);
        vista.setOnClickPendingIntent(R.id.raiz, abrirOApp);
        vista.setOnClickPendingIntent(R.id.rodape, atualizar(contexto));

        if (estado.convite == null || estado.equipes.isEmpty()) {
            vista.setViewVisibility(R.id.cabecalho_equipe, View.GONE);
            vista.setViewVisibility(R.id.equipes_lista, View.GONE);
            mensagem(vista, contexto.getString(R.string.widget_nao_configurado), null);
            vista.setViewVisibility(R.id.rodape, View.GONE);
            if (largo) {
                vista.setViewVisibility(R.id.semana, View.GONE);
            }
            return vista;
        }

        if (estado.equipes.size() <= 1) {
            vista.setViewVisibility(R.id.cabecalho_equipe, View.GONE);
            vista.setViewVisibility(R.id.equipes_lista, View.GONE);
            desenharEquipeUnica(vista, contexto, estado, estado.equipes.get(0), largo, abrirOApp);
            return vista;
        }

        EstadoEquipe selecionada = estado.equipePorChave(modo);
        vista.setViewVisibility(R.id.cabecalho_equipe, View.VISIBLE);
        if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            vista.setViewVisibility(R.id.trocar_equipe, View.VISIBLE);
            vista.setOnClickPendingIntent(R.id.cabecalho_equipe, trocarEquipe(contexto, appWidgetId));
            vista.setContentDescription(R.id.cabecalho_equipe, contexto.getString(R.string.widget_trocar_descricao));
        } else {
            vista.setViewVisibility(R.id.trocar_equipe, View.GONE);
        }

        if (selecionada != null) {
            vista.setTextViewText(R.id.equipe_titulo,
                    contexto.getString(R.string.widget_equipe_nome, selecionada.convite.nomeExibicao()));
            vista.setViewVisibility(R.id.equipes_lista, View.GONE);
            desenharEquipeUnica(vista, contexto, estado, selecionada, largo, abrirOApp);
            return vista;
        }

        vista.setTextViewText(R.id.equipe_titulo, contexto.getString(R.string.widget_todas_equipes));
        vista.setViewVisibility(R.id.principal, View.GONE);
        vista.setViewVisibility(R.id.mensagem, View.GONE);
        vista.setViewVisibility(R.id.mensagem_apoio, View.GONE);
        if (largo) {
            vista.setViewVisibility(R.id.semana, View.GONE);
        }

        vista.setViewVisibility(R.id.equipes_lista, View.VISIBLE);
        vista.removeAllViews(R.id.equipes_lista);
        Map<String, Bitmap> fotos = new HashMap<>();
        int lado = contexto.getResources().getDimensionPixelSize(R.dimen.avatar_principal_largo);

        for (int i = 0; i < estado.equipes.size(); i++) {
            EstadoEquipe eq = estado.equipes.get(i);
            RemoteViews linha = new RemoteViews(contexto.getPackageName(), R.layout.widget_equipe);
            linha.setViewVisibility(R.id.equipe_divisor, i > 0 ? View.VISIBLE : View.GONE);
            linha.setTextViewText(R.id.equipe_nome,
                    contexto.getString(R.string.widget_equipe_nome, eq.convite.nomeExibicao()));

            if (eq.escala != null && eq.plantao != null) {
                Escala.Pessoa pessoa = Escala.pessoa(eq.escala, eq.plantao.pessoa);
                Escala.Pessoa depois = Escala.pessoa(eq.escala, eq.plantao.proxima);
                if (pessoa != null) {
                    linha.setViewVisibility(R.id.equipe_foto, View.VISIBLE);
                    avatar(linha, R.id.equipe_foto_imagem, R.id.equipe_foto_iniciais, pessoa, lado, 2, fotos);
                    linha.setTextViewText(R.id.equipe_pessoa, pessoa.nome);
                    linha.setViewVisibility(R.id.equipe_detalhe, View.VISIBLE);
                    linha.setTextViewText(R.id.equipe_detalhe, eq.plantao.fimEm == null
                            ? contexto.getString(R.string.widget_sem_passagem)
                            : Textos.ate(eq.plantao.fimEm, estado.agora.toLocalDate()));
                    if (pessoa.telefone.isEmpty()) {
                        linha.setOnClickPendingIntent(R.id.equipe_foto, abrirOApp);
                        linha.setContentDescription(R.id.equipe_foto, contexto.getString(R.string.widget_foto_app));
                    } else {
                        linha.setOnClickPendingIntent(R.id.equipe_foto,
                                whatsapp(contexto, pessoa.telefone, PEDIDO_WHATSAPP_BASE + i));
                        linha.setContentDescription(R.id.equipe_foto,
                                contexto.getString(R.string.widget_foto_whatsapp, pessoa.nome));
                    }
                } else {
                    linha.setViewVisibility(R.id.equipe_foto, View.GONE);
                    linha.setTextViewText(R.id.equipe_pessoa, contexto.getString(R.string.widget_ninguem));
                    if (depois == null) {
                        linha.setViewVisibility(R.id.equipe_detalhe, View.GONE);
                    } else {
                        linha.setViewVisibility(R.id.equipe_detalhe, View.VISIBLE);
                        linha.setTextViewText(R.id.equipe_detalhe,
                                contexto.getString(R.string.widget_depois, Textos.primeiroNome(depois.nome)));
                    }
                }
            } else {
                linha.setViewVisibility(R.id.equipe_foto, View.GONE);
                linha.setTextViewText(R.id.equipe_pessoa, contexto.getString(R.string.widget_sem_escala));
                linha.setViewVisibility(R.id.equipe_detalhe, View.VISIBLE);
                linha.setTextViewText(R.id.equipe_detalhe, eq.falha != null
                        ? eq.falha.curto
                        : contexto.getString(R.string.widget_sem_escala_apoio));
            }
            vista.addView(R.id.equipes_lista, linha);
        }

        rodape(vista, contexto, estado.sincronizando, estado.primeiraFalha(),
                estado.ultimaSincroniaMaisRecente(), estado.agora);
        return vista;
    }

    private static void desenharEquipeUnica(RemoteViews vista, Context contexto, Estado estado, EstadoEquipe eq,
            boolean largo, PendingIntent abrirOApp) {
        if (eq.escala == null || eq.plantao == null) {
            mensagem(vista, contexto.getString(R.string.widget_sem_escala),
                    contexto.getString(R.string.widget_sem_escala_apoio));
            if (largo) {
                vista.setViewVisibility(R.id.semana, View.GONE);
            }
            rodape(vista, contexto, estado.sincronizando, eq.falha, eq.ultimaSincronia, estado.agora);
            return;
        }
        Map<String, Bitmap> fotos = new HashMap<>();
        Escala.Pessoa agora = Escala.pessoa(eq.escala, eq.plantao.pessoa);
        Escala.Pessoa depois = Escala.pessoa(eq.escala, eq.plantao.proxima);
        if (agora == null) {
            mensagem(vista, contexto.getString(R.string.widget_ninguem),
                    depois == null ? null : contexto.getString(R.string.widget_depois, Textos.primeiroNome(depois.nome)));
        } else {
            principal(vista, contexto, estado, eq, agora, depois, largo, fotos, abrirOApp);
        }
        if (largo) {
            semana(vista, contexto, eq, fotos);
        }
        rodape(vista, contexto, estado.sincronizando, eq.falha, eq.ultimaSincronia, estado.agora);
    }

    /** O bloco de quem está de sobreaviso agora. */
    private static void principal(RemoteViews vista, Context contexto, Estado estado, EstadoEquipe eq,
            Escala.Pessoa pessoa, Escala.Pessoa depois, boolean largo, Map<String, Bitmap> fotos,
            PendingIntent abrirOApp) {
        vista.setViewVisibility(R.id.principal, View.VISIBLE);
        vista.setViewVisibility(R.id.mensagem, View.GONE);
        vista.setViewVisibility(R.id.mensagem_apoio, View.GONE);

        vista.setTextViewText(R.id.nome, pessoa.nome);
        Plantao.Agora plantao = eq.plantao;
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
            vista.setOnClickPendingIntent(R.id.foto, whatsapp(contexto, pessoa.telefone, PEDIDO_WHATSAPP_BASE));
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
    private static void rodape(RemoteViews vista, Context contexto, boolean sincronizando, Resultado falha,
            long ultimaSincronia, LocalDateTime agora) {
        vista.setViewVisibility(R.id.rodape, View.VISIBLE);
        String status;
        if (sincronizando) {
            status = contexto.getString(R.string.widget_atualizando);
        } else if (falha != null) {
            status = falha.curto;
        } else if (ultimaSincronia > 0) {
            status = Textos.atualizadoEm(doRelogio(ultimaSincronia), agora.toLocalDate());
        } else {
            status = "";
        }
        vista.setTextViewText(R.id.status, status);
        // Enquanto atualiza, o toque no rodapé não faz nada e o texto "Atualizar" esmaece (opacidade 0.45, a do desabilitado).
        vista.setBoolean(R.id.rodape, "setEnabled", !sincronizando);
        vista.setFloat(R.id.atualizar, "setAlpha", sincronizando ? 0.45f : 1f);
    }

    /** As sete colunas da semana (só no layout largo). */
    private static void semana(RemoteViews vista, Context contexto, EstadoEquipe eq, Map<String, Bitmap> fotos) {
        vista.setViewVisibility(R.id.semana, View.VISIBLE);
        vista.removeAllViews(R.id.semana);
        int lado = contexto.getResources().getDimensionPixelSize(R.dimen.avatar_semana);
        for (Plantao.Dia dia : eq.semana) {
            RemoteViews coluna = new RemoteViews(contexto.getPackageName(), dia.hoje ? R.layout.widget_dia_hoje : R.layout.widget_dia);
            coluna.setTextViewText(R.id.dia_letra, Textos.letra(dia.chave));
            coluna.setTextViewText(R.id.dia_numero, String.valueOf(dia.chave.getDayOfMonth()));
            Escala.Pessoa pessoa = Escala.pessoa(eq.escala, dia.pessoa);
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

    /** Alterna a equipe exibida na instância de widget. */
    private static PendingIntent trocarEquipe(Context contexto, int appWidgetId) {
        Intent intent = new Intent(contexto, WidgetSobreaviso.class)
                .setAction(WidgetSobreaviso.ACAO_TROCAR_EQUIPE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(contexto, PEDIDO_TROCAR_BASE + appWidgetId, intent, IMUTAVEL);
    }

    /** A conversa com a pessoa no WhatsApp. O telefone são só dígitos, com o código do país. */
    private static PendingIntent whatsapp(Context contexto, String telefone, int codigoPedido) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + telefone))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(contexto, codigoPedido, intent, IMUTAVEL);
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
