# Play Store — ficha pronta para envio

| Arquivo | Conteúdo |
|---|---|
| `ficha-pt-BR.md` / `ficha-es-419.md` | título (30), descrição curta (80) e completa (4000) |
| `notas-versao.md` | notas da 1ª versão (500) |
| `seguranca-dos-dados.md` | respostas do formulário Data safety |
| `classificacao-e-publico.md` | questionário IARC, público-alvo e recomendação sobre Famílias |
| `checklist-envio.md` | conta, assinatura, AAB privado, teste fechado (12 × 14 dias), políticas |
| `assets/` | ícone 512, feature graphic 1024x500 (PT/ES), 6 telas de celular 1080x1920, 3 de TV 1920x1080, banner TV 1280x720 |

Regerar as imagens (Playwright; as telas usam o player oficial do YouTube, então precisa de rede):

    node scripts/gerar-play-store.mjs
    CALMO=1 node scripts/gerar-play-store.mjs   # variante assets/calmo/: player em "Sintonizando…", sem vídeo de terceiros

Conferir os limites de caracteres e se os blocos estão fechados (sem navegador; rode antes de colar no Console):

    node scripts/gerar-play-store.mjs --verificar

A arte (feature graphic e banner) usa só a marca própria (`img/logo-horizontal.svg`) e as fontes do projeto.
As screenshots mostram o player oficial com vídeos públicos; antes de enviar, confira se nenhuma tela pegou
um vídeo inadequado para a ficha e rode o script de novo se for preciso.
