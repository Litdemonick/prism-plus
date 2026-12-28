// ==PrismHubExtension==
// @name         FreePornVideos
// @version      1.0.2
// @author       PrismPlus
// @lang         en
// @license      MIT
// @package      io.prismhub.freepornvideos
// @type         bangumi
// @nsfw         true
// @latestLabel  lo-mas-reciente
// @coverShape  wide
// @webSite      https://www.freepornvideos.xxx
// @description  Más de 149 000 vídeos completos para adultos, con buscador por título, actriz o estudio (en inglés), 75 categorías, orden y duración. Se ven y se descargan directo en 480p y 720p, y muchos también en 1080p. Títulos y audio originales, sin traducir (contenido +18).
// ==/PrismHubExtension==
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

// extensions/freepornvideos/index.ts
var BASE = "https://www.freepornvideos.xxx";
var SITIO = `${BASE}/es`;
var HEADERS = { Referer: `${BASE}/` };
async function _get(url) {
  return sendMessage("request", JSON.stringify([url, { method: "get", headers: HEADERS }]));
}
var _texto = (s) => decodeEntities(stripTags(s != null ? s : "")).replace(/\s+/g, " ").trim();
function _segundosDe(texto) {
  var _a;
  const m = /(?:(\d+):)?(\d{1,2}):(\d{2})/.exec(texto != null ? texto : "");
  if (!m) return 0;
  return Number((_a = m[1]) != null ? _a : 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
function _tarjetasDe(html) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const salida = [];
  const vistos = {};
  const trozos = html.split('<div class="item">');
  for (let i = 1; i < trozos.length; i++) {
    const t = trozos[i];
    const enlace = /class="thumb_title"\s+href="([^"]*\/videos\/(\d+)\/[^"]*)"([^>]*)>([\s\S]{0,400}?)<\/a>/.exec(t);
    if (!enlace || vistos[enlace[2]]) continue;
    const titulo = _texto((_a = /title="([^"]*)"/.exec(enlace[3])) == null ? void 0 : _a[1]) || _texto(enlace[4]);
    if (!titulo) continue;
    vistos[enlace[2]] = true;
    const img = (_c = (_b = /<img[^>]+>/.exec(t)) == null ? void 0 : _b[0]) != null ? _c : "";
    const cover = (_d = /(?:data-original|data-src|src)="(https:\/\/[^"]+)"/.exec(img)) == null ? void 0 : _d[1];
    const duracion = (_g = /(?:\d+:)?\d{1,2}:\d{2}/.exec(
      (_f = (_e = /class="duration">([^<]*)</.exec(t)) == null ? void 0 : _e[1]) != null ? _f : ""
    )) == null ? void 0 : _g[0];
    const estudio = _texto((_h = /\/sites\/[^"]*"[^>]*>[\s\S]{0,300}?<span>([^<]*)<\/span>/.exec(t)) == null ? void 0 : _h[1]);
    salida.push({
      segundos: _segundosDe(duracion),
      item: {
        title: titulo,
        url: enlace[1],
        cover,
        headers: HEADERS,
        update: [duracion, estudio].filter((x) => x).join(" \xB7 ") || void 0
      }
    });
  }
  return salida;
}
var CATEGORIAS = {
  "": "Todas",
  "60-fps": "60 FPS",
  amateur: "Amateur",
  anal: "Anal",
  asian: "Asi\xE1tica",
  "strap-on": "Arn\xE9s",
  bbw: "BBW",
  bdsm: "BDSM",
  bisexual: "Bisexual",
  bondage: "Bondage",
  brazilian: "Brasile\xF1a",
  british: "Brit\xE1nica",
  bukkake: "Bukkake",
  webcam: "C\xE1mara web",
  casting: "Casting",
  cosplay: "Cosplay",
  cougar: "Cougar",
  creampie: "Creampie",
  cuckold: "Cuckold",
  foursome: "Cuarteto",
  "big-ass": "Culo grande",
  czech: "Checa",
  colombian: "Colombiana",
  "behind-the-scenes": "Detr\xE1s de escena",
  "double-penetration": "Doble penetraci\xF3n",
  domination: "Dominaci\xF3n",
  shower: "Ducha",
  outdoor: "Exteriores",
  nurse: "Enfermera",
  wife: "Esposa",
  spanish: "Espa\xF1ola",
  striptease: "Estriptis",
  european: "Europea",
  femdom: "Femdom",
  fetish: "Fetiche",
  party: "Fiesta",
  fitness: "Fitness",
  french: "Francesa",
  glasses: "Gafas",
  gangbang: "Gangbang",
  gym: "Gimnasio",
  "group-sex": "Grupo",
  hardcore: "Hardcore",
  hotel: "Hotel",
  indian: "India",
  interracial: "Interracial",
  italian: "Italiana",
  japanese: "Japonesa",
  "sex-toys": "Juguetes",
  latex: "L\xE1tex",
  latina: "Latina",
  lingerie: "Lencer\xEDa",
  lesbian: "Lesbianas",
  mature: "Madura",
  massage: "Masaje",
  masturbation: "Masturbaci\xF3n",
  stockings: "Medias",
  mexican: "Mexicana",
  milf: "MILF",
  brunette: "Morena",
  ebony: "\xC9bano",
  office: "Oficina",
  orgy: "Org\xEDa",
  couple: "Pareja",
  parody: "Parodias",
  redhead: "Pelirroja",
  pool: "Piscina",
  beach: "Playa",
  pov: "POV",
  blonde: "Rubia",
  secretary: "Secretaria",
  squirt: "Squirt",
  swinger: "Swinger",
  tattoo: "Tatuajes",
  threesome: "Tr\xEDo",
  vintage: "Vintage"
};
var ORDENES = {
  "": "Predeterminado",
  "latest-updates": "M\xE1s recientes",
  "most-popular": "M\xE1s vistos",
  "top-rated": "Mejor valorados"
};
var DURACIONES = {
  "": "Cualquiera",
  "0-20": "Menos de 20 min",
  "20-40": "De 20 a 40 min",
  "40-": "M\xE1s de 40 min"
};
async function createFilter() {
  return {
    categoria: { title: "Categor\xEDa", options: CATEGORIAS, default: "", min: 1, max: 1 },
    orden: { title: "Ordenar por", options: ORDENES, default: "", min: 1, max: 1 },
    duracion: { title: "Duraci\xF3n", options: DURACIONES, default: "", min: 1, max: 1 }
  };
}
var _uno = (f, k) => {
  var _a, _b;
  return (_b = (_a = f == null ? void 0 : f[k]) == null ? void 0 : _a[0]) != null ? _b : "";
};
function _direccion(pagina, texto, filtro) {
  const categoria = _uno(filtro, "categoria");
  const orden = _uno(filtro, "orden");
  let ruta;
  if (texto) {
    const palabras = (categoria ? `${texto} ${categoria}` : texto).toLowerCase().split(/[\s\-/?#]+/).filter((p) => p).map((p) => encodeURIComponent(p)).join("-");
    ruta = `/search/${palabras}/${orden ? `${orden}/` : ""}`;
  } else if (categoria) {
    const o = orden || "latest-updates";
    ruta = `/categories/${categoria}/${o === "most-popular" ? "" : `${o}/`}`;
  } else {
    ruta = `/${orden || "latest-updates"}/`;
  }
  return `${SITIO}${ruta}${pagina > 1 ? `${pagina}/` : ""}`;
}
function _cumple(t, duracion) {
  if (!duracion || t.segundos === 0) return true;
  const [min, max] = duracion.split("-");
  if (min && t.segundos < Number(min) * 60) return false;
  return !(max && t.segundos >= Number(max) * 60);
}
var PAGINAS_POR_TANDA = 3;
async function _listar(pagina, texto, filtro) {
  const n = pagina < 1 ? 1 : pagina;
  const duracion = _uno(filtro, "duracion");
  const cuantas = duracion ? PAGINAS_POR_TANDA : 1;
  const primera = (n - 1) * cuantas + 1;
  const pedidas = [];
  for (let i = 0; i < cuantas; i++) {
    const pedido = _get(_direccion(primera + i, texto, filtro)).then(_tarjetasDe);
    pedidas.push(primera + i === 1 ? pedido : pedido.catch(() => []));
  }
  const salida = [];
  const vistos = {};
  for (const lote of await Promise.all(pedidas)) {
    for (const t of lote) {
      if (vistos[t.item.url] || !_cumple(t, duracion)) continue;
      vistos[t.item.url] = true;
      salida.push(t.item);
    }
  }
  return salida;
}
async function latest(page) {
  return _listar(page, "", void 0);
}
async function search(keyword, page, filter) {
  return _listar(page, (keyword != null ? keyword : "").trim(), filter);
}
function _enlaces(html, clase) {
  var _a;
  const salida = [];
  const trozos = html.split(`class="${clase}"`);
  for (let i = 1; i < trozos.length; i++) {
    const nombre = _texto((_a = /^[^>]*>([^<]*)</.exec(trozos[i])) == null ? void 0 : _a[1]);
    if (nombre && salida.indexOf(nombre) === -1) salida.push(nombre);
  }
  return salida;
}
async function detail(url) {
  var _a, _b, _c, _d, _e;
  const html = await _get(url);
  const meta = (p) => {
    var _a2;
    return _texto((_a2 = new RegExp(`property="og:${p}" content="([^"]*)"`).exec(html)) == null ? void 0 : _a2[1]);
  };
  const cover = meta("image") || void 0;
  const d = /"duration":\s*"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/.exec(html);
  const segundos = d ? Number((_a = d[1]) != null ? _a : 0) * 3600 + Number((_b = d[2]) != null ? _b : 0) * 60 + Number((_c = d[3]) != null ? _c : 0) : 0;
  const fecha = /"uploadDate":\s*"(\d{4})-(\d{2})-(\d{2})/.exec(html);
  const vistas = (_d = /WatchAction"[\s\S]{0,80}?"userInteractionCount":\s*"?(\d+)/.exec(html)) == null ? void 0 : _d[1];
  const extra = {};
  const estudio = _enlaces(html, "btn_sponsor")[0];
  const red = _enlaces(html, "btn_sponsor_group")[0];
  const reparto = _enlaces(html, "btn_model");
  if (estudio) extra["Estudio"] = estudio;
  if (red && red !== estudio) extra["Red"] = red;
  if (reparto.length) extra["Reparto"] = reparto.join(", ");
  if (fecha) extra["Fecha"] = `${fecha[3]}/${fecha[2]}/${fecha[1]}`;
  if (vistas) extra["Vistas"] = vistas.replace(/\B(?=(\d{3})+$)/g, ".");
  const generos = _enlaces(html, "btn_tag");
  return {
    title: meta("title") || _texto((_e = /<h1[^>]*>([\s\S]{1,400}?)<\/h1>/.exec(html)) == null ? void 0 : _e[1]) || "V\xEDdeo",
    cover,
    // El sitio no escribe sinopsis: la suya es publicidad con la resolución.
    description: "",
    genres: generos.length ? generos.slice(0, 24) : void 0,
    year: fecha ? Number(fecha[1]) : void 0,
    extra,
    headers: HEADERS,
    // Un vídeo suelto: la única entrada es el botón de reproducir.
    episodes: [
      {
        title: "Reproducir",
        url,
        thumbnail: cover,
        duration: segundos || void 0,
        number: 1
      }
    ]
  };
}
var ORDEN_DE_CALIDAD = [480, 720, 1080];
var MARCA_DE_VIDEO = "?mime=video";
async function watch(url) {
  var _a, _b, _c;
  if (url.indexOf("/get_file/") !== -1) {
    return { type: "mp4", url, headers: HEADERS };
  }
  const html = await _get(url);
  const fuentes = [];
  const trozos = html.split("<source ");
  for (let i = 1; i < trozos.length; i++) {
    const etiqueta = trozos[i].slice(0, trozos[i].indexOf(">"));
    const src = (_a = /src=['"](https:\/\/[^'"]+)['"]/.exec(etiqueta)) == null ? void 0 : _a[1];
    const alto = Number((_c = (_b = /label=['"](\d{3,4})p/.exec(etiqueta)) == null ? void 0 : _b[1]) != null ? _c : 0);
    if (!src || !alto) continue;
    fuentes.push({
      src: decodeEntities(src),
      // El sitio la anuncia como «2160p», pero el archivo mide 1920x1080
      // (65 de 65 leídos del propio vídeo, 2026-12-27). Se dice lo que es.
      alto: alto === 2160 ? 1080 : alto
    });
  }
  if (fuentes.length === 1) fuentes[0].src += MARCA_DE_VIDEO;
  const puesto = (a) => {
    const i = ORDEN_DE_CALIDAD.indexOf(a);
    return i === -1 ? ORDEN_DE_CALIDAD.length : i;
  };
  fuentes.sort((a, b) => puesto(a.alto) - puesto(b.alto));
  const streams = fuentes.map((f) => ({
    url: f.src,
    quality: `${f.alto}p`,
    label: `${f.alto}p`,
    mimeType: "video/mp4",
    headers: HEADERS,
    nativo: true
  }));
  return {
    streams,
    pageUrl: url,
    headers: HEADERS,
    reason: streams.length === 0 ? "servidores_no_disponibles" : void 0
  };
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
