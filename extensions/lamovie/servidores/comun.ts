// ─── Piezas de los servidores de LaMovie ─────────────────────────────────────
//
// Copiadas del SDK y no importadas de él, a propósito: ver el porqué en
// `index.ts` de esta misma carpeta. Solo las usa LaMovie — ninguna otra
// extensión las toca.

declare function sendMessage(channel: string, data: string): Promise<string>;

/** Lo que devuelve un resolver cuando pudo. */
export interface ServidorResuelto {
  url: string;
  headers?: Record<string, string>;
}

// ─── Pedidos ─────────────────────────────────────────────────────────────────

/**
 * El User-Agent con el que se piden TODAS las páginas de embed de acá.
 *
 * Está fijo y se exporta porque hace falta devolverlo junto con la dirección
 * resuelta, y eso no es un detalle: **estos CDN atan el vale al User-Agent de
 * quien lo pidió.**
 *
 * Medido el 2026-08-06 con goodstream, resolviendo y pidiendo el m3u8 al
 * instante:
 *
 *   el MISMO User-Agent   200 · la lista llega bien
 *   otro navegador        403
 *   como mpv (libmpv)     403
 *   ninguno               403
 *
 * O sea que el resolver conseguía una dirección perfecta y el reproductor la
 * pedía con SU propio User-Agent, así que el CDN se la rechazaba. En la app se
 * veía como "no se puede reproducir en el reproductor nativo" con un servidor
 * que estaba impecable.
 *
 * Por eso cada resolver de un CDN firmado devuelve este mismo valor en sus
 * cabeceras: la app las pasa tal cual al reproductor y ahí los dos coinciden.
 */
export const UA_NAVEGADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * El User-Agent con el que la APP pide el vídeo (`_browserUA` en
 * video_controller.dart). VOE firma la dirección para quien pidió la página:
 * si después la pide otro navegador, contesta 403. Igual que en JKAnime.
 */
export const UA_DEL_REPRODUCTOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

/** Para mandarlo en un pedido y devolverlo en la respuesta, sin repetirlo. */
export const CABECERAS_DEL_REPRODUCTOR: Record<string, string> = {
  'User-Agent': UA_DEL_REPRODUCTOR,
};

/** GET a una página de embed. Devuelve null si no se pudo. */
export async function pedir(
  url: string,
  referer: string,
  headers?: Record<string, string>,
): Promise<string | null> {
  try {
    return await sendMessage(
      'request',
      JSON.stringify([
        url,
        {
          method: 'get',
          // El User-Agent va PRIMERO para que quien llame pueda pisarlo.
          headers: { 'User-Agent': UA_NAVEGADOR, Referer: referer, ...headers },
        },
      ]),
    );
  } catch (e) {
    console.log(`[lamovie] no se pudo pedir ${url.slice(0, 45)} :: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

/** Lo que devuelve `enviar`: el cuerpo y las cabeceras de la respuesta. */
export interface Respuesta {
  body: string;
  /** Claves en minúsculas. Vacío si la app no las devolvió (versión vieja). */
  headers: Record<string, string>;
}

/** Separa `{ body, headers }` si la app lo armó; si no, es el cuerpo solo. */
function comoRespuesta(crudo: string): Respuesta {
  try {
    const j = JSON.parse(crudo);
    if (j && typeof j === 'object' && typeof j.body === 'string') {
      const headers: Record<string, string> = {};
      for (const k of Object.keys(j.headers ?? {})) {
        headers[k.toLowerCase()] = String(j.headers[k]);
      }
      return { body: j.body, headers };
    }
  } catch {
    /* no era JSON: es la página tal cual */
  }
  return { body: crudo, headers: {} };
}

/**
 * POST de un formulario, como lo manda el navegador al enviarlo.
 *
 * Pide también las cabeceras de la respuesta (`devolverCabeceras`). Una app
 * anterior a esa opción contesta solo el texto: se toma como cuerpo, sin
 * cabeceras, y quien llame sigue buscando en el cuerpo.
 *
 * Las cookies no se tocan acá: la app guarda por extensión las que dejó el GET
 * anterior y las reenvía sola.
 */
export async function enviar(
  url: string,
  referer: string,
  cuerpo: string,
  headers?: Record<string, string>,
): Promise<Respuesta | null> {
  const host = hostDe(url);
  try {
    const crudo = await sendMessage(
      'request',
      JSON.stringify([
        url,
        {
          method: 'post',
          headers: {
            'User-Agent': UA_NAVEGADOR,
            // Sin esto Dio serializa el cuerpo como JSON y el formulario no se reconoce.
            'Content-Type': 'application/x-www-form-urlencoded',
            ...(host ? { Origin: `https://${host}` } : {}),
            Referer: referer,
            ...headers,
          },
          data: cuerpo,
          devolverCabeceras: true,
        },
      ]),
    );
    return comoRespuesta(crudo);
  } catch (e) {
    console.log(`[lamovie] POST falló en ${url.slice(0, 45)} :: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

// ─── Formularios ─────────────────────────────────────────────────────────────

function desescaparHtml(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Valor de un atributo dentro de una etiqueta, con o sin comillas. */
function atributo(etiqueta: string, nombre: string): string | null {
  const re = new RegExp(`\\s${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = re.exec(etiqueta);
  if (!m) return null;
  return desescaparHtml(m[1] ?? m[2] ?? m[3] ?? '');
}

/**
 * El primer formulario de la página: a dónde se envía y sus campos.
 *
 * Los campos van en el orden del HTML y sin nombres fijos: se manda lo que la
 * página trae, igual que el navegador. Los `input` sin `name` y los `disabled`
 * no viajan.
 */
export function leerFormulario(
  html: string,
): { action: string | null; campos: Array<[string, string]> } | null {
  const m = /<form\b([^>]*)>([\s\S]*?)<\/form>/i.exec(html);
  if (!m) return null;
  const action = atributo(m[1], 'action');
  const campos: Array<[string, string]> = [];
  for (const input of m[2].matchAll(/<input\b[^>]*>/gi)) {
    if (/\bdisabled\b/i.test(input[0])) continue;
    const nombre = atributo(input[0], 'name');
    if (!nombre) continue;
    campos.push([nombre, atributo(input[0], 'value') ?? '']);
  }
  return { action: action || null, campos };
}

/** Los campos como cuerpo `application/x-www-form-urlencoded`. */
export function camposAUrlencoded(campos: Array<[string, string]>): string {
  const cod = (s: string) => encodeURIComponent(s).replace(/%20/g, '+');
  return campos.map(([k, v]) => `${cod(k)}=${cod(v)}`).join('&');
}

/** Un `action` relativo, armado sobre la dirección de la página. */
export function direccionAbsoluta(action: string, base: string): string {
  if (/^https?:\/\//i.test(action)) return action;
  const host = hostDe(base);
  if (!host) return action;
  if (action.startsWith('//')) return `https:${action}`;
  if (action.startsWith('/')) return `https://${host}${action}`;
  const carpeta = base.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  return `${carpeta}${action}`;
}

// ─── Credencial de reproducción ──────────────────────────────────────────────

/**
 * Saca el `{url, credential}` del `XVSPlaybackGuard.create(...)` que trae el
 * player.
 *
 * El guard NO firma nada: `credential` es un valor fijo de 64 hex que se manda
 * tal cual en `X-XVS-Playback`, y sirve para la lista, las variantes y cada
 * segmento. Lo que valida es otra cosa: mismo origen, la misma query del master
 * (`ps`, `pg`, `po`) y el directorio dentro de `ps`. Por eso el `Referer` y el
 * `Origin` del stream van con el host del embed.
 */
export function leerCredencial(html: string): { url: string; credential: string } | null {
  const limpio = html.replace(/\\u0026/g, '&').replace(/&amp;/g, '&');
  const clave = (k: string) => `["']?${k}["']?\\s*:\\s*`;
  for (const obj of limpio.match(/\{[^{}]*["']?credential["']?\s*:[^{}]*\}/gi) ?? []) {
    const c = new RegExp(`${clave('credential')}["']([0-9a-f]{64})["']`, 'i').exec(obj);
    const u = new RegExp(`${clave('url')}["']([^"']+)["']`, 'i').exec(obj);
    if (c && u) return { url: u[1].replace(/\\\//g, '/'), credential: c[1] };
  }
  return null;
}

/**
 * La credencial `X-XVS-Playback` que pide el CDN de Vimeos para dar la lista.
 *
 * Respaldo de `leerCredencial` cuando el grant no viene armado: primero en las
 * cabeceras de la respuesta; si no, en la página, tal cual o dentro del
 * `eval(p,a,c,k,e,d)`. Las formas en que se la busca:
 * `"X-XVS-Playback": "…"`, `X-XVS-Playback='…'` y
 * `setRequestHeader('X-XVS-Playback', '…')`.
 */
export function leerGuard(respuesta: string, cabeceras?: Record<string, string>): string | null {
  for (const k of Object.keys(cabeceras ?? {})) {
    if (k.toLowerCase() === 'x-xvs-playback' && cabeceras![k]) return cabeceras![k];
  }
  const plano = `${respuesta}\n${desempaquetarTodo(respuesta)}`;
  const formas = [
    /X-XVS-Playback["']?\s*[:=]\s*["']([^"']+)/i,
    /X-XVS-Playback["']\s*,\s*["']([^"']+)/i,
  ];
  for (const re of formas) {
    const m = re.exec(plano);
    if (m) return m[1];
  }
  return null;
}

// ─── Ayudantes ───────────────────────────────────────────────────────────────

/** El host de una dirección, sin usar la API URL (no existe en QuickJS). */
export function hostDe(url: string): string | null {
  const m = /^https?:\/\/([^/]+)/.exec(url);
  return m ? m[1] : null;
}

/** base64 a texto, sin depender de atob() del entorno. */
export function b64aTexto(s: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const limpio = s.replace(/[^A-Za-z0-9+/]/g, '');
  let out = '';
  let i = 0;
  while (i < limpio.length) {
    const b1 = chars.indexOf(limpio[i++]);
    const b2 = chars.indexOf(limpio[i++]);
    const b3 = i < limpio.length ? chars.indexOf(limpio[i++]) : -1;
    const b4 = i < limpio.length ? chars.indexOf(limpio[i++]) : -1;
    out += String.fromCharCode((b1 << 2) | (b2 >> 4));
    if (b3 !== -1) out += String.fromCharCode(((b2 & 15) << 4) | (b3 >> 2));
    if (b4 !== -1) out += String.fromCharCode(((b3 & 3) << 6) | b4);
  }
  return out;
}

// ─── Desempaquetador eval(p,a,c,k,e,d) (Dean Edwards) ────────────────────────
//
// Lo necesita vimeos: la dirección no está en el HTML tal cual,
// está partida en el diccionario del empaquetado y se arma al desempaquetar.

/** Desempaqueta un bloque. Devuelve '' si no es de este formato. */
function desempaquetarUno(src: string): string {
  const m = /\}\s*\(\s*'(.*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'(.*?)'\.split\('\|'\)/s.exec(src);
  if (!m) return '';
  let payload = m[1];
  const radix = parseInt(m[2], 10);
  const count = parseInt(m[3], 10);
  const palabras = m[4].split('|');
  payload = payload.split("\\'").join("'");

  const enc = (n: number): string =>
    (n < radix ? '' : enc(Math.floor(n / radix))) +
    ((n = n % radix) > 35 ? String.fromCharCode(n + 29) : n.toString(36));

  const dic: Record<string, string> = {};
  for (let i = count - 1; i >= 0; i--) dic[enc(i)] = palabras[i] || enc(i);

  return payload.replace(/\b\w+\b/g, (w) => dic[w] ?? w);
}

/**
 * Las cabeceras con las que hay que PEDIR el vídeo.
 *
 * Siempre lleva el mismo User-Agent con el que se resolvió: estos CDN atan el
 * vale a quien lo pidió, así que si el reproductor pide con otro, 403 (ver
 * `UA_NAVEGADOR`).
 */
function cabecerasDeStream(extra?: Record<string, string>): Record<string, string> {
  return { 'User-Agent': UA_NAVEGADOR, ...(extra ?? {}) };
}

/**
 * Busca la dirección del vídeo dentro de una página de embed ya bajada.
 *
 * Desempaqueta lo que haya y prueba, en orden, las cuatro formas en que estos
 * sitios la guardan.
 */
export function buscarDireccion(
  html: string,
  headers?: Record<string, string>,
): ServidorResuelto | null {
  headers = cabecerasDeStream(headers);
  const plano = `${html}\n${desempaquetarTodo(html)}`.replace(/\\\//g, '/');

  // m3u8 primero: es lo que da calidades y permite cambiar de minuto.
  const m3u8 = /(https?:[^"'\s\\]+\.m3u8[^"'\s\\]*)/.exec(plano);
  if (m3u8) return { url: m3u8[1], headers };

  // atob('...') → adentro puede venir el m3u8.
  for (const m of html.matchAll(/atob\s*\(\s*['"]([A-Za-z0-9+/=]{20,})['"]\s*\)/g)) {
    try {
      const claro = b64aTexto(m[1]).replace(/\\\//g, '/');
      const src = /(https?:[^"'\s\\]+\.m3u8[^"'\s\\]*)/.exec(claro);
      if (src) return { url: src[1], headers };
    } catch {
      /* si no se puede decodificar, se sigue con lo siguiente */
    }
  }

  // jwplayer: file / source / src
  const file = /(?:file|source|src)\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/.exec(plano);
  if (file) return { url: file[1], headers };

  // mp4 suelto, descartando lo que sea hoja de estilo o script
  const mp4s = plano.match(/https?:[^"'\s\\]+\.mp4[^"'\s\\]*/g) ?? [];
  const real = mp4s.find((u) => !/\.(?:css|js|jpg|png)/.test(u));
  if (real) return { url: real, headers };

  return null;
}

/** Desempaqueta TODOS los bloques del HTML y los devuelve pegados. */
export function desempaquetarTodo(html: string): string {
  let out = '';
  const re = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\.split\('\|'\)[^)]*\)\)/g;
  for (const m of html.matchAll(re)) {
    const u = desempaquetarUno(m[0]);
    if (u) out += `\n${u}`;
  }
  return out;
}