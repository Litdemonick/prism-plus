// ==PrismHubExtension==
// @name         ManhwaWeb
// @version      1.4.10
// @author       PrismPlus
// @lang         es
// @license      MIT
// @package      io.prismhub.manhwaweb
// @type         manga
// @nsfw         false
// @latestLabel  nuevos-capitulos
// @webSite      https://manhwaweb.com
// @description  Manhwa, manga y manhua en español, con filtros por tipo, género, demografía, estado y orden (incluye contenido +18).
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

// extensions/manhwaweb/index.ts
var API = "https://api.manhwaweb.com";
var HEADERS = { "Referer": "https://manhwaweb.com" };
async function _get(path) {
  const raw = await sendMessage("request", JSON.stringify([`${API}${path}`, { method: "get", headers: {} }]));
  try {
    return JSON.parse(raw);
  } catch (e) {
    return raw;
  }
}
function _item(m) {
  const id = m["real_id"] || m["id_rel"] || m["id_manhwa"] || m["_id"];
  const cover = m["_imagen"] || m["img"] || "";
  const title = m["the_real_name"] || m["name_esp"] || m["name_manhwa"] || id;
  const caps = m["_numero_cap"] || m["chapter"];
  const novela = m["_tipo"] === "novela" ? "Novela" : "";
  const update = [novela, caps != null ? `Cap. ${caps}` : ""].filter(Boolean).join(" \xB7 ") || void 0;
  const adult = m["_erotico"] === "si" ? true : m["_erotico"] === "no" ? false : void 0;
  return { title, url: id, cover, update, headers: HEADERS, adult };
}
var GENRES = {
  "3": "Acci\xF3n",
  "29": "Aventura",
  "18": "Comedia",
  "1": "Drama",
  "42": "Recuentos de la vida",
  "2": "Romance",
  "5": "Venganza",
  "6": "Harem",
  "23": "Fantas\xEDa",
  "31": "Sobrenatural",
  "25": "Tragedia",
  "43": "Psicol\xF3gico",
  "32": "Horror",
  "44": "Thriller",
  "28": "Historias cortas",
  "30": "Ecchi",
  "34": "Gore",
  "27": "Girls love",
  "45": "Boys love",
  "41": "Reencarnaci\xF3n",
  "37": "Sistema de niveles",
  "33": "Ciencia ficci\xF3n",
  "38": "Apocal\xEDptico",
  "39": "Artes marciales",
  "40": "Superpoderes",
  "35": "Cultivaci\xF3n (cultivo)",
  "8": "Milf"
};
function _libraryQuery(page, buscar, filter) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
  const f = filter != null ? filter : {};
  const estado = (_b = (_a = f["estado"]) == null ? void 0 : _a[0]) != null ? _b : "";
  const tipo = (_c = elegidos(f, "tipo")[0]) != null ? _c : "";
  const erotico = (_e = (_d = f["erotico"]) == null ? void 0 : _d[0]) != null ? _e : "no";
  const demografia = (_g = (_f = f["demografia"]) == null ? void 0 : _f[0]) != null ? _g : "";
  const orderItem = (_i = (_h = f["order_item"]) == null ? void 0 : _h[0]) != null ? _i : "alfabetico";
  const orderDir = (_k = (_j = f["order_dir"]) == null ? void 0 : _j[0]) != null ? _k : "desc";
  const generes = ((_l = f["generos"]) != null ? _l : []).filter((id) => id !== "").join("a");
  return `buscar=${encodeURIComponent(buscar)}&estado=${estado}&tipo=${tipo}&erotico=${erotico}&demografia=${demografia}&order_item=${orderItem}&order_dir=${orderDir}&page=${page}&generes=${generes}`;
}
async function latest(page) {
  if (page === 1) {
    const d2 = await _get("/manhwa/nuevos");
    const manhwas = d2["manhwas"];
    const esp = manhwas["manhwas_esp"] || [];
    const seen = /* @__PURE__ */ new Set();
    const items = [];
    for (const m of esp) {
      const id = m["id_rel"] || m["id_manhwa"];
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push(_item(m));
    }
    return items;
  }
  const d = await _get(`/manhwa/library?${_libraryQuery(page - 2, "")}`);
  return (d["data"] || []).map(_item);
}
async function search(keyword, page, filter) {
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
  const d = await _get(`/manhwa/library?${_libraryQuery(page - 1, keyword, filter)}`);
  return (d["data"] || []).map(_item);
}
async function createFilter() {
  return {
    tipo: {
      title: "Tipo",
      options: {
        "": "Todos",
        manhwa: "Manhwa",
        manga: "Manga",
        manhua: "Manhua",
        doujinshi: "Doujinshi",
        novela: "Novela",
        one_shot: "One shot"
      },
      default: "",
      min: 1,
      max: TOPE_DE_PEDIDOS,
      combina: "cualquiera"
    },
    demografia: {
      title: "Demograf\xEDa",
      options: {
        "": "Todas",
        seinen: "Seinen",
        shonen: "Shonen",
        josei: "Josei",
        shojo: "Shojo"
      },
      default: "",
      min: 1,
      max: 1
    },
    estado: {
      title: "Estado",
      options: {
        "": "Todos",
        publicandose: "En curso",
        finalizado: "Finalizado",
        pausado: "Pausado"
      },
      default: "",
      min: 1,
      max: 1
    },
    // Sin adultOption (y con "Todos" como default) esto mezclaba contenido
    // +18 con contenido normal SIN NINGUNA distinción por ítem — ni el
    // switch de NSFW en Ajustes de PrismHub podía filtrarlo, porque no
    // había forma de saber qué resultado era erótico y cuál no. Ahora,
    // igual que el filtro "adultos" de ShadeManga: oculto por defecto
    // (default: 'no'), y adultOption:'si' le avisa a PrismHub que ESE valor
    // puntual es la sección +18 (bloquea con aviso si el switch está
    // apagado, y lo separa a la Zona +18 en vez del Continuar normal).
    erotico: {
      title: "Er\xF3tico",
      options: {
        no: "No",
        si: "S\xED"
      },
      default: "no",
      min: 1,
      max: 1,
      adultOption: "si"
    },
    order_item: {
      title: "Ordenar por",
      options: {
        alfabetico: "Alfab\xE9tico",
        creacion: "Creaci\xF3n",
        popularidad: "Popularidad",
        num_chapter: "N\xFAm. cap\xEDtulos"
      },
      default: "alfabetico",
      min: 1,
      max: 1
    },
    order_dir: {
      title: "Direcci\xF3n",
      options: {
        desc: "Descendente",
        asc: "Ascendente"
      },
      default: "desc",
      min: 1,
      max: 1
    },
    generos: {
      title: "G\xE9neros",
      options: GENRES,
      default: "",
      min: 0,
      max: Object.keys(GENRES).length,
      combina: "todos"
    }
  };
}
async function createTopFilter() {
  return {
    idioma: {
      title: "Idioma",
      options: { esp: "Traducido", raw: "Raw" },
      default: "esp",
      min: 1,
      max: 1
    }
  };
}
async function top(filter, _page) {
  var _a, _b;
  const idioma = (_b = (_a = filter == null ? void 0 : filter["idioma"]) == null ? void 0 : _a[0]) != null ? _b : "esp";
  const d = await _get("/manhwa/nuevos");
  const topData = d["top"];
  const key = idioma === "raw" ? "manhwas_raw" : "manhwas_esp";
  const list = (topData == null ? void 0 : topData[key]) || [];
  return list.map(_topItem);
}
function _topItem(m) {
  const link = m["link"] || "";
  const id = link.split("/").filter(Boolean).pop() || link;
  return {
    title: m["name"] || id,
    url: id,
    cover: m["imagen"] || "",
    update: m["caps"] != null ? `Cap. ${m["caps"]}` : void 0,
    headers: HEADERS
  };
}
async function detail(id) {
  var _a;
  const d = await _get(`/manhwa/see/${encodeURIComponent(id)}`);
  const title = d["the_real_name"] || d["name_esp"] || d["_name"] || id;
  const cover = d["_imagen"] || "";
  const description = d["_sinopsis"] || "";
  const rawCats = d["_categoris"] || [];
  const genres = rawCats.map((c) => {
    if (typeof c === "object" && c !== null) return Object.values(c)[0];
    return null;
  }).filter((g) => typeof g === "string");
  const rawChapters = d["chapters"] || [];
  const episodes = rawChapters.map((c) => {
    var _a2, _b;
    const versions = c["versions"] || [];
    const link = c["link"] || ((_a2 = versions[0]) == null ? void 0 : _a2["link"]);
    if (!link) return null;
    const chapterId = (_b = link.replace(/\/$/, "").split("/").pop()) != null ? _b : link;
    const num = c["chapter"];
    const imgs = Array.isArray(c["img"]) ? c["img"] : [];
    const previews = imgs.filter((u) => typeof u === "string" && /^https?:\/\//.test(u) && !/imageshack/i.test(u)).slice(0, 4);
    const thumbnail = previews[0];
    const creado = Number(c["create"]);
    const airDate = Number.isFinite(creado) && creado > 0 ? new Date(creado).toISOString().slice(0, 10) : void 0;
    return {
      title: `Cap\xEDtulo ${num}`,
      url: chapterId,
      number: typeof num === "number" ? num : void 0,
      thumbnail,
      previews: previews.length ? previews : void 0,
      airDate
    };
  }).filter((e) => e !== null);
  const rawStatus = String((_a = d["_status"]) != null ? _a : "").toLowerCase();
  const status = rawStatus.includes("publicando") ? "ongoing" : rawStatus.includes("finalizado") || rawStatus.includes("completo") ? "completed" : rawStatus.includes("pausa") || rawStatus.includes("hiatus") ? "hiatus" : rawStatus.includes("proximamente") || rawStatus.includes("pr\xF3ximamente") ? "upcoming" : void 0;
  const adult = d["_erotico"] === "si" ? true : d["_erotico"] === "no" ? false : void 0;
  return { title, cover, description, episodes, genres, status, headers: HEADERS, adult };
}
async function _imgsDeCapitulo(chapterId) {
  var _a;
  const id = encodeURIComponent(chapterId);
  try {
    const d = await _get(`/chapters/see_new/${id}`);
    const imgs = (d == null ? void 0 : d["img"]) || [];
    if (Array.isArray(imgs) && imgs.length) return imgs;
  } catch (e) {
  }
  try {
    const d = await _get(`/chapters/see/${id}`);
    if (typeof d !== "object" || d === null) return null;
    const imgs = ((_a = d["chapter"]) == null ? void 0 : _a["img"]) || [];
    if (Array.isArray(imgs) && imgs.length) return imgs;
  } catch (e) {
  }
  return null;
}
async function _paginas(chapterId) {
  const imgs = await _imgsDeCapitulo(chapterId);
  if (!imgs) return null;
  if (imgs[0].indexOf("imageshack.com") !== -1) {
    try {
      const r = await sendMessage("request", JSON.stringify([imgs[0], { method: "get", headers: HEADERS }]));
      if (!r || r.indexOf("404 Not Found") !== -1) return null;
    } catch (e) {
      return null;
    }
  }
  return imgs;
}
async function _otrasVersiones(chapterId) {
  const obra = chapterId.replace(/-[\d.]+(?:_\d+)?$/, "");
  if (obra === chapterId) return [];
  const d = await _get(`/manhwa/see/${encodeURIComponent(obra)}`);
  if (typeof d !== "object" || d === null) return [];
  const idDe = (l) => {
    var _a;
    return (_a = l.replace(/\/$/, "").split("/").pop()) != null ? _a : l;
  };
  for (const c of d["chapters"] || []) {
    const versiones = c["versions"] || [];
    const ids = [c["link"], ...versiones.map((v) => v["link"])].filter(Boolean).map(idDe);
    if (ids.indexOf(chapterId) === -1) continue;
    return ids.filter((id, i) => id !== chapterId && ids.indexOf(id) === i);
  }
  return [];
}
async function watch(chapterId) {
  const paginas = await _paginas(chapterId);
  if (paginas) return { urls: paginas, headers: HEADERS };
  for (const otra of await _otrasVersiones(chapterId)) {
    const deOtra = await _paginas(otra);
    if (deOtra) {
      console.log(`[manhwaweb] cap\xEDtulo roto, se abre otra versi\xF3n subida: ${otra}`);
      return { urls: deOtra, headers: HEADERS };
    }
  }
  throw new Error("Este cap\xEDtulo est\xE1 roto en ManhwaWeb: las im\xE1genes ya no existen en el sitio.");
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
