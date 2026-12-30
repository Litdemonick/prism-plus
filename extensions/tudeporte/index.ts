import type { PrismLiveEvent, PrismLiveChannel, PrismLiveSignal, PrismStream } from '../../sdk/types';
import { buscarVideo } from '../../sdk/en_vivo';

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
  // Sin envoltorio, el enlace ya es la página del reproductor.
  if (!m) return _ABSOLUTA.test(link) ? link : null;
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

// ─── El mismo partido con otro nombre ───────────────────────────────────────
//
// Medido 2026-12-29: la agenda junta varias fuentes y cada una lo escribe a su
// manera («NBA: Bucks vs Thunder» y «NBA: Oklahoma City Thunder vs Milwaukee
// Bucks»). Salía dos veces, cada una con la mitad de las señales: si una se
// caía, las otras estaban en el otro. Son el mismo si empiezan a la misma hora y
// los DOS equipos coinciden, en cualquier orden.
interface _Grupo { entrada: _Entrada; signals: PrismLiveSignal[] }

function _equipos(titulo: string): string[][] | null {
  const lados = titulo.split(/\s+vs\.?\s+/i);
  if (lados.length !== 2) return null;
  lados[0] = lados[0].slice(lados[0].lastIndexOf(':') + 1);
  const salida = lados.map((l) =>
    l
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\blos angeles\b/g, 'la')
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length > 1 && !_DE_RELLENO.includes(p)),
  );
  return salida.some((p) => p.length === 0) ? null : salida;
}
const _DE_RELLENO = ['fc', 'cf', 'sc', 'cd', 'ac', 'club', 'de', 'del', 'the'];

function _mismoEquipo(a: string[], b: string[]): boolean {
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  return corto.every((p) => largo.includes(p));
}

function _mismoPartido(a: string[][], b: string[][]): boolean {
  return (
    (_mismoEquipo(a[0], b[0]) && _mismoEquipo(a[1], b[1])) ||
    (_mismoEquipo(a[0], b[1]) && _mismoEquipo(a[1], b[0]))
  );
}

function _juntarRepetidos(grupos: _Grupo[]): _Grupo[] {
  const salida: (_Grupo & { hora: number; equipos: string[][] | null })[] = [];
  for (const g of grupos) {
    if (g.signals.length === 0) continue;
    const hora = Date.parse(_inicioDe(g.entrada.date, g.entrada.time));
    const equipos = _equipos(g.entrada.title);
    const ya =
      equipos &&
      salida.find((o) => o.hora === hora && o.equipos && _mismoPartido(o.equipos, equipos));
    if (!ya) {
      salida.push({ ...g, signals: [...g.signals], hora, equipos });
      continue;
    }
    for (const s of g.signals) {
      if (!ya.signals.some((x) => x.id === s.id)) ya.signals.push(s);
    }
    // El nombre más completo es el que mejor dice quiénes juegan.
    if (g.entrada.title.length > ya.entrada.title.length) {
      ya.entrada = g.entrada;
      ya.equipos = equipos;
    }
  }
  return salida;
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
    // Medido 2026-12-29: la18tv.su solo entrega el vídeo dentro de su propia
    // página, después de comprobar al navegador. Acá no abre nunca.
    if (/^https?:\/\/la18tv\.su\//i.test(objetivo)) continue;
    const clave = `${e.category}|${e.title}|${e.date}|${e.time}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { entrada: e, signals: [] };
      grupos.set(clave, g);
    }
    const id = _b64(objetivo);
    if (g.signals.some((s) => s.id === id)) continue;
    g.signals.push({ id, label: '' });
  }

  const eventos: PrismLiveEvent[] = [];
  for (const { entrada: e, signals } of _juntarRepetidos([...grupos.values()])) {
    if (signals.length === 0) continue;
    signals.forEach((s, i) => (s.label = `Señal ${i + 1}`));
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

export async function resolveSignal(id: string): Promise<PrismStream[]> {
  let objetivo: string;
  try {
    objetivo = _fromB64(id).trim();
  } catch {
    return [];
  }
  if (!_ABSOLUTA.test(objetivo)) return [];

  // El vídeo se pide como lo pediría la página que lo muestra: con su origen.
  const video = await buscarVideo(
    (url, desde) => _get(url, desde, { 'Sec-Fetch-Dest': 'iframe' }),
    objetivo,
    BASE + '/',
    _origen,
  );
  if (!video) return [];

  return [
    {
      url: video.url,
      mimeType: 'application/x-mpegURL',
      headers: { Referer: video.referer },
      nativo: true,
    },
  ];
}
