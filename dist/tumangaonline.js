// ==PrismHubExtension==
// @name         TuMangaOnline
// @version      1.1.9
// @author       PrismPlus
// @lang         es
// @license      MIT
// @package      io.prismhub.tumangaonline
// @type         manga
// @nsfw         false
// @latestLabel  lo-mas-leido
// @webSite      https://zonatmo.org
// @description  El catálogo de ZonaTMO en español: manga, manhwa, manhua, webtoons, novelas y más. Filtros por tipo, demografía, estado y más de 80 géneros.
// ==/PrismHubExtension==
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));

// sdk/http.ts
var DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// sdk/html.ts
function stripTags(html) {
  return html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
function decodeEntities(html) {
  return html.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10))).replace(
    /&([a-zA-Z][a-zA-Z0-9]*);/g,
    (m, name) => {
      var _a;
      return (_a = _NAMED_ENTITIES[name]) != null ? _a : m;
    }
  );
}
var _NAMED_ENTITIES = {
  // Vocales acentuadas y eñe — el caso común en español
  aacute: "\xE1",
  eacute: "\xE9",
  iacute: "\xED",
  oacute: "\xF3",
  uacute: "\xFA",
  Aacute: "\xC1",
  Eacute: "\xC9",
  Iacute: "\xCD",
  Oacute: "\xD3",
  Uacute: "\xDA",
  ntilde: "\xF1",
  Ntilde: "\xD1",
  uuml: "\xFC",
  Uuml: "\xDC",
  // Otros idiomas latinos que aparecen en títulos (francés, portugués, alemán)
  agrave: "\xE0",
  egrave: "\xE8",
  igrave: "\xEC",
  ograve: "\xF2",
  ugrave: "\xF9",
  Agrave: "\xC0",
  Egrave: "\xC8",
  Igrave: "\xCC",
  Ograve: "\xD2",
  Ugrave: "\xD9",
  acirc: "\xE2",
  ecirc: "\xEA",
  icirc: "\xEE",
  ocirc: "\xF4",
  ucirc: "\xFB",
  Acirc: "\xC2",
  Ecirc: "\xCA",
  Icirc: "\xCE",
  Ocirc: "\xD4",
  Ucirc: "\xDB",
  atilde: "\xE3",
  otilde: "\xF5",
  Atilde: "\xC3",
  Otilde: "\xD5",
  auml: "\xE4",
  ouml: "\xF6",
  Auml: "\xC4",
  Ouml: "\xD6",
  ccedil: "\xE7",
  Ccedil: "\xC7",
  szlig: "\xDF",
  aring: "\xE5",
  Aring: "\xC5",
  aelig: "\xE6",
  AElig: "\xC6",
  oslash: "\xF8",
  Oslash: "\xD8",
  // Signos y puntuación
  iexcl: "\xA1",
  iquest: "\xBF",
  excl: "!",
  quest: "?",
  ordf: "\xAA",
  ordm: "\xBA",
  deg: "\xB0",
  laquo: "\xAB",
  raquo: "\xBB",
  hellip: "\u2026",
  mdash: "\u2014",
  ndash: "\u2013",
  minus: "\u2212",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  bull: "\u2022",
  middot: "\xB7",
  sbquo: "\u201A",
  bdquo: "\u201E",
  apos: "'",
  lpar: "(",
  rpar: ")",
  comma: ",",
  period: ".",
  colon: ":",
  semi: ";",
  sol: "/",
  bsol: "\\",
  num: "#",
  dollar: "$",
  percnt: "%",
  plus: "+",
  equals: "=",
  ast: "*",
  commat: "@",
  lowbar: "_",
  verbar: "|",
  // Símbolos
  euro: "\u20AC",
  pound: "\xA3",
  yen: "\xA5",
  cent: "\xA2",
  curren: "\xA4",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122",
  sect: "\xA7",
  para: "\xB6",
  times: "\xD7",
  divide: "\xF7",
  plusmn: "\xB1",
  frac12: "\xBD",
  frac14: "\xBC",
  frac34: "\xBE",
  sup1: "\xB9",
  sup2: "\xB2",
  sup3: "\xB3",
  micro: "\xB5",
  not: "\xAC",
  shy: "",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  zwnj: "",
  zwj: ""
};

// sdk/varios.ts
var TOPE_DE_PEDIDOS = 3;
function elegidos(filter, clave, sinElegir = "") {
  var _a;
  const salida = [];
  for (const v of (_a = filter == null ? void 0 : filter[clave]) != null ? _a : []) {
    if (v && v !== sinElegir && salida.indexOf(v) < 0) salida.push(v);
  }
  return salida;
}
function conUno(filter, clave, valor) {
  return __spreadProps(__spreadValues({}, filter != null ? filter : {}), { [clave]: [valor] });
}
var _entregadas = /* @__PURE__ */ new Map();
var _CONSULTAS_GUARDADAS = 6;
async function cualquiera(consulta, page, valores, pedir) {
  var _a;
  let fallo;
  let fallaron = 0;
  const listas = await Promise.all(
    valores.map(
      (v) => pedir(v).catch((e) => {
        fallo = e;
        fallaron++;
        return [];
      })
    )
  );
  if (fallaron === valores.length && fallaron > 0) throw fallo;
  const clave = `${consulta}|${valores.join(",")}`;
  let vistas = _entregadas.get(clave);
  if (page <= 1 || !vistas) {
    vistas = /* @__PURE__ */ new Set();
    _entregadas.delete(clave);
    _entregadas.set(clave, vistas);
    while (_entregadas.size > _CONSULTAS_GUARDADAS) {
      _entregadas.delete(_entregadas.keys().next().value);
    }
  }
  const veces = {};
  for (const l of listas) for (const it of l) veces[it.url] = ((_a = veces[it.url]) != null ? _a : 0) + 1;
  const enVarias = [];
  const resto = [];
  const largo = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < largo; i++) {
    for (const l of listas) {
      const it = l[i];
      if (!it || vistas.has(it.url)) continue;
      vistas.add(it.url);
      (veces[it.url] > 1 ? enVarias : resto).push(it);
    }
  }
  return enVarias.concat(resto);
}

// extensions/tumangaonline/index.ts
var BASE = "https://zonatmo.org";
async function _get(url) {
  const raw = await sendMessage(
    "request",
    JSON.stringify([
      url,
      {
        method: "get",
        headers: { Referer: `${BASE}/`, "User-Agent": DESKTOP_UA }
      }
    ])
  );
  try {
    return JSON.parse(raw);
  } catch (e) {
    return raw;
  }
}
function _buildQuery(params) {
  const parts = [];
  for (const key of Object.keys(params)) {
    const value = params[key];
    if (!value) continue;
    if (Array.isArray(value)) {
      for (const v of value) if (v) parts.push(`${key}=${encodeURIComponent(v)}`);
    } else {
      parts.push(`${key}=${encodeURIComponent(value)}`);
    }
  }
  return parts.join("&");
}
function _fullUrl(url) {
  if (url.indexOf("http") === 0) return url;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function _parseCatalog(html) {
  const items = [];
  const re = /<a href="(https:\/\/zonatmo\.org\/library\/[a-z_]+\/\d+\/[a-z0-9-]+)">\s*<div class="thumbnail book lazy-cover" data-bg="([^"]+)">[\s\S]*?<h4 class="text-truncate" title="([^"]+)">/g;
  for (const m of html.matchAll(re)) {
    items.push({
      title: decodeEntities(m[3].trim()),
      url: m[1],
      cover: m[2]
    });
  }
  return items;
}
var _finDelSemanal = null;
var _yaEnElTop = /* @__PURE__ */ new Set();
var _topModo = "";
function _aSacar(adultos, sin) {
  const otros = (sin != null ? sin : []).filter((g) => /^\d+$/.test(g));
  return (adultos ? otros : _GENEROS_ADULTOS).slice(0, 5);
}
async function _top(orden, page, excluidos) {
  const query = _buildQuery({
    sort: orden,
    "exclude_genders[]": excluidos,
    page: page > 1 ? String(page) : void 0
  });
  return _parseCatalog(await _get(`${BASE}/biblioteca?${query}`));
}
async function latest(page, opciones) {
  const adultos = (opciones == null ? void 0 : opciones.adultos) === true;
  const excluidos = _aSacar(adultos, opciones == null ? void 0 : opciones.sin);
  const modo = excluidos.join();
  if (page <= 1 || modo !== _topModo) {
    _finDelSemanal = null;
    _yaEnElTop.clear();
    _topModo = modo;
  }
  if (_finDelSemanal === null) {
    const semanal = await _top("weekly", page, excluidos);
    if (semanal.length > 0) {
      for (const o of semanal) _yaEnElTop.add(o.url);
      return semanal;
    }
    _finDelSemanal = page - 1;
  }
  for (let i = 0; i < 3; i++) {
    const mensual = await _top("monthly", page - _finDelSemanal + i, excluidos);
    if (mensual.length === 0) return [];
    const nuevas = mensual.filter((o) => !_yaEnElTop.has(o.url));
    for (const o of nuevas) _yaEnElTop.add(o.url);
    if (nuevas.length > 0) return nuevas;
  }
  return [];
}
async function search(keyword, page, filter) {
  var _a, _b, _c, _d;
  const tipos = elegidos(filter, "tipo");
  if (tipos.length > 1) {
    const otros = `${keyword}|${JSON.stringify(__spreadProps(__spreadValues({}, filter), { tipo: [] }))}`;
    return cualquiera(
      otros,
      page,
      tipos.slice(0, TOPE_DE_PEDIDOS),
      (t) => search(keyword, page, conUno(filter, "tipo", t))
    );
  }
  const orden = ((_a = filter == null ? void 0 : filter["orden"]) == null ? void 0 : _a[0]) || "likes_count";
  const query = _buildQuery({
    title: keyword.trim() || void 0,
    type: tipos[0],
    demography: (_b = filter == null ? void 0 : filter["demografia"]) == null ? void 0 : _b[0],
    status: (_c = filter == null ? void 0 : filter["estado"]) == null ? void 0 : _c[0],
    "genders[]": elegidos(filter, "genero"),
    // Sin lo explícito, salvo que se pida a propósito. El defecto es 'no', y
    // se toma también cuando no viene filtro ninguno: ese es el caso del Home
    // y del buscador normal.
    "exclude_genders[]": _aSacar(
      ((_d = filter == null ? void 0 : filter["adulto"]) == null ? void 0 : _d[0]) === "si",
      filter == null ? void 0 : filter["__sin"]
    ),
    order_item: orden === "likes_count" ? void 0 : orden,
    order_dir: orden === "likes_count" ? void 0 : orden === "alphabetically" ? "asc" : "desc",
    page: page > 1 ? String(page) : void 0
  });
  const html = await _get(`${BASE}/biblioteca${query ? `?${query}` : ""}`);
  return _parseCatalog(html);
}
var _TYPE_OPTIONS = {
  "": "Todos",
  manga: "Manga",
  manhua: "Manhua",
  manhwa: "Manhwa",
  webtoon: "Webtoon",
  novel: "Novela",
  comic: "Comic",
  one_shot: "One shot",
  doujinshi: "Doujinshi",
  oel: "OEL"
};
var _DEMOGRAPHY_OPTIONS = {
  "": "Todas",
  seinen: "Seinen",
  shoujo: "Shoujo",
  shounen: "Shounen",
  josei: "Josei",
  kodomo: "Kodomo"
};
var _STATUS_OPTIONS = {
  "": "Todos",
  ongoing: "En emisi\xF3n",
  completed: "Completado",
  ended: "Finalizado",
  hiatus: "En pausa",
  cancelled: "Cancelado"
};
var _GENRE_OPTIONS = {
  "": "Todos",
  "1": "Acci\xF3n",
  "2": "Aventura",
  "3": "Comedia",
  "4": "Drama",
  "5": "Fantas\xEDa",
  "6": "Horror",
  "7": "Misterio",
  "8": "Romance",
  "9": "Ciencia Ficci\xF3n",
  "10": "Slice of Life",
  "11": "Deportes",
  "12": "Sobrenatural",
  "13": "Thriller",
  "14": "Hist\xF3rico",
  "15": "Psicol\xF3gico",
  "16": "Isekai",
  "17": "Mecha",
  "18": "Escolar",
  "19": "Ecchi",
  "20": "Harem",
  "22": "Recuentos de la vida",
  "23": "Shoujo",
  "24": "Regresi\xF3n",
  "25": "Familia",
  "26": "Magia",
  "27": "+18",
  "28": "Vida Escolar",
  "29": "Smut",
  "30": "Boys Love",
  "31": "Yaoi",
  "32": "Adulto",
  "33": "Maduro",
  "34": "Supernatural",
  "35": "Girls Love",
  "36": "Reencarnaci\xF3n",
  "37": "Tragedia",
  "38": "Transmigraci\xF3n",
  "39": "Sistema",
  "40": "Harem Inverso",
  "41": "Artes Marciales",
  "42": "Shonen",
  "43": "Militar",
  "44": "Gore",
  "46": "Deporte",
  "47": "Apocal\xEDptico",
  "48": "Supervivencia",
  "49": "Realidad Virtual",
  "50": "Demonios",
  "51": "Josei",
  "52": "Yuri",
  "53": "Seinen",
  "54": "G\xE9nero Bender",
  "56": "Parodia",
  "57": "Vampiros",
  "58": "Superpoderes",
  "59": "Samur\xE1i",
  "62": "Ciberpunk",
  "64": "Guerra",
  "65": "Policiaco",
  "66": "Crimen",
  "68": "Traps",
  "73": "Shounen",
  "76": "Action",
  "77": "Adventure",
  "78": "Fantasy",
  "80": "BL (Boys Love)",
  "83": "Comedy",
  "84": "School",
  "86": "Novela",
  "87": "Historical",
  "90": "Military",
  "92": "Doujinshi",
  "99": "Sports",
  "101": "Psychological",
  "102": "Mystery",
  "104": "Oneshot",
  "106": "Manhwa",
  "107": "Manga",
  "111": "Academia",
  "114": "Webtoon",
  "119": "Reincarnation",
  "124": "Viaje en el tiempo",
  "127": "Time Travel",
  // Los que el sitio fue sumando (formulario leído el 2026-12-28). Quedan
  // afuera los que no son géneros: nombres de grupos, chistes y edades.
  "63": "M\xFAsica",
  "79": "Gender Bender",
  "82": "Fantas\xEDa urbana",
  "85": "Music",
  "88": "Mitolog\xEDa",
  "91": "Gourmet",
  "94": "Shonen-ai",
  "95": "Shonen-ai (Yaoi Soft)",
  "96": "Yaoi (Soft)",
  "103": "Vampire",
  "105": "Vida Cotidiana",
  "108": "School Life",
  "110": "Premiados",
  "112": "Cultivo",
  "116": "Videojuegos",
  "121": "Fantas\xEDa oscura",
  "122": "Suspense",
  "128": "Venganza",
  "129": "Shounen Ai",
  "131": "Sci-Fi",
  "132": "Omegaverse",
  "134": "Antih\xE9roe",
  "138": "Murim",
  "147": "Detective",
  "152": "Universitarios",
  "158": "Oficina",
  "164": "Mafia"
};
var _ORDER_OPTIONS = {
  likes_count: "M\xE1s gustados",
  score: "Mejor puntuados",
  creation: "Agregados hace poco",
  release_date: "Fecha de estreno",
  num_chapters: "M\xE1s cap\xEDtulos",
  alphabetically: "A - Z"
};
var _GENEROS_ADULTOS = ["27", "32", "123", "29", "33"];
async function createFilter() {
  return {
    // Primero, y con `adultOption`: es la marca con la que PrismHub reconoce
    // una puerta a contenido para adultos. Con ella, el app manda SIEMPRE el
    // valor seguro desde el Inicio y desde el buscador normal, y solo la abre
    // dentro de la Zona +18.
    adulto: {
      title: "Contenido adulto",
      options: { no: "No", si: "S\xED" },
      default: "no",
      adultOption: "si",
      min: 1,
      max: 1
    },
    orden: { title: "Orden", options: _ORDER_OPTIONS, default: "likes_count", min: 1, max: 1 },
    tipo: { title: "Tipo", options: _TYPE_OPTIONS, default: "", min: 1, max: TOPE_DE_PEDIDOS, combina: "cualquiera" },
    demografia: { title: "Demograf\xEDa", options: _DEMOGRAPHY_OPTIONS, default: "", min: 1, max: 1 },
    estado: { title: "Estado", options: _STATUS_OPTIONS, default: "", min: 1, max: 1 },
    genero: { title: "G\xE9nero", options: _GENRE_OPTIONS, default: "", min: 1, max: 6, combina: "todos", excluye: true }
  };
}
async function detail(url) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x;
  const fullUrl = _fullUrl(url);
  const html = await _get(fullUrl);
  const titleHtml = (_d = (_c = (_a = /<h1 class="zt-hd__title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i.exec(html)) == null ? void 0 : _a[1]) != null ? _c : (_b = /<h1 class="element-title[^"]*">([\s\S]*?)<\/h1>/i.exec(html)) == null ? void 0 : _b[1]) != null ? _d : "";
  let title = decodeEntities(
    stripTags(titleHtml.replace(/<small[\s\S]*?<\/small>/gi, ""))
  ).trim();
  if (!title) {
    const og = (_f = (_e = /<meta property="og:title" content="([^"]+)"/i.exec(html)) == null ? void 0 : _e[1]) != null ? _f : "";
    title = decodeEntities(og).replace(/^Ver\s+/i, "").replace(/\s+Online Gratis\s*\|.*$/i, "").replace(/\s*\|\s*ZonaTMO\s*$/i, "").trim();
  }
  const cover = (_k = (_i = (_g = /<div class="zt-hd__cover">\s*<img src="([^"]+)"/i.exec(html)) == null ? void 0 : _g[1]) != null ? _i : (_h = /<img class="book-thumbnail" src="([^"]+)"/i.exec(html)) == null ? void 0 : _h[1]) != null ? _k : (_j = /<meta property="og:image" content="([^"]+)"/i.exec(html)) == null ? void 0 : _j[1];
  const description = stripTags(
    (_m = (_l = /<p[^>]*id="manga-synopsis"[^>]*>([\s\S]*?)<\/p>/i.exec(html)) == null ? void 0 : _l[1]) != null ? _m : ""
  ).trim();
  const genres = [];
  for (const m of html.matchAll(/class="zt-hd__genre"[^>]*>\s*([^<]+?)\s*</g)) {
    genres.push(decodeEntities(m[1].trim()));
  }
  if (genres.length === 0) {
    for (const m of html.matchAll(
      /class="badge badge-primary py-2 px-4 mx-1 my-2"\s*href="https:\/\/zonatmo\.org\/biblioteca\?genders\[\]=\d+">\s*([^<]+?)\s*</g
    )) {
      genres.push(decodeEntities(m[1].trim()));
    }
  }
  const estadoNuevo = (_n = /zt-hd__state--([a-z]+)/i.exec(html)) == null ? void 0 : _n[1];
  const statusText = (_p = (_o = /class="book-status [a-z]+">(?:[\s\S]*?<\/span>)?\s*([^<]+)</i.exec(html)) == null ? void 0 : _o[1]) == null ? void 0 : _p.trim();
  const status = estadoNuevo === "publishing" || statusText === "En curso" ? "ongoing" : estadoNuevo === "ended" || statusText === "Completado" || statusText === "Finalizado" ? "completed" : estadoNuevo === "hiatus" || statusText === "Hiatus" ? "hiatus" : void 0;
  const cifras = /* @__PURE__ */ new Map();
  for (const m of html.matchAll(
    /<b[^>]*>(?:<i[^>]*><\/i>)?\s*([^<]*?)\s*<\/b>\s*<span>([^<]+)<\/span>/g
  )) {
    cifras.set(m[2].trim().toLowerCase(), m[1].trim());
  }
  const anio = parseInt((_q = cifras.get("estreno")) != null ? _q : "", 10);
  const puntaje = parseFloat((_r = cifras.get("puntuaci\xF3n")) != null ? _r : "");
  const extra = {};
  for (const m of html.matchAll(/<dt>\s*([^<]+?)\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)) {
    const clave = decodeEntities(m[1].trim());
    if (/^(subido por|actualizado)$/i.test(clave)) continue;
    const valor = decodeEntities(stripTags(m[2]).replace(/\s+/g, " ")).trim();
    if (valor) extra[clave] = valor;
  }
  const kicker = (_t = (_s = /<p class="zt-hd__kicker">([\s\S]*?)<\/p>/i.exec(html)) == null ? void 0 : _s[1]) != null ? _t : "";
  const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const tipo = (_u = /<a[^>]*>\s*([^<]+?)\s*<\/a>/i.exec(kicker)) == null ? void 0 : _u[1];
  if (tipo) extra["Tipo"] = mayuscula(decodeEntities(tipo));
  const demografia = (_v = /<span>\s*([^<]+?)\s*<\/span>/i.exec(kicker)) == null ? void 0 : _v[1];
  if (demografia) extra["Demograf\xEDa"] = mayuscula(decodeEntities(demografia));
  const visitas = cifras.get("visitas");
  if (visitas) extra["Visitas"] = visitas;
  const otros = [];
  const alt = (_w = /<p class="zt-hd__alt">([\s\S]*?)<\/p>/i.exec(html)) == null ? void 0 : _w[1];
  if (alt) otros.push(decodeEntities(stripTags(alt)).trim());
  const lista = (_x = /<details class="zt-hd__alts[^"]*"[^>]*>([\s\S]*?)<\/details>/i.exec(html)) == null ? void 0 : _x[1];
  if (lista) {
    for (const m of lista.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
      otros.push(decodeEntities(stripTags(m[1])).trim());
    }
  }
  const otrosUnicos = [...new Set(otros.filter((o) => o && o !== title))];
  if (otrosUnicos.length > 0) extra["T\xEDtulos alternativos"] = otrosUnicos.join(" | ");
  const episodes = [];
  const chapterRe = /data-number="([0-9.]+)">\s*Capítulo [0-9.]+\s*<\/span>[\s\S]*?<a href="(https:\/\/zonatmo\.org\/view_uploads\/\d+)" class="btn btn-sm btn-primary">/g;
  const capitulos = [...html.matchAll(chapterRe)];
  capitulos.forEach((m, i) => {
    var _a2, _b2, _c2;
    const num = parseFloat(m[1]);
    const desde = ((_a2 = m.index) != null ? _a2 : 0) + m[0].length;
    const hasta = (_c2 = (_b2 = capitulos[i + 1]) == null ? void 0 : _b2.index) != null ? _c2 : html.length;
    const f = /fa-calendar[^>]*><\/i>\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(
      html.slice(desde, hasta)
    );
    episodes.push({
      title: `Cap\xEDtulo ${m[1]}`,
      url: m[2],
      number: Number.isFinite(num) ? num : void 0,
      airDate: f ? `${f[3]}-${f[2]}-${f[1]}` : void 0
    });
  });
  episodes.reverse();
  return {
    title,
    cover,
    description,
    genres,
    episodes,
    status,
    year: Number.isFinite(anio) && anio > 0 ? anio : void 0,
    rating: Number.isFinite(puntaje) && puntaje > 0 ? puntaje : void 0,
    extra: Object.keys(extra).length > 0 ? extra : void 0
  };
}
async function watch(url) {
  const html = await _get(_fullUrl(url));
  const urls = [];
  const vistos = /* @__PURE__ */ new Set();
  const limpio = html.replace(/<!--[^]*?-->|<script\b[^]*?<\/script\s*>/gi, "");
  for (const imagen of limpio.matchAll(/<img\b[^>]*>/gi)) {
    const atributos = {};
    for (const a of imagen[0].matchAll(/([\w-]+)\s*=\s*(["'])([^]*?)\2/g)) {
      atributos[a[1].toLowerCase()] = decodeEntities(a[3]).trim();
    }
    const delLector = /(?:^|\s)reader-image(?:\s|$)/.test(atributos["class"] || "");
    for (const clave of ["data-src", "data-lazy-src", "src"]) {
      const valor = atributos[clave];
      if (!valor) continue;
      const pagina = valor.startsWith("//") ? `https:${valor}` : valor.startsWith("/") ? `${BASE}${valor}` : valor;
      if (!/^https?:\/\/[^/\s]+\/\S+$/i.test(pagina)) continue;
      const rutaConocida = /^https:\/\/(?:[a-z0-9.-]+\.)?zonatmo\.org(?::\d+)?\/(?:chapters|i)\//i.test(pagina);
      if (!delLector && !rutaConocida) continue;
      if (!vistos.has(pagina)) {
        vistos.add(pagina);
        urls.push(pagina);
      }
      break;
    }
  }
  return { urls, headers: { Referer: `${BASE}/` } };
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
