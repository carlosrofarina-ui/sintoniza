package app.sintonizaplay.widget;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Resumo do canal gravado pelo WebView (js/nativo/widget.js). Java puro (sem Android) para teste local:
 * o widget escolhe o programa no ar e o seguinte só pelos horários, sem rede.
 */
public final class Resumo {
    public static final class Programa {
        public final String titulo;
        public final long inicio, fim;
        public final boolean live;
        public Programa(String titulo, long inicio, long fim, boolean live) {
            this.titulo = titulo; this.inicio = inicio; this.fim = fim; this.live = live;
        }
    }

    public final String canalId, nome, link;
    public final int numero;
    public final List<Programa> programas;

    public Resumo(String canalId, int numero, String nome, String link, List<Programa> programas) {
        this.canalId = canalId; this.numero = numero; this.nome = nome;
        this.link = link; this.programas = Collections.unmodifiableList(new ArrayList<>(programas));
    }

    /** Programa no ar em {@code agora} (o 1º que ainda não acabou), ou null se o resumo venceu. */
    public Programa atual(long agora) { return depoisDe(agora, 0); }

    /** O seguinte ao que está no ar, ou null. */
    public Programa seguinte(long agora) { return depoisDe(agora, 1); }

    /** Quando o widget precisa trocar de programa (fim do atual), ou -1 se não há mais nada no resumo. */
    public long proximaTroca(long agora) {
        Programa p = atual(agora);
        return p == null ? -1 : p.fim;
    }

    /** Progresso do programa no ar, de 0 a 100 (live = 100). */
    public int progresso(long agora) {
        Programa p = atual(agora);
        if (p == null) return 0;
        if (p.live || p.fim <= p.inicio) return 100;
        long feito = Math.max(0, agora - p.inicio);
        return (int) Math.min(100, feito * 100 / (p.fim - p.inicio));
    }

    private Programa depoisDe(long agora, int pular) {
        for (Programa p : programas) {
            if (p.fim > agora) {
                if (pular == 0) return p;
                pular--;
            }
        }
        return null;
    }

    /** Deep link para o canal; aceita só sintoniza://canal/<número ou id> (o resto vira o link pelo número). */
    public String linkSeguro() {
        if (link != null && link.matches("sintoniza://canal/[A-Za-z0-9_-]{1,40}")) return link;
        return "sintoniza://canal/" + numero;
    }
}
