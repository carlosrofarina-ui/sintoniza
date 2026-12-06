// Anúncios controlados pelo painel admin (GET /api/anuncios). Padrão e qualquer falha: TUDO DESLIGADO.
// Regras: nunca no modo kids nem em canal infantil; só nos espaços reservados (fora do player, tamanho fixo);
// scripts de rede só são baixados quando uma rede ligada ocupa um espaço visível.
// No app (Capacitor) nenhuma rede web carrega script: só o link de afiliado da Amazon e o AdMob nativo.
import { canalInfantil, cmpPermitida, redeAtiva } from './config.js';

const ADS_JS = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
const ONELINK_JS = 'https://z-na.amazon-adsystem.com/widgets/onejs?MarketPlace=BR';
const CHAVE_CONSENTIMENTO = 'sintoniza:consentimento-anuncios';
const ESPACOS = ['player', 'guia'];
const RE = {
  client: /^ca-pub-\d{16}$/, slot: /^\d{6,12}$/, tag: /^[a-z0-9][a-z0-9-]{1,40}-2\d$/,
  appId: /^ca-app-pub-\d{16}~\d{10}$/, banner: /^ca-app-pub-\d{16}\/\d{10}$/,
};
// CMP certificada do Google (Privacy & messaging). Precisa vir antes do AdSense.
export const urlCmp = (client) => `https://fundingchoicesmessages.google.com/i/${encodeURIComponent(client.replace(/^ca-/, ''))}?ers=1`;

export const DESLIGADO = Object.freeze({
  ligado: false,
  redes: {
    adsense: { ligada: false, client: '', slots: { player: '', guia: '' }, cmp: false },
    amazon: { ligada: false, tag: '', onelink: false },
    admob: { ligada: false, appId: '', banner: '' },
    outra: { ligada: false, src: '' },
  },
  espacos: { player: '', guia: '' },
});

const str = (v, re) => (typeof v === 'string' && re.test(v) ? v : '');

/** Só campos conhecidos e IDs no formato certo; rede sem o que precisa fica desligada. */
export function normalizar(j) {
  if (!j || typeof j !== 'object') return structuredClone(DESLIGADO);
  const r = j.redes ?? {};
  const a = r.adsense ?? {}, z = r.amazon ?? {}, m = r.admob ?? {}, o = r.outra ?? {};
  const client = str(a.client, RE.client);
  const slots = Object.fromEntries(ESPACOS.map((e) => [e, str(a.slots?.[e], RE.slot)]));
  const tag = str(z.tag, RE.tag);
  const appId = str(m.app_id ?? m.appId, RE.appId), banner = str(m.banner, RE.banner);
  const src = typeof o.src === 'string' && /^https:\/\/[^\s"'<>]+$/.test(o.src) ? o.src : '';
  const cfg = {
    ligado: j.ligado === true,
    redes: {
      adsense: { ligada: a.ligada === true && Boolean(client), client, slots, cmp: a.cmp === true },
      amazon: { ligada: z.ligada === true && Boolean(tag), tag, onelink: z.onelink === true },
      admob: { ligada: m.ligada === true && Boolean(appId && banner), appId, banner },
      outra: { ligada: o.ligada === true && Boolean(src), src },
    },
    espacos: {},
  };
  for (const e of ESPACOS) {
    const rede = j.espacos?.[e];
    cfg.espacos[e] = ['adsense', 'amazon', 'outra'].includes(rede) && (rede !== 'adsense' || slots[e]) ? rede : '';
  }
  return cfg;
}

/** Busca a config publicada; 3 s de limite; qualquer problema → desligado. */
export async function carregarConfigAnuncios(url, { fetch: f = globalThis.fetch, timeoutMs = 3000 } = {}) {
  if (!url) return structuredClone(DESLIGADO);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await f(url, { signal: ctl.signal });
    return r.ok ? normalizar(await r.json()) : structuredClone(DESLIGADO);
  } catch { return structuredClone(DESLIGADO); } finally { clearTimeout(timer); }
}

function carregarScript(doc, src) {
  const js = doc.createElement('script');
  js.async = true; js.src = src;
  if (src.startsWith(ADS_JS)) js.crossOrigin = 'anonymous';
  doc.head.append(js);
  return js;
}

const lerConsentimento = (st) => { try { return st?.getItem(CHAVE_CONSENTIMENTO); } catch { return null; } };

/**
 * Espaços de anúncio. Chame aplicar(canal) a cada troca de canal.
 * @param {object} cfg config normalizada (normalizar / carregarConfigAnuncios)
 * @param {object} [o] { nativo, admob: {mostrar(banner), esconder()}, storage }
 */
export function montarAnuncios(cfg, modoKids, t, doc = document, { nativo = false, admob = null, storage = globalThis.localStorage } = {}) {
  const slots = [...doc.querySelectorAll('.anuncio[data-slot]')];
  const w = doc.defaultView ?? {};
  const carregados = new Set();
  let admobVisivel = false, adsenseIniciado = false;
  const uma = (src) => { if (!carregados.has(src)) { carregados.add(src); carregarScript(doc, src); } };
  const esvaziar = (s) => { s.hidden = true; s.replaceChildren(); s.removeAttribute('aria-label'); };
  const limpar = () => { slots.forEach(esvaziar); if (admobVisivel) { admob?.esconder(); admobVisivel = false; } };
  const fila = () => (w.adsbygoogle = w.adsbygoogle || []);

  function consentimento() {
    const escolha = lerConsentimento(storage);
    fila().requestNonPersonalizedAds = escolha === 'sim' ? 0 : 1; // sem aceite: só não personalizados
    const aviso = doc.getElementById?.('consentimento-anuncios');
    if (!aviso || escolha) { if (aviso) aviso.hidden = true; return; }
    aviso.hidden = false;
    for (const b of aviso.querySelectorAll('[data-escolha]')) {
      b.addEventListener('click', () => {
        try { storage?.setItem(CHAVE_CONSENTIMENTO, b.dataset.escolha); } catch { /* sem storage: vale só agora */ }
        fila().requestNonPersonalizedAds = b.dataset.escolha === 'sim' ? 0 : 1;
        aviso.hidden = true;
      });
    }
  }

  const renderizar = {
    adsense(s) {
      if (!adsenseIniciado) {
        adsenseIniciado = true;
        if (cmpPermitida(cfg)) uma(urlCmp(cfg.redes.adsense.client));
        else consentimento();
        uma(`${ADS_JS}?client=${encodeURIComponent(cfg.redes.adsense.client)}`);
      }
      const ins = doc.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.dataset.adClient = cfg.redes.adsense.client;
      ins.dataset.adSlot = cfg.redes.adsense.slots[s.dataset.slot];
      return [ins, () => fila().push({})];
    },
    amazon() {
      if (cfg.redes.amazon.onelink && !nativo) uma(ONELINK_JS);
      const a = doc.createElement('a');
      a.className = 'anuncio-amazon';
      a.href = `https://www.amazon.com.br/?tag=${encodeURIComponent(cfg.redes.amazon.tag)}`;
      a.rel = 'sponsored noopener'; a.target = '_blank';
      a.textContent = t('anuncio.amazon');
      return [a];
    },
    outra() {
      uma(cfg.redes.outra.src);
      const d = doc.createElement('div');
      d.className = 'anuncio-outra';
      return [d];
    },
  };

  function aplicar(canal) {
    if (modoKids || canalInfantil(canal) || cfg?.ligado !== true) { limpar(); return false; }
    let algum = false;
    for (const s of slots) {
      const rede = cfg.espacos?.[s.dataset.slot];
      if (!redeAtiva(cfg, rede) || (nativo && rede !== 'amazon')) { esvaziar(s); continue; }
      algum = true;
      if (!s.hidden && s.childElementCount) continue; // já preenchido
      s.hidden = false; // dimensões fixas no CSS: espaço reservado antes do anúncio chegar
      s.setAttribute('aria-label', t('anuncio.rotulo'));
      const rot = doc.createElement('span'); rot.className = 'anuncio-rotulo'; rot.textContent = t('anuncio.rotulo');
      const [el, depois] = renderizar[rede](s);
      s.replaceChildren(rot, el);
      depois?.();
    }
    if (nativo && admob && redeAtiva(cfg, 'admob') && !admobVisivel) { admob.mostrar(cfg.redes.admob.banner); admobVisivel = true; algum = true; }
    return algum;
  }
  limpar();
  return { aplicar };
}
