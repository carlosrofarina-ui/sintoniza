# Sintoniza MVP — Design

## Intenção
"TV ligada" para quem não sabe o que assistir: canais temáticos com programação fixa feita de vídeos públicos do YouTube, sincronizada para todos como uma transmissão ao vivo. Público PT-BR (ES depois). Inclui modo kids seguro com conforto sensorial e prancha CAA.

## Metas / Não-metas / Anti-metas
- Metas: site estático, rápido no celular, acessível (WCAG 2.1 AA), CSP estrita, i18n pronto, anúncios reservados porém desligados.
- Não-metas: backend, contas de usuário, hospedagem/publicação, chave do YouTube agora.
- Anti-metas: copiar código/visual do tunegrid; layout shift por anúncios; qualquer anúncio no modo kids; scripts inline.

## Abordagens consideradas
1. **JS puro com ES modules + JSON estático** (escolhida): zero build, testável com `node --test`, CSP `script-src 'self'` simples.
2. Framework leve (Preact/Lit via CDN): mais ergonomia, mas dependência externa e CSP mais larga. Descartada (pedido: sem framework pesado; CDN amplia CSP).
3. Gerar HTML no build (Python): EPG estático fica desatualizado; sincronização precisa de JS de qualquer jeito. Descartada.

## Arquitetura
- `index.html` (sem inline), `css/app.css` (tokens claro/escuro via `prefers-color-scheme` + `data-tema`).
- `js/` módulos puros (testáveis em Node): `agenda.js` (sincronização: `pontoAtual(canal, agora)`, `programacao(canal, inicio, fim)`), `i18n.js`, `cache.js` (localStorage + HEAD/ETag), `config.js`, `favoritos.js`, `kids.js` (CAA, conforto). Módulos de DOM: `app.js`, `player.js` (YouTube IFrame API), `epg.js`, `anuncios.js`.
- Sincronização: época fixa (`grade.epoca`, ISO). `t = ((agora - epoca)/1000) mod duracaoTotal`; percorre episódios até achar o atual e `startSeconds = t - inicioDoEpisodio`. Determinístico → todos veem o mesmo.
- EPG: lista por canal das próximas ~3h derivada da mesma função; no celular vira lista vertical do canal atual + chips de canais.
- `data/grade.json`: `{versao, epoca, categorias[], canais[{id, numero, nome, categoria, idioma, kids, episodios[{videoId, titulo, canal, duracao, embeddable, revalidar}]}]}`.
- `scripts/montar_grade.py`: lê `data/fontes.json`, consulta Data API v3 (`videos.list part=contentDetails,status,snippet`) com `YOUTUBE_API_KEY`, converte ISO8601 → segundos, filtra `status.embeddable`, grava grade. Testes `unittest` com respostas mockadas.
- Modo kids: `?modo=kids` → só canais `kids:true`, conforto sensorial (paleta suave, sem animações, volume limitado), prancha CAA com `speechSynthesis` (pt-BR), saída exige portão parental simples (conta). Anúncios nunca montados.
- Anúncios: `config.json` `ads.enabled=false`, `ads.client=""`; slots com `aspect`/altura fixa reservada (CSS) — não renderizam se desligado ou kids; hidden do leitor de tela quando vazios. CSP para AdSense documentada em `docs/anuncios-csp.md`.
- i18n: `i18n/pt-BR.json` preenchido, `i18n/es.json` esqueleto; idioma por `?lang=` ou `navigator.language`; `data-i18n` attrs.
- CSP via `<meta http-equiv>` + `_headers` exemplo: `default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com; img-src 'self' https://i.ytimg.com data:; style-src 'self'; connect-src 'self'`.
- Extras: favoritos (localStorage), timer de desligar, PWA (manifest + service worker cache-first p/ shell).

## Decisões do builder (minhas)
- Identidade: "Sintoniza", estética de rádio/TV analógica quente — tipografia condensada, acento âmbar/laranja de "sintonia", mostrador de dial no logo (SVG próprio).
- Testes JS: `node --test` sem dependências. Python: `unittest` (pytest ausente).
- Vídeos de exemplo: IDs observados publicamente, `revalidar: true` até rodar o script com chave.
