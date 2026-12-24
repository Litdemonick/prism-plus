// ─── Piezas compartidas por los servidores de monoschinos ───────────────────────
//
// Copiadas del SDK y no importadas de él, a propósito: ver el porqué en
// `index.ts` de esta misma carpeta. Compartidas SOLO entre los servidores de
// monoschinos — ninguna otra extensión las toca.

declare function sendMessage(channel: string, data: string): Promise<string>;

/** Lo que devuelve un resolver cuando pudo. */
export interface ServidorResuelto {
  url: string;
  headers?: Record<string, string>;
}

// ─── Pedidos ─────────────────────────────────────────────────────────────────

/** GET a una página de embed. Devuelve null si no se pudo. */
export async function pedir(
  url: string,
  referer: string,
  headers?: Record<string, string>,
): Promise<string | null> {
  try {
    return await sendMessage(
      'request',
      JSON.stringify([url, { method: 'get', headers: { Referer: referer, ...headers } }]),
    );
  } catch (e) {
    console.log(`[mc] no se pudo pedir ${url.slice(0, 45)} :: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

/**
 * POST con formulario (`application/x-www-form-urlencoded`).
 *
 * Lo piden los de la familia XFileSharing —acá hexload y savefiles—, que no
 * traen el vídeo en la página: lo van a buscar por AJAX. `pedir` solo hace GET.
 */
export async function postForm(
  url: string,
  campos: Record<string, string>,
  referer: string,
): Promise<string | null> {
  const cuerpo = Object.keys(campos)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(campos[k])}`)
    .join('&');
  try {
    return await sendMessage(
      'request',
      JSON.stringify([
        url,
        {
          method: 'post',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-Requested-With': 'XMLHttpRequest',
            Referer: referer,
          },
          data: cuerpo,
        },
      ]),
    );
  } catch (e) {
    console.log(`[mc] POST falló ${url.slice(0, 45)} :: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

// ─── Ayudantes ───────────────────────────────────────────────────────────────

/** Último tramo del path, sin extensión ni el prefijo `embed-`. */
export function codigoDe(url: string): string {
  const sinQuery = url.split('?')[0].split('#')[0].replace(/\/+$/, '');
  const ultimo = sinQuery.slice(sinQuery.lastIndexOf('/') + 1);
  return ultimo.replace(/^embed-/, '').replace(/\.html?$/, '');
}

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
// Lo necesita mixdrop: la dirección no está en el HTML tal cual,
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

/**
 * Busca la dirección del vídeo dentro de una página de embed ya bajada.
 *
 * Desempaqueta lo que haya y prueba, en orden, las cuatro formas en que estos
 * sitios la guardan. Acá la usa el camino de respaldo de `index.ts`, para un
 * servidor que el sitio sume y todavía no tenga carpeta propia.
 */
export function buscarDireccion(
  html: string,
  headers?: Record<string, string>,
): ServidorResuelto | null {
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
