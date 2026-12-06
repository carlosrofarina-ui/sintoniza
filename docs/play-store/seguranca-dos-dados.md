# Segurança dos dados (Data safety) — respostas para o Play Console

Base: o código atual (`js/audiencia.js`, `scripts/painel/`, `js/nativo/`, `js/recursos/perfis-kids*`) e
`docs/painel.md`. **Revise se algo mudar** (anúncios, login, novo SDK). Referência:
https://support.google.com/googleplay/android-developer/answer/10787469

## O que sai do aparelho

| Dado | Quando | Para onde | Guardado como |
|---|---|---|---|
| Evento de audiência `{tipo, canal, plataforma, idioma}` (`sintonia`, `tempo_assistido`, `app_aberto`) | uso normal; **nada** com Não rastrear/GPC ligado, **nada no modo infantil nem sobre canais infantis** | nosso coletor (`/api/evento`) | +1 num contador por hora/canal/plataforma/idioma; sem tabela de eventos, sem IP, UA, cookie ou id; apagado após 13 meses |
| Código de erro do player do YouTube `{tipo: erro, canal, codigo}` | quando um vídeo falha (fora do modo infantil e de canais infantis) | nosso coletor | contador por canal × código (moderação automática da grade) |
| Pedido da grade/config/anúncios (`/data/grade*.json`, `/api/anuncios`) | ao abrir | nosso servidor | não é guardado (sem log de acesso nesses caminhos) |
| Vídeos | ao assistir | YouTube (player oficial, `youtube-nocookie`) | regido pela política do Google/YouTube |

O IP passa pela conexão (inevitável) e é usado **só em memória** para o limite de 60 eventos/min, esquecido a
cada minuto; não é gravado.

**Fica só no aparelho (não declarar):** favoritos, lembretes e notificações locais, perfis infantis (idade,
tempo de tela, hora de dormir), canal anterior/último canal, idioma, tema, resumo do widget
(SharedPreferences), escolha de consentimento de anúncios.

**Modo infantil:** com o modo infantil ligado, o app não envia **nenhum** evento (nem audiência, nem erro do
player, nem `app_aberto`), e canais infantis nunca são medidos, em qualquer modo (`js/audiencia.js`).

## Respostas sugeridas

**1. O app coleta ou compartilha algum dos tipos de dados obrigatórios?** → **Sim** (por causa da audiência
anônima e dos códigos de erro; o Google não isenta dados "anônimos" ou agregados, só os processados de forma
efêmera, e nossos contadores são guardados).

**2. Todos os dados coletados são criptografados em trânsito?** → **Sim** (HTTPS no site e no app; o app só fala
com `https://sintoniza.38.49.216.109.sslip.io`).

**3. Os usuários podem pedir a exclusão dos dados?** → **Não há dados vinculados ao usuário para excluir.**
Marque a opção que diz que os dados não são vinculados a uma conta/identidade. Explique na política de
privacidade que os contadores são anônimos e agregados (não dá para achar "os seus") e que Não rastrear/GPC
impede o envio. (Não há criação de conta no app, então o requisito de exclusão de conta não se aplica.)

**4. Tipos de dados coletados:**

| Categoria → tipo | Coletado | Compartilhado | Processado de forma efêmera | Obrigatório ou opcional | Finalidade |
|---|---|---|---|---|---|
| Atividade no app → **Interações no app** (canal sintonizado, tempo assistido, app aberto) | Sim | Não | Não | Opcional (Não rastrear/GPC desliga) — se o Console não aceitar esse critério, marque "obrigatório" | Análise (analytics) |
| Informações e desempenho do app → **Diagnóstico** (código de erro do player por canal) | Sim | Não | Não | Opcional (idem) | Funcionalidade do app (pular/moderar vídeos que falham), análise |

Para cada um: **não vinculado à identidade do usuário**; não usado para publicidade nem para personalização.

**Não marcar:** localização, informações pessoais, financeiras, saúde, mensagens, fotos/vídeos, áudio,
arquivos, agenda, contatos, histórico de navegação na web, IDs do dispositivo ou outros IDs (não usamos
Advertising ID nem Android ID).

**5. Compartilhamento:** **Não** compartilhamos dados com terceiros. Transferências a prestadores de serviço
(hospedagem do VPS) não contam como compartilhamento.

## Pontos de atenção

- **Player do YouTube:** o vídeo toca num WebView com o player oficial; o que o YouTube coleta é regido pela
  política do Google e está citado na nossa política de privacidade. A prática comum de apps que embutem o
  player é não declarar isso como coleta do app; se a revisão do Google pedir, declare "Atividade no app"
  compartilhada com o Google para "Funcionalidade do app".
- **Anúncios:** hoje estão **desligados** (painel → Anúncios) e o plugin AdMob **não** está no APK. Se o AdMob
  for ligado, atualize esta seção **antes** do envio: o SDK de anúncios coleta IDs de publicidade, interações e
  diagnóstico, compartilhados com o Google para publicidade; e marque "Contém anúncios" na ficha.
- **Política de privacidade:** https://sintoniza.38.49.216.109.sslip.io/privacidade.html (ES:
  `/privacidad.html`) — o Console exige URL pública, sem login, e que ela cubra o que está declarado aqui.
