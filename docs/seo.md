# SEO (roadmap v3)

## O que entra no ar

**Gerado no publicar** (`deploy/publicar.sh`, nos dois modos, normal e `site`; sem rede, sem YouTube API):
- `scripts/gerar-sitemap.mjs` roda por último, depois de todo gerador de páginas. Ele grava no destino:
  - **`sitemap.xml`**, com `/`, `/es/`, termos, privacidade e criadores (PT e ES, com `xhtml:link` hreflang entre os pares), mais `/en/` (grupo da home com pt-BR/es/en/x-default) e toda `/c/<id>/`, `/es/c/<id>/` e `/en/c/<id>/`. Toda `/p/<id>/`, `/es/p/<id>/` e `/en/p/<id>/` que existir entra sozinha (páginas por programa, `scripts/gerar-programas.mjs`). Pasta sem `index.html` fica fora.
  - **`robots.txt`**: `Disallow: /data/` e `/api/`, mais `Sitemap:` absoluto.
- Os dois arquivos estão em `deploy/rsync-excluir.txt`, então o `--delete` não os apaga entre publicações.

**Dados estruturados (schema.org, JSON-LD):**
- Home (`index.html`): `WebSite` mais `Organization`, com `legalName` CGRFARINA SERVIÇOS, CNPJ em `taxID` e logo.
- `/c/<id>/`, `/es/c/<id>/` e `/en/c/<id>/`: `TelevisionChannel`, com número e nome, que `providesBroadcastService` → `BroadcastService` (idioma e emissora).

**hreflang absolutos:**
- Home, `/es/` e `/en/`: pt-BR `/`, es `/es/`, en `/en/`, x-default `/` (convenção do PR do EN).
- Termos, privacidade e criadores: pt-BR e es (não há versão EN dessas páginas).
- `/c/`: a própria página.

O Lighthouse reprova hreflang com URL relativa (era o caso das páginas legais).

**Descrição (`meta description`)** nas 6 páginas legais e de criadores, no idioma de cada uma.

**Texto de link:** o "Saiba mais" / "Más información" / "Learn more" do aviso de consentimento virou "Saiba mais sobre privacidade" / "Más información sobre privacidad" / "Learn more about privacy". O Lighthouse reprova link com texto genérico.

## CSP

O JSON-LD vai em `<script type="application/ld+json">` inline e **não exige mudar a CSP**: com um `type` que não é JavaScript, o navegador trata o bloco como dados e não o executa, então `script-src` (sem `unsafe-inline`) não se aplica. Conferido no Chromium: nenhuma violação de CSP em `/`, `/?lang=es`, `/?lang=en`, `/c/kids/`, `/es/c/futbol-es/`, `/en/c/documentaries-en/`, `/es/`, `/en/`, termos e términos. O `<` dentro do JSON sai como `<`, então um nome de canal não consegue fechar o `<script>`. Fora o JSON-LD, as páginas `/c/` continuam sem nenhum script (teste em `tests/compartilhar.test.mjs`).

## URL pública

hreflang e JSON-LD precisam de URL absoluta, então o HTML versionado usa a base padrão (`BASE_PADRAO` em `scripts/seo.mjs`). Se `SINTONIZA_URL_PUBLICA` for outra, `gerar-sitemap.mjs` reescreve essa base nas páginas da raiz do destino.

## Validação

- `tests/seo.test.mjs`: sitemap (protocolo, pares, `/p/` opcional), robots, JSON-LD (JSON válido, `@context`, tipos, URLs absolutas, escape), hreflang e descrições.
- `scripts/validar-schema.mjs`: confere cada `@type` e cada propriedade contra o vocabulário oficial do schema.org (baixe `schemaorg-current-https.jsonld`), inclusive o domínio com herança. Nas 49 páginas geradas (home mais 29 `/c/`, 14 `/es/c/` e 5 `/en/c/`): 146 objetos, 0 erros. A primeira versão tinha `inLanguage` em `TelevisionChannel`, propriedade que o tipo não aceita; foi removido.
- `sitemap.xml` analisado como XML. Com as grades do repositório e as páginas por programa: 4 991 URLs, 448 KB (limite do protocolo: 50 000 URLs ou 50 MB).
  - Canais: 29 `/c/`, 14 `/es/c/` e 5 `/en/c/`.
  - Programas: 2 971 `/p/`, 1 695 `/es/p/` e 268 `/en/p/`.

## Lighthouse SEO (celular)

| Página | Antes (publicado, 07/12) | Depois (build local com páginas geradas) |
|---|---|---|
| `/` | 100 | 100 |
| `/?lang=es` | 90 (link-text) | **100** |
| `/es/` | 90 (link-text) | **100** |
| `/c/kids/` | 100 | 100 |
| `/termos.html` | 80 (meta-description, hreflang) | **100** |
| `/terminos.html` | 80 (meta-description, hreflang) | **100** |
| `/privacidad.html`, `/creadores.html` | — | 100 |
| `/?lang=en`, `/en/`, `/en/c/documentaries-en/` | — | 100 |

Antes, `robots.txt` e `sitemap.xml` davam 404 no publicado.
