# Proteção contra cópia: camadas, limites e o que fazer

**Resumo honesto:** código que roda no navegador **não pode ser escondido**: o navegador precisa receber o
JavaScript para executá-lo, e qualquer pessoa pode baixá-lo. O que dá para fazer é **(1) encarecer** a cópia
(código minificado, sem fontes legíveis, dados com limite de acesso), **(2) marcar** tudo para **detectar e
provar** cópias, e **(3) ter base legal** (licença, registro, termos) para agir. O maior buraco hoje não é
técnico: **o repositório é público**, com o código-fonte legível e o histórico inteiro.

## Camadas

| Camada | O que faz | Protege contra | NÃO protege contra |
|---|---|---|---|
| Build de produção (`scripts/build.mjs` → `dist/`) | JS em bundle minificado (nomes locais trocados por letras), CSS minificado, nomes com hash, sem source maps, sem os módulos soltos | leitura casual; "copiar a pasta js/ e editar"; reaproveitar módulos isolados | quem formata o bundle (prettier) e lê com paciência; cópia do site inteiro como está |
| Licença no código (`/*! … CGRFARINA … */`, `LICENSE`) | aviso de titularidade em todo arquivo de build e no HTML | alegação de "não sabia"; base para notificação/DMCA | quem apaga o comentário (mas veja a marca abaixo) |
| Marca/canary (`sntz-7f3a9c2e-cgrf`, `data-sv` no `<html>`, `marca` na grade) | identificadores únicos que sobrevivem à cópia | **detectar** e **provar** cópias (`scripts/detectar-copia.md`) | quem conhece e remove todas as marcas (raro: copiadores não leem o código) |
| Grade: rate limit + cabeçalho (`deploy/caddy/protecao.caddy`) | 120 pedidos/min por IP em `/data/*.json`, 300 em `/api/*`; fase 2 exige `X-Sintoniza-Cliente` | raspagem em massa e robôs/curl ingênuos; indexação da grade (`X-Robots-Tag`) | alguém que abre o DevTools e copia o cabeçalho (não é segredo); cópia manual de uma grade |
| Android: R8 (`minifyEnabled` + `shrinkResources`) | encolhe e ofusca o Java (classes/métodos renomeados), remove código e recursos sem uso | leitura do Java com jadx/apktool | os assets web do APK (são o mesmo `dist/` minificado) |
| Android: `chrome://inspect` desligado no release | o WebView do APK publicado não aceita depuração remota | inspeção/edição ao vivo do app instalado | extrair o APK e ler os assets |
| Assinatura do APK | certificado próprio (keystore fora do repo) | APK reempacotado se passar por "oficial" (o certificado muda) | — |

### Números do build (este PR)

| | Fonte (repo) | `dist/` | gzip fonte → dist |
|---|---|---|---|
| JS | 182 KB em 45 módulos | 101 KB em 7 arquivos | 55 KB → 34 KB |
| CSS | 79 KB | 66 KB | 18 KB → 14 KB |
| Home no celular (sem cache, sem YouTube) | 336 KB, 64 pedidos | 233 KB, 23 pedidos | — |
| LCP celular (4x CPU, 4G lenta, mediana de 5) | ~1,17 s | ~1,23 s (igual, dentro do ruído) | — |

O LCP não muda porque o maior elemento é texto pintado antes do JS; o ganho é em bytes e em pedidos
(`scripts/medir-lcp.mjs <url>`). Ofuscação além da minificação (strings embaralhadas, *control flow
flattening*) **não** foi usada: custa desempenho (CPU de celular fraco e TV), quebra a depuração de erros
reais e é desfeita por ferramentas públicas em minutos; o ganho real de proteção é pequeno.

### Build

- `npm run build` gera `dist/` (≈ 0,2 s). `npm run serve:dist` serve o build na porta 8080.
- `deploy/publicar.sh` constrói e publica **só** o `dist/` (se o build falhar, mantém a casca publicada e
  continua atualizando a grade). O `sw.js` continua carimbado pelo `scripts/carimbar_sw.py` no destino; como o
  build é determinístico (id = commit da última mudança no código), publicações só de grade não mudam o SW.
- O app (`app/scripts/copiar-site.mjs`) usa o mesmo build.
- CI: job `dist` do workflow Testes roda os testes de navegador (anúncios, verificar-ui, player-limpo,
  recursos, busca, app TV, compartilhar) contra o `dist/`.
- Android: o release usa R8 (minify + shrinkResources; regras em `app/android/app/proguard-rules.pro` para o
  Capacitor, os plugins próprios — TravaTela, Widget — e o widget) e desliga a inspeção do WebView
  (`BuildConfig.WEBVIEW_DEPURAVEL`). O smoke nativo roda no debug **e** num release com R8 (chave de debug,
  `-Psmoke`, nunca publicado). **O mapping do R8 não é publicado em lugar nenhum:**
  nem como artefato do Actions, nem no pré-release (que leva só o APK; o AAB embute o mapping em
  `BUNDLE-METADATA/…/proguard.map` e por isso também não é publicado). Com o repositório público,
  qualquer usuário do GitHub baixa artefatos e releases, e o mapping desfaz a ofuscação.
  `deploy/publicar-apk.sh` usa só o APK e não precisa dele.

### Mapping do R8 e Play Console (quando houver)

O mapping só serve para ler stack traces de crashes do app ofuscado. Quando houver Play Console:

1. Gere o AAB num build **local/privado** (`cd app/android && ./gradlew bundleRelease` com a keystore oficial
   pelas variáveis de ambiente, como no CI) ou num workflow com artefato de **retenção mínima**
   (`retention-days: 1`) **só depois que o repositório voltar a privado**.
2. Envie o AAB ao Console: o Console lê o mapping embutido e desofusca os crashes no Android vitals.
   Se for enviar um APK, suba o `app/build/outputs/mapping/release/mapping.txt` daquele mesmo build em
   "App bundle explorer → Downloads → ReTrace mapping file".
3. Guarde o mapping de cada versão publicada fora do GitHub (ex.: `/root/.sintoniza-keys/mappings/<versão>.txt`
   no servidor, junto da keystore, nunca no repositório). Sem ele, crashes antigos não são legíveis.

## Servidor (o dono aplica; nada disso foi feito pelo PR)

1. Depois do merge, no servidor:
   ```sh
   cd /root/sintoniza && git pull && npm ci --no-audit --no-fund   # instala o esbuild (devDependency)
   node scripts/build.mjs && ls dist/js                                             # confere o build
   systemctl start sintoniza-monitor.service   # ou espere o timer; journalctl -u sintoniza-monitor -n 30
   curl -s https://sintoniza.38.49.216.109.sslip.io/ | grep -o 'js/app-[A-Z0-9]*\.js'
   curl -s https://sintoniza.38.49.216.109.sslip.io/data/grade.json | head -c 300   # tem "licenca" e "marca"
   ```
   (o nome da unit/timer é o de `deploy/systemd/`; o `npm ci` precisa rodar de novo quando o
   `package-lock.json` mudar.)
2. Rate limit (Caddy): `caddy add-package github.com/mholt/caddy-ratelimit` (troca o binário; faça backup
   antes: `cp $(which caddy) /root/caddy.bak`), depois os trechos (A) e (B) de `deploy/caddy/protecao.caddy`,
   `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`. Teste:
   `for i in $(seq 130); do curl -so /dev/null -w '%{http_code}\n' https://…/data/grade.json; done | sort | uniq -c`
   → ~120 × 200 e o resto 429.
3. **Fase 2** (cabeçalho obrigatório na grade): só quando o APK com este build estiver nas mãos dos usuários
   (o APK antigo, variante local, não manda o cabeçalho e ficaria sem grade nova — continua com a cópia
   embutida). Descomente o trecho (C). A grade em espanhol (`/data/grade-es.json`) também é pedida por `js/cache.js`
   (mesmo cabeçalho) e já está no `path`.

## O que o dono deve fazer (fora do código)

1. **Tornar o repositório privado.** Hoje ele está público por causa da cota grátis do GitHub Actions
   (repositórios privados têm 2.000 min/mês no plano Free; o CI deste projeto usa bem mais por causa do
   emulador). Opções: (a) plano Pro/Team (US$ 4/usuário/mês, 3.000 min), (b) runner próprio no VPS só para os
   jobs pesados (o emulador precisa de KVM, que o VPS tem), (c) reduzir o CI (emulador só na main). Enquanto
   for público, **todo o código-fonte legível e o histórico estão expostos**; as camadas acima protegem o que
   está publicado, não o repositório. Ao tornar privado, considere que forks e clones já feitos continuam existindo.
2. **Registro no INPI** do programa de computador (Lei 9.609/1998): pedido online (e-Software), com o
   hash (SHA-512) do código-fonte de uma versão; dá data certa de autoria. Custo: GRU de algumas centenas de
   reais (verifique a tabela vigente). Registre também a **marca** "Sintoniza Play" (classe 38/41) se for usar
   comercialmente.
3. **Termos de uso**: `termos.html` deve dizer que o código, o design e a grade (curadoria) são protegidos e
   que é proibido copiar, raspar (scraping) ou reutilizar a grade e o app. Isso dá base para bloquear e
   notificar quem raspa. (Não alterei `termos.html` neste PR: o texto jurídico é decisão do dono; sugestão
   de cláusula abaixo.)
4. Guardar a cada versão o `dist/build.json` e o `sha256sum` dos assets (prova de anterioridade), e rodar a
   rotina de `scripts/detectar-copia.md` uma vez por mês.

Sugestão de cláusula para os termos:

> O Sintoniza Play — incluindo seu código, design, textos e a seleção e organização dos canais e da grade de
> programação — é protegido pela legislação de direitos autorais e de programas de computador e pertence a
> CGRFARINA SERVIÇOS, CNPJ 56.307.067/0001-04. É proibido copiar, reproduzir, distribuir, descompilar ou
> extrair de forma automatizada (scraping) o conteúdo, a grade ou o código, no todo ou em parte, sem autorização
> por escrito.
