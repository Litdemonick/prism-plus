// ==PrismHubExtension==
// @name         MANGA Plus
// @version      1.0.4
// @author       PrismPlus
// @lang         multi
// @license      MIT
// @package      io.prismhub.mangaplus
// @type         manga
// @nsfw         false
// @latestLabel  ultimas-actualizaciones
// @webSite      https://mangaplus.shueisha.co.jp
// @description  El manga oficial y gratis de Shueisha (One Piece, Dandadan, Kagurabachi y más) en 9 idiomas, entre ellos español e inglés. En muchas series el sitio solo deja leer los primeros y los últimos capítulos.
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

// extensions/mangaplus/proto.ts
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var B64_VALOR = {};
for (let i = 0; i < B64.length; i++) B64_VALOR[B64[i]] = i;
function desdeBase64(b64) {
  var _a, _b, _c, _d;
  const limpio = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const largo = Math.floor(limpio.length * 3 / 4);
  const salida = new Uint8Array(largo);
  let j = 0;
  for (let i = 0; i < limpio.length; i += 4) {
    const a = (_a = B64_VALOR[limpio[i]]) != null ? _a : 0;
    const b = (_b = B64_VALOR[limpio[i + 1]]) != null ? _b : 0;
    const c = (_c = B64_VALOR[limpio[i + 2]]) != null ? _c : 0;
    const d = (_d = B64_VALOR[limpio[i + 3]]) != null ? _d : 0;
    const n = a << 18 | b << 12 | c << 6 | d;
    if (j < largo) salida[j++] = n >> 16 & 255;
    if (j < largo) salida[j++] = n >> 8 & 255;
    if (j < largo) salida[j++] = n & 255;
  }
  return salida;
}
function utf8(bytes) {
  let s = "";
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i++];
    let cp;
    if (b < 128) cp = b;
    else if (b >= 240) {
      cp = (b & 7) << 18 | (bytes[i++] & 63) << 12 | (bytes[i++] & 63) << 6 | bytes[i++] & 63;
    } else if (b >= 224) {
      cp = (b & 15) << 12 | (bytes[i++] & 63) << 6 | bytes[i++] & 63;
    } else {
      cp = (b & 31) << 6 | bytes[i++] & 63;
    }
    s += String.fromCodePoint(cp);
  }
  return s;
}
function leer(bytes) {
  const m = /* @__PURE__ */ new Map();
  let p = 0;
  const varint = () => {
    let r = 0;
    let mult = 1;
    for (; ; ) {
      if (p >= bytes.length) throw new Error("protobuf cortado");
      const b = bytes[p++];
      r += (b & 127) * mult;
      if (!(b & 128)) return r;
      mult *= 128;
    }
  };
  const poner = (campo, valor) => {
    const lista = m.get(campo);
    if (lista) lista.push(valor);
    else m.set(campo, [valor]);
  };
  while (p < bytes.length) {
    const tag = varint();
    const campo = Math.floor(tag / 8);
    const tipo = tag & 7;
    if (tipo === 0) poner(campo, varint());
    else if (tipo === 2) {
      const largo = varint();
      poner(campo, bytes.subarray(p, p + largo));
      p += largo;
    } else if (tipo === 5) p += 4;
    else if (tipo === 1) p += 8;
    else throw new Error(`protobuf: tipo ${tipo} desconocido`);
  }
  return m;
}
function mensaje(m, campo) {
  var _a;
  const v = (_a = m == null ? void 0 : m.get(campo)) == null ? void 0 : _a[0];
  return v instanceof Uint8Array ? leer(v) : null;
}
function mensajes(m, campo) {
  var _a;
  return ((_a = m == null ? void 0 : m.get(campo)) != null ? _a : []).filter((v) => v instanceof Uint8Array).map(leer);
}
function texto(m, campo) {
  var _a;
  const v = (_a = m == null ? void 0 : m.get(campo)) == null ? void 0 : _a[0];
  return v instanceof Uint8Array ? utf8(v) : "";
}
function numero(m, campo) {
  var _a;
  const v = (_a = m == null ? void 0 : m.get(campo)) == null ? void 0 : _a[0];
  return typeof v === "number" ? v : 0;
}

// extensions/mangaplus/api.ts
var API = "https://jumpg-webapi.tokyo-cdn.com/api";
var WEB = "https://mangaplus.shueisha.co.jp";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var CABECERAS = {
  "User-Agent": UA,
  Referer: WEB + "/",
  Origin: WEB
};
var SESION = (() => {
  const h = "0123456789abcdef";
  let s = "";
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) s += "-";
    else if (i === 14) s += "4";
    else s += h[Math.floor(Math.random() * 16)];
  }
  return s;
})();
var AppSinBytes = class extends Error {
  constructor() {
    super("MANGA Plus necesita una versi\xF3n m\xE1s nueva de PrismHub. Actualiz\xE1 la app.");
    this.name = "AppSinBytes";
  }
};
async function pedir(ruta, parametros = {}) {
  var _a, _b, _c;
  const consulta = Object.entries(parametros).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  const url = `${API}${ruta}${consulta ? "?" + consulta : ""}`;
  let crudo;
  for (let intento = 0; ; intento++) {
    crudo = await sendMessage(
      "request",
      JSON.stringify([
        url,
        { headers: __spreadProps(__spreadValues({}, CABECERAS), { "SESSION-TOKEN": SESION }), comoBytes: true }
      ])
    );
    let r;
    try {
      r = JSON.parse(crudo);
    } catch (e) {
      throw new AppSinBytes();
    }
    if (typeof (r == null ? void 0 : r.base64) !== "string") throw new AppSinBytes();
    if (((_a = r.status) != null ? _a : 0) >= 500 && intento === 0) continue;
    if (((_b = r.status) != null ? _b : 0) >= 400) {
      throw new Error(`MANGA Plus respondi\xF3 ${r.status} en ${ruta}`);
    }
    const respuesta = leer(desdeBase64(r.base64));
    const bien = mensaje(respuesta, 1);
    if (bien) return bien;
    const mal = mensaje(respuesta, 2);
    const aviso = (_c = mensaje(mal, 3)) != null ? _c : mensaje(mal, 2);
    throw new Error(
      texto(aviso, 2) || texto(aviso, 1) || texto(mal, 4) || "MANGA Plus no devolvi\xF3 datos."
    );
  }
}
function obra(m) {
  if (!m) return null;
  const id = numero(m, 1);
  if (!id) return null;
  return {
    id,
    nombre: texto(m, 2),
    autor: texto(m, 3),
    portada: texto(m, 4),
    vistas: numero(m, 6),
    idioma: numero(m, 7)
  };
}
function grupo(m) {
  return {
    nombreOriginal: texto(m, 1),
    obras: mensajes(m, 2).map(obra).filter((o) => o !== null),
    etiquetas: mensajes(m, 3).map((t) => texto(t, 2)).filter(Boolean)
  };
}
async function catalogo(tipo, idioma) {
  const r = await pedir("/title_list/all_v3", { type: tipo, lang: idioma, clang: idioma });
  return mensajes(mensaje(r, 35), 3).map(grupo);
}
async function etiquetas(idioma) {
  const r = await pedir("/title_list/all_v3", { type: "serializing", lang: idioma, clang: idioma });
  return mensajes(mensaje(r, 35), 2).map((t) => ({ nombre: texto(t, 1).trim(), slug: texto(t, 2) })).filter((t) => t.nombre && t.slug);
}
async function ranking(tipo, idioma) {
  const r = await pedir("/title_list/rankingV2", { lang: idioma, type: tipo, clang: idioma });
  return mensajes(mensaje(r, 37), 3).map((g) => mensajes(g, 2).map(obra).filter((o) => o !== null));
}
async function idiomaDeLaInterfaz() {
  try {
    const r = await sendMessage("getSetting", JSON.stringify(["prism:idioma-de-la-app"]));
    return String(r != null ? r : "").replace(/"/g, "").trim().toLowerCase();
  } catch (e) {
    return "";
  }
}
async function recientes(idioma) {
  const r = await pedir("/web/web_homeV4", { lang: idioma, clang: idioma });
  const salida = [];
  for (const g of mensajes(mensaje(r, 38), 2)) {
    for (const tg of mensajes(g, 2)) {
      const versiones = [];
      for (const u of mensajes(tg, 3)) {
        const o = obra(mensaje(u, 1));
        if (o) versiones.push({ obra: o, capitulo: texto(u, 3) || texto(tg, 2) });
      }
      if (versiones.length) salida.push(versiones);
    }
  }
  return salida;
}
function capitulo(m) {
  const id = numero(m, 2);
  if (!m || !id) return null;
  return {
    id,
    numero: texto(m, 3),
    titulo: texto(m, 4),
    miniatura: texto(m, 5),
    fecha: numero(m, 6)
  };
}
async function ficha(id) {
  const r = await pedir("/title_detailV4", { title_id: id });
  const d = mensaje(r, 8);
  const lista = [];
  for (const c of mensajes(d, 47)) lista.push(mensaje(c, 1));
  if (!lista.length) {
    for (const g of mensajes(d, 28)) {
      for (const k of [2, 3, 4]) lista.push(...mensajes(g, k));
    }
    lista.push(...mensajes(d, 9), ...mensajes(d, 10));
  }
  const vistos = /* @__PURE__ */ new Set();
  const capitulos = [];
  for (const m of lista) {
    const c = capitulo(m);
    if (!c || vistos.has(c.id)) continue;
    vistos.add(c.id);
    capitulos.push(c);
  }
  return {
    obra: obra(mensaje(d, 1)),
    portada: texto(d, 2),
    sinopsis: texto(d, 3),
    proximo: numero(d, 5),
    aviso: texto(d, 7),
    conHueco: numero(d, 24) === 1,
    etiquetas: mensajes(d, 31).map((t) => texto(t, 1).trim()).filter(Boolean),
    capitulos,
    versiones: mensajes(d, 27).map((v) => ({ id: numero(v, 1), idioma: numero(v, 2) })).filter((v) => v.id > 0)
  };
}
async function visor(capituloId) {
  const r = await pedir("/manga_viewer_v3", {
    chapter_id: capituloId,
    split: "yes",
    // La misma calidad que usa su web. `super_high` pesa unas 4 veces más
    // (medido: 550 KB contra 133 KB la misma página) y la app igual decodifica
    // al ancho de la pantalla.
    img_quality: "high",
    viewer_mode: "horizontal"
  });
  const v = mensaje(r, 10);
  const paginas = [];
  for (const p of mensajes(v, 1)) {
    const mp = mensaje(p, 1);
    const url = texto(mp, 1);
    if (url) paginas.push({ url, clave: texto(mp, 5) });
  }
  return { paginas, token: texto(v, 19) };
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

// extensions/mangaplus/index.ts
var IDIOMAS = {
  esp: { nombre: "Espa\xF1ol", numero: 1 },
  eng: { nombre: "English", numero: 0 },
  ptb: { nombre: "Portugu\xEAs (BR)", numero: 4 },
  fra: { nombre: "Fran\xE7ais", numero: 2 },
  ind: { nombre: "Bahasa (IND)", numero: 3 },
  tha: { nombre: "\u0E20\u0E32\u0E29\u0E32\u0E44\u0E17\u0E22", numero: 6 },
  rus: { nombre: "\u0420\u0443\u0441\u0441\u043A\u0438\u0439", numero: 5 },
  deu: { nombre: "Deutsch", numero: 7 },
  vie: { nombre: "Ti\u1EBFng Vi\u1EC7t", numero: 9 }
};
var IDIOMA_POR_DEFECTO = "esp";
function idiomaDe(filtro) {
  var _a;
  const i = (_a = filtro == null ? void 0 : filtro["idioma"]) == null ? void 0 : _a[0];
  return i && IDIOMAS[i] ? i : "";
}
async function idiomaPreferido() {
  return (await idiomaDeLaInterfaz()).startsWith("en") ? "eng" : IDIOMA_POR_DEFECTO;
}
function elegir(versiones, idiomaDeCadaUna, preferido) {
  for (const codigo of [preferido, "eng", "esp"]) {
    const v = versiones.find((x) => idiomaDeCadaUna(x) === IDIOMAS[codigo].numero);
    if (v) return v;
  }
  return versiones[0];
}
function tarjeta(o, actualizacion) {
  return {
    title: o.nombre,
    url: String(o.id),
    cover: o.portada || void 0,
    update: actualizacion || void 0
  };
}
function enIdioma(versiones, idioma) {
  const n = IDIOMAS[idioma].numero;
  return versiones.find((o) => o.idioma === n);
}
async function latest(page) {
  const preferido = await idiomaPreferido();
  const lista = await recientesGuardados(preferido);
  if (page <= 1) return lista;
  const yaSalieron = new Set(lista.map((i) => i.url));
  const resto = [];
  for (const tipo of ["serializing", "completed"]) {
    for (const g of await catalogoGuardado(tipo, preferido)) {
      const o = elegir(g.obras, (x) => x.idioma, preferido);
      if (o && !yaSalieron.has(String(o.id))) {
        yaSalieron.add(String(o.id));
        resto.push(o);
      }
    }
  }
  resto.sort((a, b) => b.vistas - a.vistas);
  const desde = (page - 2) * POR_PAGINA;
  return resto.slice(desde, desde + POR_PAGINA).map((o) => tarjeta(o));
}
var _recientes = null;
async function recientesGuardados(preferido) {
  if (_recientes && _recientes.idioma === preferido && Date.now() - _recientes.cuando < 10 * 60 * 1e3) {
    return _recientes.items;
  }
  const vistos = /* @__PURE__ */ new Set();
  const items = [];
  for (const versiones of await recientes(preferido)) {
    const r = elegir(versiones, (v) => v.obra.idioma, preferido);
    if (!r || vistos.has(r.obra.id)) continue;
    vistos.add(r.obra.id);
    items.push(tarjeta(r.obra, r.capitulo));
  }
  _recientes = { cuando: Date.now(), idioma: preferido, items };
  return items;
}
var POR_PAGINA = 30;
var VIGENCIA_MS = 30 * 60 * 1e3;
var _catalogos = /* @__PURE__ */ new Map();
async function catalogoGuardado(tipo, idioma) {
  const clave = `${tipo}|${idioma}`;
  const ya = _catalogos.get(clave);
  if (ya && Date.now() - ya.cuando < VIGENCIA_MS) return ya.grupos;
  const grupos = await catalogo(tipo, idioma);
  _catalogos.set(clave, { cuando: Date.now(), grupos });
  return grupos;
}
var ESTADOS = {
  "": "Todos",
  serializing: "En emisi\xF3n",
  completed: "Completados",
  "one-shot": "One-shot"
};
var ORDENES = {
  popular: "M\xE1s le\xEDdos",
  nombre: "Nombre (A-Z)"
};
function normal(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
async function search(keyword, page, filter) {
  var _a;
  const idioma = idiomaDe(filter);
  const preferido = await idiomaPreferido();
  const estados = elegidos(filter, "estado").filter((e) => ESTADOS[e]);
  const generos = elegidos(filter, "genero");
  const orden = ((_a = filter == null ? void 0 : filter["orden"]) == null ? void 0 : _a[0]) || "popular";
  const tipos = estados.length ? estados : ["serializing", "completed", "one-shot"];
  const vistos = /* @__PURE__ */ new Set();
  const obras = [];
  const buscado = normal(keyword);
  for (const tipo of tipos) {
    for (const g of await catalogoGuardado(tipo, idioma || preferido)) {
      const o = idioma ? enIdioma(g.obras, idioma) : elegir(g.obras, (x) => x.idioma, preferido);
      if (!o || vistos.has(o.id)) continue;
      if (!generos.every((x) => g.etiquetas.includes(x))) continue;
      if (buscado) {
        const donde = normal(`${o.nombre} ${g.nombreOriginal} ${o.autor}`);
        if (!donde.includes(buscado)) continue;
      }
      vistos.add(o.id);
      obras.push(o);
    }
  }
  if (orden === "nombre") obras.sort((a, b) => a.nombre.localeCompare(b.nombre));
  else obras.sort((a, b) => b.vistas - a.vistas);
  const desde = (Math.max(1, page) - 1) * POR_PAGINA;
  return obras.slice(desde, desde + POR_PAGINA).map((o) => tarjeta(o));
}
function opcionesDeIdioma() {
  const salida = { "": "Todos" };
  for (const [k, v] of Object.entries(IDIOMAS)) salida[k] = v.nombre;
  return salida;
}
async function createFilter() {
  const generos = { "": "Todos" };
  try {
    for (const t of await etiquetas(IDIOMA_POR_DEFECTO)) generos[t.slug] = t.nombre;
  } catch (e) {
  }
  return {
    idioma: {
      title: "Idioma",
      options: opcionesDeIdioma(),
      default: "",
      min: 1,
      max: 1
    },
    estado: { title: "Estado", options: ESTADOS, default: "", min: 1, max: 3, combina: "cualquiera" },
    genero: { title: "G\xE9nero", options: generos, default: "", min: 1, max: 6, combina: "todos" },
    orden: { title: "Ordenar por", options: ORDENES, default: "popular", min: 1, max: 1 }
  };
}
var RANKINGS = {
  hottest: "M\xE1s populares",
  trending: "En tendencia",
  completed: "Completados"
};
async function createTopFilter() {
  return {
    tipo: { title: "Ranking", options: RANKINGS, default: "hottest", min: 1, max: 1 },
    idioma: {
      title: "Idioma",
      options: opcionesDeIdioma(),
      default: "",
      min: 1,
      max: 1
    }
  };
}
async function top(filter, page) {
  var _a;
  if ((page != null ? page : 1) > 1) return [];
  const idioma = idiomaDe(filter);
  const preferido = await idiomaPreferido();
  const pedido = (_a = filter == null ? void 0 : filter["tipo"]) == null ? void 0 : _a[0];
  const tipo = pedido && RANKINGS[pedido] ? pedido : "hottest";
  const salida = [];
  for (const versiones of await ranking(tipo, idioma || preferido)) {
    const o = idioma ? enIdioma(versiones, idioma) : elegir(versiones, (x) => x.idioma, preferido);
    if (o) salida.push(tarjeta(o));
  }
  return salida;
}
function fechaIso(segundos) {
  if (!segundos) return void 0;
  return new Date(segundos * 1e3).toISOString().slice(0, 10);
}
function episodiosDe(f) {
  return f.capitulos.map((c) => {
    const n = /^#?(\d+(?:\.\d+)?)$/.exec(c.numero.trim());
    return {
      title: c.titulo || c.numero,
      url: String(c.id),
      number: n ? Number(n[1]) : void 0,
      thumbnail: c.miniatura || void 0,
      airDate: fechaIso(c.fecha)
    };
  });
}
function nombreDelIdioma(numero2) {
  var _a, _b;
  return (_b = (_a = Object.values(IDIOMAS).find((i) => i.numero === numero2)) == null ? void 0 : _a.nombre) != null ? _b : "Otro idioma";
}
async function detail(url) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const id = Number(url.trim());
  const preferido = await idiomaPreferido();
  const propia = await ficha(String(id));
  const versiones = propia.versiones.length ? propia.versiones : [{ id, idioma: (_b = (_a = propia.obra) == null ? void 0 : _a.idioma) != null ? _b : 0 }];
  const peso = (n) => {
    const i = [preferido, "eng", "esp"].findIndex((c) => IDIOMAS[c].numero === n);
    return i < 0 ? 10 + n : i;
  };
  versiones.sort((a, b) => peso(a.idioma) - peso(b.idioma));
  const fichas = /* @__PURE__ */ new Map([[id, propia]]);
  const faltan = versiones.filter((v) => !fichas.has(v.id));
  const A_LA_VEZ = 4;
  for (let i = 0; i < faltan.length; i += A_LA_VEZ) {
    await Promise.all(
      faltan.slice(i, i + A_LA_VEZ).map(async (v) => {
        try {
          fichas.set(v.id, await ficha(String(v.id)));
        } catch (e) {
        }
      })
    );
  }
  const grupos = versiones.map((v) => ({ v, f: fichas.get(v.id) })).filter((g) => !!g.f && g.f.capitulos.length > 0);
  const principal = (_d = (_c = grupos[0]) == null ? void 0 : _c.f) != null ? _d : propia;
  const partes = [];
  if (principal.conHueco && principal.aviso) partes.push(principal.aviso.trim());
  if (principal.sinopsis) partes.push(principal.sinopsis.trim());
  const extra = {};
  if ((_e = principal.obra) == null ? void 0 : _e.autor) extra["Autor"] = principal.obra.autor;
  const idiomas = versiones.map((v) => nombreDelIdioma(v.idioma));
  if (idiomas.length) extra[idiomas.length > 1 ? "Idiomas" : "Idioma"] = idiomas.join(", ");
  const proximo = fechaIso(principal.proximo);
  if (proximo && principal.proximo * 1e3 - Date.now() < 365 * 24 * 3600 * 1e3) {
    extra["Pr\xF3ximo cap\xEDtulo"] = proximo;
  }
  const base = {
    title: ((_f = principal.obra) == null ? void 0 : _f.nombre) || ((_g = propia.obra) == null ? void 0 : _g.nombre) || "Sin t\xEDtulo",
    cover: ((_h = principal.obra) == null ? void 0 : _h.portada) || principal.portada || void 0,
    description: partes.length ? partes.join("\n\n") : void 0,
    genres: principal.etiquetas.length ? principal.etiquetas : void 0,
    extra: Object.keys(extra).length ? extra : void 0
  };
  if (grupos.length <= 1) return __spreadProps(__spreadValues({}, base), { episodes: episodiosDe(principal) });
  return __spreadProps(__spreadValues({}, base), {
    episodes: [],
    // Los grupos son idiomas: PrismHub los ofrece en un desplegable.
    grupos: "idioma",
    seasons: grupos.map((g) => ({
      title: nombreDelIdioma(g.v.idioma),
      episodes: episodiosDe(g.f)
    }))
  });
}
async function watch(url) {
  const v = await visor(url.trim());
  if (!v.paginas.length) return { urls: [] };
  return {
    urls: v.paginas.map((p) => p.clave ? `${p.url}#prismxor=${p.clave}` : p.url),
    headers: __spreadValues({
      "User-Agent": CABECERAS["User-Agent"],
      Referer: WEB + "/"
    }, v.token ? { "Plus-Vw-Token": v.token } : {})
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
