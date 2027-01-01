// ==PrismHubExtension==
// @name         InkaPelis
// @version      1.0.16
// @author       PrismHub
// @lang         es
// @license      MIT
// @package      io.prismhub.inkapelis
// @type         bangumi
// @nsfw         false
// @contentKind  accion-real
// @latestLabel  lo-mas-reciente
// @webSite      https://inkapelis.cyou
// @description  Películas y series del catálogo de InkaPelis, en latino, castellano y subtitulado. Solo muestra lo que se puede ver: una parte de las películas y algunas series, sobre todo estadounidenses. Servidores: Vimeos (hasta 1080p) y Dropload (480p o 720p según el archivo).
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

// extensions/inkapelis/servidores/comun.ts
var UA_NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
async function pedir(url, referer, headers) {
  var _a;
  try {
    return await sendMessage(
      "request",
      JSON.stringify([
        url,
        {
          method: "get",
          // El User-Agent va PRIMERO para que quien llame pueda pisarlo.
          headers: __spreadValues({ "User-Agent": UA_NAVEGADOR, Referer: referer }, headers)
        }
      ])
    );
  } catch (e) {
    console.log(`[inkapelis] no se pudo pedir ${url.slice(0, 45)} :: ${(_a = e == null ? void 0 : e.message) != null ? _a : e}`);
    return null;
  }
}
function comoRespuesta(crudo) {
  var _a;
  try {
    const j = JSON.parse(crudo);
    if (j && typeof j === "object" && typeof j.body === "string") {
      const headers = {};
      for (const k of Object.keys((_a = j.headers) != null ? _a : {})) {
        headers[k.toLowerCase()] = String(j.headers[k]);
      }
      return { body: j.body, headers };
    }
  } catch (e) {
  }
  return { body: crudo, headers: {} };
}
async function enviar(url, referer, cuerpo, headers) {
  var _a;
  const host = hostDe(url);
  try {
    const crudo = await sendMessage(
      "request",
      JSON.stringify([
        url,
        {
          method: "post",
          headers: __spreadValues(__spreadProps(__spreadValues({
            "User-Agent": UA_NAVEGADOR,
            // Sin esto Dio serializa el cuerpo como JSON y el formulario no se reconoce.
            "Content-Type": "application/x-www-form-urlencoded"
          }, host ? { Origin: `https://${host}` } : {}), {
            Referer: referer
          }), headers),
          data: cuerpo,
          devolverCabeceras: true
        }
      ])
    );
    return comoRespuesta(crudo);
  } catch (e) {
    console.log(`[inkapelis] POST fall\xF3 en ${url.slice(0, 45)} :: ${(_a = e == null ? void 0 : e.message) != null ? _a : e}`);
    return null;
  }
}
function desescaparHtml(s) {
  return s.replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function atributo(etiqueta, nombre) {
  var _a, _b, _c;
  const re = new RegExp(`\\s${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = re.exec(etiqueta);
  if (!m) return null;
  return desescaparHtml((_c = (_b = (_a = m[1]) != null ? _a : m[2]) != null ? _b : m[3]) != null ? _c : "");
}
function leerFormulario(html) {
  var _a;
  const m = /<form\b([^>]*)>([\s\S]*?)<\/form>/i.exec(html);
  if (!m) return null;
  const action = atributo(m[1], "action");
  const campos = [];
  for (const input of m[2].matchAll(/<input\b[^>]*>/gi)) {
    if (/\bdisabled\b/i.test(input[0])) continue;
    const nombre = atributo(input[0], "name");
    if (!nombre) continue;
    campos.push([nombre, (_a = atributo(input[0], "value")) != null ? _a : ""]);
  }
  return { action: action || null, campos };
}
function camposAUrlencoded(campos) {
  const cod = (s) => encodeURIComponent(s).replace(/%20/g, "+");
  return campos.map(([k, v]) => `${cod(k)}=${cod(v)}`).join("&");
}
function direccionAbsoluta(action, base) {
  if (/^https?:\/\//i.test(action)) return action;
  const host = hostDe(base);
  if (!host) return action;
  if (action.startsWith("//")) return `https:${action}`;
  if (action.startsWith("/")) return `https://${host}${action}`;
  const carpeta = base.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
  return `${carpeta}${action}`;
}
function leerCredencial(html) {
  var _a;
  const limpio = html.replace(/\\u0026/g, "&").replace(/&amp;/g, "&");
  const clave = (k) => `["']?${k}["']?\\s*:\\s*`;
  for (const obj of (_a = limpio.match(/\{[^{}]*["']?credential["']?\s*:[^{}]*\}/gi)) != null ? _a : []) {
    const c = new RegExp(`${clave("credential")}["']([0-9a-f]{64})["']`, "i").exec(obj);
    const u = new RegExp(`${clave("url")}["']([^"']+)["']`, "i").exec(obj);
    if (c && u) return { url: u[1].replace(/\\\//g, "/"), credential: c[1] };
  }
  return null;
}
function leerGuard(respuesta, cabeceras) {
  for (const k of Object.keys(cabeceras != null ? cabeceras : {})) {
    if (k.toLowerCase() === "x-xvs-playback" && cabeceras[k]) return cabeceras[k];
  }
  const plano = `${respuesta}
${desempaquetarTodo(respuesta)}`;
  const formas = [
    /X-XVS-Playback["']?\s*[:=]\s*["']([^"']+)/i,
    /X-XVS-Playback["']\s*,\s*["']([^"']+)/i
  ];
  for (const re of formas) {
    const m = re.exec(plano);
    if (m) return m[1];
  }
  return null;
}
function hostDe(url) {
  const m = /^https?:\/\/([^/]+)/.exec(url);
  return m ? m[1] : null;
}
function b64aTexto(s) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const limpio = s.replace(/[^A-Za-z0-9+/]/g, "");
  let out = "";
  let i = 0;
  while (i < limpio.length) {
    const b1 = chars.indexOf(limpio[i++]);
    const b2 = chars.indexOf(limpio[i++]);
    const b3 = i < limpio.length ? chars.indexOf(limpio[i++]) : -1;
    const b4 = i < limpio.length ? chars.indexOf(limpio[i++]) : -1;
    out += String.fromCharCode(b1 << 2 | b2 >> 4);
    if (b3 !== -1) out += String.fromCharCode((b2 & 15) << 4 | b3 >> 2);
    if (b4 !== -1) out += String.fromCharCode((b3 & 3) << 6 | b4);
  }
  return out;
}
function desempaquetarUno(src) {
  const m = new RegExp("\\}\\s*\\(\\s*'(.*?)'\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*'(.*?)'\\.split\\('\\|'\\)", "s").exec(src);
  if (!m) return "";
  let payload = m[1];
  const radix = parseInt(m[2], 10);
  const count = parseInt(m[3], 10);
  const palabras = m[4].split("|");
  payload = payload.split("\\'").join("'");
  const enc = (n) => (n < radix ? "" : enc(Math.floor(n / radix))) + ((n = n % radix) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
  const dic = {};
  for (let i = count - 1; i >= 0; i--) dic[enc(i)] = palabras[i] || enc(i);
  return payload.replace(/\b\w+\b/g, (w) => {
    var _a;
    return (_a = dic[w]) != null ? _a : w;
  });
}
function cabecerasDeStream(extra) {
  return __spreadValues({ "User-Agent": UA_NAVEGADOR }, extra != null ? extra : {});
}
function buscarDireccion(html, headers) {
  var _a;
  headers = cabecerasDeStream(headers);
  const plano = `${html}
${desempaquetarTodo(html)}`.replace(/\\\//g, "/");
  const m3u8 = /(https?:[^"'\s\\]+\.m3u8[^"'\s\\]*)/.exec(plano);
  if (m3u8) return { url: m3u8[1], headers };
  for (const m of html.matchAll(/atob\s*\(\s*['"]([A-Za-z0-9+/=]{20,})['"]\s*\)/g)) {
    try {
      const claro = b64aTexto(m[1]).replace(/\\\//g, "/");
      const src = /(https?:[^"'\s\\]+\.m3u8[^"'\s\\]*)/.exec(claro);
      if (src) return { url: src[1], headers };
    } catch (e) {
    }
  }
  const file = /(?:file|source|src)\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/.exec(plano);
  if (file) return { url: file[1], headers };
  const mp4s = (_a = plano.match(/https?:[^"'\s\\]+\.mp4[^"'\s\\]*/g)) != null ? _a : [];
  const real = mp4s.find((u) => !/\.(?:css|js|jpg|png)/.test(u));
  if (real) return { url: real, headers };
  return null;
}
function desempaquetarTodo(html) {
  let out = "";
  const re = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\.split\('\|'\)[^)]*\)\)/g;
  for (const m of html.matchAll(re)) {
    const u = desempaquetarUno(m[0]);
    if (u) out += `
${u}`;
  }
  return out;
}

// extensions/inkapelis/servidores/vimeus.ts
var CLAVE = "7yyCcYQdez9G3IH3w-hlRiCILnXaTMdlGI9KIg1ueIo";
var COLA = `view_key=${CLAVE}&minimal&font=v2&overlay=v2&splash=v2&autoplay=1`;
function direccionDe(id, temporada, episodio) {
  return temporada && episodio ? `https://vimeus.net/e/serie?tmdb=${id}&se=${temporada}&ep=${episodio}&${COLA}` : `https://vimeus.net/e/movie?tmdb=${id}&${COLA}`;
}
function idiomaDe(lang) {
  const primero = (lang || "").split("-")[0].trim().toLowerCase();
  if (primero.indexOf("lat") === 0) return "Latino";
  if (primero.indexOf("cast") === 0 || primero.indexOf("esp") === 0) return "Castellano";
  if (primero.indexOf("sub") === 0) return "Subtitulado";
  if (primero.indexOf("ing") === 0 || primero.indexOf("eng") === 0) return "Ingl\xE9s";
  return primero ? primero.charAt(0).toUpperCase() + primero.slice(1) : "Latino";
}
var noLoTienen = /* @__PURE__ */ new Map();
var dijoQueNo = (id, temporada, episodio) => noLoTienen.has(direccionDe(id, temporada, episodio));
async function enlacesDe(id, temporada, episodio) {
  const pagina = direccionDe(id, temporada, episodio);
  const html = await pedir(pagina, "https://inkapelis.cyou/");
  noLoTienen.delete(pagina);
  if (!html) return [];
  if (html.length < 100 && /not found/i.test(html)) {
    if (noLoTienen.size >= 2e3) noLoTienen.clear();
    noLoTienen.set(pagina, true);
    return [];
  }
  const m = /<script[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) return [];
  let datos;
  try {
    datos = JSON.parse(m[1].trim());
  } catch (e) {
    return [];
  }
  return (datos.embeds || []).filter((e) => !!e.url).map((e) => ({ url: e.url, idioma: idiomaDe(e.lang) }));
}

// extensions/inkapelis/servidores/dropload.ts
var IDIOMA = "es-ES";
function pideVerificacion(html) {
  return /challenges\.cloudflare\.com\/turnstile|class="g-recaptcha"/.test(html);
}
async function resolver(url, referer) {
  const html = await pedir(url, referer, { "Accept-Language": IDIOMA });
  if (!html) return null;
  const host = hostDe(url);
  if (pideVerificacion(html)) {
    console.log(`[inkapelis] ${host != null ? host : "servidor"} pide verificaci\xF3n de persona: no se ofrece ahora`);
    return null;
  }
  return buscarDireccion(html, __spreadProps(__spreadValues({}, host ? { Referer: `https://${host}/` } : {}), {
    "Accept-Language": IDIOMA
  }));
}

// extensions/inkapelis/servidores/vimeos/index.ts
var VIDA_DEL_GUARD_MS = 10 * 60 * 1e3;
var guards = /* @__PURE__ */ new Map();
function guardGuardado(embed) {
  const g = guards.get(embed);
  if (!g) return null;
  if (g.vence <= Date.now()) {
    guards.delete(embed);
    return null;
  }
  return g.valor;
}
function guardarGuard(embed, valor) {
  const ahora = Date.now();
  for (const [k, g] of guards) {
    if (g.vence <= ahora) guards.delete(k);
  }
  guards.set(embed, { valor, vence: ahora + VIDA_DEL_GUARD_MS });
}
function grantValido(master, host) {
  var _a;
  if (!/^https:\/\//i.test(master) || !master.includes("/hls2/pg/")) return false;
  const q = master.slice(master.indexOf("?") + 1);
  const uno2 = (k) => {
    var _a2;
    return (_a2 = new RegExp(`(?:^|&)${k}=([^&]+)`).exec(q)) == null ? void 0 : _a2[1];
  };
  const ps = uno2("ps");
  if (!ps || !/^[a-f0-9]{32}$/.test((_a = uno2("pg")) != null ? _a : "") || uno2("po") !== host) return false;
  try {
    return decodeURIComponent(ps).split("~").every((d) => d.startsWith("/hls2/pg/"));
  } catch (e) {
    return false;
  }
}
function embedDeResuelta(url) {
  var _a;
  const m = /\/hls2\/[^?]*\?(?:[^#]*&)?fr=([a-z0-9]+)/i.exec(url);
  if (!m) return null;
  return (_a = embedDeArchivo.get(m[1])) != null ? _a : `https://vimeos.net/embed-${m[1]}.html`;
}
var embedDeArchivo = /* @__PURE__ */ new Map();
var TOPE_DE_EMBEDS = 200;
function anotarEmbed(master, embed) {
  var _a, _b;
  const fr = (_a = /[?&]fr=([a-z0-9]+)/i.exec(master)) == null ? void 0 : _a[1];
  if (!fr || fr === ((_b = /embed-([a-z0-9]+)/i.exec(embed)) == null ? void 0 : _b[1])) return;
  if (embedDeArchivo.size >= TOPE_DE_EMBEDS) {
    const viejo = embedDeArchivo.keys().next().value;
    if (viejo !== void 0) embedDeArchivo.delete(viejo);
  }
  embedDeArchivo.set(fr, embed);
}
var enProceso = /* @__PURE__ */ new Set();
function seEstaProcesando(embed) {
  return enProceso.has(embed);
}
async function resolver2(pedida, referer) {
  var _a, _b, _c, _d, _e;
  const url = (_a = embedDeResuelta(pedida)) != null ? _a : pedida;
  const host = hostDe(url);
  const delHost = host ? { Referer: `https://${host}/`, Origin: `https://${host}` } : {};
  const html = await pedir(url, referer);
  if (!html) return null;
  const previo = guardGuardado(url);
  const directo = buscarDireccion(
    html,
    previo ? __spreadProps(__spreadValues({}, delHost), { "X-XVS-Playback": previo }) : delHost
  );
  if (directo) {
    anotarEmbed(directo.url, url);
    return directo;
  }
  const form = leerFormulario(html);
  if (!form || !form.campos.length) return null;
  const destino = form.action ? direccionAbsoluta(form.action, url) : url;
  const res = await enviar(destino, url, camposAUrlencoded(form.campos));
  if (!res) return null;
  if (/id=["']enc_pp["']/.test(res.body)) {
    enProceso.add(url);
    return null;
  }
  enProceso.delete(url);
  const grant = leerCredencial(res.body);
  const guard = (_c = (_b = grant == null ? void 0 : grant.credential) != null ? _b : leerGuard(res.body, res.headers)) != null ? _c : previo;
  if (guard && guard !== previo) guardarGuard(url, guard);
  const conCredencial = guard ? __spreadProps(__spreadValues({}, delHost), { "X-XVS-Playback": guard }) : delHost;
  const master = (_e = grant == null ? void 0 : grant.url) != null ? _e : (_d = buscarDireccion(res.body, conCredencial)) == null ? void 0 : _d.url;
  if (!master) return null;
  if (!guard && master.includes("/hls2/pg/")) return null;
  if (guard && host && !grantValido(master, host)) {
    return buscarDireccion(res.body, conCredencial);
  }
  anotarEmbed(master, url);
  return {
    url: master,
    headers: __spreadProps(__spreadValues({ "User-Agent": UA_NAVEGADOR, Referer: url }, delHost), { "X-XVS-Playback": guard != null ? guard : "" })
  };
}

// extensions/inkapelis/servidores/index.ts
var SERVIDORES = [
  { boton: "Vimeos", hosts: ["vimeos"], resolver: resolver2 },
  { boton: "Dropload", hosts: ["dr0pstream", "dropload"], resolver }
];
function servidorDe(url) {
  const u = url.toLowerCase();
  for (const s of SERVIDORES) {
    for (const h of s.hosts) {
      if (u.indexOf(h) !== -1) return s;
    }
  }
  return null;
}
async function resolver3(url, referer) {
  const s = servidorDe(url);
  if (!s) return null;
  try {
    return await s.resolver(url, referer);
  } catch (e) {
    console.log(`[inkapelis/${s.boton}] no se pudo resolver: ${e}`);
    return null;
  }
}

// extensions/inkapelis/tmdb.ts
var BASE = "https://inkapelis.cyou";
var API = "https://api.themoviedb.org/3";
var CLAVE2 = "4cd74458f1b7aa577506fb26d94189b5";
var IMG = "https://image.tmdb.org/t/p";
var IDIOMA2 = "es-ES";
var IDIOMA_LATINO = "es-MX";
var IDIOMA_INGLES = "en-US";
function legible(t) {
  return !!t && !/[\u0370-\u1cff\u2e80-\ud7ff\uf900-\ufaff\ufb1d-\ufefc\uff66-\uff9d]/.test(t);
}
var ULTIMA_PAGINA = 500;
async function tmdb(ruta, params = "", idioma = IDIOMA2) {
  const url = `${API}${ruta}?api_key=${CLAVE2}&language=${idioma}${params ? "&" + params : ""}`;
  const raw = await sendMessage("request", JSON.stringify([url, { method: "get", headers: {} }]));
  const t = (raw || "").trim();
  if (t.charAt(0) !== "{") throw new Error("TMDB no devolvi\xF3 datos");
  const j = JSON.parse(t);
  if (j && j.success === false) throw new Error(j.status_message || "TMDB no encontr\xF3 eso");
  return j;
}
function imagen(path, tam) {
  return path ? `${IMG}/${tam}${path}` : void 0;
}
function slugDe(t) {
  let s = String(t || "item").toLowerCase();
  s = s.replace(/[áàäâ]/g, "a").replace(/[éèëê]/g, "e").replace(/[íìïî]/g, "i").replace(/[óòöô]/g, "o").replace(/[úùüû]/g, "u").replace(/ñ/g, "n").replace(/[ýÿ]/g, "y");
  return s.replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "").substring(0, 60) || "item";
}
function fichaUrl(clase, titulo, id) {
  return `${BASE}/${clase === "tv" ? "series" : "pelicula"}/${slugDe(titulo)}?id=${id}`;
}
function verPeliculaUrl(titulo, id) {
  return `${BASE}/ver/${slugDe(titulo)}?id=${id}`;
}
function verEpisodioUrl(titulo, id, s, e) {
  return `${BASE}/ver/series/${slugDe(titulo)}?id=${id}&s=${s}&e=${e}`;
}
function referenciaDe(url) {
  const clase = /\/(series|tv)\//.test(url) ? "tv" : "movie";
  const id = /[?&]id=(\d+)/.exec(url);
  const s = /[?&]s=(\d+)/.exec(url);
  const e = /[?&]e=(\d+)/.exec(url);
  const slug = /\/(?:pelicula|series|ver(?:\/series)?)\/([^/?#]+)/.exec(url);
  const vieja = /\/(?:pelicula|tv)\/(?:[\w%-]+-)?(\d+)\/?(?:[?#]|$)/.exec(url);
  return {
    clase,
    id: id ? parseInt(id[1], 10) : vieja ? parseInt(vieja[1], 10) : void 0,
    slug: slug ? decodeURIComponent(slug[1]) : void 0,
    temporada: s ? parseInt(s[1], 10) : void 0,
    episodio: e ? parseInt(e[1], 10) : void 0
  };
}
async function idDe(ref) {
  if (ref.id) return ref.id;
  if (!ref.slug) throw new Error("No se pudo leer qu\xE9 t\xEDtulo es");
  const r = await tmdb(`/search/${ref.clase}`, `query=${encodeURIComponent(ref.slug.replace(/-/g, " "))}`);
  const lista = r.results || [];
  const exacto = lista.find((i) => slugDe(i.title || i.name || "") === ref.slug);
  const elegido = exacto || lista[0];
  if (!elegido) throw new Error("No se encontr\xF3 ese t\xEDtulo");
  return elegido.id;
}
var NOMBRE_GENERO = {
  28: "Acci\xF3n",
  12: "Aventura",
  16: "Animaci\xF3n",
  35: "Comedia",
  80: "Crimen",
  99: "Documental",
  18: "Drama",
  10751: "Familiar",
  14: "Fantas\xEDa",
  36: "Historia",
  27: "Terror",
  10402: "M\xFAsica",
  9648: "Misterio",
  10749: "Romance",
  878: "Ciencia Ficci\xF3n",
  10770: "Pel\xEDcula de TV",
  53: "Suspense",
  10752: "Guerra",
  37: "Western",
  10759: "Acci\xF3n y Aventura",
  10762: "Infantil",
  10763: "Noticias",
  10764: "Reality",
  10765: "Ciencia Ficci\xF3n y Fantas\xEDa",
  10766: "Telenovela",
  10767: "Entrevistas",
  10768: "Guerra y Pol\xEDtica"
};
function generosDe(ids) {
  const nombres = (ids || []).map((g) => NOMBRE_GENERO[g]).filter((x) => !!x);
  return nombres.length ? nombres : void 0;
}
function anioDe(fecha) {
  const y = fecha ? parseInt(fecha.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : void 0;
}
function puntaje(v) {
  return v && v > 0 ? Math.round(v * 10) / 10 : void 0;
}
function tipoDe(clase, i) {
  if (clase === "movie") return "movie";
  return (i.genre_ids || []).indexOf(16) >= 0 && i.original_language === "ja" ? "anime" : "series";
}
function itemDe(i, claseFija) {
  const clase = claseFija || (i.media_type === "movie" ? "movie" : i.media_type === "tv" ? "tv" : null);
  if (!clase || !i.poster_path) return null;
  const titulo = (clase === "tv" ? i.name : i.title) || i.title || i.name;
  if (!titulo) return null;
  return {
    title: titulo,
    url: fichaUrl(clase, titulo, i.id),
    cover: imagen(i.poster_path, "w342"),
    description: i.overview || void 0,
    tags: generosDe(i.genre_ids),
    year: anioDe(clase === "tv" ? i.first_air_date : i.release_date),
    rating: puntaje(i.vote_average),
    type: tipoDe(clase, i),
    adult: i.adult ? true : void 0
  };
}

// extensions/inkapelis/servidores/playlatinsrc.ts
var BASE2 = "https://playlatinsrc.co";
function idiomaDe2(version) {
  const v = (version || "").toLowerCase();
  if (v.indexOf("lat") === 0) return "Latino";
  if (v.indexOf("cast") === 0 || v.indexOf("esp") === 0) return "Castellano";
  if (v.indexOf("sub") === 0) return "Subtitulado";
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : "Latino";
}
var imdbDeTitulo = /* @__PURE__ */ new Map();
var TOPE_IMDB = 3e3;
async function imdbDe(clase, id) {
  var _a;
  const clave = `${clase}/${id}`;
  if (imdbDeTitulo.has(clave)) return (_a = imdbDeTitulo.get(clave)) != null ? _a : null;
  let tt = null;
  try {
    const r = await tmdb(`/${clase}/${id}/external_ids`);
    tt = r.imdb_id && /^tt\d+$/.test(r.imdb_id) ? r.imdb_id : null;
  } catch (e) {
    return void 0;
  }
  if (imdbDeTitulo.size >= TOPE_IMDB) {
    const viejo = imdbDeTitulo.keys().next().value;
    if (viejo !== void 0) imdbDeTitulo.delete(viejo);
  }
  imdbDeTitulo.set(clave, tt);
  return tt;
}
async function respuestaDe(clase, id) {
  var _a;
  const clave = await imdbDe(clase, id);
  if (!clave) return clave;
  const pagina = `${BASE2}/${clase === "tv" ? "serial" : "movie"}/${clave}`;
  const html = await pedir(pagina, "https://inkapelis.cyou/");
  if (!html) return void 0;
  const cuerpo = (_a = /body:\s*JSON\.stringify\(\s*\{([^}]*)\}\s*\)/.exec(html)) == null ? void 0 : _a[1];
  if (!cuerpo) {
    return html.indexOf('id="player"') >= 0 && html.indexOf("embed-links") < 0 ? null : void 0;
  }
  const campo = (k) => {
    var _a2;
    return (_a2 = new RegExp(`${k}\\s*:\\s*["']([^"']+)["']`).exec(cuerpo)) == null ? void 0 : _a2[1];
  };
  const tipo = campo("type");
  const tt = campo("id");
  const token = campo("token");
  if (!tipo || !tt || !token) return void 0;
  if (tt !== clave) {
    console.log(`[inkapelis] PlayLatinSRC contest\xF3 con otro t\xEDtulo (${tt} por ${clave}): no se ofrece`);
    return null;
  }
  const r = await enviar(
    `${BASE2}/api/embed-links`,
    pagina,
    JSON.stringify({ type: tipo, id: tt, token }),
    { "Content-Type": "application/json" }
  );
  return r ? r.body : void 0;
}
async function datosDe(clase, id) {
  const cuerpo = await respuestaDe(clase, id);
  if (!cuerpo) return null;
  try {
    const datos = JSON.parse(cuerpo);
    return datos && datos.ok ? datos : null;
  } catch (e) {
    return null;
  }
}
async function enlacesDe2(clase, id, temporada, episodio) {
  var _a, _b;
  const datos = await datosDe(clase, id);
  if (!datos) return [];
  if (clase === "movie") {
    return (datos.sources || []).filter((s) => !!s.url).map((s) => ({ url: s.url, idioma: idiomaDe2(s.version) }));
  }
  const idioma = idiomaDe2((_a = datos.tv) == null ? void 0 : _a.version);
  const temp = (((_b = datos.tv) == null ? void 0 : _b.seasons) || []).find((s) => s.season_number === temporada);
  const ep = ((temp == null ? void 0 : temp.episodes) || []).find((e) => e.episode_number === episodio);
  return ((ep == null ? void 0 : ep.sources) || []).filter((s) => !!s.url).map((s) => ({ url: s.url, idioma }));
}
function traeOfrecido(cuerpo) {
  const re = /"url"\s*:\s*"([^"]+)"/g;
  let m;
  while (m = re.exec(cuerpo)) if (servidorDe(m[1]) !== null) return true;
  return false;
}
async function tiene(clase, id) {
  const cuerpo = await respuestaDe(clase, id);
  if (cuerpo === void 0) return null;
  if (cuerpo === null) return false;
  if (traeOfrecido(cuerpo)) return true;
  return /"ok"\s*:\s*true/.test(cuerpo.slice(0, 200)) ? false : null;
}

// extensions/inkapelis/disponibilidad.ts
var VIDA_SI_MS = 24 * 60 * 60 * 1e3;
var VIDA_NO_MS = 30 * 60 * 1e3;
var VIDA_NO_SEGURO_MS = 6 * 60 * 60 * 1e3;
var A_LA_VEZ = 6;
function fila(cuantos) {
  let libres = cuantos;
  const esperan = [];
  return async (tarea) => {
    if (libres > 0) libres--;
    else await new Promise((seguir) => esperan.push(seguir));
    try {
      return await tarea();
    } finally {
      const otro = esperan.shift();
      if (otro) otro();
      else libres++;
    }
  };
}
var filaVimeus = fila(A_LA_VEZ);
var filaPlayLatin = fila(A_LA_VEZ);
var TOPE_GUARDADOS = 2e3;
var conVideoGuardado = /* @__PURE__ */ new Map();
var enCamino = /* @__PURE__ */ new Map();
function tieneVideo(clase, id) {
  const clave = `${clase}:${id}`;
  let p = enCamino.get(clave);
  if (!p) {
    const quitar = () => {
      enCamino.delete(clave);
    };
    p = preguntar(clase, id);
    enCamino.set(clave, p);
    p.then(quitar, quitar);
  }
  return p;
}
async function preguntar(clase, id) {
  const clave = `${clase}:${id}`;
  const guardado = conVideoGuardado.get(clave);
  if (guardado && guardado.vence > Date.now()) return guardado.tiene;
  const uno2 = clase === "tv" ? 1 : void 0;
  const enVimeus = (await filaVimeus(() => enlacesDe(id, uno2, uno2)).catch(() => [])).length > 0;
  const enPlayLatin = enVimeus ? null : await filaPlayLatin(() => tiene(clase, id)).catch(() => null);
  const tiene2 = enVimeus || enPlayLatin === true;
  const seguro = enPlayLatin === false && dijoQueNo(id, uno2, uno2);
  if (conVideoGuardado.size >= TOPE_GUARDADOS) {
    const ahora = Date.now();
    for (const [k, v] of conVideoGuardado) if (v.vence <= ahora) conVideoGuardado.delete(k);
    if (conVideoGuardado.size >= TOPE_GUARDADOS) {
      const viejo = conVideoGuardado.keys().next().value;
      if (viejo !== void 0) conVideoGuardado.delete(viejo);
    }
  }
  conVideoGuardado.set(clave, { tiene: tiene2, vence: Date.now() + (tiene2 ? VIDA_SI_MS : seguro ? VIDA_NO_SEGURO_MS : VIDA_NO_MS) });
  return tiene2;
}
async function conVideo(items) {
  const queda = await Promise.all(items.map((i) => {
    const ref = referenciaDe(i.url);
    return ref.id ? tieneVideo(ref.clase, ref.id) : false;
  }));
  return items.filter((_, i) => queda[i]);
}

// sdk/varios.ts
function elegidos(filter, clave, sinElegir = "") {
  var _a;
  const salida = [];
  for (const v of (_a = filter == null ? void 0 : filter[clave]) != null ? _a : []) {
    if (v && v !== sinElegir && salida.indexOf(v) < 0) salida.push(v);
  }
  return salida;
}

// extensions/inkapelis/catalogo.ts
var GENEROS = [
  { slug: "accion", nombre: "Acci\xF3n", peli: 28, serie: 10759 },
  { slug: "aventura", nombre: "Aventura", peli: 12, serie: 10759 },
  { slug: "animacion", nombre: "Animaci\xF3n", peli: 16, serie: 16 },
  { slug: "comedia", nombre: "Comedia", peli: 35, serie: 35 },
  { slug: "crimen", nombre: "Crimen", peli: 80, serie: 80 },
  { slug: "drama", nombre: "Drama", peli: 18, serie: 18 },
  { slug: "familiar", nombre: "Familiar", peli: 10751, serie: 10751 },
  { slug: "fantasia", nombre: "Fantas\xEDa", peli: 14, serie: 10765 },
  { slug: "historia", nombre: "Historia", peli: 36 },
  { slug: "terror", nombre: "Terror", peli: 27 },
  { slug: "musica", nombre: "M\xFAsica", peli: 10402 },
  { slug: "misterio", nombre: "Misterio", peli: 9648, serie: 9648 },
  { slug: "romance", nombre: "Romance", peli: 10749 },
  { slug: "ciencia-ficcion", nombre: "Ciencia Ficci\xF3n", peli: 878, serie: 10765 },
  { slug: "pelicula-tv", nombre: "Pel\xEDcula de TV", peli: 10770 },
  { slug: "suspense", nombre: "Suspense", peli: 53 },
  { slug: "guerra", nombre: "Guerra", peli: 10752, serie: 10768 },
  { slug: "western", nombre: "Western", peli: 37, serie: 37 }
];
var SIN_SERIES = "without_genres=10763,10767";
function leerFiltro(filter) {
  var _a, _b;
  const tipo = (_a = filter == null ? void 0 : filter.tipo) == null ? void 0 : _a[0];
  const orden = (_b = filter == null ? void 0 : filter.orden) == null ? void 0 : _b[0];
  const generos = elegidos(filter, "genero");
  return {
    clase: tipo === "movie" || tipo === "tv" ? tipo : void 0,
    orden: orden === "populares" || orden === "valoradas" ? orden : "recientes",
    generos: GENEROS.filter((g) => generos.indexOf(g.slug) >= 0)
  };
}
function filtros() {
  const generos = { "": "Todos" };
  for (const g of GENEROS) generos[g.slug] = g.nombre;
  return {
    tipo: {
      title: "Tipo",
      options: { "": "Todos", movie: "Pel\xEDculas", tv: "Series" },
      default: "",
      min: 1,
      max: 1
    },
    orden: {
      title: "Orden",
      options: { recientes: "\xDAltimas", populares: "Populares", valoradas: "Mejor valoradas" },
      default: "recientes",
      min: 1,
      max: 1
    },
    genero: { title: "G\xE9nero", options: generos, default: "", min: 1, max: 5, combina: "todos" }
  };
}
function pedidoDe(clase, f) {
  if (f.pedido) return f.pedido;
  if (f.generos.length) {
    const ids = [];
    for (const g of f.generos) {
      const uno2 = clase === "movie" ? g.peli : g.serie;
      if (!uno2) return null;
      if (ids.indexOf(uno2) < 0) ids.push(uno2);
    }
    const id = ids.join(",");
    const orden = f.orden === "valoradas" ? "vote_average.desc&vote_count.gte=300" : f.orden === "recientes" ? (clase === "movie" ? "primary_release_date.desc" : "first_air_date.desc") + "&vote_count.gte=20" : "popularity.desc";
    return {
      ruta: `/discover/${clase}`,
      params: `with_genres=${id}&sort_by=${orden}${clase === "tv" ? "&" + SIN_SERIES : ""}`
    };
  }
  if (clase === "movie") {
    const ruta = f.orden === "populares" ? "/movie/popular" : f.orden === "valoradas" ? "/movie/top_rated" : "/movie/now_playing";
    return { ruta, params: "" };
  }
  if (f.orden === "valoradas") return { ruta: "/tv/top_rated", params: "" };
  return f.orden === "populares" ? { ruta: "/discover/tv", params: `sort_by=popularity.desc&${SIN_SERIES}` } : { ruta: "/tv/on_the_air", params: "" };
}
var PAGINAS_POR_PAGINA = { movie: 1, tv: 3 };
var MIN_VOTOS_SERIE = 50;
async function conNombreLegible(items, paginas) {
  const faltan = {};
  for (const i of items) {
    const id = legible(i.title) ? void 0 : referenciaDe(i.url).id;
    if (id) faltan[id] = true;
  }
  const ingles = {};
  await Promise.all(paginas.filter((p) => (p.trae.results || []).some((r) => faltan[r.id])).map(async (p) => {
    const r = await tmdb(p.ruta, p.params, IDIOMA_INGLES).catch(() => null);
    for (const i of (r == null ? void 0 : r.results) || []) {
      const t = i.title || i.name;
      if (t && legible(t)) ingles[i.id] = t;
    }
  }));
  return items.map((i) => {
    const t = legible(i.title) ? void 0 : ingles[referenciaDe(i.url).id || 0];
    return t ? __spreadProps(__spreadValues({}, i), { title: t }) : i;
  });
}
async function listar(clase, page, f, k = PAGINAS_POR_PAGINA[clase]) {
  var _a;
  const p = pedidoDe(clase, f);
  const primera = (page - 1) * k + 1;
  if (!p || primera > ULTIMA_PAGINA) return [];
  const numeros = [];
  for (let n = primera; n < primera + k && n <= ULTIMA_PAGINA; n++) numeros.push(n);
  const consulta = (n) => `page=${n}${p.params ? "&" + p.params : ""}`;
  const paginas = await Promise.all(numeros.map((n) => tmdb(p.ruta, consulta(n)).catch((e) => {
    if (n === primera) throw e;
    return { results: [] };
  })));
  const total = paginas[0].total_pages;
  if (total && primera > total) return [];
  const vistos = {};
  const items = [];
  for (const r of paginas) {
    for (const i of r.results || []) {
      if (vistos[i.id]) continue;
      vistos[i.id] = true;
      if (clase === "tv" && ((_a = i.vote_count) != null ? _a : 0) < MIN_VOTOS_SERIE) continue;
      const it = itemDe(i, clase);
      if (it) items.push(it);
    }
  }
  return conNombreLegible(await conVideo(items), paginas.map((trae, n) => ({ ruta: p.ruta, params: consulta(numeros[n]), trae })));
}
function intercalar(listas) {
  const mezcla = [];
  const vistos = {};
  const largo = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < largo; i++) {
    for (const l of listas) {
      const it = l[i];
      if (it && !vistos[it.url]) {
        vistos[it.url] = true;
        mezcla.push(it);
      }
    }
  }
  return mezcla;
}
async function catalogo(page, filter) {
  const f = leerFiltro(filter);
  if (f.clase) return listar(f.clase, page, f);
  const clases = ["movie", "tv"];
  const deUna = f.generos.length === 0 ? 1 : void 0;
  const listas = await Promise.all(
    clases.map(
      (c) => listar(c, page, f, deUna).catch((e) => {
        console.log(`[inkapelis] no se pudo listar ${c}: ${e}`);
        return [];
      })
    )
  );
  return intercalar(listas);
}
var TOPS = {
  tendencia: { ruta: "/trending/movie/week", params: "", clase: "movie" },
  populares: { ruta: "/movie/popular", params: "", clase: "movie" },
  imdb: { ruta: "/movie/top_rated", params: "", clase: "movie" },
  series: { ruta: "/discover/tv", params: `sort_by=popularity.desc&${SIN_SERIES}`, clase: "tv" }
};
function filtrosTop() {
  return {
    lista: {
      title: "Lista",
      options: {
        tendencia: "Pel\xEDculas en tendencia",
        populares: "Pel\xEDculas populares",
        imdb: "Top IMDb",
        series: "Series populares"
      },
      default: "tendencia",
      min: 1,
      max: 1
    }
  };
}
async function listaTop(filter, page = 1) {
  var _a;
  const t = TOPS[((_a = filter == null ? void 0 : filter.lista) == null ? void 0 : _a[0]) || "tendencia"] || TOPS.tendencia;
  return listar(t.clase, page, { generos: [], orden: "populares", pedido: { ruta: t.ruta, params: t.params } });
}
function palabrasDe(t) {
  return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((p) => p.length >= 3);
}
function conNombreLatino(item, latino, texto) {
  if (!latino || latino === item.title) return item;
  if (!legible(item.title)) return legible(latino) ? __spreadProps(__spreadValues({}, item), { title: latino }) : item;
  const buscadas = palabrasDe(texto);
  if (!buscadas.length) return item;
  const coincide = (t) => {
    const ps = palabrasDe(t);
    return buscadas.some((b) => ps.some((p) => p.indexOf(b) === 0 || b.indexOf(p) === 0));
  };
  return !coincide(item.title) && coincide(latino) ? __spreadProps(__spreadValues({}, item), { title: latino }) : item;
}
async function buscar(texto, page, filter) {
  if (page > ULTIMA_PAGINA) return [];
  const f = leerFiltro(filter);
  const q = `query=${encodeURIComponent(texto)}&page=${page}&include_adult=false`;
  const ruta = f.clase ? `/search/${f.clase}` : "/search/multi";
  const [r, latino] = await Promise.all([
    tmdb(ruta, q),
    tmdb(ruta, q, IDIOMA_LATINO).catch(() => null)
  ]);
  if (r.total_pages && page > r.total_pages) return [];
  const nombreLatino = /* @__PURE__ */ new Map();
  for (const i of (latino == null ? void 0 : latino.results) || []) {
    const t = i.title || i.name;
    if (t) nombreLatino.set(i.id, t);
  }
  let items = (r.results || []).map((i) => {
    const item = itemDe(i, f.clase);
    return item ? conNombreLatino(item, nombreLatino.get(i.id), texto) : null;
  }).filter((x) => !!x);
  for (const { nombre } of f.generos) {
    items = items.filter((i) => (i.tags || []).some((t) => t.indexOf(nombre) >= 0));
  }
  return conNombreLegible(await conVideo(items), [{ ruta, params: q, trae: r }]);
}

// extensions/inkapelis/ficha.ts
var POR_PEDIDO = 20;
function hoy() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function nombresDe(generos) {
  return (generos || []).map((g) => {
    var _a;
    return ((_a = generosDe([g.id])) == null ? void 0 : _a[0]) || g.name;
  });
}
function estadoDe(s) {
  if (s === "Returning Series") return "ongoing";
  if (s === "Ended" || s === "Canceled") return "completed";
  if (s === "In Production" || s === "Planned" || s === "Post Production" || s === "Rumored") return "upcoming";
  if (s === "Released") return "completed";
  return void 0;
}
async function nombreDe(ref, id, suyo) {
  if (legible(suyo)) return suyo;
  for (const idioma of [IDIOMA_LATINO, IDIOMA_INGLES]) {
    const r = await tmdb(`/${ref}/${id}`, "", idioma).catch(() => null);
    const t = (r == null ? void 0 : r.title) || (r == null ? void 0 : r.name);
    if (t && legible(t)) return t;
  }
  return suyo;
}
async function fichaPelicula(id) {
  const p = await tmdb(`/movie/${id}`);
  const titulo = await nombreDe("movie", id, p.title);
  const extra = {};
  if (p.original_title && p.original_title !== titulo) extra["T\xEDtulo original"] = p.original_title;
  if (p.runtime) extra["Duraci\xF3n"] = `${Math.floor(p.runtime / 60)}h ${p.runtime % 60}m`;
  const paises = (p.production_countries || []).map((c) => c.name);
  if (paises.length) extra["Pa\xEDs"] = paises.join(", ");
  return {
    title: titulo,
    cover: imagen(p.poster_path, "w500"),
    description: p.overview || void 0,
    episodes: [{
      title: titulo,
      url: verPeliculaUrl(p.title, p.id),
      duration: p.runtime ? p.runtime * 60 : void 0,
      airDate: p.release_date || void 0
    }],
    genres: nombresDe(p.genres),
    status: estadoDe(p.status),
    year: anioDe(p.release_date),
    rating: puntaje(p.vote_average),
    extra,
    type: "bangumi",
    adult: p.adult ? true : void 0
  };
}
async function serieConTemporadas(id, numeros) {
  const tramo = numeros.map((n) => `season/${n}`).join(",");
  return tmdb(`/tv/${id}`, tramo ? `append_to_response=${encodeURIComponent(tramo)}` : "");
}
function episodiosDe(serie, t, limite) {
  return (t.episodes || []).filter((e) => !e.air_date || e.air_date <= limite).sort((a, b) => a.episode_number - b.episode_number).map((e) => ({
    title: `Episodio ${e.episode_number}`,
    url: verEpisodioUrl(serie.name, serie.id, t.season_number, e.episode_number),
    thumbnail: imagen(e.still_path, "w300"),
    duration: e.runtime ? e.runtime * 60 : void 0,
    airDate: e.air_date || void 0,
    number: e.episode_number
  }));
}
async function fichaSerie(id) {
  var _a;
  const primeras = Array.from({ length: POR_PEDIDO }, (_, i) => i);
  const serie = await serieConTemporadas(id, primeras);
  const numeros = (serie.seasons || []).map((s) => s.season_number);
  const resto = numeros.filter((n) => primeras.indexOf(n) < 0);
  const tramos = [];
  for (let i = 0; i < resto.length; i += POR_PEDIDO) tramos.push(resto.slice(i, i + POR_PEDIDO));
  const extras = await Promise.all(
    tramos.map((t) => serieConTemporadas(id, t).catch((e) => {
      console.log(`[inkapelis] temporadas ${t[0]}\u2013${t[t.length - 1]} sin cargar: ${e}`);
      return {};
    }))
  );
  const limite = hoy();
  const porNumero = (n) => {
    const clave = `season/${n}`;
    const t = serie[clave] || extras.map((x) => x[clave]).find((x) => !!x);
    return t && t.episodes ? t : void 0;
  };
  const orden = numeros.slice().sort((a, b) => a === 0 ? 1 : b === 0 ? -1 : a - b);
  const seasons = [];
  for (const n of orden) {
    const t = porNumero(n);
    if (!t) continue;
    const episodes = episodiosDe(serie, t, limite);
    if (!episodes.length) continue;
    seasons.push({
      title: n === 0 ? "Especiales" : `Temporada ${n}`,
      episodes,
      year: anioDe(t.air_date || void 0),
      cover: imagen(t.poster_path, "w342")
    });
  }
  const titulo = await nombreDe("tv", id, serie.name);
  const extra = {};
  if (serie.original_name && serie.original_name !== titulo) extra["T\xEDtulo original"] = serie.original_name;
  if ((_a = serie.origin_country) == null ? void 0 : _a.length) extra["Pa\xEDs"] = serie.origin_country.join(", ");
  return {
    title: titulo,
    cover: imagen(serie.poster_path, "w500"),
    description: serie.overview || void 0,
    episodes: [],
    seasons,
    genres: nombresDe(serie.genres),
    status: estadoDe(serie.status),
    year: anioDe(serie.first_air_date),
    rating: puntaje(serie.vote_average),
    extra,
    type: "bangumi",
    adult: serie.adult ? true : void 0
  };
}
async function ficha(ref) {
  const id = await idDe(ref);
  return ref.clase === "tv" ? fichaSerie(id) : fichaPelicula(id);
}

// extensions/inkapelis/reproduccion.ts
var ORDEN_IDIOMA = ["Latino", "Castellano", "Subtitulado"];
function ordenIdioma(i) {
  const n = ORDEN_IDIOMA.indexOf(i);
  return n < 0 ? ORDEN_IDIOMA.length : n;
}
function ordenServidor(url) {
  const s = servidorDe(url);
  return s ? SERVIDORES.indexOf(s) : SERVIDORES.length;
}
var embedDeArchivo2 = /* @__PURE__ */ new Map();
var TOPE_DE_ARCHIVOS = 300;
function archivoDe(url) {
  return url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
}
function anotarArchivo(resuelta, embed) {
  const clave = archivoDe(resuelta);
  embedDeArchivo2.delete(clave);
  embedDeArchivo2.set(clave, embed);
  if (embedDeArchivo2.size > TOPE_DE_ARCHIVOS) {
    const vieja = embedDeArchivo2.keys().next().value;
    if (vieja !== void 0) embedDeArchivo2.delete(vieja);
  }
}
function embedPropio(url) {
  const anotado = embedDeArchivo2.get(archivoDe(url));
  if (anotado) return anotado;
  const drop = /dropcdn\.[a-z]+\/hls2\/[^/]+\/[^/]+\/([a-z0-9]{8,})_[a-z]\//i.exec(url);
  if (drop) return `https://dr0pstream.com/e/${drop[1]}`;
  return null;
}
function volverAResolver(url) {
  return embedDeResuelta(url) !== null || embedPropio(url) !== null;
}
async function uno(url, referer) {
  const r = await resolver3(url, referer);
  return r ? { url: r.url, headers: r.headers, nativo: true } : null;
}
function porQueNo(embeds) {
  return embeds.every(seEstaProcesando) ? "video_en_proceso" : "servidores_no_disponibles";
}
async function reproducir(url) {
  const embed = embedDeResuelta(url) || embedPropio(url) || (servidorDe(url) ? url : null);
  if (embed) {
    const s = await uno(embed, "https://inkapelis.cyou/");
    return s ? { streams: [s] } : { streams: [], reason: porQueNo([embed]) };
  }
  const ref = referenciaDe(url);
  if (ref.clase === "tv" && !(ref.temporada && ref.episodio)) {
    return { streams: [], reason: "sin_servidores" };
  }
  const id = await idDe(ref);
  const listas = await Promise.all([
    enlacesDe(id, ref.temporada, ref.episodio).catch(() => []),
    enlacesDe2(ref.clase, id, ref.temporada, ref.episodio).catch(() => [])
  ]);
  const vistos = {};
  const enlaces = [];
  for (const e of [].concat(...listas)) {
    if (vistos[e.url] || !servidorDe(e.url)) continue;
    vistos[e.url] = true;
    enlaces.push(e);
  }
  const total = listas.reduce((a, l) => a + l.length, 0);
  console.log(`[inkapelis] TMDB ${id}${ref.temporada ? ` ${ref.temporada}x${ref.episodio}` : ""}: ${total} enlaces, ${enlaces.length} propios`);
  if (!enlaces.length) {
    return { streams: [], reason: total ? "servidores_no_disponibles" : "sin_servidores" };
  }
  enlaces.sort((a, b) => ordenIdioma(a.idioma) - ordenIdioma(b.idioma) || ordenServidor(a.url) - ordenServidor(b.url));
  const resueltos = await Promise.all(
    enlaces.map((e) => uno(e.url, "https://inkapelis.cyou/").catch(() => null))
  );
  const usados = {};
  const streams = [];
  const archivos = {};
  resueltos.forEach((r, i) => {
    var _a, _b;
    if (!r) return;
    const e = enlaces[i];
    if (servidorDe(e.url) !== servidorDe(r.url)) anotarArchivo(r.url, e.url);
    const archivo = archivoDe(r.url);
    if (archivos[archivo]) return;
    archivos[archivo] = true;
    const base = `${(_b = (_a = servidorDe(e.url)) == null ? void 0 : _a.boton) != null ? _b : "Servidor"} \xB7 ${e.idioma}`;
    usados[base] = (usados[base] || 0) + 1;
    streams.push(__spreadProps(__spreadValues({}, r), { quality: usados[base] > 1 ? `${base} ${usados[base]}` : base }));
  });
  if (!streams.length) return { streams: [], reason: porQueNo(enlaces.map((e) => e.url)) };
  return { streams };
}

// extensions/inkapelis/index.ts
async function createFilter() {
  return filtros();
}
async function latest(page, filter) {
  return catalogo(page, filter);
}
async function createTopFilter() {
  return filtrosTop();
}
async function top(filter, page) {
  return listaTop(filter, page || 1);
}
async function search(keyword, page, filter) {
  const kw = keyword.trim();
  if (!kw) return catalogo(page, filter);
  return buscar(kw, page, filter);
}
async function detail(url) {
  return ficha(referenciaDe(url));
}
async function watch(url) {
  return reproducir(url);
}
function volverAResolver2(url) {
  return volverAResolver(url);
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
