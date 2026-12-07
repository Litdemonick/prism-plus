// ─── Medir qué datos trae cada extensión ─────────────────────────────────────
// Recorre cada bundle de dist/ contra su sitio real y cuenta, en unas pocas
// obras del listado, qué campos llenan de verdad:
//
//   · de la ficha: sinopsis, portada, géneros, año, puntuación, estado y las
//     claves de `extra` (estudio, duración, reparto…);
//   · de cada episodio/capítulo: miniatura, vistas previas, duración y fecha.
//
// Para qué: decidir, extensión por extensión y por tandas del mismo tipo,
// qué falta sumar (por ejemplo la fecha de cada capítulo, como ManhwaWeb
// 1.4.6) con un número delante en vez de a ojo. No cambia nada ni publica
// nada: solo mide e informa.
//
// Uso:
//   npm run medir                         todas
//   npm run medir -- --only=jkanime       una (nombre o package)
//   npm run medir -- --obras=5            cuántas obras por extensión (3)
//   npm run medir -- --json=medicion.json además el resultado crudo
//
// El puente de red es el mismo contrato que el de la app y el de
// live-test.mjs (cuerpo como texto, cookies por sitio, User-Agent solo si
// la extensión no manda uno). No se comparte con live-test a propósito: ese
// archivo es parte de la publicación y no se toca para una medición.
// ---------------------------------------------------------------------------

import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import CryptoJS from 'crypto-js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST_DIR = join(ROOT, 'dist');

const args = process.argv.slice(2);
const argOf = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? null;
const ONLY = argOf('only');
const OBRAS = Math.max(1, Number(argOf('obras') ?? 3) || 3);
const JSON_OUT = argOf('json');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ─── Puente de red ───────────────────────────────────────────────────────────
const galletas = new Map();

globalThis.sendMessage = async (canal, datos) => {
  if (canal !== 'request') throw new Error(`canal no soportado: ${canal}`);
  const [url, opts = {}] = JSON.parse(datos);
  const host = new URL(url).host;
  const headers = { 'User-Agent': UA, ...(opts.headers || {}) };
  const jar = galletas.get(host);
  if (jar?.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await fetch(url, {
    method: (opts.method || 'get').toUpperCase(),
    headers,
    body: opts.data ?? undefined,
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  for (const linea of res.headers.getSetCookie?.() ?? []) {
    const [par] = linea.split(';');
    const i = par.indexOf('=');
    if (i <= 0) continue;
    const j = galletas.get(host) ?? new Map();
    j.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
    galletas.set(host, j);
  }
  return res.text();
};
globalThis.Extension = class {};
globalThis.CryptoJS = CryptoJS;

const conTope = (p, ms, que) =>
  Promise.race([
    p,
    new Promise((_, no) => setTimeout(() => no(new Error(`${que}: más de ${ms} ms`)), ms)),
  ]);
const corto = (e) => String(e?.message ?? e).slice(0, 120);
const lleno = (v) =>
  v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '') &&
  !(Array.isArray(v) && v.length === 0);
const pct = (n, t) => (t === 0 ? '—' : `${Math.round((n / t) * 100)} %`);

// ─── Medición de una extensión ───────────────────────────────────────────────
async function medir(inst) {
  const lista = await conTope(inst.latest(1), 40000, 'latest(1)');
  const obras = (lista || []).filter((i) => i?.url).slice(0, OBRAS);
  const ficha = { obras: 0, desc: 0, cover: 0, genres: 0, year: 0, rating: 0, status: 0 };
  const extra = new Map();
  const ep = { total: 0, thumbnail: 0, previews: 0, duration: 0, airDate: 0 };
  const errores = [];
  for (const o of obras) {
    let d;
    try {
      d = await conTope(inst.detail(o.url), 45000, 'detail');
    } catch (e) {
      errores.push(`${o.title ?? o.url}: ${corto(e)}`);
      continue;
    }
    if (!d) continue;
    ficha.obras++;
    for (const k of ['desc', 'cover', 'genres', 'year', 'rating', 'status']) {
      if (lleno(d[k])) ficha[k]++;
    }
    for (const [k, v] of Object.entries(d.extra ?? {})) {
      if (lleno(v)) extra.set(k, (extra.get(k) ?? 0) + 1);
    }
    for (const grupo of d.episodes ?? []) {
      for (const e of grupo?.urls ?? []) {
        ep.total++;
        for (const k of ['thumbnail', 'previews', 'duration', 'airDate']) {
          if (lleno(e?.[k])) ep[k]++;
        }
      }
    }
  }
  return { ficha, extra: Object.fromEntries(extra), ep, errores };
}

// ─── Recorrido ───────────────────────────────────────────────────────────────
const bundles = readdirSync(DIST_DIR).filter((f) => f.endsWith('.js')).sort();
const resultados = [];
console.log(`\n📏  Qué datos trae cada extensión — ${OBRAS} obra(s) por extensión\n`);

for (const archivo of bundles) {
  const codigo = readFileSync(join(DIST_DIR, archivo), 'utf8');
  const pkg = /@package\s+(\S+)/.exec(codigo)?.[1] ?? archivo.replace('.js', '');
  const nombre = /@name\s+(.+)/.exec(codigo)?.[1]?.trim() ?? archivo;
  const tipo = /@type\s+(\S+)/.exec(codigo)?.[1] ?? '?';
  if (ONLY && ![pkg, nombre, archivo.replace('.js', '')].includes(ONLY)) continue;
  if (tipo === 'live') continue; // sin catálogo ni episodios que medir

  let r;
  try {
    const mod = await import(pathToFileURL(join(DIST_DIR, archivo)).href);
    r = await medir(new mod.default());
  } catch (e) {
    r = { fallo: corto(e) };
  }
  resultados.push({ nombre, package: pkg, tipo, ...r });
}

// Agrupadas por tipo: así se ve qué tanda hacer junta.
const porTipo = new Map();
for (const r of resultados) porTipo.set(r.tipo, [...(porTipo.get(r.tipo) ?? []), r]);
for (const [tipo, lista] of porTipo) {
  console.log(`━━ ${tipo} ━━`);
  for (const r of lista) {
    console.log(`\n  ${r.nombre}  (${r.package})`);
    if (r.fallo) {
      console.log(`    no se pudo medir: ${r.fallo}`);
      continue;
    }
    const f = r.ficha;
    console.log(
      `    ficha (${f.obras} obras): sinopsis ${pct(f.desc, f.obras)} · portada ${pct(f.cover, f.obras)}` +
        ` · géneros ${pct(f.genres, f.obras)} · año ${pct(f.year, f.obras)}` +
        ` · puntuación ${pct(f.rating, f.obras)} · estado ${pct(f.status, f.obras)}`,
    );
    const claves = Object.entries(r.extra).map(([k, n]) => `${k} ${pct(n, f.obras)}`);
    console.log(`    extra: ${claves.length ? claves.join(' · ') : 'nada'}`);
    const e = r.ep;
    console.log(
      `    episodios (${e.total}): miniatura ${pct(e.thumbnail, e.total)} · vistas previas ${pct(e.previews, e.total)}` +
        ` · duración ${pct(e.duration, e.total)} · fecha ${pct(e.airDate, e.total)}`,
    );
    for (const err of r.errores) console.log(`    ⚠ ${err}`);
  }
  console.log('');
}

if (JSON_OUT) {
  writeFileSync(join(ROOT, JSON_OUT), JSON.stringify(resultados, null, 2));
  console.log(`📄  Resultado crudo en ${JSON_OUT}\n`);
}
