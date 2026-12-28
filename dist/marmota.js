// ==PrismHubExtension==
// @name         Marmota Comics
// @version      1.0.4
// @author       PrismPlus
// @lang         es
// @license      MIT
// @package      io.prismhub.marmota
// @type         manga
// @nsfw         false
// @contentKind  comic
// @latestLabel  ultimas-actualizaciones
// @webSite      https://marmota.me
// @description  Cómics traducidos al español de 25 editoriales y sellos, como DC, Marvel, Image, IDW y Dark Horse. Filtros por editorial, estado y orden.
// ==/PrismHubExtension==
// sdk/varios.ts
function elegidos(filter, clave, sinElegir = "") {
  var _a;
  const salida = [];
  for (const v of (_a = filter == null ? void 0 : filter[clave]) != null ? _a : []) {
    if (v && v !== sinElegir && salida.indexOf(v) < 0) salida.push(v);
  }
  return salida;
}

// extensions/marmota/index.ts
var BASE = "https://marmota.me";
var CABECERAS = { Referer: `${BASE}/` };
async function _html(url, method = "get") {
  return sendMessage("request", JSON.stringify([url, { method, headers: CABECERAS }]));
}
function _decode(s) {
  return s.replace(/&#8211;/g, "\u2013").replace(/&#8217;/g, "\u2019").replace(/&#8230;/g, "\u2026").replace(/&#0?38;|&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}
function _texto(s) {
  return _decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}
function _serieDe(url) {
  const m = /\/comic\/([^/?#]+)/.exec(url);
  return m ? m[1] : url.replace(/^\/+|\/+$/g, "");
}
function _portada(src) {
  if (!src) return void 0;
  return src.trim().replace(/^http:\/\//, "https://");
}
function _itemsDe(html) {
  const items = [];
  const vistos = {};
  const bloques = html.split('<div class="row c-tabs-item__content').slice(1);
  for (const b of bloques) {
    const enlace = /<h3 class="h4">\s*<a href="([^"]+)">([\s\S]*?)<\/a>/.exec(b);
    if (!enlace) continue;
    const slug = _serieDe(enlace[1]);
    if (!slug || vistos[slug]) continue;
    vistos[slug] = true;
    const img = /data-src="([^"]+)"/.exec(b) || /<img[^>]+src="([^"]+)"/.exec(b);
    const ultimo = /latest-chap[\s\S]*?<a [^>]*>([\s\S]*?)<\/a>/.exec(b);
    const anio = /\/publicacion\/(\d{4})\//.exec(b);
    const editorial = [...b.matchAll(/\/genero\/[^"]+">([^<]+)</g)].map((m) => _decode(m[1]).trim());
    const numero = ultimo ? /#\s*([\d.]+)/.exec(_texto(ultimo[1])) : null;
    items.push({
      title: _texto(enlace[2]),
      url: slug,
      cover: _portada(img == null ? void 0 : img[1]),
      headers: CABECERAS,
      update: numero ? `#${numero[1]}` : void 0,
      year: anio ? parseInt(anio[1], 10) : void 0,
      tags: editorial.length ? editorial : void 0
    });
  }
  return items;
}
var EDITORIALES = {
  "dc-comics": "DC Comics",
  "marvel-comics": "Marvel Comics",
  "image-comics": "Image Comics",
  idw: "IDW",
  "dark-horse": "Dark Horse",
  "boom-studios": "BOOM! Studios",
  dynamite: "Dynamite",
  "black-label": "DC Black Label",
  "dc-horror": "DC Horror",
  vertigo: "Vertigo",
  "eventos-dc": "Eventos DC",
  "eventos-marvel": "Eventos Marvel",
  crossovers: "Crossovers",
  "archie-comics": "Archie Comics",
  aftershock: "AfterShock",
  "oni-press": "Oni Press",
  "mad-cave": "Mad Cave",
  zenescope: "Zenescope",
  "rebellion-developments": "Rebellion",
  "editorial-awa": "AWA",
  "20th-century-studios": "20th Century Studios",
  europeo: "Europeo",
  indies: "Indies",
  manga: "Manga",
  virus: "Virus"
};
async function createFilter() {
  return {
    orden: {
      title: "Orden",
      options: {
        latest: "\xDAltimos n\xFAmeros",
        "new-manga": "Reci\xE9n agregados",
        views: "M\xE1s vistos",
        trending: "Tendencia",
        rating: "Mejor puntuados",
        alphabet: "A\u2013Z"
      },
      default: "latest",
      min: 1,
      max: 1
    },
    editorial: {
      title: "Editorial",
      options: EDITORIALES,
      default: "",
      min: 0,
      max: Object.keys(EDITORIALES).length,
      combina: "cualquiera"
    },
    estado: {
      title: "Estado",
      options: {
        "": "Todos",
        "on-going": "En curso",
        end: "Terminado",
        "on-hold": "En pausa",
        canceled: "Cancelado"
      },
      default: "",
      min: 1,
      max: 4,
      combina: "cualquiera"
    }
  };
}
function _consulta(page, texto, filter) {
  var _a, _b;
  const partes = [`s=${encodeURIComponent(texto)}`, "post_type=wp-manga"];
  for (const g of (_a = filter == null ? void 0 : filter["editorial"]) != null ? _a : []) {
    if (g) partes.push(`genre%5B%5D=${encodeURIComponent(g)}`);
  }
  for (const estado of elegidos(filter, "estado")) partes.push(`status%5B%5D=${encodeURIComponent(estado)}`);
  const orden = ((_b = filter == null ? void 0 : filter["orden"]) == null ? void 0 : _b[0]) || (texto ? "" : "latest");
  if (orden) partes.push(`m_orderby=${encodeURIComponent(orden)}`);
  const ruta = page > 1 ? `/page/${page}/` : "/";
  return `${BASE}${ruta}?${partes.join("&")}`;
}
async function latest(page) {
  return _itemsDe(await _html(_consulta(page, "")));
}
async function search(keyword, page, filter) {
  return _itemsDe(await _html(_consulta(page, keyword.trim(), filter)));
}
var _ESTADO = {
  ongoing: "ongoing",
  "on going": "ongoing",
  "en curso": "ongoing",
  completed: "completed",
  end: "completed",
  terminado: "completed",
  "on hold": "hiatus",
  "on-hold": "hiatus",
  canceled: "completed"
};
function _sinopsis(html) {
  const m = /<div class="manga-excerpt[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html) || /<div class="summary__content[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  if (!m) return void 0;
  const limpio = m[1].replace(/<a\b[^>]*href="(?!https?:\/\/(?:www\.)?marmota\.me)[^"]*"[^>]*>[\s\S]*?<\/a>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n");
  const texto = _decode(limpio.replace(/<[^>]*>/g, "")).split("\n").map((l) => l.replace(/[ \t]+/g, " ").replace(/\s+([,.…!?])/g, "$1").trim()).filter(Boolean).join("\n");
  return texto || void 0;
}
function _campos(html) {
  const out = {};
  const re = /<div class="summary-heading">([\s\S]*?)<\/div>\s*<div class="summary-content[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
  for (const m of html.matchAll(re)) {
    const clave = _texto(m[1]);
    if (clave && !(clave in out)) out[clave] = m[2];
  }
  return out;
}
async function detail(url) {
  var _a, _b, _c, _d;
  const slug = _serieDe(url);
  const dir = `${BASE}/comic/${encodeURIComponent(slug)}/`;
  const [html, capsHtml] = await Promise.all([
    _html(dir),
    _html(`${dir}ajax/chapters/`, "post").catch(() => "")
  ]);
  const titulo = /<div class="post-title">\s*<h1>([\s\S]*?)<\/h1>/.exec(html);
  const portada = /<div class="summary_image">[\s\S]*?(?:data-src|src)="([^"]+)"/.exec(html);
  const c = _campos(html);
  const generos = [...((_b = (_a = c["G\xE9nero(s)"]) != null ? _a : c["G\xE9neros"]) != null ? _b : "").matchAll(/>([^<]+)<\/a>/g)].map(
    (m) => _decode(m[1]).trim()
  );
  const extra = {};
  for (const [clave, nombre] of [
    ["Autores", "Autores"],
    ["Artistas", "Artistas"],
    ["Nombre alternativo", "Tambi\xE9n conocido como"],
    ["Tipo", "Tipo"]
  ]) {
    const v = c[clave] ? _texto(c[clave]) : "";
    if (v) extra[nombre] = v;
  }
  const anio = /(\d{4})/.exec(_texto((_c = c["Publicaci\xF3n"]) != null ? _c : ""));
  const estado = _ESTADO[_texto((_d = c["Estado"]) != null ? _d : "").toLowerCase().replace(/\s+/g, " ")];
  const fuente = capsHtml && capsHtml.indexOf("wp-manga-chapter") !== -1 ? capsHtml : html;
  const episodios = [];
  const vistos = {};
  const reCap = /<li class="wp-manga-chapter[^"]*">\s*<a href="([^"]+)">([\s\S]*?)<\/a>(?:[\s\S]*?chapter-release-date">\s*<i>([^<]*)<\/i>)?/g;
  for (const m of fuente.matchAll(reCap)) {
    const href = m[1];
    if (vistos[href]) continue;
    vistos[href] = true;
    const nombre = _texto(m[2]);
    const num = /#\s*([\d.]+)/.exec(nombre);
    episodios.push({
      title: nombre,
      url: href.replace(/^https?:\/\/[^/]+/, ""),
      number: num ? parseFloat(num[1]) : void 0,
      airDate: _fecha(m[3])
    });
  }
  episodios.reverse();
  return {
    title: titulo ? _texto(titulo[1]) : slug,
    cover: _portada(portada == null ? void 0 : portada[1]),
    headers: CABECERAS,
    description: _sinopsis(html),
    genres: generos.length ? generos : void 0,
    status: estado,
    year: anio ? parseInt(anio[1], 10) : void 0,
    extra: Object.keys(extra).length ? extra : void 0,
    episodes: episodios
  };
}
var _MESES = {
  enero: "01",
  febrero: "02",
  marzo: "03",
  abril: "04",
  mayo: "05",
  junio: "06",
  julio: "07",
  agosto: "08",
  septiembre: "09",
  setiembre: "09",
  octubre: "10",
  noviembre: "11",
  diciembre: "12"
};
function _fecha(s) {
  const m = new RegExp("(\\d{1,2}) de (\\p{L}+) de (\\d{4})", "u").exec((s || "").trim().toLowerCase());
  if (!m || !_MESES[m[2]]) return void 0;
  return `${m[3]}-${_MESES[m[2]]}-${m[1].padStart(2, "0")}`;
}
async function watch(url) {
  const dir = /^https?:/.test(url) ? url : `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
  const html = await _html(dir);
  const urls = [];
  const re = /<img[^>]+id="image-\d+"[^>]*?(?:data-src|src)="\s*([^"]+?)\s*"/g;
  for (const m of html.matchAll(re)) {
    const u = m[1].replace(/^http:\/\//, "https://");
    urls.push(encodeURI(decodeURI(u)));
  }
  return { urls, headers: CABECERAS };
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
