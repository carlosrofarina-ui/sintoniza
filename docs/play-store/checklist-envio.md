# Checklist de envio — Play Console

Regras conferidas em dez/2026; confirme no Console, porque o Google muda essas regras com frequência.

## Conta
- [ ] Conta de desenvolvedor Google Play: taxa única de **US$ 25** (play.google.com/console/signup).
- [ ] Tipo de conta: **pessoal** ou **organização**. Organização exige D-U-N-S/CNPJ e **não** tem a regra do
      teste fechado abaixo.
- [ ] Verificação de identidade: documento com foto e nome igual ao do pagamento; verificação de telefone e
      e-mail de contato. Pode levar alguns dias.
- [ ] E-mail de contato público na ficha, mais site (`https://sintoniza.38.49.216.109.sslip.io/`) e, se quiser,
      telefone.

## Assinatura (Play App Signing)
- [ ] Criar o app e ativar o **Play App Signing**: o Google guarda a chave de assinatura do app.
- [ ] A **keystore atual** (`/root/.sintoniza-keys`, a mesma do APK publicado) vira a **chave de upload**. Ela
      assina o AAB enviado; o Google reassina com a chave do app. Não versionar a keystore; fazer backup offline.
- [ ] Se a chave de upload vazar ou se perder: o Console permite pedir a troca (*upload key reset*).

## Build
- [ ] Gerar o **AAB** num build **local/privado**: `npx cap sync android && ./gradlew bundleRelease` com as
      variáveis da keystore (ver `docs/app-android.md`). **Não** pelo Actions público (o AAB embute o mapping
      do R8; ver `docs/protecao.md`).
- [ ] Subir o AAB no Console. O mapping vai junto, dentro do AAB; guardar uma cópia de `mapping.txt` fora do
      GitHub (`/root/.sintoniza-keys/mappings/<versão>.txt`).
- [ ] `versionCode` maior a cada envio.
- [ ] `targetSdk` dentro da exigência atual do Play (hoje: Android 15 / API 35 para apps novos; conferir).

## Ficha (esta pasta)
- [ ] Título, descrição curta e completa: `ficha-pt-BR.md` (padrão) e `ficha-es-419.md` (tradução).
- [ ] Ícone 512x512, feature graphic 1024x500, 6 screenshots de celular, 3 de TV e banner TV 1280x720:
      `assets/` (refazer com `node scripts/gerar-play-store.mjs`).
- [ ] **Screenshots e conteúdo de terceiros:** prefira telas com o guia e a interface em destaque
      (`celular-2-guia`, `celular-3-busca`, `tv-2-guia`) ou a variante calma em `assets/calmo/` (player em
      "Sintonizando…", sem vídeo de terceiros). O Google pode recusar arte da ficha que mostre conteúdo de
      terceiros (vídeos, personagens, logos de outros, como os desenhos do modo kids) sem autorização.
- [ ] Categoria: **Entretenimento**. Tags: TV, vídeos, streaming.
- [ ] **Contém anúncios: Não** (enquanto o AdMob estiver fora do APK).
- [ ] Android TV: marcar o fator de forma TV em *Configuração avançada → Formatos* e enviar as telas de TV
      (o Google revisa o app de TV à parte: navegação por D-pad e banner do leanback).

## Conteúdo do app (Política)
- [ ] Política de privacidade: `https://sintoniza.38.49.216.109.sslip.io/privacidade.html`.
- [ ] Acesso ao app: **todas as funções sem login**.
- [ ] Anúncios: **não**.
- [ ] Classificação de conteúdo: `classificacao-e-publico.md`.
- [ ] Público-alvo: opção B de `classificacao-e-publico.md` (misto, 6+).
- [ ] Segurança dos dados: `seguranca-dos-dados.md`.
- [ ] Apps de notícias: **não** (o app não é de notícias, mesmo com um canal de jornalismo; se o Google
      perguntar, responder que é agregador de vídeos de entretenimento).
- [ ] Permissões: só `INTERNET` e `POST_NOTIFICATIONS` (lembretes locais); nenhuma sensível.
- [ ] Conteúdo de terceiros / propriedade intelectual: vídeos via player oficial do YouTube (API/embed) e
      opt-out para criadores (`criadores.html`). Se a revisão perguntar, citar os Termos da API do YouTube.

## Teste fechado (contas pessoais novas)
Regra oficial vigente: contas **pessoais criadas depois de 13/11/2023** precisam de um **teste fechado com pelo
menos 12 testadores inscritos de forma contínua por pelo menos 14 dias** antes de pedir acesso à produção
(https://support.google.com/googleplay/android-developer/answer/14151465). Era 20; caiu para 12 em dez/2024.
- [ ] Criar a faixa **Teste fechado** e uma lista de e-mails (contas Google) com **12 ou mais** pessoas; use uma
      margem (15+) porque quem sai da lista interrompe a contagem.
- [ ] Enviar o link de inscrição; cada pessoa precisa **aceitar** e instalar pela Play. O teste interno **não**
      conta.
- [ ] Manter os 12 inscritos por **14 dias seguidos**. Pedir que usem o app (o Google pergunta sobre o
      engajamento e o feedback no pedido de produção).
- [ ] Depois: Painel → **Solicitar acesso à produção**, respondendo sobre o teste, o feedback recebido e as
      mudanças feitas. A análise costuma levar até 7 dias.

## Depois da aprovação
- [ ] Lançar em produção com rollout gradual (20% → 100%).
- [ ] Atualizar o link do APK no site para apontar para a Play (manter o APK direto como alternativa, se quiser).
