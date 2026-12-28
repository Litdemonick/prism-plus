// ==PrismHubExtension==
// @name         Eporner
// @version      1.0.7
// @author       PrismPlus
// @lang         en
// @license      MIT
// @package      io.prismhub.eporner
// @type         bangumi
// @nsfw         true
// @latestLabel  lo-mas-reciente
// @coverShape  wide
// @webSite      https://www.eporner.com
// @description  Vídeos para adultos con buscador, 87 categorías y filtros de calidad, duración y orden. Se elige la calidad de cada vídeo: casi todos llegan a 1080p y algunos a más. Títulos y audio originales, casi siempre en inglés (contenido +18).
// ==/PrismHubExtension==
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __objRest = (source, exclude) => {
  var target = {};
  for (var prop in source)
    if (__hasOwnProp.call(source, prop) && exclude.indexOf(prop) < 0)
      target[prop] = source[prop];
  if (source != null && __getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(source)) {
      if (exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop))
        target[prop] = source[prop];
    }
  return target;
};

// extensions/eporner/index.ts
var BASE = "https://www.eporner.com";
var HEADERS = { Referer: `${BASE}/` };
async function _get(path) {
  const url = path.indexOf("http") === 0 ? path : `${BASE}${path}`;
  return sendMessage(
    "request",
    JSON.stringify([url, { method: "get", headers: HEADERS }])
  );
}
function _decode(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").trim();
}
function _stripTags(s) {
  return _decode(s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " "));
}
function _alturaDe(texto) {
  if (!texto) return 0;
  let alta = 0;
  for (const m of texto.matchAll(/(\d{3,4})/g)) {
    const n = Number(m[1]);
    if (n > alta) alta = n;
  }
  return alta;
}
function _segundosDe(texto) {
  if (!texto) return 0;
  const partes = texto.trim().split(":").map((p) => Number(p));
  if (partes.some((p) => !isFinite(p))) return 0;
  let total = 0;
  for (const p of partes) total = total * 60 + p;
  return total;
}
function _itemsDe(html) {
  var _a, _b;
  const ini = html.indexOf('id="vidresults"');
  const cuerpo = ini !== -1 ? html.slice(ini) : html;
  if (/No results/i.test(cuerpo)) return [];
  const items = [];
  const vistos = /* @__PURE__ */ new Set();
  const trozos = cuerpo.split(/class="mb[\s"]/);
  for (let i = 1; i < trozos.length; i++) {
    const t = trozos[i];
    const href = /href="(\/video-[A-Za-z0-9]+\/[^"]*)"/.exec(t);
    if (!href) continue;
    const ruta = href[1];
    if (vistos.has(ruta)) continue;
    const img = /<img[^>]+src="(https?:\/\/[^"]+)"/.exec(t);
    const alt = /<img[^>]+alt="([^"]*)"/.exec(t);
    const tit = /class="mbtit"[^>]*>\s*<a[^>]*>([\s\S]{1,300}?)<\/a>/.exec(t);
    const titulo = _decode((alt == null ? void 0 : alt[1]) || "") || _stripTags((tit == null ? void 0 : tit[1]) || "");
    if (!titulo) continue;
    const calidad = /class="mvhdico"[^>]*>\s*<span[^>]*>([^<]{1,20})</.exec(t);
    const dur = /class="mbtim"[^>]*>([^<]{1,12})</.exec(t);
    const rate = /class="mbrate"[^>]*>\s*(\d{1,3})\s*%/.exec(t);
    const altura = _alturaDe(calidad == null ? void 0 : calidad[1]);
    const segundos = _segundosDe(dur == null ? void 0 : dur[1]);
    vistos.add(ruta);
    items.push({
      title: titulo,
      url: `${BASE}${ruta}`,
      cover: img ? _decode(img[1]) : void 0,
      headers: HEADERS,
      // Lo que se ve bajo el título en la tarjeta: cuánto dura y en qué
      // calidad está, que es lo que se mira antes de abrir un vídeo.
      update: [(_a = dur == null ? void 0 : dur[1]) == null ? void 0 : _a.trim(), (_b = calidad == null ? void 0 : calidad[1]) == null ? void 0 : _b.trim()].filter((x) => x).join(" \xB7 ") || void 0,
      // El sitio puntúa de 0 a 100 y el contrato del SDK es de 0 a 10.
      rating: rate ? Number(rate[1]) / 10 : void 0,
      _altura: altura,
      _segundos: segundos
    });
  }
  return items;
}
var CATEGORIAS = {
  "": "Todas",
  "all": "Todos los v\xEDdeos",
  "4k-porn": "4K Ultra HD",
  "60fps": "60 FPS",
  "hd-1080p": "HD 1080p",
  "hd-sex": "HD",
  "hq-porn": "Alta calidad",
  "vr-porn": "VR",
  "ai": "IA",
  "amateur": "Amateur",
  "anal": "Anal",
  "asian": "Asi\xE1tico",
  "asmr": "ASMR",
  "bbw": "BBW",
  "bdsm": "BDSM",
  "big-ass": "Big Ass",
  "big-dick": "Big Dick",
  "big-tits": "Big Tits",
  "bisexual": "Bisexual",
  "blonde": "Rubias",
  "blowjob": "Blowjob",
  "bondage": "Bondage",
  "brunette": "Morenas",
  "bukkake": "Bukkake",
  "casting": "Casting",
  "compilation": "Recopilaciones",
  "cosplay": "Cosplay",
  "creampie": "Creampie",
  "cuckold": "Cuckold",
  "cumshot": "Cumshot",
  "doctor": "Doctor",
  "double-penetration": "Doble penetraci\xF3n",
  "ebony": "Ebony",
  "fat": "Gorditas",
  "fetish": "Fetiche",
  "fisting": "Fisting",
  "footjob": "Footjob",
  "for-women": "Para ellas",
  "gay": "Gay",
  "gloryhole": "Gloryhole",
  "group-sex": "Sexo en grupo",
  "handjob": "Handjob",
  "hardcore": "Hardcore",
  "hentai": "Hentai",
  "homemade": "Casero",
  "hotel": "Hotel",
  "hotwife": "Hotwife",
  "housewives": "Amas de casa",
  "indian": "Indio",
  "indonesia": "Indonesia",
  "interracial": "Interracial",
  "japanese": "Japon\xE9s",
  "latina": "Latinas",
  "lesbians": "Lesbianas",
  "lingerie": "Lencer\xEDa",
  "massage": "Masajes",
  "masturbation": "Masturbaci\xF3n",
  "mature": "Maduras",
  "milf": "MILF",
  "nurse": "Enfermeras",
  "office": "Oficina",
  "old-man": "Mayores",
  "orgy": "Org\xEDas",
  "outdoor": "Exteriores",
  "pawg": "PAWG",
  "petite": "Petite",
  "pinay": "Pinay",
  "pornstar": "Actrices",
  "pov-porn": "POV",
  "pregnant": "Embarazadas",
  "public": "P\xFAblico",
  "redhead": "Pelirrojas",
  "shemale": "Shemale",
  "sleep": "Durmiendo",
  "small-tits": "Small Tits",
  "squirt": "Squirt",
  "stepmom": "Madrastras",
  "stepsister": "Hermanastras",
  "striptease": "Striptease",
  "students": "Estudiantes",
  "swingers": "Swingers",
  "teens": "Teen",
  "threesome": "Tr\xEDos",
  "toys": "Juguetes",
  "uniform": "Uniformes",
  "vintage": "Vintage",
  "webcam": "Webcam"
};
var CALIDADES = {
  "": "Cualquiera",
  "720": "720p o m\xE1s",
  "1080": "1080p o m\xE1s",
  "2160": "4K"
};
var DURACIONES = {
  "": "Cualquiera",
  "0-10": "Menos de 10 min",
  "10-30": "De 10 a 30 min",
  "30-60": "De 30 min a 1 h",
  "60-": "M\xE1s de 1 hora"
};
var ORDENES = {
  "": "M\xE1s recientes",
  "top-rated": "Mejor valorados",
  "most-popular": "M\xE1s vistos",
  "longest": "M\xE1s largos"
};
async function createFilter() {
  return {
    categoria: {
      title: "Categor\xEDa",
      options: CATEGORIAS,
      default: "",
      min: 1,
      max: 1
    },
    calidad: { title: "Calidad", options: CALIDADES, default: "", min: 1, max: 1 },
    duracion: {
      title: "Duraci\xF3n",
      options: DURACIONES,
      default: "",
      min: 1,
      max: 1
    },
    orden: { title: "Ordenar por", options: ORDENES, default: "", min: 1, max: 1 }
  };
}
function _uno(filter, k) {
  var _a, _b;
  return (_b = (_a = filter == null ? void 0 : filter[k]) == null ? void 0 : _a[0]) != null ? _b : "";
}
function _ruta(page, keyword, filter) {
  const orden = _uno(filter, "orden");
  const categoria = _uno(filter, "categoria");
  let base;
  if (keyword.trim()) {
    base = `/search/${encodeURIComponent(keyword.trim())}`;
  } else if (categoria) {
    base = `/cat/${categoria}`;
  } else {
    base = "/cat/all";
  }
  if (orden) base += `/${orden}`;
  base += `/${page}/`;
  const q = [];
  const calidad = _uno(filter, "calidad");
  if (calidad) q.push(`quality=${encodeURIComponent(calidad)}`);
  const duracion = _uno(filter, "duracion");
  if (duracion) {
    const [min, max] = duracion.split("-");
    if (min) q.push(`durationmin=${encodeURIComponent(min)}`);
    if (max) q.push(`durationmax=${encodeURIComponent(max)}`);
  }
  return q.length ? `${base}?${q.join("&")}` : base;
}
function _cumple(it, filter) {
  const calidad = _uno(filter, "calidad");
  if (calidad) {
    if (it._altura > 0 && it._altura < Number(calidad)) return false;
  }
  const duracion = _uno(filter, "duracion");
  if (duracion && it._segundos > 0) {
    const [min, max] = duracion.split("-");
    if (min && it._segundos < Number(min) * 60) return false;
    if (max && it._segundos > Number(max) * 60) return false;
  }
  return true;
}
function _limpiar(items) {
  return items.map((it) => {
    const _a = it, { _altura, _segundos } = _a, resto = __objRest(_a, ["_altura", "_segundos"]);
    return resto;
  });
}
var PAGINAS_POR_TANDA = 3;
var MINIMO_DESEABLE = 12;
async function _listar(page, keyword, filter) {
  const hayFiltro = !!(_uno(filter, "calidad") || _uno(filter, "duracion"));
  const salida = [];
  const vistos = /* @__PURE__ */ new Set();
  for (let i = 0; i < (hayFiltro ? PAGINAS_POR_TANDA : 1); i++) {
    const html = await _get(_ruta(page + i, keyword, filter));
    const lote = _itemsDe(html);
    if (lote.length === 0) break;
    for (const it of lote) {
      if (vistos.has(it.url)) continue;
      vistos.add(it.url);
      if (_cumple(it, filter)) salida.push(it);
    }
    if (salida.length >= MINIMO_DESEABLE) break;
  }
  return _limpiar(salida);
}
async function latest(page) {
  return _listar(page, "");
}
async function search(keyword, page, filter) {
  return _listar(page, keyword || "", filter);
}
function _jsonLd(html) {
  for (const m of html.matchAll(
    /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g
  )) {
    if (m[1].indexOf("VideoObject") !== -1) return m[1];
  }
  return "";
}
async function detail(url) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
  const html = await _get(url);
  const ld = _jsonLd(html);
  const title = _decode(((_a = /"name":\s*"((?:[^"\\]|\\.)*)"/.exec(ld)) == null ? void 0 : _a[1]) || "").replace(/\\"/g, '"') || _decode(((_b = /<h1[^>]*>([\s\S]{1,200}?)<\/h1>/.exec(html)) == null ? void 0 : _b[1]) || "").replace(/\s+/g, " ").trim() || "V\xEDdeo";
  const thumbs = ((_c = /"thumbnailUrl":\s*\[([^\]]*)\]/.exec(ld)) == null ? void 0 : _c[1]) || "";
  const urls = [...thumbs.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const cover = urls.find((u) => u.indexOf("imggen") === -1) || urls[0] || ((_d = /"image":\s*"([^"]+)"/.exec(ld)) == null ? void 0 : _d[1]) || ((_e = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/.exec(html)) == null ? void 0 : _e[1]);
  const genres = [];
  for (const re of [
    /href="\/cat\/[a-z0-9-]+\/"[^>]*>([^<]{1,40})</g,
    /href="\/tag\/[a-z0-9-]+\/"[^>]*>([^<]{1,40})</g
  ]) {
    for (const m of html.matchAll(re)) {
      const g = _decode(m[1]).replace(/\s+/g, " ").trim();
      if (g && genres.indexOf(g) === -1) genres.push(g);
      if (genres.length >= 24) break;
    }
  }
  const rating = Number(((_f = /"ratingValue":\s*"?(\d+)/.exec(ld)) == null ? void 0 : _f[1]) || "0");
  const anio = (_g = /"uploadDate":\s*"(\d{4})/.exec(ld)) == null ? void 0 : _g[1];
  const extra = {};
  const w = (_h = /"width":\s*"?(\d+)/.exec(ld)) == null ? void 0 : _h[1];
  const h = (_i = /"height":\s*"?(\d+)/.exec(ld)) == null ? void 0 : _i[1];
  if (w && h) extra["Resoluci\xF3n"] = `${w}x${h}`;
  const vistas = (_j = /"userInteractionCount":\s*(\d+)/.exec(ld)) == null ? void 0 : _j[1];
  if (vistas) extra["Vistas"] = Number(vistas).toLocaleString("es");
  const actores = (_k = [...ld.matchAll(/"actor":\s*\[([\s\S]*?)\]/g) || []][0]) == null ? void 0 : _k[1];
  if (actores) {
    const nombres = [...actores.matchAll(/"name":\s*"([^"]+)"/g)].map(
      (m) => _decode(m[1])
    );
    if (nombres.length) extra["Actores"] = nombres.join(", ");
  }
  const desc = (_l = /<meta[^>]+name="description"[^>]+content="([^"]*)"/.exec(html)) == null ? void 0 : _l[1];
  const calidades = (_m = /available in:\s*([^."]+)/i.exec(desc || "")) == null ? void 0 : _m[1];
  if (calidades) extra["Calidades"] = calidades.trim();
  const mDur = /"duration":\s*"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/.exec(ld);
  const segundos = mDur ? Number(mDur[1] || 0) * 3600 + Number(mDur[2] || 0) * 60 + Number(mDur[3] || 0) : void 0;
  return {
    title,
    cover,
    // Sin sinopsis de verdad: lo que hay son palabras clave, y ya van como
    // géneros. Repetirlas como descripción sería llenar la ficha de ruido.
    description: "",
    // Un vídeo suelto, no una serie: una sola entrada para reproducir. El
    // cliente necesita al menos una para habilitar el botón.
    episodes: [
      {
        title: "Reproducir",
        url,
        thumbnail: cover,
        duration: segundos,
        number: 1
      }
    ],
    genres,
    rating: rating ? rating / 10 : void 0,
    year: anio ? Number(anio) : void 0,
    extra,
    headers: HEADERS
  };
}
function _hashDelReproductor(hash) {
  let out = "";
  for (let i = 0; i < 4; i++) {
    out += parseInt(hash.slice(i * 8, i * 8 + 8), 16).toString(36);
  }
  return out;
}
async function watch(url) {
  var _a, _b, _c;
  const html = await _get(url);
  const vid = (_a = /EP\.video\.player\.vid\s*=\s*'([^']+)'/.exec(html)) == null ? void 0 : _a[1];
  const hash = (_b = /EP\.video\.player\.hash\s*=\s*'([0-9a-f]{32})'/.exec(html)) == null ? void 0 : _b[1];
  if (!vid || !hash) {
    return {
      streams: [],
      pageUrl: url,
      reason: "resolve_failed",
      headers: HEADERS
    };
  }
  const consulta = `/xhr/video/${encodeURIComponent(vid)}?hash=${_hashDelReproductor(hash)}&domain=www.eporner.com&fallback=false&embed=false&supportedFormats=dash,mp4`;
  let fuentes = {};
  try {
    const datos = JSON.parse(await _get(consulta));
    fuentes = ((_c = datos == null ? void 0 : datos.sources) == null ? void 0 : _c.mp4) || {};
  } catch (e) {
    console.log("[ep] el sitio no devolvi\xF3 las fuentes del v\xEDdeo");
  }
  const streams = [];
  for (const etiqueta of Object.keys(fuentes)) {
    const v = fuentes[etiqueta];
    const src = typeof v === "string" ? v : v == null ? void 0 : v.src;
    if (!src || src.indexOf("http") !== 0) continue;
    streams.push({
      url: src,
      // La etiqueta viene ya legible del sitio: "2160p(4K) HD", "1080p HD"...
      quality: etiqueta.trim(),
      label: etiqueta.trim(),
      mimeType: "video/mp4",
      headers: HEADERS,
      // mp4 directo: lo abre el reproductor de la app (medido el 2026-10-13
      // en 41 vídeos de todas las zonas: los 41 abren y dejan saltar).
      nativo: true
    });
  }
  streams.sort((a, b) => _ordenDeCalidad(a.quality) - _ordenDeCalidad(b.quality));
  return {
    streams,
    // Se manda SIEMPRE, no solo cuando no hay streams: si una url firmada
    // caduca entre que se pide y se reproduce, el cliente tiene con qué
    // reintentar sin volver a fallar del todo.
    pageUrl: url,
    headers: HEADERS,
    // Con página pero sin fuentes: el sitio no tiene el vídeo ahora.
    reason: streams.length === 0 ? "servidores_no_disponibles" : void 0
  };
}
function _ordenDeCalidad(etiqueta) {
  const h = _alturaDe(etiqueta);
  const de60 = /60\s*fps/i.test(etiqueta || "") ? 0.5 : 0;
  const preferidas = [720, 1080, 1440, 2160];
  const i = preferidas.indexOf(h);
  if (i >= 0) return i * 2 + de60;
  return 100 + (5e3 - h) / 100 + de60;
}

// OJO: nunca usar url.indexOf('.mp4')/('.m3u8') suelto — algunos dominios de
// hosts (ej. "mp4upload.com") contienen esa subcadena en el propio nombre
// aunque la URL sea una página de embed, no un archivo directo (confirmado
// en vivo: rompía mp4upload por completo, ni siquiera llegaba a llamar
// watch() de la extensión). Exigir que la extensión esté al FINAL del path
// (antes de ?query o #fragment).
// Segundo caso confirmado en vivo (animeytx, host burstcloud.co): la
// extensión SÍ está al final del path ("/embed/<hash>/Nombre.mp4") pero es
// la página embed (HTML, jwplayer), no el archivo — el nombre real del
// archivo subido se refleja en la URL de la página. Un "/embed/" real no
// necesita servir el archivo así, así que cualquier URL con ese segmento se
// trata como página, no como media directa, dejando que la extensión (que
// sí sabe resolverla) se ocupe.
// Tercer caso confirmado en vivo (animejara, host streamtape.com): el mismo
// truco pero sin "/embed/" — streamtape sirve sus páginas como
// "/e/{id}/{nombre-original}.mp4" (content-type: text/html real, confirmado
// con curl). Cualquier host de esta lista (todos con resolver propio en el
// SDK, ver Fast-path 2 más abajo) NUNCA cuenta como media directa, sin
// importar cómo termine la URL — si sabemos resolverlo, que lo resuelva el
// SDK en vez de asumir que la extensión final "por casualidad" ya es el
// archivo real.
var _KNOWN_EMBED_HOSTS = {
  yourupload: 'YourUpload', yupload: 'YourUpload',
  'voe.sx': 'Voe', 'voe.': 'Voe',
  'hqq.': 'Netu', 'netu.': 'Netu',
  streamtape: 'Streamtape', stape: 'Streamtape',
  mixdrop: 'Mixdrop', mxdrop: 'Mixdrop',
  mp4upload: 'Mp4Upload',
  // La clave lleva "/file" a propósito: el enlace YA resuelto vive en
  // download####.mediafire.com y también contiene "mediafire", así que una
  // clave suelta lo haría pasar por página de embed y volvería a resolverse.
  'mediafire.com/file': 'Mediafire',
  doodstream: 'Doodstream', ds2play: 'Doodstream', ds2video: 'Doodstream',
  // dsvplay/playmogo faltaban acá: son la misma red de Doodstream (dsvplay
  // redirige a playmogo), y sin la clave el fast-path no los reconocía como
  // embed y nunca llegaban al resolver que sí sabe resolverlos.
  dsvplay: 'Doodstream', playmogo: 'Doodstream',
  hexload: 'Hexload',
  savefiles: 'Savefiles', streamhls: 'Savefiles',
  bysekoze: 'Byse',
  streamwish: 'Streamwish', wishfast: 'Streamwish',
  vidhide: 'Streamwish', filelions: 'Streamwish',
  filemoon: 'Filemoon', moonplayer: 'Filemoon',
  luluvdo: 'Luluvdo', bysekoze: 'Bysekoze',
  pixeldrain: 'Pixeldrain',
  sendvid: 'Sendvid', uqload: 'Uqload',
  upstream: 'Upstream',
};
// Solo la RUTA, sin lo que venga despues de ? o #.
//
// Mirar la direccion entera daba falsos positivos que terminaban en "Error de
// reproduccion": hay servidores que son una pagina normal y llevan el video de
// verdad DENTRO de un parametro, por ejemplo
//   https://un-blog.blogspot.com/?player=fluidplayer&link=https%3A%2F%2F...%2Fpeli.mp4
// Eso termina en ".mp4", asi que se daba por buena la pagina y se le mandaba al
// reproductor un HTML en vez de un video. Con la ruta sola, esa direccion ya no
// pasa por directa y sigue su camino normal hasta resolverse.
function _rutaDe(u) {
  var sinAncla = u.split('#')[0];
  return sinAncla.split('?')[0];
}
function _isDirectMediaUrl(u) {
  if (typeof u !== 'string') return false;
  if (/\/embed\//i.test(u)) return false;
  var lower = u.toLowerCase();
  for (var _k in _KNOWN_EMBED_HOSTS) {
    if (lower.indexOf(_k) !== -1) return false;
  }
  return /\.(mp4|m3u8|mkv|webm)$/i.test(_rutaDe(u));
}
function _mediaType(u) {
  return /\.mp4$/i.test(_rutaDe(u)) ? 'mp4' : 'hls';
}

// Un episodio del SDK ({title, url, thumbnail?, duration?, airDate?}) como
// lo espera PrismHub ({name, url, ...}). Antes solo pasaban name y url: la
// miniatura, la duración y la fecha que ya mandaba la extensión se perdían
// acá. Lo que no viene, no se agrega (PrismHub sigue igual que antes).
function _epApp(e, primeroName) {
  var o = {
    name: primeroName ? (e.name || e.title || e.url) : (e.title || e.name || e.url),
    url: e.url
  };
  if (e.thumbnail) o.thumbnail = String(e.thumbnail);
  if (Array.isArray(e.previews)) {
    var pv = e.previews.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 4);
    if (pv.length) o.previews = pv;
  }
  if (typeof e.duration === 'number' && e.duration > 0) o.duration = e.duration;
  if (e.airDate) o.airDate = String(e.airDate);
  return o;
}

export default class extends Extension {
  // El segundo argumento son las opciones de la app (hoy: `{adultos: true}`
  // con el modo para adultos de la sesión encendido). Una extensión que no las usa
  // las ignora; sin pasarlas, ninguna podía enterarse.
  async latest(page, opciones) { return latest(page, opciones); }
  async search(kw, page, filter) { return search(kw, page, filter); }
  async createFilter(filter) { return (typeof createFilter === 'function') ? createFilter(filter) : {}; }
  async top(filter, page) { return (typeof top === 'function') ? top(filter, page) : []; }
  async createTopFilter() { return (typeof createTopFilter === 'function') ? createTopFilter() : {}; }

  // Solo las extensiones "type": "live" implementan estas tres — el resto
  // nunca las llama (PrismHub las gatea por ExtensionType.live), así que el
  // guard `typeof X === 'function'` alcanza: no hace falta saber el tipo acá.
  async schedule() { return (typeof schedule === 'function') ? schedule() : []; }
  async channels() { return (typeof channels === 'function') ? channels() : []; }
  async resolveSignal(id) {
    return (typeof resolveSignal === 'function') ? resolveSignal(id) : [];
  }

  // Adapta el detail de Prism+ al de PrismHub: episodios planos [{title,url}] ->
  // grupos [{title, urls:[{name,url}]}], y description -> desc.
  async detail(url) {
    var d = await detail(url);
    if (!d || typeof d !== 'object') return d;
    var eps = Array.isArray(d.episodes) ? d.episodes : [];
    var grouped;
    // Temporadas: el SDK las expone como d.seasons ([{title, episodes:[]}]),
    // y PrismHub ya sabe mostrar varios grupos (el selector "Episodios" del
    // detalle) — pero este adaptador las IGNORABA por completo, así que una
    // serie con temporadas separadas llegaba aplastada en un solo grupo
    // "Episodios" (confirmado con FuegoCine, que ya las armaba bien desde
    // hace rato). Si vienen temporadas, cada una es un grupo.
    var seasons = Array.isArray(d.seasons) ? d.seasons : [];
    if (seasons.length) {
      grouped = seasons.filter(function (s) {
        return s && Array.isArray(s.episodes) && s.episodes.length;
      }).map(function (s, i) {
        return {
          title: s.title || ('Temporada ' + (i + 1)),
          urls: s.episodes.filter(function (e) {
            return e && e.url;
          }).map(function (e) {
            return _epApp(e, false);
          })
        };
      });
    }
    // Si no hubo temporadas utilizables, seguir con el camino de siempre.
    if (grouped && !grouped.length) grouped = undefined;
    if (grouped) {
      // ya resuelto arriba
    } else if (eps.length && eps[0] && Array.isArray(eps[0].urls)) {
      grouped = eps.map(function (g) {
        return {
          title: g.title || 'Episodios',
          urls: (Array.isArray(g.urls) ? g.urls : []).filter(function (e) {
            return e && e.url;
          }).map(function (e) {
            return _epApp(e, true);
          })
        };
      });
    } else {
      grouped = [{
        title: 'Episodios',
        urls: eps.filter(function (e) { return e && e.url; }).map(function (e) {
          return _epApp(e, false);
        })
      }];
    }
    // Object.assign(d, ...) primero — antes este wrapper reconstruía el
    // objeto a mano con solo estos 5 campos, así que TODO lo demás que la
    // extensión devuelve (genres, rating, status, extra y sobre todo type,
    // crítico para una extensión "mixed" como ShadeManga) se perdía en
    // silencio. Confirmado en vivo: un manga de ShadeManga abría el
    // reproductor de video en vez del lector porque type nunca llegaba a
    // PrismHub, cayendo al default de ExtensionUtils.resolveType.
    return Object.assign({}, d, {
      title: d.title || '',
      cover: d.cover,
      desc: d.desc || d.description || '',
      episodes: grouped,
      headers: d.headers
    });
  }
  async checkUpdate(url) { return (typeof checkUpdate === 'function') ? checkUpdate(url) : {}; }

  // Adapta el formato de Prism+ ({streams:[{url,quality,headers}]}) al contrato
  // de watch de PrismHub ({type,url,headers} + X-Servers para el selector de
  // servidores). Maneja 3 casos:
  //   1. URL directa (.m3u8/.mp4) → fast-path, devolver inmediatamente.
  //   2. URL de embed externo conocido (voe.sx, yourupload.com, netu, etc.) →
  //      resolveEmbed on-demand. Aplica a TODAS las extensiones.
  //   3. URL de episodio normal → llamar watch() de la extensión.
  async watch(url) {
    // Fast-path 1: URL ya resuelta (stream directo .m3u8 o .mp4).
    // El wrapper del build script la devuelve sin llamar a la extensión.
    //
    // Salvo que la extensión diga que ESA dirección hay que volver a
    // resolverla (`volverAResolver`, opcional: si no la define, nada cambia).
    // Es el caso de un CDN que pide una credencial que no viaja con la
    // dirección y que además vence: devuelta tal cual, con cabeceras vacías,
    // da 403. Medido con Vimeos en LaMovie (2026-12-22).
    var _reresolver = typeof volverAResolver === 'function' &&
        volverAResolver(url) === true;
    if (typeof url === 'string' && url.indexOf('http') === 0 &&
        _isDirectMediaUrl(url) && !_reresolver) {
      return { type: _mediaType(url), url: url, headers: {} };
    }

    // Fast-path 2: embed URL de host conocido — resolver on-demand con el SDK.
    // PrismHub llama runtime.watch(embedUrl) desde switchServer() cuando el usuario
    // elige un servidor cuya URL no es un stream directo. Aplica a todas las
    // extensiones que bundleen el SDK (resolveEmbed disponible como global).
    if (typeof url === 'string' && url.indexOf('http') === 0 &&
        typeof resolveEmbed === 'function') {
      var _lurl = url.toLowerCase();
      var _sname = null;
      for (var _k in _KNOWN_EMBED_HOSTS) {
        if (_lurl.indexOf(_k) !== -1) { _sname = _KNOWN_EMBED_HOSTS[_k]; break; }
      }
      if (_sname) {
        try {
          var _res = await resolveEmbed(_sname, url, '');
          if (_res && _res.url) {
            return {
              type: _mediaType(_res.url),
              url: _res.url,
              headers: _res.headers || {}
            };
          }
        } catch (_e) { /* resolveEmbed falló — continuar con la extensión */ }
      }
    }

    var r = await watch(url);
    if (!r || !Array.isArray(r.streams)) return r;
    var streams = r.streams.filter(function (s) { return s && s.url; });
    var pageUrl = r.pageUrl || '';
    if (streams.length === 0) {
      // El MOTIVO viaja a la app (sistema global de mensajes): con él dice si
      // el problema es de la extensión (el sitio no tiene el contenido, sus
      // servidores no responden) y no de la app. Va después de un # para que
      // una app vieja lo siga tomando como un error igual que antes.
      var motivo = typeof r.reason === 'string' && r.reason ? r.reason : '';
      if (pageUrl && !motivo) {
        return { type: 'hls', url: 'page://' + pageUrl,
          headers: { 'X-Page-Url': pageUrl } };
      }
      return { type: 'hls', url: 'error://Sin servidores disponibles' +
        (motivo ? '#motivo=' + encodeURIComponent(motivo) : ''), headers: {} };
    }
    var servers = {}, referers = {}, nativos = {}, hayNativos = false;
    var calidades = {}, hayCalidades = false;
    for (var i = 0; i < streams.length; i++) {
      var s = streams[i];
      var nm = s.quality || s.server || ('Servidor ' + (i + 1));
      // Un sitio puede ofrecer DOS veces el mismo servidor —FuegoCine lista dos
      // "FC" en Ghost Rider 2 y dos "Drive" en Supergirl, cada uno con su propia
      // direccion— y como esto es un objeto con el nombre de clave, el segundo
      // pisaba al primero y esa opcion se PERDIA. El usuario las veia en la web
      // y no en la app. Se numeran a partir del segundo para que salgan todos:
      // a veces uno de los dos anda mejor o se ve mejor.
      if (servers[nm] !== undefined) {
        var rep = 2;
        while (servers[nm + ' ' + rep] !== undefined) rep++;
        nm = nm + ' ' + rep;
      }
      servers[nm] = s.url;
      if (s.headers && s.headers.Referer) referers[nm] = s.headers.Referer;
      // El rayo/mundo de la tira de servidores, cuando la extension lo sabe.
      // Solo viaja lo que la extension declara: si no dice nada, la app sigue
      // decidiendolo como venia haciendolo.
      if (typeof s.nativo === 'boolean') { nativos[nm] = s.nativo; hayNativos = true; }
      // La calidad que declara el sitio NO viaja: es lo que el sitio promete,
      // no lo que se midio, y no coincide. Medido en FuegoCine: dice
      // "FHD (1080p)" de UA y UA solo publica 480p y 720p. Mostrarselo al
      // usuario como si fuera la calidad real seria repetirle una promesa que
      // no se cumple — mejor que el reproductor diga lo que de verdad esta
      // reproduciendo. Se deja el canal armado por si algun dia hay una
      // calidad MEDIDA que valga la pena mandar.
    }
    var p = streams[0];
    var extra = {
      'X-Servers': JSON.stringify(servers),
      'X-Primary-Server': p.quality || p.server || 'Servidor 1',
      'X-Server-Referers': JSON.stringify(referers)
    };
    if (hayNativos) extra['X-Server-Native'] = JSON.stringify(nativos);
    if (hayCalidades) extra['X-Server-Quality'] = JSON.stringify(calidades);
    if (pageUrl) extra['X-Page-Url'] = pageUrl;
    return {
      type: _mediaType(p.url),
      url: p.url,
      subtitles: r.subtitles || [],
      headers: Object.assign({}, p.headers || {}, extra)
    };
  }
}
