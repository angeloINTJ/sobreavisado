package br.com.angelo.sobreavisado.nucleo;

import java.io.IOException;

/**
 * Sincronia.java: uma rodada de sincronia do widget, sem nada de Android.
 *
 * Espelha, só na direção da leitura, app/js/dados/sincronia.js: baixa o
 * arquivo (GitHub), decifra (Cripto), confere o documento (Escala) e só então
 * guarda. O widget nunca grava no GitHub nem mescla: a cópia dele é a do
 * repositório, tal e qual.
 *
 * A REGRA QUE ESTE ARQUIVO EXISTE PARA GARANTIR
 * ---------------------------------------------
 * O widget nunca apaga a última escala boa por causa de uma falha. Aqui isso
 * é estrutura, não cuidado: Armazem.guardarEscala é chamado UMA vez, na última
 * linha do caminho feliz, depois de baixar, decifrar e conferir. Todo outro
 * caminho (rede, 401, 403, 404, chave trocada, arquivo estranho, escala que
 * exige uma leitura mais nova que a do widget, falta de espaço) só chama
 * Armazem.guardarFalha, que anota o motivo e não toca na escala guardada. Os
 * testes provam isso com um armazém em memória que já começa com uma escala
 * boa.
 *
 * Quem guarda de verdade (arquivo e preferências privados do app) é o
 * Armazenamento, no lado Android; os textos curtos do widget e os longos da
 * tela vivem aqui no Resultado porque o núcleo não enxerga os recursos do
 * Android, e porque assim um teste confere que todo motivo tem texto.
 */
public final class Sincronia {

    /** Onde a rodada guarda o que baixou ou o motivo de não ter baixado. */
    public interface Armazem {
        /**
         * Guarda a escala decifrada e a hora da sincronia, e limpa a última falha.
         * Se lançar IOException, a escala que já estava guardada tem de continuar intacta.
         */
        void guardarEscala(String escalaJson, long agoraMs) throws IOException;

        /** Anota o motivo da falha. Não mexe na escala guardada. */
        void guardarFalha(Resultado falha, long agoraMs);

        /** Apaga a escala guardada e registra a revogação deste convite. */
        default void revogar(Resultado falha, long agoraMs) {
            guardarFalha(falha, agoraMs);
        }
    }

    /** Mapeia cada equipe de um convite para o respectivo armazém. */
    public interface ArmazemDeEquipes {
        Armazem para(Convite equipe);
    }

    /** Como terminou a rodada, com os textos que o widget (curto) e a tela (longo) mostram. */
    public enum Resultado {
        OK("", "", false),
        SEM_REDE("Sem conexão. Tente mais tarde.",
                "Sem conexão com o GitHub. O widget continua com a última escala e tenta de novo quando a rede voltar.",
                true),
        TOKEN_RECUSADO("Token recusado. Peça convite novo.",
                "O GitHub recusou o token: ele venceu ou foi revogado. Peça um convite novo a quem cuida da escala.",
                false),
        SEM_PERMISSAO("Sem permissão. Peça convite novo.",
                "O token não tem permissão para ler este repositório. Peça um convite novo a quem cuida da escala.",
                false),
        LIMITE("GitHub pediu pausa. Tente depois.",
                "O GitHub pediu uma pausa nos pedidos. O widget tenta de novo em alguns minutos.",
                true),
        NAO_ENCONTRADO("Escala não encontrada. Peça convite novo.",
                "O repositório ou o arquivo da escala não foi encontrado no GitHub. Confira o convite com quem cuida da escala.",
                false),
        CHAVE_TROCADA("Chave trocada. Peça convite novo.",
                "A chave da escala mudou. Peça um convite novo a quem cuida da escala.",
                false),
        CONVITE_REVOGADO("Convite revogado. Peça convite novo.",
                "Este convite foi revogado. O acesso neste aparelho foi encerrado. Peça um convite novo a quem cuida da escala.",
                false),
        ARQUIVO_INVALIDO("Arquivo inválido. Avise quem cuida.",
                "O arquivo da escala no GitHub não está no formato do app. Avise quem cuida da escala.",
                false),
        FORMATO_NOVO("Atualize o app do widget.",
                "A escala foi gravada por uma versão mais nova do app. Atualize o app do widget.",
                false),
        ERRO_DO_GITHUB("GitHub com erro. Tente mais tarde.",
                "O GitHub respondeu com erro. Tente de novo em alguns minutos.",
                true),
        ERRO_AO_GRAVAR("Sem espaço para guardar a escala.",
                "Não foi possível guardar a escala neste aparelho. Libere espaço e atualize de novo.",
                false),
        ERRO_INESPERADO("Erro inesperado. Tente de novo.",
                "Algo inesperado aconteceu ao atualizar a escala. Tente de novo; se continuar, reinstale o app do widget.",
                false);

        /** O texto curto do widget: o que houve e o que fazer, em uma ou duas linhas. */
        public final String curto;
        /** O texto da tela do app. */
        public final String longo;
        /** Se vale pedir ao sistema que tente de novo logo (falhas passageiras). */
        public final boolean tentarDeNovo;

        Resultado(String curto, String longo, boolean tentarDeNovo) {
            this.curto = curto;
            this.longo = longo;
            this.tentarDeNovo = tentarDeNovo;
        }
    }

    private Sincronia() {
    }

    /**
     * Faz uma rodada: baixa, decifra, confere e guarda.
     *
     * @param agoraMs o relógio (epoch ms), por parâmetro para os testes
     * @return OK, ou o motivo de a escala guardada não ter mudado
     */
    public static Resultado executar(Convite convite, GitHub github, Armazem armazem, long agoraMs) {
        String escala;
        try {
            GitHub.Arquivo arquivo = github.ler(convite);
            escala = Cripto.abrirTexto(arquivo.conteudo, Cripto.chaveDe(convite.chave));
            java.util.Map<String, Object> documento = Escala.ler(escala); // confere: JSON, objeto, leitura exigida <= Escala.LEITURA (1). O que passa daqui é guardável.
            if (Escala.conviteRevogado(documento, convite.id)) {
                armazem.revogar(Resultado.CONVITE_REVOGADO, agoraMs);
                return Resultado.CONVITE_REVOGADO;
            }
        } catch (GitHub.ErroDoGitHub e) {
            return falhou(armazem, doGitHub(e.tipo), agoraMs);
        } catch (Cripto.ErroDeCifra e) {
            return falhou(armazem, daCifra(e.motivo), agoraMs);
        } catch (Escala.ErroDeEscala e) {
            return falhou(armazem, e.formatoNovo ? Resultado.FORMATO_NOVO : Resultado.ARQUIVO_INVALIDO, agoraMs);
        } catch (RuntimeException e) {
            // Um defeito nosso não pode derrubar o job nem tocar na escala guardada.
            return falhou(armazem, Resultado.ERRO_INESPERADO, agoraMs);
        }

        try {
            armazem.guardarEscala(escala, agoraMs);
        } catch (IOException e) {
            return falhou(armazem, Resultado.ERRO_AO_GRAVAR, agoraMs);
        }
        return Resultado.OK;
    }

    /**
     * Sincroniza todas as equipes do convite de forma independente.
     *
     * @return OK se todas deram certo; caso contrário a primeira falha transiente (tentarDeNovo)
     *   ou a primeira falha encontrada
     */
    public static Resultado executarTodas(Convite convite, GitHub github, ArmazemDeEquipes armazem, long agoraMs) {
        if (convite == null || armazem == null) {
            return Resultado.ERRO_INESPERADO;
        }
        Resultado primeiraFalha = null;
        Resultado falhaTransiente = null;
        java.util.Set<String> idsRevogados = new java.util.HashSet<>();
        for (Convite equipe : convite.equipes) {
            Resultado resultado = executar(equipe, github, armazem.para(equipe), agoraMs);
            if (resultado == Resultado.CONVITE_REVOGADO && !equipe.id.isEmpty()) {
                idsRevogados.add(equipe.id);
            }
            if (resultado != Resultado.OK) {
                if (primeiraFalha == null) {
                    primeiraFalha = resultado;
                }
                if (falhaTransiente == null && resultado.tentarDeNovo) {
                    falhaTransiente = resultado;
                }
            }
        }
        if (!idsRevogados.isEmpty()) {
            for (Convite equipe : convite.equipes) {
                if (idsRevogados.contains(equipe.id)) {
                    armazem.para(equipe).revogar(Resultado.CONVITE_REVOGADO, agoraMs);
                }
            }
        }
        if (falhaTransiente != null) {
            return falhaTransiente;
        }
        return primeiraFalha != null ? primeiraFalha : Resultado.OK;
    }

    private static Resultado falhou(Armazem armazem, Resultado falha, long agoraMs) {
        armazem.guardarFalha(falha, agoraMs);
        return falha;
    }

    private static Resultado doGitHub(GitHub.Tipo tipo) {
        switch (tipo) {
            case REDE:
                return Resultado.SEM_REDE;
            case TOKEN:
                return Resultado.TOKEN_RECUSADO;
            case PERMISSAO:
                return Resultado.SEM_PERMISSAO;
            case LIMITE:
                return Resultado.LIMITE;
            case NAO_ENCONTRADO:
                return Resultado.NAO_ENCONTRADO;
            default:
                return Resultado.ERRO_DO_GITHUB;
        }
    }

    private static Resultado daCifra(Cripto.Motivo motivo) {
        switch (motivo) {
            case NAO_ABRE:
            case CHAVE_INCOMPLETA:
                return Resultado.CHAVE_TROCADA;
            default:
                return Resultado.ARQUIVO_INVALIDO;
        }
    }
}
