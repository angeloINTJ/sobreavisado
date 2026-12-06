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

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * ConviteActivity.java: a única tela do app. É o ícone do app (MAIN/LAUNCHER) e o alvo do
 * link sobreavisado://convite/<codigo> que o PWA abre por um intent:// no Chrome.
 */
public class ConviteActivity extends Activity {

    private static final String ESQUEMA = "sobreavisado";
    private static final String ANFITRIAO = "convite";
    private static final String ESTADO_RECUSA = "recusa";
    private static final String ESTADO_MODO_PREVIA = "modo_previa";

    private Armazenamento armazenamento;
    /** A frase de recusa de um convite que acabou de chegar, ou null. */
    private String recusa;
    private String modoPrevia = Armazenamento.MODO_TODAS;
    private boolean podeFixar;

    private TextView estadoTitulo;
    private TextView estadoTexto;
    private TextView estadoApoio;
    private TextView previaRotulo;
    private Button botaoAlternarPrevia;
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
        botaoAlternarPrevia = findViewById(R.id.botao_alternar_previa);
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
        botaoAlternarPrevia.setOnClickListener(botao -> {
            Convite atual = armazenamento.convite();
            modoPrevia = WidgetSobreaviso.proximoModo(atual, modoPrevia);
            atualizarTela();
        });

        if (salvo != null) {
            recusa = salvo.getString(ESTADO_RECUSA);
            modoPrevia = salvo.getString(ESTADO_MODO_PREVIA, Armazenamento.MODO_TODAS);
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
        saida.putString(ESTADO_MODO_PREVIA, modoPrevia);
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
                aplicar(codigo, novo); // o mesmo convite de novo: só uma sincronia
            } else {
                confirmar(codigo, novo, atual);
            }
        } catch (Convite.ErroDeConvite erro) {
            recusa = erro.getMessage();
        }
    }

    /** Diz se os dois convites apontam para o mesmo conjunto de arquivos de escala (na mesma ordem). */
    private static boolean mesmasEscalas(Convite a, Convite b) {
        if (a.equipes.size() != b.equipes.size()) {
            return false;
        }
        for (int i = 0; i < a.equipes.size(); i++) {
            Convite ea = a.equipes.get(i);
            Convite eb = b.equipes.get(i);
            if (!ea.dono.equals(eb.dono) || !ea.repo.equals(eb.repo) || !ea.caminho.equals(eb.caminho)) {
                return false;
            }
        }
        return true;
    }

    /** Diz se os dois convites são o mesmo, campo a campo em todas as equipes. */
    private static boolean igual(Convite a, Convite b) {
        if (!mesmasEscalas(a, b)) {
            return false;
        }
        for (int i = 0; i < a.equipes.size(); i++) {
            Convite ea = a.equipes.get(i);
            Convite eb = b.equipes.get(i);
            if (!ea.token.equals(eb.token) || !ea.chave.equals(eb.chave)
                    || !ea.app.equals(eb.app) || !ea.equipe.equals(eb.equipe)) {
                return false;
            }
        }
        return true;
    }

    /**
     * Pede confirmação antes de usar um convite novo. O texto diz a escala e o endereço que o
     * toque no widget vai abrir, que é o que um convite forjado tentaria trocar.
     */
    private void confirmar(String codigo, Convite novo, Convite atual) {
        String endereco = Uri.parse(novo.app).getHost();
        boolean outraEscala = atual != null && !mesmasEscalas(atual, novo);
        int titulo;
        String mensagem;
        int botao;
        if (atual == null) {
            titulo = R.string.confirmar_primeiro_titulo;
            botao = R.string.confirmar_primeiro_botao;
            mensagem = novo.equipes.size() > 1
                    ? getString(R.string.confirmar_primeiro_multi_texto, novo.equipes.size(), nomesDasEquipes(novo),
                            repositorios(novo), endereco)
                    : getString(R.string.confirmar_primeiro_texto, novo.dono, novo.repo, endereco);
        } else if (outraEscala) {
            titulo = R.string.troca_titulo;
            botao = R.string.troca_confirmar;
            mensagem = novo.equipes.size() > 1
                    ? getString(R.string.troca_multi_texto, novo.equipes.size(), nomesDasEquipes(novo),
                            repositorios(novo), endereco)
                    : getString(R.string.troca_texto, novo.dono, novo.repo, endereco);
        } else {
            titulo = R.string.atualizar_convite_titulo;
            botao = R.string.atualizar_convite_botao;
            mensagem = novo.equipes.size() > 1
                    ? getString(R.string.atualizar_convite_multi_texto, novo.equipes.size(), nomesDasEquipes(novo),
                            endereco)
                    : getString(R.string.atualizar_convite_texto, novo.dono, novo.repo, endereco);
        }
        new AlertDialog.Builder(this)
                .setTitle(titulo)
                .setMessage(mensagem)
                .setPositiveButton(botao, (dialogo, qual) -> {
                    aplicar(codigo, novo);
                    atualizarTela();
                })
                .setNegativeButton(atual == null ? R.string.confirmar_cancelar : R.string.troca_manter, null)
                .show();
    }

    private static String nomesDasEquipes(Convite convite) {
        StringBuilder nomes = new StringBuilder();
        for (int i = 0; i < convite.equipes.size(); i++) {
            if (i > 0) {
                nomes.append(", ");
            }
            nomes.append(convite.equipes.get(i).nomeExibicao());
        }
        return nomes.toString();
    }

    private static String repositorios(Convite convite) {
        Set<String> unicos = new LinkedHashSet<>();
        for (Convite eq : convite.equipes) {
            unicos.add(eq.dono + "/" + eq.repo);
        }
        return String.join(", ", unicos);
    }

    /** Guarda o convite conferido e pede a primeira sincronia com ele. */
    private void aplicar(String codigo, Convite novo) {
        synchronized (Armazenamento.TRAVA_DO_CONVITE) {
            armazenamento.apagarEscalasForaDe(novo);
            armazenamento.guardarConvite(codigo);
        }
        recusa = null;
        modoPrevia = Armazenamento.MODO_TODAS;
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
        } else if (estado.equipes.size() > 1) {
            mostrarEstadoMultiEquipe(estado);
        } else {
            Desenho.EstadoEquipe eq = estado.equipes.get(0);
            if (eq.falha != null) {
                mostrar(getString(R.string.estado_falha_titulo), eq.falha.longo, apoioDaEscala(estado));
            } else if (eq.escala != null && eq.plantao != null) {
                mostrar(getString(R.string.estado_ok_titulo), textoDeAgora(estado, eq), apoioDaEscala(estado));
            } else {
                mostrar(getString(R.string.estado_sem_escala_titulo), getString(R.string.estado_sem_escala_texto), apoioDaEscala(estado));
            }
        }

        boolean podeAtualizar = estado.convite != null && !estado.sincronizando;
        botaoAtualizar.setEnabled(podeAtualizar);
        botaoAtualizar.setText(estado.sincronizando ? R.string.botao_atualizando : R.string.botao_atualizar);

        if (estado.equipes.size() > 1) {
            Desenho.EstadoEquipe selecionada = estado.equipePorChave(modoPrevia);
            String rotuloModo = selecionada == null
                    ? getString(R.string.widget_todas_equipes)
                    : getString(R.string.widget_equipe_nome, selecionada.convite.nomeExibicao());
            botaoAlternarPrevia.setText(getString(R.string.previa_alternar, rotuloModo));
            botaoAlternarPrevia.setVisibility(View.VISIBLE);
        } else {
            modoPrevia = Armazenamento.MODO_TODAS;
            botaoAlternarPrevia.setVisibility(View.GONE);
        }

        desenharPrevia(estado);
    }

    private void mostrarEstadoMultiEquipe(Desenho.Estado estado) {
        StringBuilder resumo = new StringBuilder();
        boolean algumaFalha = false;
        boolean algumaEscala = estado.algumaEscala();
        for (int i = 0; i < estado.equipes.size(); i++) {
            if (i > 0) {
                resumo.append('\n');
            }
            Desenho.EstadoEquipe eq = estado.equipes.get(i);
            String nome = eq.convite.nomeExibicao();
            if (eq.falha != null) {
                algumaFalha = true;
                resumo.append(getString(R.string.estado_equipe_falha, nome, eq.falha.curto));
            } else if (eq.escala != null && eq.plantao != null) {
                Escala.Pessoa pessoa = Escala.pessoa(eq.escala, eq.plantao.pessoa);
                if (pessoa == null) {
                    resumo.append(getString(R.string.estado_equipe_ninguem, nome));
                } else {
                    String ate = eq.plantao.fimEm == null
                            ? getString(R.string.widget_sem_passagem)
                            : Textos.ate(eq.plantao.fimEm, estado.agora.toLocalDate());
                    resumo.append(getString(R.string.estado_ok_equipe_linha, nome, pessoa.nome, ate));
                }
            } else {
                resumo.append(getString(R.string.estado_equipe_sem_escala, nome));
            }
        }
        String titulo = algumaFalha && !algumaEscala
                ? getString(R.string.estado_falha_titulo)
                : (algumaEscala ? getString(R.string.estado_ok_titulo) : getString(R.string.estado_sem_escala_titulo));
        mostrar(titulo, resumo.toString(), apoioDaEscala(estado));
    }

    private void mostrar(String titulo, String texto, String apoio) {
        estadoTitulo.setText(titulo);
        estadoTexto.setText(texto);
        estadoApoio.setText(apoio);
        estadoApoio.setVisibility(apoio.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** "Atualizado às 14:32." ou, sem escala guardada, o aviso de que ainda não há. */
    private String apoioDaEscala(Desenho.Estado estado) {
        long ultima = estado.ultimaSincroniaMaisRecente();
        if (ultima <= 0) {
            return getString(R.string.estado_apoio_sem_escala);
        }
        return Textos.atualizadoEm(Desenho.doRelogio(ultima), estado.agora.toLocalDate()) + ".";
    }

    /** "Agora: Ana. Até sex, 08:00." ou "Ninguém escalado agora." */
    private String textoDeAgora(Desenho.Estado estado, Desenho.EstadoEquipe eq) {
        Escala.Pessoa pessoa = Escala.pessoa(eq.escala, eq.plantao.pessoa);
        if (pessoa == null) {
            return getString(R.string.widget_ninguem);
        }
        String ate = eq.plantao.fimEm == null
                ? getString(R.string.widget_sem_passagem)
                : Textos.ate(eq.plantao.fimEm, estado.agora.toLocalDate());
        return getString(R.string.estado_ok_agora, pessoa.nome, ate);
    }

    /** O widget como ele é desenhado, no tamanho largo se a tela tiver largura para ele. */
    private void desenharPrevia(Desenho.Estado estado) {
        previa.removeAllViews();
        try {
            DisplayMetrics medidas = getResources().getDisplayMetrics();
            float larguraDaPreviaPx = medidas.widthPixels - 2 * getResources().getDimension(R.dimen.espaco_4);
            boolean largo = larguraDaPreviaPx / medidas.density >= Desenho.LARGURA_DO_LARGO_DP;
            previa.addView(Desenho.montarSeguro(this, estado, largo,
                    AppWidgetManager.INVALID_APPWIDGET_ID, modoPrevia).apply(this, previa));
            previaRotulo.setVisibility(View.VISIBLE);
            previa.setVisibility(View.VISIBLE);
        } catch (RuntimeException erro) {
            // Sem prévia a tela continua útil: o estado e os botões não dependem dela.
            previaRotulo.setVisibility(View.GONE);
            previa.setVisibility(View.GONE);
        }
    }
}
