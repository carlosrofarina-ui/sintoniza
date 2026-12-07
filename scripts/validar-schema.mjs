#!/usr/bin/env node
// Uso: curl -sLo /tmp/schema.jsonld https://schema.org/version/latest/schemaorg-current-https.jsonld
//      node scripts/validar-schema.mjs /tmp/schema.jsonld <dist>/index.html <dist>/c/*/index.html …
// Validador local: todo @type existe no vocabulário schema.org e toda propriedade existe e vale para o tipo (domainIncludes, com herança).
import fs from 'node:fs';
const [vocabArq, ...htmls] = process.argv.slice(2);
const g = JSON.parse(fs.readFileSync(vocabArq, 'utf8'))['@graph'];
const id = (x) => String(x).replace(/^schema:/, '');
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const classes = {}, props = {};
for (const n of g) {
  const t = arr(n['@type']);
  if (t.includes('rdfs:Class')) classes[id(n['@id'])] = arr(n['rdfs:subClassOf']).map((x) => id(x['@id']));
  if (t.includes('rdf:Property')) props[id(n['@id'])] = arr(n['schema:domainIncludes']).map((x) => id(x['@id']));
}
const ancestrais = (c, s = new Set()) => { if (s.has(c)) return s; s.add(c); for (const p of classes[c] ?? []) ancestrais(p, s); return s; };
let erros = 0, objs = 0;
const checar = (o, onde) => {
  if (Array.isArray(o)) return o.forEach((x) => checar(x, onde));
  if (!o || typeof o !== 'object') return;
  if (o['@type']) {
    objs++;
    const t = o['@type'];
    if (!classes[t]) { erros++; console.log(onde, 'tipo desconhecido', t); }
    const anc = ancestrais(t);
    for (const k of Object.keys(o)) {
      if (k.startsWith('@')) continue;
      if (!props[k]) { erros++; console.log(onde, t, 'propriedade inexistente', k); continue; }
      if (!props[k].some((d) => anc.has(d))) { erros++; console.log(onde, t, 'propriedade fora do domínio', k); }
    }
  }
  for (const v of Object.values(o)) if (typeof v === 'object') checar(v, onde);
};
for (const h of htmls) {
  const html = fs.readFileSync(h, 'utf8');
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) checar(JSON.parse(m[1]), h.split('/d/')[1]);
}
console.log(`${htmls.length} páginas, ${objs} objetos schema.org, ${erros} erro(s)`);
process.exit(erros ? 1 : 0);
