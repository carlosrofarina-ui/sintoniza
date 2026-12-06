"""Página "Anúncios" do painel: liga/desliga global, por rede e por espaço; mostra a CSP a aplicar e o histórico."""
from html import escape

from .anuncios import ESPACOS, NOMES, REDES_WEB, csp_necessaria, validar_form

ROTULO_ESPACO = {"player": ("Abaixo do player", "728×90 no computador, 320×100 no celular; sempre a 2 rem do vídeo"),
                 "guia": ("No guia de programação", "300×250, entre as linhas do guia")}


def _chave(nome, rotulo, marcado, dica=""):
    d = f'<span class="dica">{escape(dica)}</span>' if dica else ""
    return (f'<label class="chave"><input type="checkbox" role="switch" name="{nome}" value="1"{" checked" if marcado else ""}>'
            f'<span class="chave-trilho" aria-hidden="true"></span><span class="chave-texto">{escape(rotulo)}{d}</span></label>')


def _campo(nome, rotulo, valor, exemplo, padrao=""):
    p = f' pattern="{padrao}"' if padrao else ""
    return (f'<label class="campo">{escape(rotulo)}<input name="{nome}" value="{escape(valor)}" '
            f'placeholder="{escape(exemplo)}" spellcheck="false" autocomplete="off"{p}></label>')


def _form_de(cfg):
    r = cfg["redes"]
    f = {"ligado": cfg["ligado"],
         "adsense_ligada": r["adsense"]["ligada"], "adsense_client": r["adsense"]["client"], "adsense_cmp": r["adsense"]["cmp"],
         "amazon_ligada": r["amazon"]["ligada"], "amazon_tag": r["amazon"]["tag"], "amazon_onelink": r["amazon"]["onelink"],
         "admob_ligada": r["admob"]["ligada"], "admob_app_id": r["admob"]["app_id"], "admob_banner": r["admob"]["banner"],
         "outra_ligada": r["outra"]["ligada"], "outra_snippet": r["outra"]["snippet"]}
    for e in ESPACOS:
        f[f"adsense_slot_{e}"] = r["adsense"]["slots"][e]
        f[f"espaco_{e}"] = cfg["espacos"][e]
    return f


def get(ctx, q, estado=None):
    arm = ctx.anuncios
    cfg = arm.atual()
    f = _form_de(cfg)
    if estado and estado.get("form"):  # reexibe o que foi digitado, com os erros
        bruto = estado["form"]
        f = {k: (bruto.get(k, "") in ("1", "on")) if isinstance(v, bool) else bruto.get(k, "") for k, v in f.items()}
    partes = []
    if estado and estado.get("erros"):
        itens = "".join(f"<li>{escape(e)}</li>" for e in estado["erros"])
        partes.append(f'<div class="aviso aviso-erro" role="alert"><p>Nada foi publicado. Corrija:</p><ul>{itens}</ul></div>')
    elif "salvo" in q:
        partes.append('<p class="aviso aviso-ok" role="status">Alterações publicadas. O site passa a usá-las em até 1 minuto.</p>')

    estado_txt = ("Ligado: os espaços abaixo recebem anúncio fora do modo infantil e fora de canais infantis."
                  if cfg["ligado"] else "Desligado: nenhum script de anúncio é carregado no site nem no app.")
    partes.append(f'<p class="estado-geral {"on" if cfg["ligado"] else "off"}">{escape(estado_txt)}</p>')

    csrf = escape(estado.get("csrf", "") if estado else "")
    h = [f'<form method="post" action="/anuncios" class="anuncios"><input type="hidden" name="csrf" value="{csrf}">']
    h.append('<fieldset class="bloco"><legend>Geral</legend>'
             + _chave("ligado", "Mostrar anúncios", f["ligado"], "Chave mestra: desligada, nada de anúncio carrega, mesmo com redes ligadas.")
             + '<p class="regra">Nunca há anúncio no modo infantil, em canal infantil nem sobre ou junto ao player.</p></fieldset>')

    opcoes = lambda atual: '<option value="">Vazio</option>' + "".join(
        f'<option value="{r}"{" selected" if r == atual else ""}>{NOMES[r]}</option>' for r in REDES_WEB)
    esp = "".join(f'<label class="campo espaco">{escape(ROTULO_ESPACO[e][0])}<span class="dica">{escape(ROTULO_ESPACO[e][1])}</span>'
                  f'<select name="espaco_{e}">{opcoes(f[f"espaco_{e}"])}</select></label>' for e in ESPACOS)
    h.append(f'<fieldset class="bloco"><legend>Espaços do site</legend><div class="grade-2">{esp}</div></fieldset>')

    h.append('<fieldset class="bloco rede"><legend>AdSense</legend>'
             + _chave("adsense_ligada", "Ligar AdSense", f["adsense_ligada"])
             + '<div class="grade-2">' + _campo("adsense_client", "ID do editor", f["adsense_client"], "ca-pub-0000000000000000")
             + "".join(_campo(f"adsense_slot_{e}", f"Bloco: {ROTULO_ESPACO[e][0].lower()}", f[f"adsense_slot_{e}"], "1234567890") for e in ESPACOS)
             + '</div>' + _chave("adsense_cmp", "Usar a mensagem de consentimento do Google (CMP certificada)", f["adsense_cmp"],
                                  "Desligada, o site mostra o próprio aviso: sem aceite, só anúncios não personalizados.")
             + '</fieldset>')
    h.append('<fieldset class="bloco rede"><legend>Amazon Associados</legend>'
             + _chave("amazon_ligada", "Ligar Amazon", f["amazon_ligada"], "No espaço vira um link de afiliado, sem script.")
             + '<div class="grade-2">' + _campo("amazon_tag", "Tag de associado", f["amazon_tag"], "sintoniza-20") + '</div>'
             + _chave("amazon_onelink", "OneLink (direciona para a Amazon do país do visitante)", f["amazon_onelink"])
             + '</fieldset>')
    h.append('<fieldset class="bloco rede"><legend>AdMob (só no app Android)</legend>'
             + _chave("admob_ligada", "Ligar AdMob", f["admob_ligada"], "Só funciona num APK com o plugin AdMob instalado (docs/anuncios-csp.md).")
             + '<div class="grade-2">' + _campo("admob_app_id", "ID do app", f["admob_app_id"], "ca-app-pub-0000000000000000~0000000000")
             + _campo("admob_banner", "Bloco de banner", f["admob_banner"], "ca-app-pub-0000000000000000/0000000000") + '</div></fieldset>')
    snips = ctx.anuncios.snippets
    if snips:
        ops = '<option value="">Nenhum</option>' + "".join(
            f'<option value="{escape(s["id"])}"{" selected" if s["id"] == f["outra_snippet"] else ""}>{escape(s["nome"])}</option>' for s in snips)
        sel = f'<label class="campo">Snippet aprovado<select name="outra_snippet">{ops}</select></label>'
    else:
        sel = ('<p class="dica">Nenhum snippet aprovado ainda. Para incluir uma rede, ela entra revisada em '
               '<code>scripts/painel/snippets-aprovados.json</code> (com a CSP dela) num PR.</p>'
               '<input type="hidden" name="outra_snippet" value="">')
    h.append('<fieldset class="bloco rede"><legend>Outra rede</legend>'
             + _chave("outra_ligada", "Ligar outra rede", f["outra_ligada"]) + sel + '</fieldset>')
    h.append('<div class="acoes"><button type="submit">Publicar alterações</button></div></form>')
    partes.append("".join(h))

    csp = csp_necessaria(cfg, snips)
    if csp:
        linhas = "\n".join(f"{k}: {' '.join(v)}" for k, v in csp.items())
        partes.append('<section class="bloco csp"><h2>CSP a aplicar no Caddy</h2><p>Some estas origens às diretivas do cabeçalho '
                      '<code>Content-Security-Policy</code> do site (passo a passo em <code>docs/anuncios-csp.md</code>). '
                      f'Sem isso, o navegador bloqueia os anúncios ligados.</p><pre>{escape(linhas)}</pre></section>')

    hist = arm.historico()
    if hist:
        linhas = "".join(
            f'<tr><td>{escape(x["quando"].replace("T", " ")[:16])}</td><td>{escape(x["quem"])}</td><td>'
            + escape("; ".join(f'{m["campo"]}: {m["de"]!s} → {m["para"]!s}' for m in x["mudancas"][:6]))
            + ("…" if len(x["mudancas"]) > 6 else "") + "</td></tr>" for x in hist)
        partes.append('<section><h2>Últimas alterações</h2><table><caption>Quem mudou o quê (UTC)</caption><thead><tr>'
                      f'<th scope="col">Quando</th><th scope="col">Quem</th><th scope="col">O quê</th></tr></thead><tbody>{linhas}</tbody></table></section>')
    return "".join(partes)


def post(ctx, form, usuario):
    cfg, erros = validar_form(form, ctx.anuncios.snippets)
    if erros:
        return erros
    ctx.anuncios.salvar(cfg, usuario)
    return []
