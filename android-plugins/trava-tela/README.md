# Plugin Capacitor `TravaTela` (trava infantil real no app Android)

Fixa a tela (*screen pinning*) quando a trava infantil do modo kids é ativada
(`js/recursos/trava-kids.js` → `aoMudar(true)` → `js/nativo/trava-tela.js` → `TravaTela.fixar()`),
e solta quando ela é desativada pelo gesto de adulto (segurar o cadeado 3 s ou a conta do portão parental)
→ `TravaTela.soltar()` → `Activity.stopLockTask()`. No navegador nada disso existe: a trava segue só
com `inert` em volta do player (sem nada sobre o iframe do YouTube).

## Comportamento

- `fixar()` chama `Activity.startLockTask()`. Como o app **não** é *device owner*, o Android entra em
  **fixação de tela** e mostra o próprio aviso ("App fixado" / instruções para soltar). Esse aviso é do
  sistema e não pode (nem deve) ser escondido.
- Com a tela fixada, Início, Recentes, a barra de notificações e a troca de apps ficam bloqueados.
  Toques dentro do app continuam funcionando; o que é "fora do player" já fica `inert` pela trava web.
- O botão **Voltar** é ignorado pelo app com a trava ativa (`js/nativo/voltar.js`).
- `soltar()` chama `stopLockTask()`. Atenção: o usuário também pode soltar pelo gesto do sistema
  (segurar Voltar + Recentes, ou o gesto equivalente) — e, se "Pedir PIN antes de liberar" estiver
  ligado nas configurações do Android, o sistema pede o PIN/senha do aparelho. Recomende isso aos pais.
- `estado()` devolve `{ fixada: boolean }`.
- **Sem permissões perigosas**: `startLockTask` em modo fixação não exige nada no manifesto.
- Android TV: a fixação funciona igual; sem tela de toque, vale o mesmo fluxo de destravar pelo controle.

## Integração (quando o projeto `android/` do Capacitor existir — tarefa W1)

1. Copie `src/main/java/app/sintonizaplay/travatela/TravaTelaPlugin.kt` para
   `android/app/src/main/java/app/sintonizaplay/travatela/` (o app precisa de Kotlin habilitado:
   `apply plugin: 'kotlin-android'` / `org.jetbrains.kotlin.android` no `android/app/build.gradle`).
2. Registre o plugin na `MainActivity` antes do `super.onCreate`:

   ```java
   public class MainActivity extends BridgeActivity {
     @Override public void onCreate(Bundle savedInstanceState) {
       registerPlugin(app.sintonizaplay.travatela.TravaTelaPlugin.class);
       super.onCreate(savedInstanceState);
     }
   }
   ```
3. Plugins npm usados pela camada web (`js/nativo/`), lidos de `Capacitor.Plugins` em tempo de execução:
   `@capacitor/app`, `@capacitor/local-notifications`, `@capacitor-community/keep-awake`.
   Instale-os no projeto do app e rode `npx cap sync android`.
4. Deep links (`js/nativo/links.js`): no `AndroidManifest.xml`, na activity principal:

   ```xml
   <intent-filter>
     <action android:name="android.intent.action.VIEW" />
     <category android:name="android.intent.category.DEFAULT" />
     <category android:name="android.intent.category.BROWSABLE" />
     <data android:scheme="sintoniza" android:host="canal" />
   </intent-filter>
   ```
   Para `https://…/?canal=…` (App Links) acrescente um filtro `https` com `android:autoVerify="true"` e
   publique `/.well-known/assetlinks.json` no site (fora do escopo deste PR: não mexemos em Caddy/www).
5. Notificações locais (Android 13+): o plugin pede `POST_NOTIFICATIONS` em tempo de execução
   (`requestPermissions`) — só quando a pessoa toca em "Lembrar-me". Para horário exato em Android 12+,
   o plugin usa `SCHEDULE_EXACT_ALARM` se declarado; sem ele, o aviso pode atrasar alguns minutos.

## Teste manual no aparelho

Modo kids → cadeado → "Travar" → aparece o aviso do sistema de app fixado; Início/Recentes não saem do app.
Segurar o cadeado 3 s → a fixação é solta e o aviso "Tela liberada" do sistema aparece.
