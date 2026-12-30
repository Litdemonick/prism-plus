// ==PrismHubExtension==
// @name         TuDeporte
// @version      1.0.4
// @author       PrismPlus
// @lang         es
// @license      MIT
// @package      io.prismhub.tudeporte
// @type         live
// @nsfw         false
// @webSite      https://tudeporte.lat
// @description  Agenda deportiva del día (fútbol, NBA, NFL, NHL y más) con las señales de cada partido, que se ven directo en la app. No tiene canales fijos.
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

// sdk/en_vivo.ts
var _ABSOLUTA = /^https?:\/\/[^\s/?#]+/i;
var _TOPE_DE_PEDIDOS = 8;
var _MAX_SALTOS = 4;
function _fromB64(s) {
  return CryptoJS.enc.Base64.parse(s).toString(CryptoJS.enc.Utf8);
}
function resolverUrl(relativa, base) {
  const r = relativa.trim();
  if (_ABSOLUTA.test(r)) return r;
  const origen = _ABSOLUTA.exec(base);
  if (!origen || !r || /^(about|javascript|data|blob):/i.test(r)) return null;
  if (r.startsWith("//")) return base.slice(0, base.indexOf(":") + 1) + r;
  if (r.startsWith("/")) return origen[0] + r;
  const sinQuery = base.split(/[?#]/)[0];
  if (sinQuery === origen[0]) return origen[0] + "/" + r;
  return sinQuery.slice(0, sinQuery.lastIndexOf("/") + 1) + r;
}
function _playbackDirecto(html) {
  const m = /playbackURL\s*=\s*"([^"]+)"/.exec(html);
  return m ? m[1].replace(/\\\//g, "/") : null;
}
var _LISTA = /(\w+)\s*=\s*(\[\[\s*\d+\s*,\s*"[A-Za-z0-9+/=]+"\s*\](?:\s*,\s*\[\s*\d+\s*,\s*"[A-Za-z0-9+/=]+"\s*\])*\s*\])/g;
function _kDespuesDe(html, desde) {
  const resto = html.slice(desde, desde + 4e3);
  const enLinea = /k\s*=\s*\(function\s*\w*\s*\(\)\s*\{\s*return\s+(\d+)\s*;?\s*\}\)\(\)\s*\+\s*\(function\s*\w*\s*\(\)\s*\{\s*return\s+(\d+)\s*;?\s*\}\)\(\)/.exec(
    resto
  );
  if (enLinea) return parseInt(enLinea[1], 10) + parseInt(enLinea[2], 10);
  const llamadas = /k\s*=\s*(\w+)\(\)\s*\+\s*(\w+)\(\)/.exec(resto);
  if (!llamadas) return null;
  const numeroDe = (nombre) => {
    const m = new RegExp(
      "function\\s+" + nombre + "\\s*\\(\\)\\s*\\{\\s*return\\s+(\\d+)"
    ).exec(html);
    return m ? parseInt(m[1], 10) : null;
  };
  const a = numeroDe(llamadas[1]);
  const b = numeroDe(llamadas[2]);
  return a === null || b === null ? null : a + b;
}
function _descifrar(lista, k) {
  let pares;
  try {
    pares = JSON.parse(lista);
  } catch (e) {
    return null;
  }
  pares.sort((a, b) => a[0] - b[0]);
  let salida = "";
  for (const [, v] of pares) {
    const digitos = _fromB64(v).replace(/\D/g, "");
    if (!digitos) return null;
    salida += String.fromCharCode(parseInt(digitos, 10) - k);
  }
  return salida;
}
function _m3u8De(texto) {
  const t = texto.trim();
  if (/^https?:\/\/\S+\.m3u8/i.test(t)) return t;
  if (!t.startsWith("{")) return null;
  try {
    const cfg = JSON.parse(t);
    for (const clave of ["src", "source", "file", "url"]) {
      const v = cfg[clave];
      if (typeof v === "string" && /\.m3u8/i.test(v)) return v;
    }
  } catch (e) {
    return null;
  }
  return null;
}
function _playbackOfuscado(html) {
  _LISTA.lastIndex = 0;
  let m;
  while ((m = _LISTA.exec(html)) !== null) {
    const k = _kDespuesDe(html, m.index + m[0].length);
    if (k === null) continue;
    const texto = _descifrar(m[2], k);
    const url = texto ? _m3u8De(texto) : null;
    if (url) return url;
  }
  return null;
}
function _candidatas(html) {
  var _a;
  const limpio = html.replace(/\\\//g, "/").replace(/&amp;/g, "&");
  const salida = [];
  const sumar = (u) => {
    if (u && !salida.includes(u)) salida.push(u);
  };
  sumar(_playbackDirecto(html));
  sumar(_playbackOfuscado(html));
  for (const m of (_a = limpio.match(/https?:\/\/[^'"<>\s\\]+\.m3u8[^'"<>\s\\]*/g)) != null ? _a : []) sumar(m);
  return salida.slice(0, 3);
}
function _adentro(html, base) {
  const salida = [];
  const re = /<iframe[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const u = resolverUrl(m[1].replace(/&amp;/g, "&"), base);
    if (u && u !== base && !salida.includes(u)) salida.push(u);
  }
  return salida.slice(0, 3);
}
async function buscarVideo(pedir, url, desde, refererDe = (p) => p) {
  let quedan = _TOPE_DE_PEDIDOS;
  const vistas = [];
  const traer = async (u, r) => {
    if (quedan-- <= 0) return null;
    try {
      return await pedir(u, r);
    } catch (e) {
      return null;
    }
  };
  const mirar = async (pagina, de, saltos) => {
    if (saltos <= 0 || vistas.includes(pagina)) return null;
    vistas.push(pagina);
    const html = await traer(pagina, de);
    if (html === null) return null;
    const referer = refererDe(pagina);
    if (html.trimStart().startsWith("#EXTM3U")) return { url: pagina, referer: de };
    for (const c of _candidatas(html)) {
      const cuerpo = await traer(c, referer);
      if (cuerpo == null ? void 0 : cuerpo.trimStart().startsWith("#EXTM3U")) return { url: c, referer };
    }
    for (const otra of _adentro(html, pagina)) {
      const v = await mirar(otra, pagina, saltos - 1);
      if (v) return v;
    }
    return null;
  };
  return mirar(url, desde, _MAX_SALTOS);
}

// extensions/tudeporte/index.ts
var BASE = "https://tudeporte.lat";
var AGENDA_URL = BASE + "/agenda.json";
async function _get(url, referer = BASE + "/", extra = {}) {
  return sendMessage(
    "request",
    JSON.stringify([url, { method: "get", headers: __spreadValues({ Referer: referer }, extra) }])
  );
}
function _b64(s) {
  return CryptoJS.enc.Utf8.parse(s).toString(CryptoJS.enc.Base64);
}
function _fromB642(s) {
  return CryptoJS.enc.Base64.parse(s).toString(CryptoJS.enc.Utf8);
}
var _ABSOLUTA2 = /^https?:\/\/[^\s/?#]+/i;
function _origen(url) {
  const m = _ABSOLUTA2.exec(url);
  return m ? m[0] + "/" : url;
}
async function channels() {
  return [];
}
var _cacheAgenda = null;
var _AGENDA_TTL_MS = 9e4;
function _objetivoDe(link) {
  const m = /[?&](?:iframe|get)=([^&]+)/.exec(link);
  if (!m) return _ABSOLUTA2.test(link) ? link : null;
  try {
    return decodeURIComponent(m[1]);
  } catch (e) {
    return m[1];
  }
}
function _inicioDe(dia, hora) {
  const h = (hora || "").trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(h)) return h;
  const d = (dia || "").trim() || new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10);
  return `${d}T${h}:00-05:00`;
}
function _equipos(titulo) {
  const lados = titulo.split(/\s+vs\.?\s+/i);
  if (lados.length !== 2) return null;
  lados[0] = lados[0].slice(lados[0].lastIndexOf(":") + 1);
  const salida = lados.map(
    (l) => l.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\blos angeles\b/g, "la").split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !_DE_RELLENO.includes(p))
  );
  return salida.some((p) => p.length === 0) ? null : salida;
}
var _DE_RELLENO = ["fc", "cf", "sc", "cd", "ac", "club", "de", "del", "the"];
function _mismoEquipo(a, b) {
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  return corto.every((p) => largo.includes(p));
}
function _mismoPartido(a, b) {
  return _mismoEquipo(a[0], b[0]) && _mismoEquipo(a[1], b[1]) || _mismoEquipo(a[0], b[1]) && _mismoEquipo(a[1], b[0]);
}
function _juntarRepetidos(grupos) {
  const salida = [];
  for (const g of grupos) {
    if (g.signals.length === 0) continue;
    const hora = Date.parse(_inicioDe(g.entrada.date, g.entrada.time));
    const equipos = _equipos(g.entrada.title);
    const ya = equipos && salida.find((o) => o.hora === hora && o.equipos && _mismoPartido(o.equipos, equipos));
    if (!ya) {
      salida.push(__spreadProps(__spreadValues({}, g), { signals: [...g.signals], hora, equipos }));
      continue;
    }
    for (const s of g.signals) {
      if (!ya.signals.some((x) => x.id === s.id)) ya.signals.push(s);
    }
    if (g.entrada.title.length > ya.entrada.title.length) {
      ya.entrada = g.entrada;
      ya.equipos = equipos;
    }
  }
  return salida;
}
async function schedule() {
  const ahora = Date.now();
  if (_cacheAgenda && _cacheAgenda.hasta > ahora) return _cacheAgenda.eventos;
  const cruda = await _get(AGENDA_URL);
  const lista = JSON.parse(cruda);
  const grupos = /* @__PURE__ */ new Map();
  for (const e of lista) {
    const objetivo = _objetivoDe(e.link);
    if (!objetivo) continue;
    if (/\/drm\//i.test(objetivo)) continue;
    if (/^https?:\/\/la18tv\.su\//i.test(objetivo)) continue;
    const clave = `${e.category}|${e.title}|${e.date}|${e.time}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { entrada: e, signals: [] };
      grupos.set(clave, g);
    }
    const id = _b64(objetivo);
    if (g.signals.some((s) => s.id === id)) continue;
    g.signals.push({ id, label: "" });
  }
  const eventos = [];
  for (const { entrada: e, signals } of _juntarRepetidos([...grupos.values()])) {
    if (signals.length === 0) continue;
    signals.forEach((s, i) => s.label = `Se\xF1al ${i + 1}`);
    const startsAt = _inicioDe(e.date, e.time);
    const categoria = e.category.trim();
    eventos.push({
      // La clave ENTERA. Cortada a 32 caracteres alcanzaba solo para la
      // categoría y el principio del título: dos partidos a la misma hora del
      // mismo torneo chocaban (medido 2026-10-28: «DFB Pokal: Borussia
      // Dortmund…» y «DFB Pokal: Borussia M'gladbach…»), y la app abría o
      // refrescaba las señales del otro.
      id: _b64(`${categoria}|${e.title}|${e.date}|${e.time}`),
      title: e.title.trim(),
      league: categoria || void 0,
      startsAt,
      signals
    });
  }
  _cacheAgenda = { hasta: ahora + _AGENDA_TTL_MS, eventos };
  return eventos;
}
async function resolveSignal(id) {
  let objetivo;
  try {
    objetivo = _fromB642(id).trim();
  } catch (e) {
    return [];
  }
  if (!_ABSOLUTA2.test(objetivo)) return [];
  const video = await buscarVideo(
    (url, desde) => _get(url, desde, { "Sec-Fetch-Dest": "iframe" }),
    objetivo,
    BASE + "/",
    _origen
  );
  if (!video) return [];
  return [
    {
      url: video.url,
      mimeType: "application/x-mpegURL",
      headers: { Referer: video.referer },
      nativo: true
    }
  ];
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
