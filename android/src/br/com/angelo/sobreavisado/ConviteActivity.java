package br.com.angelo.sobreavisado;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.TextView;

import br.com.angelo.sobreavisado.nucleo.Convite;
import br.com.angelo.sobreavisado.nucleo.Escala;
import br.com.angelo.sobreavisado.nucleo.Textos;

/**
 * ConviteActivity.java: a única tela do app. É o ícone do app (MAIN/LAUNCHER) e o alvo do
 * link sobreavisado://convite/<codigo> que o PWA abre por um intent:// no Chrome.
 *
 * COM CONVITE
 * -----------
 * Confere o código com Convite.ler (as regras do PWA). Se vale: guarda no armazenamento
 * privado, agenda o job periódico, marca "atualizando", dispara a sincronia avulsa e
 * redesenha o widget; o resultado aparece nesta tela quando o job termina. Se não vale: diz
 * por quê, com a frase que o Convite escreveu, e o convite anterior (se houver) continua
 * valendo. O token e a chave nunca aparecem na tela: ela mostra o estado, não o convite.
 *
 * SEM CONVITE
 * -----------
 * Diz como configurar ("Abra o Sobreavisado no Chrome e toque em Configurar o widget.") ou,
 * se já está configurado, o estado da escala e a hora da última atualização.
 *
 * BOTÕES
 * ------
 * "Adicionar o widget à tela inicial" pede ao lançador para fixar o widget
 * (AppWidgetManager.requestPinAppWidget). Se o lançador não oferece isso, o botão some e a
 * tela explica o caminho manual. "Atualizar a escala" dispara a sincronia avulsa.
 *
 * PRÉVIA
 * ------
 * O mesmo RemoteViews do widget, aplicado num FrameLayout (Desenho.montar): o que se vê
 * aqui é o que o widget desenha.
 *
 * CONFIRMAÇÃO
 * -----------
 * Esta tela é exportada (o link do Chrome precisa abri-la), então qualquer página ou app pode,
 * com um toque de quem usa, mandar um convite. Por isso todo convite diferente do guardado só
 * vale depois de confirmado num diálogo, que diz a escala (dono/repositório) e o endereço que
 * o toque no widget vai abrir: o primeiro convite, o de outra escala (a antiga é apagada) e o
 * da mesma escala com token, chave ou endereço novos (depois de "Trocar o token" ou "Trocar a
 * chave" no PWA). Sem isso, um convite forjado mandaria o toque do widget para uma página de
 * phishing (revisão de 2026-12-03). O mesmo convite de novo só pede uma sincronia.
 *
 * A INTENT DO CONVITE
 * -------------------
 * O convite é uma senha e viaja na data da Intent. Esta tela só o lê quando ele chega
 * (onCreate sem estado salvo, ou onNewIntent), nunca ao recriar a tela por memória baixa nem
 * ao ser reaberta pelos Recentes (FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY), para um convite velho
 * não ser reaplicado por cima de um mais novo. Girar a tela não a recria (configChanges no
 * manifesto), então o diálogo de confirmação não se perde. O app nunca registra o convite;
 * o sistema pode registrar a data de uma Intent no log dele, o que está fora do alcance do app.
 */
public class ConviteActivity extends Activity {

    private static final String ESQUEMA = "sobreavisado";
    private static final String ANFITRIAO = "convite";
    private static final String ESTADO_RECUSA = "recusa";

    private Armazenamento armazenamento;
    /** A frase de recusa de um convite que acabou de chegar, ou null. */
    private String recusa;
    private boolean podeFixar;

    private TextView estadoTitulo;
    private TextView estadoTexto;
    private TextView estadoApoio;
    private TextView previaRotulo;
    private TextView ajuda;
    private FrameLayout previa;
    private Button botaoAdicionar;
    private Button botaoAtualizar;

    private final BroadcastReceiver aoSincronizar = new BroadcastReceiver() {
        @Override
        public void onReceive(Context contexto, Intent intent) {
            atualizarTela();
        }
    };

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        setContentView(R.layout.tela_convite);
        armazenamento = new Armazenamento(this);

        estadoTitulo = findViewById(R.id.estado_titulo);
        estadoTexto = findViewById(R.id.estado_texto);
        estadoApoio = findViewById(R.id.estado_apoio);
        previaRotulo = findViewById(R.id.previa_rotulo);
        ajuda = findViewById(R.id.ajuda);
        previa = findViewById(R.id.previa);
        botaoAdicionar = findViewById(R.id.botao_adicionar);
        botaoAtualizar = findViewById(R.id.botao_atualizar);

        AppWidgetManager gerente = getSystemService(AppWidgetManager.class);
        podeFixar = gerente != null && gerente.isRequestPinAppWidgetSupported();
        botaoAdicionar.setVisibility(podeFixar ? View.VISIBLE : View.GONE);
        ajuda.setText(podeFixar ? R.string.ajuda_adicionar : R.string.ajuda_sem_botao);
        botaoAdicionar.setOnClickListener(botao -> pedirWidget());
        botaoAtualizar.setOnClickListener(botao -> atualizarAgora());

        if (salvo != null) {
            recusa = salvo.getString(ESTADO_RECUSA);
        } else {
            receber(getIntent());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        receber(intent);
        atualizarTela();
    }

    @Override
    protected void onStart() {
        super.onStart();
        IntentFilter filtro = new IntentFilter(Sincronizador.ACAO_SINCRONIZADO);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(aoSincronizar, filtro, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(aoSincronizar, filtro);
        }
        atualizarTela();
    }

    @Override
    protected void onStop() {
        unregisterReceiver(aoSincronizar);
        super.onStop();
    }

    @Override
    protected void onSaveInstanceState(Bundle saida) {
        super.onSaveInstanceState(saida);
        saida.putString(ESTADO_RECUSA, recusa);
    }

    /** Aplica o convite que chegou na Intent, se chegou um. */
    private void receber(Intent intent) {
        Uri link = intent == null ? null : intent.getData();
        if (link == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return; // reaberta pelos Recentes: o convite dessa Intent já foi tratado
        }
        try {
            String codigo = codigoDoLink(link);
            Convite novo = Convite.ler(codigo); // as regras do PWA: se recusar, lança com a frase para o usuário
            Convite atual = armazenamento.convite();
            if (atual != null && igual(atual, novo)) {
                aplicar(codigo, false); // o mesmo convite de novo: só uma sincronia
            } else {
                confirmar(codigo, novo, atual);
            }
        } catch (Convite.ErroDeConvite erro) {
            recusa = erro.getMessage();
        }
    }

    /** Diz se os dois convites apontam para o mesmo arquivo de escala. */
    private static boolean mesmaEscala(Convite a, Convite b) {
        return a.dono.equals(b.dono) && a.repo.equals(b.repo) && a.caminho.equals(b.caminho);
    }

    /** Diz se os dois convites são o mesmo, campo a campo. */
    private static boolean igual(Convite a, Convite b) {
        return mesmaEscala(a, b) && a.token.equals(b.token) && a.chave.equals(b.chave) && a.app.equals(b.app);
    }

    /**
     * Pede confirmação antes de usar um convite novo. O texto diz a escala e o endereço que o
     * toque no widget vai abrir, que é o que um convite forjado tentaria trocar.
     */
    private void confirmar(String codigo, Convite novo, Convite atual) {
        String endereco = Uri.parse(novo.app).getHost();
        boolean outraEscala = atual != null && !mesmaEscala(atual, novo);
        int titulo;
        int texto;
        int botao;
        if (atual == null) {
            titulo = R.string.confirmar_primeiro_titulo;
            texto = R.string.confirmar_primeiro_texto;
            botao = R.string.confirmar_primeiro_botao;
        } else if (outraEscala) {
            titulo = R.string.troca_titulo;
            texto = R.string.troca_texto;
            botao = R.string.troca_confirmar;
        } else {
            titulo = R.string.atualizar_convite_titulo;
            texto = R.string.atualizar_convite_texto;
            botao = R.string.atualizar_convite_botao;
        }
        new AlertDialog.Builder(this)
                .setTitle(titulo)
                .setMessage(getString(texto, novo.dono, novo.repo, endereco))
                .setPositiveButton(botao, (dialogo, qual) -> {
                    aplicar(codigo, outraEscala);
                    atualizarTela();
                })
                .setNegativeButton(atual == null ? R.string.confirmar_cancelar : R.string.troca_manter, null)
                .show();
    }

    /** Guarda o convite conferido e pede a primeira sincronia com ele. */
    private void aplicar(String codigo, boolean outraEscala) {
        synchronized (Armazenamento.TRAVA_DO_CONVITE) {
            if (outraEscala) {
                armazenamento.apagarEscala();
            }
            armazenamento.guardarConvite(codigo);
        }
        recusa = null;
        Sincronizador.garantirPeriodico(this);
        armazenamento.marcarSincronizando(System.currentTimeMillis());
        Sincronizador.agendarAgora(this);
        WidgetSobreaviso.redesenhar(this);
    }

    /** O código do convite no caminho de sobreavisado://convite/<codigo>; vazio se o link não é desta forma. */
    private static String codigoDoLink(Uri link) {
        String caminho = link.getPath();
        if (!ESQUEMA.equals(link.getScheme()) || !ANFITRIAO.equals(link.getHost()) || caminho == null) {
            return "";
        }
        return caminho.startsWith("/") ? caminho.substring(1) : caminho;
    }

    private void pedirWidget() {
        AppWidgetManager gerente = getSystemService(AppWidgetManager.class);
        boolean pediu = podeFixar && gerente != null
                && gerente.requestPinAppWidget(new ComponentName(this, WidgetSobreaviso.class), null, null);
        if (!pediu) {
            ajuda.setText(R.string.ajuda_pedido_recusado);
        }
    }

    private void atualizarAgora() {
        if (armazenamento.convite() == null) {
            return;
        }
        armazenamento.marcarSincronizando(System.currentTimeMillis());
        Sincronizador.agendarAgora(this);
        WidgetSobreaviso.redesenhar(this);
        atualizarTela();
    }

    /** Redesenha o cartão de estado, o botão de atualizar e a prévia a partir do que está guardado. */
    private void atualizarTela() {
        Desenho.Estado estado = Desenho.Estado.carregar(this);

        if (recusa != null) {
            mostrar(getString(R.string.estado_recusado_titulo), recusa,
                    estado.convite == null ? "" : getString(R.string.estado_recusado_apoio));
        } else if (estado.convite == null) {
            mostrar(getString(R.string.estado_sem_convite_titulo), getString(R.string.widget_nao_configurado), "");
        } else if (estado.sincronizando) {
            mostrar(getString(R.string.estado_sincronizando_titulo), getString(R.string.estado_sincronizando_texto), apoioDaEscala(estado));
        } else if (estado.falha != null) {
            mostrar(getString(R.string.estado_falha_titulo), estado.falha.longo, apoioDaEscala(estado));
        } else if (estado.escala != null && estado.plantao != null) {
            mostrar(getString(R.string.estado_ok_titulo), textoDeAgora(estado), apoioDaEscala(estado));
        } else {
            mostrar(getString(R.string.estado_sem_escala_titulo), getString(R.string.estado_sem_escala_texto), apoioDaEscala(estado));
        }

        boolean podeAtualizar = estado.convite != null && !estado.sincronizando;
        botaoAtualizar.setEnabled(podeAtualizar);
        botaoAtualizar.setText(estado.sincronizando ? R.string.botao_atualizando : R.string.botao_atualizar);

        desenharPrevia(estado);
    }

    private void mostrar(String titulo, String texto, String apoio) {
        estadoTitulo.setText(titulo);
        estadoTexto.setText(texto);
        estadoApoio.setText(apoio);
        estadoApoio.setVisibility(apoio.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** "Atualizado às 14:32." ou, sem escala guardada, o aviso de que ainda não há. */
    private String apoioDaEscala(Desenho.Estado estado) {
        if (estado.ultimaSincronia <= 0) {
            return getString(R.string.estado_apoio_sem_escala);
        }
        return Textos.atualizadoEm(Desenho.doRelogio(estado.ultimaSincronia), estado.agora.toLocalDate()) + ".";
    }

    /** "Agora: Ana. Até sex, 08:00." ou "Ninguém escalado agora." */
    private String textoDeAgora(Desenho.Estado estado) {
        Escala.Pessoa pessoa = Escala.pessoa(estado.escala, estado.plantao.pessoa);
        if (pessoa == null) {
            return getString(R.string.widget_ninguem);
        }
        String ate = estado.plantao.fimEm == null
                ? getString(R.string.widget_sem_passagem)
                : Textos.ate(estado.plantao.fimEm, estado.agora.toLocalDate());
        return getString(R.string.estado_ok_agora, pessoa.nome, ate);
    }

    /** O widget como ele é desenhado, no tamanho largo se a tela tiver largura para ele. */
    private void desenharPrevia(Desenho.Estado estado) {
        previa.removeAllViews();
        try {
            DisplayMetrics medidas = getResources().getDisplayMetrics();
            float larguraDaPreviaPx = medidas.widthPixels - 2 * getResources().getDimension(R.dimen.espaco_4);
            boolean largo = larguraDaPreviaPx / medidas.density >= Desenho.LARGURA_DO_LARGO_DP;
            previa.addView(Desenho.montarSeguro(this, estado, largo).apply(this, previa));
            previaRotulo.setVisibility(View.VISIBLE);
            previa.setVisibility(View.VISIBLE);
        } catch (RuntimeException erro) {
            // Sem prévia a tela continua útil: o estado e os botões não dependem dela.
            previaRotulo.setVisibility(View.GONE);
            previa.setVisibility(View.GONE);
        }
    }
}
