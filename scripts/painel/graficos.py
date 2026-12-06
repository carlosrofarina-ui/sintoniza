"""Gráficos SVG mínimos, sem JS nem estilo inline (CSP do painel). Cores vêm do CSS por classe."""
from html import escape


def _num(v):
    return f"{v:,.0f}".replace(",", ".") if float(v).is_integer() else f"{v:.1f}".replace(".", ",")


def barras(itens, rotulo, classe="", formato=_num):
    """Barras horizontais. itens: [(nome, valor)]; rotulo: descrição acessível do gráfico."""
    if not itens:
        return ""
    maior = max(v for _, v in itens) or 1
    alt_linha, larg, esq = 30, 640, 200
    partes = [f'<svg class="grafico barras {classe}" viewBox="0 0 {larg} {alt_linha * len(itens)}" role="img" '
              f'aria-label="{escape(rotulo)}"><title>{escape(rotulo)}</title>']
    for i, (nome, v) in enumerate(itens):
        y = i * alt_linha
        w = max(2, (larg - esq - 70) * v / maior)
        partes.append(f'<text class="g-rotulo" x="{esq - 10}" y="{y + 20}" text-anchor="end">{escape(str(nome))}</text>'
                      f'<rect class="g-trilho" x="{esq}" y="{y + 8}" width="{larg - esq - 70}" height="14" rx="7"/>'
                      f'<rect class="g-barra" x="{esq}" y="{y + 8}" width="{w:.1f}" height="14" rx="7"/>'
                      f'<text class="g-valor" x="{esq + w + 8:.1f}" y="{y + 20}">{escape(formato(v))}</text>')
    partes.append("</svg>")
    return "".join(partes)


def colunas(serie, rotulo, formato=_num):
    """Colunas por dia. serie: [(dia 'AAAA-MM-DD', valor)]."""
    if not serie:
        return ""
    larg, alt, base = 720, 220, 190
    maior = max(v for _, v in serie) or 1
    passo = larg / len(serie)
    partes = [f'<svg class="grafico colunas" viewBox="-24 0 {larg + 48} {alt}" role="img" aria-label="{escape(rotulo)}">'
              f'<title>{escape(rotulo)}</title>'
              f'<line class="g-eixo" x1="0" y1="{base}" x2="{larg}" y2="{base}"/>']
    for i, (dia, v) in enumerate(serie):
        h = (base - 20) * v / maior
        x = i * passo + passo * 0.18
        partes.append(f'<rect class="g-barra" x="{x:.1f}" y="{base - h:.1f}" width="{passo * 0.64:.1f}" height="{max(h, 0):.1f}" rx="3">'
                      f'<title>{escape(dia[8:10] + "/" + dia[5:7])}: {escape(formato(v))}</title></rect>')
        if i % max(1, len(serie) // 6) == 0 or i == len(serie) - 1:
            partes.append(f'<text class="g-rotulo" x="{x + passo * 0.32:.1f}" y="{alt - 8}" text-anchor="middle">'
                          f'{escape(dia[8:10] + "/" + dia[5:7])}</text>')
    partes.append(f'<text class="g-valor" x="4" y="14">máx. {escape(formato(maior))}</text></svg>')
    return "".join(partes)
