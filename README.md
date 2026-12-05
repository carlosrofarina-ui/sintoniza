# Sintoniza Play

TV ao vivo com canais do YouTube, em PT-BR (ES em breve). Site estático: HTML, CSS e JS puros (ES modules), sem build.

## Rodar localmente
```sh
python3 -m http.server 8080   # abra http://localhost:8080/  (kids: /?modo=kids)
```

## Testes
```sh
npm test          # JS (node --test, sem dependências)
npm run test:py   # Python (unittest)
python3 scripts/montar_grade.py --validar data/grade.json
```

## Como funciona
- **Ao vivo**: `js/agenda.js` calcula `(agora − época) mod duraçãoTotal` e inicia o vídeo no `startSeconds` certo; todos veem o mesmo ponto.
- **Grade**: `data/grade.json`. Para regenerar com a YouTube Data API v3 (só vídeos `embeddable`): `YOUTUBE_API_KEY=... python3 scripts/montar_grade.py` (fontes em `data/fontes.json`). A chave fica em `.env.local` (ignorado pelo git). A grade guarda `validadoEm`; cada canal tem ~24 h de vídeos públicos, incorporáveis, não-live e ≥ 60 s.
- **Cache**: `js/cache.js` guarda a grade no localStorage e checa o ETag com `HEAD`; sem rede, usa a cópia salva. PWA com `sw.js`.
- **Modo kids** (`?modo=kids`): só canais infantis, conforto sensorial, prancha de comunicação com voz (speechSynthesis), saída com pergunta para adultos. Nunca exibe anúncios.
- **i18n**: `i18n/pt-BR.json`; `i18n/es.json` é esqueleto (vazio → cai no PT). Idioma por `?lang=es` ou pelo navegador.
- **Anúncios**: desligados em `config.json`. Ver `docs/anuncios-csp.md`.
- **CSP** estrita sem `unsafe-inline` (`<meta>` + exemplo em `_headers`).

- **Marca e visual**: logo e ícones recriados em SVG próprio (`img/icone.svg`, `img/icone-mono.svg`, `img/logo-horizontal.svg`), PNG 192/512/maskable e apple-touch-icon gerados do SVG. Fontes self-hosted em `fonts/` (Chakra Petch e Manrope, OFL). Microinterações em `js/movimento.js`: luz que segue o cursor, revelação ao rolar, parallax do hero e estática na troca de canal. Tudo isso fica desligado com `prefers-reduced-motion`, no modo kids e com conforto sensorial.
- **Guia em grade (EPG)**: `js/grade-tempo.js` (cálculos puros) + `js/epg.js` (renderização virtualizada, `role="grid"`).

Documentação: `docs/pesquisa-tunegrid.md`, `docs/superpowers/specs/`, `docs/superpowers/plans/`.
