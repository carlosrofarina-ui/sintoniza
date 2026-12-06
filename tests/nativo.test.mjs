// Camada nativa (js/nativo) com Capacitor mockado: no navegador = no-op; no app = plugins certos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ehNativo, plugin, chamar } from '../js/nativo/cap.js';
import { criarTelaAcesa } from '../js/nativo/tela-acesa.js';
import { criarTravaTela } from '../js/nativo/trava-tela.js';
import { criarLembretesNativos, notificacoes, idNotificacao } from '../js/nativo/lembretes-nativos.js';
import { canalDoLink, ligarLinks } from '../js/nativo/links.js';
import { decidirVoltar, registrarCanal, ligarVoltar, JANELA_SAIR_MS } from '../js/nativo/voltar.js';

/** Plugin falso que registra chamadas e guarda listeners. */
function falso(respostas = {}) {
  const chamadas = [], ouvintes = {};
  return new Proxy({ chamadas, ouvintes }, { get(alvo, nome) {
    if (nome in alvo) return alvo[nome];
    if (nome === 'addListener') return (ev, fn) => { ouvintes[ev] = fn; return { remove() {} }; };
    if (nome === 'then') return undefined;
    return async (...args) => { chamadas.push([nome, ...args]); return respostas[nome]; };
  } });
}
const capacitor = (nativo, Plugins = {}) => ({ isNativePlatform: () => nativo, Plugins });
const t = (k, v) => (v ? `${k}:${JSON.stringify(v)}` : k);
const espera = () => new Promise((r) => setImmediate(r));

test('detecção: sem Capacitor, web ou nativo', () => {
  assert.equal(ehNativo(undefined), false);
  assert.equal(ehNativo({}), false);
  assert.equal(ehNativo(capacitor(false, { App: {} })), false);
  assert.equal(plugin('App', capacitor(false, { App: {} })), null, 'no navegador nunca devolve plugin');
  assert.equal(ehNativo(capacitor(true)), true);
  const app = {};
  assert.equal(plugin('App', capacitor(true, { App: app })), app);
  assert.equal(plugin('KeepAwake', capacitor(true, {})), null, 'plugin ausente no APK = null');
});

test('chamar nunca lança (erro do plugin não quebra o site)', async () => {
  assert.equal(await chamar({ x: () => { throw new Error('x'); } }, 'x'), undefined);
  assert.equal(await chamar(null, 'x'), undefined);
  assert.equal(await chamar({ x: async () => 7 }, 'x'), 7);
});

test('tela acesa: navegador no-op; app liga ao tocar e libera ao pausar/terminar', async () => {
  const web = criarTelaAcesa(null); web.aoEstado(1); assert.equal(web.acesa, false);
  const ka = falso(); const tela = criarTelaAcesa(ka);
  tela.aoEstado(3); tela.aoEstado(1); tela.aoEstado(1); tela.aoEstado(2); tela.aoEstado(0);
  await espera();
  assert.deepEqual(ka.chamadas.map((c) => c[0]), ['keepAwake', 'allowSleep']);
});

test('trava de tela: navegador no-op; app chama fixar/soltar', async () => {
  assert.equal(criarTravaTela(null).disponivel, false);
  assert.equal(await criarTravaTela(null).aoMudar(true), undefined);
  const p = falso(); const tr = criarTravaTela(p);
  await tr.aoMudar(true); await tr.aoMudar(false);
  assert.deepEqual(p.chamadas.map((c) => c[0]), ['fixar', 'soltar']);
});

test('lembretes: id estável, inteiro positivo de 32 bits', () => {
  const a = idNotificacao('kids@1700000000000');
  assert.equal(a, idNotificacao('kids@1700000000000'));
  assert.notEqual(a, idNotificacao('kids@1700000060000'));
  assert.ok(Number.isInteger(a) && a > 0 && a <= 0x7fffffff);
});

test('lembretes: só pendentes futuros viram notificações, 5 min antes, com canal no extra', () => {
  const agora = 1_000_000_000;
  const lista = [
    { id: 'a@1', canalId: 'a', canal: 'A', titulo: 'T1', inicio: agora + 30 * 60_000, avisado: false },
    { id: 'b@1', canalId: 'b', canal: 'B', titulo: 'T2', inicio: agora + 30 * 60_000, avisado: true },
    { id: 'c@1', canalId: 'c', canal: 'C', titulo: 'T3', inicio: agora + 60_000, avisado: false }, // aviso já passou
  ];
  const ns = notificacoes(lista, t, agora);
  assert.equal(ns.length, 1);
  assert.equal(ns[0].schedule.at.getTime(), agora + 25 * 60_000);
  assert.deepEqual(ns[0].extra, { canalId: 'a', lembrete: 'a@1' });
  assert.equal(ns[0].title, 'lembretes.notificacaoTitulo');
});

test('lembretes: navegador no-op; app cancela os antigos, agenda e abre o canal ao tocar', async () => {
  const web = criarLembretesNativos(null, { t, sintonizar: () => {} });
  assert.equal(web.ativo, false); await web.sincronizar([]); assert.equal(await web.pedirPermissao(), false);

  const ln = falso({ requestPermissions: { display: 'granted' } }); const abertos = [];
  const nat = criarLembretesNativos(ln, { t, sintonizar: (id) => abertos.push(id) });
  assert.equal(await nat.pedirPermissao(), true);
  const agora = 0, l = { id: 'k@9', canalId: 'k', canal: 'K', titulo: 'X', inicio: 3_600_000, avisado: false };
  await nat.sincronizar([l], agora);
  await nat.sincronizar([], agora);
  assert.deepEqual(ln.chamadas.map((c) => c[0]), ['requestPermissions', 'schedule', 'cancel']);
  assert.deepEqual(ln.chamadas[2][1], { notifications: [{ id: idNotificacao('k@9') }] });
  ln.ouvintes.localNotificationActionPerformed({ notification: { extra: { canalId: 'k' } } });
  ln.ouvintes.localNotificationActionPerformed({ notification: { extra: { tipo: 'favorito', canalId: 'z' } } });
  assert.deepEqual(abertos, ['k'], 'aviso de favorito não é tratado aqui');
});

const canais = [{ id: 'kids', numero: 100 }, { id: 'cantigas', numero: 102 }];
test('deep links: sintoniza://canal/<número|id> e https://…/?canal=', () => {
  assert.equal(canalDoLink('sintoniza://canal/102', canais), 'cantigas');
  assert.equal(canalDoLink('sintoniza://canal/kids', canais), 'kids');
  assert.equal(canalDoLink('https://sintoniza.example/?canal=cantigas', canais), 'cantigas');
  assert.equal(canalDoLink('https://sintoniza.example/?canal=999', canais), null);
  assert.equal(canalDoLink('sintoniza://outra/102', canais), null);
  assert.equal(canalDoLink('não é url', canais), null);
});

test('deep links: navegador no-op; app sintoniza no appUrlOpen', () => {
  assert.doesNotThrow(() => ligarLinks(null, { sintonizar: () => {}, canais: () => canais }));
  const app = falso(); const abertos = [];
  ligarLinks(app, { sintonizar: (id) => abertos.push(id), canais: () => canais });
  app.ouvintes.appUrlOpen({ url: 'sintoniza://canal/102' });
  app.ouvintes.appUrlOpen({ url: 'sintoniza://canal/555' });
  assert.deepEqual(abertos, ['cantigas']);
});

const livre = { travado: false, dialogo: null, telaCheia: null, cinema: false, foco: false };
test('voltar: prioridade trava > diálogo > tela cheia > cinema > foco > canal anterior > sair', () => {
  assert.equal(decidirVoltar({ ...livre, travado: true, dialogo: {} }, ['a', 'b'], 0, -Infinity).acao, 'ignorar');
  assert.equal(decidirVoltar({ ...livre, dialogo: {}, cinema: true }, [], 0, -Infinity).acao, 'fecharDialogo');
  assert.equal(decidirVoltar({ ...livre, telaCheia: {}, cinema: true }, [], 0, -Infinity).acao, 'sairTelaCheia');
  assert.equal(decidirVoltar({ ...livre, cinema: true, foco: true }, [], 0, -Infinity).acao, 'sairCinema');
  assert.equal(decidirVoltar({ ...livre, foco: true }, ['a', 'b'], 0, -Infinity).acao, 'fecharFoco');
  assert.deepEqual(decidirVoltar(livre, ['a', 'b'], 0, -Infinity), { acao: 'canalAnterior', id: 'a' });
  assert.equal(decidirVoltar(livre, ['a'], 10_000, -Infinity).acao, 'avisarSair');
  assert.equal(decidirVoltar(livre, ['a'], 10_000, 10_000 - JANELA_SAIR_MS).acao, 'sair');
  assert.equal(decidirVoltar(livre, ['a'], 10_000, 10_000 - JANELA_SAIR_MS - 1).acao, 'avisarSair');
});

test('histórico de canais: sem repetição consecutiva, move ao topo, limitado', () => {
  let h = [];
  for (const id of ['a', 'a', 'b', 'a']) h = registrarCanal(h, id);
  assert.deepEqual(h, ['b', 'a']);
  for (let i = 0; i < 50; i++) h = registrarCanal(h, `c${i}`);
  assert.equal(h.length, 20);
});

test('voltar: navegador não registra listener; app volta ao canal anterior e sai com 2 toques', async () => {
  const web = ligarVoltar(null, { t, sintonizar: () => {} });
  web.aoSintonizar('a'); assert.deepEqual(web.historico, ['a']);

  const app = falso(); const abertos = [], avisos = []; let agora = 0;
  const v = ligarVoltar(app, { t, sintonizar: (id) => { abertos.push(id); v.aoSintonizar(id); }, agora: () => agora, lerDoc: () => livre, avisar: (m) => avisos.push(m) });
  v.aoSintonizar('a'); v.aoSintonizar('b');
  app.ouvintes.backButton();
  assert.deepEqual(abertos, ['a']); assert.deepEqual(v.historico, ['a']);
  app.ouvintes.backButton(); // sem histórico: 1º Voltar só avisa
  assert.deepEqual(avisos, ['nativo.voltarSair']); assert.deepEqual(app.chamadas, []);
  agora = 1000; app.ouvintes.backButton(); await espera();
  assert.deepEqual(app.chamadas.map((c) => c[0]), ['exitApp']);
});

test('deep links: link que abriu o app a frio (getLaunchUrl) também sintoniza', async () => {
  const app = falso({ getLaunchUrl: { url: 'sintoniza://canal/102' } }); const abertos = [];
  ligarLinks(app, { sintonizar: (id) => abertos.push(id), canais: () => canais });
  await espera();
  assert.deepEqual(abertos, ['cantigas']);
});

test('deep links: ligarLinks devolve o canal do link a frio (ou null) para pular o "Voltando…"', async () => {
  assert.equal(await ligarLinks(null, { sintonizar() {}, canais: () => canais }), null);
  assert.equal(await ligarLinks(falso({ getLaunchUrl: { url: 'sintoniza://canal/102' } }), { sintonizar() {}, canais: () => canais }), 'cantigas');
  assert.equal(await ligarLinks(falso({ getLaunchUrl: { url: 'sintoniza://canal/999' } }), { sintonizar() {}, canais: () => canais }), null);
  assert.equal(await ligarLinks(falso({}), { sintonizar() {}, canais: () => canais }), null);
});

test('manifest do app: nenhum recurso que varia por configuração (lintVitalRelease/ManifestResource)', async () => {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  const raiz = new URL('../app/android/app/src/main/', import.meta.url);
  if (!existsSync(raiz)) return;
  const manifest = readFileSync(new URL('AndroidManifest.xml', raiz), 'utf8');
  const refs = [...manifest.matchAll(/="@(bool|integer|string|dimen|color|xml|drawable|mipmap|style)\/(\w+)"/g)].map((m) => [m[1], m[2]]);
  // pastas com qualificador que não é só de versão (ex.: values-television, values-night): os nomes delas não podem estar no manifest
  const res = new URL('res/', raiz);
  const variantes = readdirSync(res).filter((d) => /-/.test(d) && !/^[a-z]+-v\d+$/.test(d) && !/^(mipmap|drawable)-(l|m|h|xh|xxh|xxxh|any)dpi(-v\d+)?$/.test(d));
  const ruins = [];
  for (const [tipo, nome] of refs) {
    if (tipo === 'mipmap' || tipo === 'drawable' || tipo === 'string') continue; // densidade e tradução são permitidas
    for (const d of variantes) {
      if (!d.startsWith(tipo === 'xml' ? 'xml' : 'values')) continue;
      for (const f of readdirSync(new URL(`${d}/`, res))) {
        if (new RegExp(`name="${nome}"`).test(readFileSync(new URL(`${d}/${f}`, res), 'utf8'))) ruins.push(`@${tipo}/${nome} em ${d}`);
      }
    }
  }
  assert.deepEqual(ruins, []);
  assert.match(manifest, /\.widget\.AgoraWidget"[\s\S]*?android:enabled="true"/);
  assert.match(readFileSync(new URL('java/app/sintonizaplay/MainActivity.java', raiz), 'utf8'), /setComponentEnabledSetting[\s\S]*COMPONENT_ENABLED_STATE_DISABLED|COMPONENT_ENABLED_STATE_DISABLED[\s\S]*setComponentEnabledSetting/);
});
