import type { PrismLiveEvent, PrismLiveChannel, PrismLiveSignal, PrismStream } from '../../sdk/types';

// sendMessage("request", ...) usa el dio de PrismHub (con UA, cookies y
// redirecciones), a diferencia de fetch() que usa http.Client básico.
declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://tudeporte.lat';
// La agenda sale de un JSON propio del sitio (lo consume su página
// "multiscreen" por fetch) — más liviano y estable que scrapear HTML.
const AGENDA_URL = BASE + '/agenda.json';

async function _get(
  url: string,
  referer = BASE + '/',
  extra: Record<string, string> = {},
): Promise<string> {
  return sendMessage(
    'request',
    JSON.stringify([url, { method: 'get', headers: { Referer: referer, ...extra } }]),
  );
}

// Base64 con CryptoJS — el motor de PrismHub (QuickJS) no tiene `Buffer` ni
// `atob`/`btoa`, pero SÍ inyecta CryptoJS en tiempo de ejecución apenas el
// bundle lo nombra (ver sdk/crypto.ts).
function _b64(s: string): string {
  return CryptoJS.enc.Utf8.parse(s).toString(CryptoJS.enc.Base64);
}

function _fromB64(s: string): string {
  return CryptoJS.enc.Base64.parse(s).toString(CryptoJS.enc.Utf8);
}

// Sin `new URL(...)` — no es seguro contar con él en el motor de la app.
const _ABSOLUTA = /^https?:\/\/[^\s/?#]+/i;

function _origen(url: string): string {
  const m = _ABSOLUTA.exec(url);
  return m ? m[0] + '/' : url;
}

// ─── Este sitio no tiene canales fijos 24/7 ─────────────────────────────────
//
// Todo lo que ofrece es la agenda de partidos del día (ver schedule) — a
// diferencia de Fútbol Libre, que además tiene un puñado de canales que
// transmiten siempre. Devolver vacío es lo correcto, no un hueco sin llenar.
export async function channels(): Promise<PrismLiveChannel[]> {
  return [];
}

// ─── Agenda ──────────────────────────────────────────────────────────────────
//
// Cache CHICA Y CORTA (una sola entrada, 90s) — mismo criterio que Fútbol
// Libre: la Zona En vivo puede refrescar seguido mientras el usuario la
// mira, y la agenda no cambia de un segundo a otro.
let _cacheAgenda: { hasta: number; eventos: PrismLiveEvent[] } | null = null;
const _AGENDA_TTL_MS = 90_000;

interface _Entrada {
  category: string;
  link: string;
  title: string;
  time: string;
  status: string;
  date: string;
}

// El `link` de cada entrada es SIEMPRE un wrapper propio del sitio
// ("/iframe.html?iframe=<url>") o de uno de sus partners
// ("tarjetarojita.xyz/sw3.html?get=<url>") — medido en vivo: los dos son
// páginas ESTÁTICAS que solo hacen `iframe.src = decodeURIComponent(param)`,
// sin nada que el servidor resuelva. Se salta esa página por completo y se
// va directo al objetivo real que ya viene en el parámetro.
function _objetivoDe(link: string): string | null {
  const m = /[?&](?:iframe|get)=([^&]+)/.exec(link);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

// Cuándo empieza, siempre como fecha completa. El sitio la manda de tres
// formas (medido 2026-12-27, 67 partidos): día y hora aparte, solo la hora con
// el día vacío, o la fecha entera metida en la hora. Las dos últimas salían
// como «T12:30…», que la app no puede leer: 23 partidos quedaban sin hora y sin
// pasar nunca a terminados. Sin día es de la agenda de hoy, en hora de Bogotá.
function _inicioDe(dia: string, hora: string): string {
  const h = (hora || '').trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(h)) return h;
  const d = (dia || '').trim() || new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
  return `${d}T${h}:00-05:00`;
}

export async function schedule(): Promise<PrismLiveEvent[]> {
  const ahora = Date.now();
  if (_cacheAgenda && _cacheAgenda.hasta > ahora) return _cacheAgenda.eventos;

  const cruda = await _get(AGENDA_URL);
  const lista = JSON.parse(cruda) as _Entrada[];

  // La API repite el mismo partido una vez POR SEÑAL (una entrada por cada
  // canal/proveedor que lo transmite) — se agrupan en UN evento con varias
  // señales, mismo criterio que ya usa el selector de señales del
  // reproductor para elegir/saltar entre ellas.
  const grupos = new Map<string, { entrada: _Entrada; signals: PrismLiveSignal[] }>();
  for (const e of lista) {
    const objetivo = _objetivoDe(e.link);
    if (!objetivo) continue;
    // Las señales con DRM (medido 2026-12-20: stream85x.sbs, ruta /drm/, un
    // DASH con clave ClearKey) no las puede abrir ningún reproductor de la
    // app. Ofrecerlas era mostrar señales que nunca arrancan: se dejan fuera,
    // y un partido que solo tenía esas no aparece.
    if (/\/drm\//i.test(objetivo)) continue;
    const clave = `${e.category}|${e.title}|${e.date}|${e.time}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { entrada: e, signals: [] };
      grupos.set(clave, g);
    }
    g.signals.push({
      id: _b64(objetivo),
      label: `Señal ${g.signals.length + 1}`,
    });
  }

  const eventos: PrismLiveEvent[] = [];
  for (const { entrada: e, signals } of grupos.values()) {
    if (signals.length === 0) continue;
    // Hora del sitio: America/Bogota (UTC-5, sin horario de verano) —
    // medido en el propio JS de su página "multiscreen"
    // (convertirHoraAZonaLocal usa ese huso para pasarla a la del usuario).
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
      league: categoria || undefined,
      startsAt,
      signals,
    });
  }

  _cacheAgenda = { hasta: ahora + _AGENDA_TTL_MS, eventos };
  return eventos;
}

// ─── Resolución de señales ──────────────────────────────────────────────────
//
// Medido en vivo (2026-09-26): la agenda reparte los partidos entre CINCO
// dominios de "reproductor", cada uno con su propia forma. Tres se pudieron
// resolver de punta a punta; los otros dos quedan afuera (no es adivinar,
// es que no hay stream verificable):
//
//   · streamx305.sbs      → un array `yK` de [índice, base64] + dos
//     funciones que devuelven un número cada una. Cada trozo, decodificado
//     de base64, da una cadena de dígitos; a ese número se le resta la suma
//     de las dos funciones y el resultado es el código de UN carácter de la
//     URL final — ordenados por índice arman el .m3u8 entero.
//   · streamtp-golden1.click → el más simple: `playbackURL = "..."` ya en
//     texto plano dentro del script.
//   · la18hd.su           → un .m3u8 suelto en el HTML, sin nada que
//     decodificar (igual que los dos de arriba, se exige el contenido real
//     antes de darlo por bueno — ver más abajo).
//   · streamtp99a.sbs     → reproductor Bitmovin con un empaquetador de
//     JavaScript propio (funciones que arman la URL letra por letra con
//     rotaciones dependientes de la posición). No es un caso de "falta
//     probar", es una ofuscación de otra familia entera — se deja afuera en
//     vez de adivinar un algoritmo que puede cambiar de un día para otro.
//   · tarjetarojita.xyz   → encadena a un cuarto sitio (lunchup.net) que
//     rechaza la petición (403) aun con el Referer correcto — no hay forma
//     de seguir sin credenciales que esta extensión no tiene.
//
// Como cada partido puede traer señales de varios de estos dominios (ver
// schedule), un partido con una señal "no resoluble" simplemente sigue
// teniendo las demás — el reproductor ya sabe saltar de una señal a la
// siguiente cuando una no entrega nada.
//
// Todas las páginas de reproductor exigen la cabecera `Sec-Fetch-Dest:
// iframe` — sin ella devuelven un 403 "Access Restricted" explícito,
// pidiendo justamente eso.

function _playbackDirecto(html: string): string | null {
  const m = /playbackURL\s*=\s*"([^"]+)"/.exec(html);
  return m ? m[1].replace(/\\\//g, '/') : null;
}

// ─── El cifrado de los reproductores (medido de nuevo 2026-12-20) ─────────
//
// Todos usan la misma idea con distinta ropa: una lista de pares
// [orden, base64]; cada base64 da una cadena con dígitos, a ese número se le
// resta `k` (la suma de dos funciones que devuelven un número) y sale UN
// carácter. Dos formas vistas:
//
//   · streamxhd1.com  → `ok=[[...]]; var k=AbC()+DeF();` con
//     `function AbC(){return 65626;}` aparte. La página trae TRES listas así
//     (la del vídeo y dos de publicidad): se prueban todas y vale la que da
//     una dirección .m3u8.
//   · streamtp99a.sbs → `var data=[[...]],k=(function X(){return N})()+
//     (function Y(){return M})();` y lo que sale no es la dirección sino un
//     JSON de configuración del reproductor con la dirección en `src`.
//
// Los nombres cambian en cada respuesta: se busca la FORMA, no el nombre.
const _LISTA = /(\w+)\s*=\s*(\[\[\s*\d+\s*,\s*"[A-Za-z0-9+/=]+"\s*\](?:\s*,\s*\[\s*\d+\s*,\s*"[A-Za-z0-9+/=]+"\s*\])*\s*\])/g;

function _kDespuesDe(html: string, desde: number): number | null {
  const resto = html.slice(desde, desde + 4000);
  const enLinea =
    /k\s*=\s*\(function\s*\w*\s*\(\)\s*\{\s*return\s+(\d+)\s*;?\s*\}\)\(\)\s*\+\s*\(function\s*\w*\s*\(\)\s*\{\s*return\s+(\d+)\s*;?\s*\}\)\(\)/.exec(
      resto,
    );
  if (enLinea) return parseInt(enLinea[1], 10) + parseInt(enLinea[2], 10);
  const llamadas = /k\s*=\s*(\w+)\(\)\s*\+\s*(\w+)\(\)/.exec(resto);
  if (!llamadas) return null;
  const numeroDe = (nombre: string): number | null => {
    const m = new RegExp(
      'function\\s+' + nombre + '\\s*\\(\\)\\s*\\{\\s*return\\s+(\\d+)',
    ).exec(html);
    return m ? parseInt(m[1], 10) : null;
  };
  const a = numeroDe(llamadas[1]);
  const b = numeroDe(llamadas[2]);
  return a === null || b === null ? null : a + b;
}

function _descifrar(lista: string, k: number): string | null {
  let pares: [number, string][];
  try {
    pares = JSON.parse(lista);
  } catch {
    return null;
  }
  pares.sort((a, b) => a[0] - b[0]);
  let salida = '';
  for (const [, v] of pares) {
    const digitos = _fromB64(v).replace(/\D/g, '');
    if (!digitos) return null;
    salida += String.fromCharCode(parseInt(digitos, 10) - k);
  }
  return salida;
}

function _m3u8De(texto: string): string | null {
  const t = texto.trim();
  if (/^https?:\/\/\S+\.m3u8/i.test(t)) return t;
  if (!t.startsWith('{')) return null;
  try {
    const cfg = JSON.parse(t) as Record<string, unknown>;
    for (const clave of ['src', 'source', 'file', 'url']) {
      const v = cfg[clave];
      if (typeof v === 'string' && /\.m3u8/i.test(v)) return v;
    }
  } catch {
    return null;
  }
  return null;
}

function _playbackOfuscado(html: string): string | null {
  _LISTA.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = _LISTA.exec(html)) !== null) {
    // `k` se busca DESPUÉS de la lista: la de streamtp99a pasa de 5000
    // caracteres y contando desde su comienzo quedaba fuera del tramo.
    const k = _kDespuesDe(html, m.index + m[0].length);
    if (k === null) continue;
    const texto = _descifrar(m[2], k);
    const url = texto ? _m3u8De(texto) : null;
    if (url) return url;
  }
  return null;
}

function _m3u8Suelto(html: string): string | null {
  const m = /https?:\/\/[^'"<>\s]+\.m3u8[^'"<>\s]*/.exec(html);
  return m ? m[0] : null;
}

export async function resolveSignal(id: string): Promise<PrismStream[]> {
  let objetivo: string;
  try {
    objetivo = _fromB64(id).trim();
  } catch {
    return [];
  }
  if (!_ABSOLUTA.test(objetivo)) return [];

  let html: string;
  try {
    html = await _get(objetivo, BASE + '/', { 'Sec-Fetch-Dest': 'iframe' });
  } catch {
    return [];
  }

  const m3u8 = _playbackDirecto(html) ?? _playbackOfuscado(html) ?? _m3u8Suelto(html);
  if (!m3u8) return [];

  // No alcanza con ENCONTRAR el texto de la URL — hay que cargarla. Un
  // dominio caído o con TLS rechazado deja el texto en la página igual, y
  // sin esta comprobación "nativo" mentiría (medido con la18hd.su/fubo18,
  // que responde así).
  let cuerpo: string;
  try {
    cuerpo = await _get(m3u8, _origen(objetivo));
  } catch {
    return [];
  }
  if (!cuerpo.trimStart().startsWith('#EXTM3U')) return [];

  return [
    {
      url: m3u8,
      mimeType: 'application/x-mpegURL',
      headers: { Referer: _origen(objetivo) },
      nativo: true,
    },
  ];
}
