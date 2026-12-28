// ==PrismHubExtension==
// @name         Olympus
// @version      1.2.21
// @author       PrismPlus
// @lang         es
// @license      MIT
// @package      io.prismhub.olympus
// @type         manga
// @nsfw         false
// @latestLabel  nuevos-lanzamientos
// @webSite      https://olympusxyz.com
// @description  Manhwa, manga y manhua traducidos al español por fans, con filtro por estado y orden alfabético.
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

// extensions/olympus/index.ts
var BASE = "https://olympusxyz.com";
function _portada(c) {
  const s = typeof c === "string" ? c.trim() : "";
  if (!s) return "";
  if (s.startsWith("//")) return "https:" + s;
  if (s.startsWith("/")) return BASE + s;
  return s;
}
var _TILDES = {
  \u00E1: "a",
  \u00E9: "e",
  \u00ED: "i",
  \u00F3: "o",
  \u00FA: "u",
  \u00FC: "u"
};
function _sinTildes(s) {
  return s.replace(/[áéíóúü]/g, (c) => {
    var _a;
    return (_a = _TILDES[c]) != null ? _a : c;
  });
}
async function _get(url) {
  const raw = await sendMessage("request", JSON.stringify([url, { method: "get", headers: {} }]));
  try {
    return JSON.parse(raw);
  } catch (e) {
    return raw;
  }
}
function _item(s) {
  return {
    title: s.name,
    url: s.slug,
    cover: _portada(s.cover),
    update: s.chapter_count != null ? `Cap. ${s.chapter_count}` : void 0
  };
}
async function latest(page) {
  const d = await _get(`${BASE}/api/new-chapters?page=${page}`);
  return (d.data || []).filter((s) => s.type === "comic").map((s) => {
    var _a;
    return {
      title: s.name,
      url: s.slug,
      cover: _portada(s.cover),
      update: ((_a = s.last_chapters) == null ? void 0 : _a[0]) ? `Cap. ${s.last_chapters[0].name}` : void 0
    };
  });
}
var _listCache = null;
var _listCacheEn = 0;
var _VIDA_DE_LA_LISTA = 30 * 60 * 1e3;
async function _fullList(renovar = false) {
  if (_listCache && !renovar && Date.now() - _listCacheEn < _VIDA_DE_LA_LISTA) return _listCache;
  const d = await _get(`${BASE}/api/series/list`);
  const lista = Array.isArray(d == null ? void 0 : d.data) ? d.data : [];
  if (lista.length) {
    _listCache = lista;
    _listCacheEn = Date.now();
  }
  return _listCache != null ? _listCache : lista;
}
async function search(keyword, page, filter) {
  var _a, _b, _c, _d, _e;
  const estados = elegidos(filter, "estado");
  const estado = (_a = estados[0]) != null ? _a : "";
  const direction = (_c = (_b = filter == null ? void 0 : filter["direction"]) == null ? void 0 : _b[0]) != null ? _c : "asc";
  const q = keyword.trim();
  if (!q) {
    if (estados.length > 1) {
      return cualquiera(
        direction,
        page,
        estados.slice(0, TOPE_DE_PEDIDOS),
        (e) => search("", page, conUno(filter, "estado", e))
      );
    }
    const parts = [`page=${page}`, `direction=${direction}`, "type=comic"];
    if (estado) parts.push(`status=${encodeURIComponent(estado)}`);
    const d = await _get(
      `${BASE}/api/series?${parts.join("&")}`
    );
    return (((_e = (_d = d.data) == null ? void 0 : _d.series) == null ? void 0 : _e.data) || []).map(_item);
  }
  const all = await _fullList();
  const kw = _sinTildes(q.toLowerCase());
  const matches = all.filter(
    (s) => s.type === "comic" && _sinTildes(s.name.toLowerCase()).includes(kw)
  );
  matches.sort(
    (a, b) => direction === "desc" ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)
  );
  const perPage = 24;
  const start = (page - 1) * perPage;
  return matches.slice(start, start + perPage).map(_item);
}
async function createFilter() {
  const d = await _get(`${BASE}/api/genres-statuses`);
  const estadoOptions = { "": "Todos" };
  for (const s of d.statuses || []) estadoOptions[String(s.id)] = s.name.trim();
  return {
    estado: { title: "Estado", options: estadoOptions, default: "", min: 1, max: TOPE_DE_PEDIDOS, combina: "cualquiera" },
    direction: {
      title: "Orden",
      options: { asc: "A-Z", desc: "Z-A" },
      default: "asc",
      min: 1,
      max: 1
    }
  };
}
function _fmtViews(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}
async function createTopFilter() {
  return {
    periodo: {
      title: "Periodo",
      options: { total: "Total", mensual: "Mensual" },
      default: "total",
      min: 1,
      max: 1
    }
  };
}
async function top(filter, page) {
  var _a, _b;
  const periodo = (_b = (_a = filter == null ? void 0 : filter["periodo"]) == null ? void 0 : _a[0]) != null ? _b : "total";
  const d = await _get(
    `${BASE}/api/rankings?page=${page != null ? page : 1}`
  );
  const list = [...d.data || []];
  list.sort(
    (a, b) => periodo === "mensual" ? b.monthly_views - a.monthly_views : b.total_views - a.total_views
  );
  return list.map((s) => ({
    title: s.name,
    url: s.slug,
    cover: _portada(s.cover),
    update: `${_fmtViews(periodo === "mensual" ? s.monthly_views : s.total_views)} vistas`
  }));
}
async function _allChapters(slug) {
  var _a, _b;
  const url = (page) => `${BASE}/api/series/${encodeURIComponent(slug)}/chapters?page=${page}&direction=asc&type=comic`;
  const first = await _get(url(1));
  const all = [...Array.isArray(first.data) ? first.data : []];
  const lastPage = (_b = (_a = first.meta) == null ? void 0 : _a.last_page) != null ? _b : 1;
  const _TANDA = 4;
  for (let desde = 2; desde <= lastPage; desde += _TANDA) {
    const paginas = [];
    for (let p = desde; p < desde + _TANDA && p <= lastPage; p++) paginas.push(p);
    const tanda = await Promise.all(
      paginas.map((p) => _get(url(p)))
    );
    for (const d of tanda) all.push(...Array.isArray(d == null ? void 0 : d.data) ? d.data : []);
  }
  return all;
}
function _slugBase(slug) {
  return slug.replace(/-\d{8}-\d{6,}$/, "");
}
async function _resolveCurrentSlug(oldSlug) {
  var _a;
  try {
    const base = _slugBase(oldSlug);
    const buscar = (lista) => lista.find((s) => s && _slugBase(s.slug) === base && s.slug !== oldSlug);
    const hit = (_a = buscar(await _fullList())) != null ? _a : buscar(await _fullList(true));
    return hit ? hit.slug : null;
  } catch (e) {
    return null;
  }
}
function _esSerieValida(data) {
  return !!data && typeof data === "object" && typeof data["name"] === "string";
}
async function detail(slug) {
  var _a;
  let d = await _get(
    `${BASE}/api/series/${encodeURIComponent(slug)}?type=comic`
  );
  let sinObra = false;
  if (!_esSerieValida(d == null ? void 0 : d.data)) {
    const fue404 = (d == null ? void 0 : d.statusCode) === 404;
    const current = await _resolveCurrentSlug(slug);
    if (!current && fue404) sinObra = true;
    if (current) {
      slug = current;
      d = await _get(
        `${BASE}/api/series/${encodeURIComponent(slug)}?type=comic`
      );
      if ((d == null ? void 0 : d.statusCode) === 404) {
        sinObra = true;
      }
    }
  }
  const s = d == null ? void 0 : d.data;
  if (!_esSerieValida(s)) {
    if (sinObra) throw new Error("Esta obra ya no est\xE1 en Olympus");
    throw new Error("Olympus no devolvi\xF3 datos para esta obra. Intent\xE1 m\xE1s tarde.");
  }
  const title = s["name"] || slug;
  const cover = _portada(s["cover"]);
  const description = s["summary"] || "";
  const genres = (s["genres"] || []).filter((g) => g && typeof g.name === "string").map((g) => g.name.trim());
  const statusName = (((_a = s["status"]) == null ? void 0 : _a.name) || "").toLowerCase();
  const status = statusName.includes("activo") ? "ongoing" : statusName.includes("final") ? "completed" : statusName.includes("pausa") || statusName.includes("hiatus") ? "hiatus" : void 0;
  const chapters = await _allChapters(slug);
  const vistos = /* @__PURE__ */ new Set();
  const episodes = chapters.filter((c) => c && c.name != null && c.id != null).filter((c) => !vistos.has(String(c.name)) && !!vistos.add(String(c.name))).map((c) => {
    var _a2;
    return {
      // El endpoint de lectura necesita slug + id del capítulo — viajan
      // juntos en la url ya que watch() solo recibe este string.
      title: `Cap\xEDtulo ${c.name}`,
      url: `${slug}::${c.id}`,
      number: Number(c.name) || void 0,
      // Fecha de subida (ISO): la app la muestra en la lista de capítulos.
      airDate: /^\d{4}-\d{2}-\d{2}/.test((_a2 = c.published_at) != null ? _a2 : "") ? c.published_at.slice(0, 10) : void 0
    };
  });
  return { title, cover, description, episodes, genres, status };
}
var _numeros = /* @__PURE__ */ new Map();
var _TOPE_DE_OBRAS = 20;
async function _numeroDelCapitulo(slug, id) {
  var _a;
  let deLaObra = _numeros.get(slug);
  if (!deLaObra || !deLaObra.has(id)) {
    const todos = await _allChapters(slug);
    deLaObra = new Map(todos.map((c) => [String(c.id), String(c.name)]));
    _numeros.delete(slug);
    _numeros.set(slug, deLaObra);
    while (_numeros.size > _TOPE_DE_OBRAS) {
      _numeros.delete(_numeros.keys().next().value);
    }
  }
  return (_a = deLaObra.get(id)) != null ? _a : null;
}
async function watch(chapterId) {
  var _a;
  const sep = chapterId.indexOf("::");
  let slug = sep === -1 ? "" : chapterId.slice(0, sep);
  const id = sep === -1 ? chapterId : chapterId.slice(sep + 2);
  let numero = await _numeroDelCapitulo(slug, id);
  if (numero === null) {
    const actual = await _resolveCurrentSlug(slug);
    if (actual) {
      slug = actual;
      numero = await _numeroDelCapitulo(slug, id);
    }
  }
  if (numero === null) {
    throw new Error("Olympus ya no tiene este cap\xEDtulo");
  }
  const d = await _get(
    `${BASE}/api/capitulo/${encodeURIComponent(slug)}/${encodeURIComponent(numero)}?type=comic`
  );
  return { urls: ((_a = d.chapter) == null ? void 0 : _a.pages) || [] };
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
