# Painel de audiência e erros (coletor próprio)

Um serviço Python só com stdlib (`scripts/painel/`), sem dependências, com duas portas locais:

| Porta | O quê | Quem acessa |
|---|---|---|
| `127.0.0.1:8791` | coletor `POST /api/evento` (e `GET /api/saude` → 204) | Caddy do site, em `/api/evento` |
| `127.0.0.1:8791` | `GET /api/anuncios` (config pública de anúncios, cache 60 s) | Caddy do site, em `/api/anuncios` |
| `127.0.0.1:8792` | painel admin (login) | `tailscale serve` em https://carlos.tail2be5ab.ts.net:8443 (só na tailnet) |

As portas 8787/8788 já estavam em uso na VPS, por isso 8791/8792.

## Privacidade (LGPD simples)

- O cliente (`js/audiencia.js`) envia por `sendBeacon` em `text/plain` só `{tipo, canal, plataforma, idioma, codigo?}`.
  Com **Do Not Track** ou **GPC** ligados, não envia nada. Sem cookies e sem id.
- O coletor valida com rigor: rejeita campo desconhecido, canal fora da grade publicada, tipo, plataforma,
  idioma ou código fora da lista, e corpo acima de 512 B. Cada evento vira **+1** em
  `agregados(hora UTC, tipo, canal, plataforma, idioma, codigo)` no SQLite `/var/lib/sintoniza/audiencia.db`.
  Não há tabela de eventos brutos nem coluna de IP, UA ou cookie.
- Limite de taxa: 60 eventos/min por IP, **só em memória**, esquecido a cada minuto. O serviço não faz log
  de acesso e o Caddy usa `log_skip` em `/api/evento`, que também remove Cookie, User-Agent e Referer.
- Retenção: os agregados com mais de 13 meses (396 dias) são apagados, no máximo uma vez por hora.
- Tipos: `sintonia` (troca de canal), `tempo_assistido` (1 bloco = 1 minuto tocando),
  `erro_player` (códigos 2/5/100/101/150), `offline` (enviado quando a conexão volta), `app_aberto` (só no app).
- "Pessoas assistindo agora" = minutos assistidos na hora corrente ÷ minutos decorridos da hora
  (espectadores médios). Sem id não dá para contar pessoas únicas, e isso é proposital.

## Painel

- Seções: **Agora** (canais como no dial, com nível de sinal), **Por canal e dia** (30/90 dias),
  **Plataformas**, **Top canais** (7 dias) e **Erros** (canal × código, para a moderação).
- Gráficos em SVG gerados no servidor. Sem JS, CSP `default-src 'none'; style-src 'self'; font-src 'self'…`.
  Tema claro/escuro pelo sistema e axe WCAG 2.1 AA sem violações (`node tests/painel-ui.mjs`, que também tira as capturas).
- Login: um usuário, senha com **scrypt** (stdlib), cookie de sessão `__Host-sp_sessao`
  (HttpOnly, Secure, SameSite=Strict) válido por 12 h, CSRF por sessão em todo POST (inclusive "Sair")
  e double-submit no formulário de login. Depois de 5 senhas erradas em 15 min, o IP fica bloqueado.
- **Extensível** (item 34, anúncios): `registrar_pagina(slug, titulo, get, post)` em
  `scripts/painel/servico.py`. `get(ctx, consulta)` devolve HTML e `post(ctx, form)` recebe o formulário
  **com CSRF já conferido**. O menu inclui a página automaticamente. Nos formulários, use
  `<input type="hidden" name="csrf" value="…">` com `ctx.sessoes.csrf(token)`. O `layout()` já faz isso no "Sair".

## Como está aplicado (2026-12-06)

- `sintoniza-painel.service` ativo (unit de `deploy/systemd/`).
- Caddy: trecho (1) de `deploy/caddy/painel.caddy` no bloco do site, por ora só com `/api/evento`.
- Painel na tailnet **sem Caddy**: `tailscale serve --bg --https=8443 http://127.0.0.1:8792`, em
  https://carlos.tail2be5ab.ts.net:8443, com certificado da Tailscale. Não precisou mexer no tailscaled.
  Conferir com `tailscale serve status`; desligar com `tailscale serve --https=8443 off`.
  Os blocos 2a/2b do `painel.caddy` ficam só como alternativa.

## Anúncios (item 34)

Página **Anúncios** do painel: tem a chave geral, as redes AdSense, Amazon, AdMob (só no app) e
"outra" (só de `scripts/painel/snippets-aprovados.json`), e a escolha da rede de cada espaço
(`player`, `guia`). Os IDs são validados pelo formato. Ao publicar, a config vai para
`/var/lib/sintoniza/anuncios.json` e cada alteração entra em `/var/lib/sintoniza/anuncios-log.jsonl`
(quem/quando/o quê). O site e o app leem a config em `GET /api/anuncios` (servido pelo coletor, cache
de 60 s). **Nada é escrito em `/var/www`**, e a unit systemd continua como está. A CSP de cada rede
e o passo a passo para ligar estão em `docs/anuncios-csp.md`.

## O que aplicar no servidor (passo a passo, como root)

```sh
# 0) código atualizado (o checkout que os timers usam)
cd /root/sintoniza && git pull --ff-only

# 1) senha do admin: texto em /root/.sintoniza-admin-senha (600); hash em /var/lib/sintoniza/painel-admin.json (600)
cd /root/sintoniza/scripts && python3 -m painel.servico --gerar-senha
cat /root/.sintoniza-admin-senha            # usuário admin + senha (não colar em lugar nenhum)

# 2) serviço
cp /root/sintoniza/deploy/systemd/sintoniza-painel.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now sintoniza-painel
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8791/api/saude      # 204

# 3) Caddy: trecho (1) de deploy/caddy/painel.caddy dentro de `sintoniza.38.49.216.109.sslip.io { … }`
cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak-painel-$(date +%Y%m%d-%H%M%S)
caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
#    painel só na tailnet (o que está em uso):
tailscale serve --bg --https=8443 http://127.0.0.1:8792

# 4) conferir
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Content-Type: text/plain' \
  --data '{"tipo":"sintonia","canal":"cantigas","plataforma":"site","idioma":"pt-BR"}' \
  https://sintoniza.38.49.216.109.sslip.io/api/evento                         # 204
curl -s -o /dev/null -w '%{http_code}\n' -X POST --data '{"tipo":"x"}' \
  https://sintoniza.38.49.216.109.sslip.io/api/evento                         # 400
ss -ltn | grep -E ':(8791|8792)'    # só em 127.0.0.1
tailscale serve status                # 8443 → 127.0.0.1:8792
# num aparelho da tailnet: https://carlos.tail2be5ab.ts.net:8443  → tela de login
```

O app (variante local) passa a enviar para `https://sintoniza.38.49.216.109.sslip.io/api/evento`
(`SERVIDOR_PADRAO`, via `app/scripts/copiar-site.mjs`) a partir do próximo APK gerado na main.

Para rodar localmente com dados fictícios: `cd scripts && python3 -m painel.demo /tmp/x 18788`
(usuário `demo`, senha `demo-sintoniza`).
