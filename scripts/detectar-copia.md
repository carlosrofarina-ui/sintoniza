# Como detectar cópias do Sintoniza Play

Os builds e a grade publicada levam marcas que não aparecem para quem usa o site, mas sobrevivem a uma cópia
"de arrasto" (salvar página, `wget -r`, copiar o `dist/`, embutir em outro APK). Use-as para **achar** cópias e
**provar** a origem (junto com o histórico do git e as datas de publicação).

## Marcas que existem

| Onde | Marca | Sobrevive a |
|---|---|---|
| Todo JS e CSS do build | comentário `/*! Sintoniza Play — © … CGRFARINA SERVIÇOS, CNPJ 56.307.067/0001-04 … sntz-7f3a9c2e-cgrf build <id> */` | cópia direta, re-hospedagem (minificadores normais mantêm `/*!`) |
| HTML | `<!-- Sintoniza Play © CGRFARINA … sntz-7f3a9c2e-cgrf -->` logo após o `<!DOCTYPE>` | salvar página, `wget` |
| Código executável | o atributo `data-sv="sntz-7f3a9c2e-cgrf:<id>"` em `<html>` (posto por `js/app.js`) | remoção do comentário (a string está *dentro* do código) |
| Grade publicada (`/data/grade.json`) | campos `licenca` e `marca: "sntz-7f3a9c2e-cgrf:<hash dos canais>"` | cópia da grade; o hash diz **de que dia** é a cópia |
| Nomes de arquivo | `js/app-<HASH>.js`, `css/app-<hash>.css` | cópia sem rebuild (os hashes batem com os nossos builds) |
| APK release | `app.sintonizaplay`, certificado de assinatura (SHA-256 em `docs/app-android.md`) | reempacotamento (o certificado muda: prova de que não é nosso) |

Termos únicos para busca (sem ruído na web): **`sntz-7f3a9c2e-cgrf`**, `CGRFARINA SERVIÇOS` + `Sintoniza`.

## Buscas periódicas (mensal, ~10 min)

1. **Código público:** GitHub (`https://github.com/search?q=sntz-7f3a9c2e-cgrf&type=code`), também
   `"Sintoniza Play" "X-Sintoniza-Cliente"`, `"sintoniza:grade"` (chave de localStorage), `"agoraEDepois"`.
   GitLab/Bitbucket/Codeberg: mesma busca. Sourcegraph: `https://sourcegraph.com/search?q=sntz-7f3a9c2e-cgrf`.
2. **Web:** Google/Bing com aspas: `"sntz-7f3a9c2e-cgrf"`, `"Sintoniza Play" -site:sslip.io`, e títulos de
   canais da curadoria (ex.: `"Dev & Código" "Cantigas"` juntos) — uma grade igual em outro domínio é cópia.
3. **Sites que usam o mesmo código** (sem o comentário): PublicWWW (`https://publicwww.com/websites/%22sntz-7f3a9c2e-cgrf%22/`)
   ou buscar pelo nome de arquivo com hash de um build nosso (`app-6C4NZGAT.js` etc., lista em `dist/build.json` de cada versão).
4. **Lojas de apps:** Play Store / APKPure / APKMirror por "Sintoniza", "TV de canais do YouTube"; baixe o APK
   suspeito e rode `unzip -p suspeito.apk 'assets/public/js/*' | grep -o 'sntz-7f3a9c2e-cgrf[^"]*'`
   e `apksigner verify --print-certs suspeito.apk` (certificado diferente do nosso = reempacotado).
5. **Hash de assets:** guarde, a cada publicação, `sha256sum /var/www/sintoniza/js/*.js /var/www/sintoniza/css/*.css`
   (o `build.json` já tem o mapa). Um arquivo com o MESMO sha256 em outro site é cópia byte a byte.

## Achou uma cópia: o que guardar como prova

- URL, data/hora, `curl -sD- <url>` e o arquivo baixado (com `sha256sum`); captura de tela; `archive.org`
  (Save Page Now) da página copiada.
- O commit nosso que gerou aquele build (`git log` no período; o `<id>` do build é o commit curto) e o
  registro de publicação (journal do `sintoniza-monitor`).
- Para a grade: a `marca` da cópia × o `grade.json` do ESTADO naquele dia (o hash dos canais coincide).
- Depois: notificação extrajudicial e, em plataformas, denúncia de violação de direitos autorais
  (GitHub DMCA: https://docs.github.com/pt/site-policy/content-removal-policies/dmca-takedown-policy; Google
  Play: formulário de propriedade intelectual). Ver `docs/protecao.md`.
