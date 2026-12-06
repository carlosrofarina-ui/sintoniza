package app.sintonizaplay.widget;

import static org.junit.Assert.*;

import java.util.Arrays;
import org.junit.Test;

public class ResumoTest {
    private final Resumo r = new Resumo("dev", 301, "Dev", "sintoniza://canal/301", Arrays.asList(
        new Resumo.Programa("A", 0, 600, false),
        new Resumo.Programa("B", 600, 1800, false),
        new Resumo.Programa("C", 1800, 2400, false)));

    @Test public void escolhePeloHorario() {
        assertEquals("A", r.atual(0).titulo);
        assertEquals("B", r.seguinte(0).titulo);
        assertEquals("B", r.atual(600).titulo);
        assertEquals("C", r.seguinte(700).titulo);
        assertNull(r.seguinte(2000));
        assertNull("vencido → \"abra o app\"", r.atual(2400));
    }

    @Test public void trocaNoFimDoPrograma() {
        assertEquals(600, r.proximaTroca(10));
        assertEquals(1800, r.proximaTroca(600));
        assertEquals(-1, r.proximaTroca(5000));
    }

    @Test public void progresso() {
        assertEquals(0, r.progresso(0));
        assertEquals(50, r.progresso(300));
        assertEquals(0, r.progresso(9999));
        Resumo live = new Resumo("ao", 402, "Ao vivo", null, Arrays.asList(new Resumo.Programa("R", 0, 10, true)));
        assertEquals(100, live.progresso(5));
    }

    @Test public void linkSoDoCanal() {
        assertEquals("sintoniza://canal/301", r.linkSeguro());
        assertEquals("sintoniza://canal/7", new Resumo("x", 7, "X", "https://mal.example/", Arrays.<Resumo.Programa>asList()).linkSeguro());
        assertEquals("sintoniza://canal/7", new Resumo("x", 7, "X", null, Arrays.<Resumo.Programa>asList()).linkSeguro());
    }
}
