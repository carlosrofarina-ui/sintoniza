# Plano: revalidar a grade com a YouTube Data API v3

1. `.gitignore`: `.env`, `.env.local`, `.env.*`.
2. `data/fontes.json`: cada canal da grade passa a ter `fontes[]` (criador, vídeo de exemplo, `channelId` quando conhecido), a partir de `docs/pesquisa-tunegrid.md`.
3. `scripts/montar_grade.py` (TDD, mocks de HTTP):
   - resolver `channelId` via `videos.list` do vídeo de exemplo (1 un./50 IDs); `search.list type=channel` só como último recurso;
   - `channels.list part=contentDetails` → playlist de uploads; `playlistItems.list` (máx. N páginas por criador);
   - `videos.list` em lotes de 50; filtros: público, `embeddable`, `liveBroadcastContent == none`, duração ≥ 60 s;
   - canal kids: vídeos `madeForKids` primeiro;
   - intercalar criadores até ~24 h por canal; sem `revalidar`; `validadoEm` na grade;
   - canal sem vídeos válidos sai da grade; contador de cota estimada.
4. Rodar com a chave real (env), `--validar`, `npm test`, `npm run test:py`; PR com números.
