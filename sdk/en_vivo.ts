// ─── Encontrar el vídeo de una señal en vivo ────────────────────────────────
//
// Los sitios de deportes cambian de reproductor seguido: se cae uno y ese mismo
// día suman otro. Con lo que hace falta escrito adentro de cada extensión, una
// señal nueva llegaba a la lista y no abría. Acá está todo junto y se prueba en
// cualquier página, sin mirar de qué sitio es: la dirección a la vista, la que
// viene disfrazada, y si la página trae otra adentro, se sigue en esa.
//
// Nunca se inventa: solo vale una dirección que se cargó y es una lista HLS.

/** Pide [url] diciendo que se viene de [desde]. */
export type Pedir = (url: string, desde: string) => Promise<string>;

export interface VideoHallado {
  url: string;
  referer: string;
}

const _ABSOLUTA = /^https?:\/\/[^\s/?#]+/i;

/** Lo más que se le pide a los sitios por UNA señal. */
const _TOPE_DE_PEDIDOS = 8;
const _MAX_SALTOS = 4;

function _fromB64(s: string): string {
  return CryptoJS.enc.Base64.parse(s).toString(CryptoJS.enc.Utf8);
}

/** Sin `new URL(...)`: no es seguro contar con él en el motor de la app. */
export function resolverUrl(relativa: string, base: string): string | null {
  const r = relativa.trim();
  if (_ABSOLUTA.test(r)) return r;
  const origen = _ABSOLUTA.exec(base);
  if (!origen || !r || /^(about|javascript|data|blob):/i.test(r)) return null;
  if (r.startsWith('//')) return base.slice(0, base.indexOf(':') + 1) + r;
  if (r.startsWith('/')) return origen[0] + r;
  const sinQuery = base.split(/[?#]/)[0];
  if (sinQuery === origen[0]) return origen[0] + '/' + r;
  return sinQuery.slice(0, sinQuery.lastIndexOf('/') + 1) + r;
}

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

/** Todas las direcciones de vídeo que la página deja ver, sin repetir. */
function _candidatas(html: string): string[] {
  // En un JSON las barras vienen escapadas.
  const limpio = html.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const salida: string[] = [];
  const sumar = (u: string | null): void => {
    if (u && !salida.includes(u)) salida.push(u);
  };
  sumar(_playbackDirecto(html));
  sumar(_playbackOfuscado(html));
  for (const m of limpio.match(/https?:\/\/[^'"<>\s\\]+\.m3u8[^'"<>\s\\]*/g) ?? []) sumar(m);
  return salida.slice(0, 3);
}

function _adentro(html: string, base: string): string[] {
  const salida: string[] = [];
  const re = /<iframe[^>]+src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const u = resolverUrl(m[1].replace(/&amp;/g, '&'), base);
    if (u && u !== base && !salida.includes(u)) salida.push(u);
  }
  return salida.slice(0, 3);
}

/**
 * El vídeo de la página [url], o `null`.
 *
 * [refererDe]: con qué Referer se pide el vídeo a partir de la página que lo
 * muestra. Hay sitios que quieren la dirección entera y otros solo el origen.
 */
export async function buscarVideo(
  pedir: Pedir,
  url: string,
  desde: string,
  refererDe: (pagina: string) => string = (p) => p,
): Promise<VideoHallado | null> {
  let quedan = _TOPE_DE_PEDIDOS;
  const vistas: string[] = [];

  const traer = async (u: string, r: string): Promise<string | null> => {
    if (quedan-- <= 0) return null;
    try {
      return await pedir(u, r);
    } catch {
      return null;
    }
  };

  const mirar = async (
    pagina: string,
    de: string,
    saltos: number,
  ): Promise<VideoHallado | null> => {
    if (saltos <= 0 || vistas.includes(pagina)) return null;
    vistas.push(pagina);
    const html = await traer(pagina, de);
    if (html === null) return null;
    const referer = refererDe(pagina);
    // La dirección ya era la del vídeo.
    if (html.trimStart().startsWith('#EXTM3U')) return { url: pagina, referer: de };
    for (const c of _candidatas(html)) {
      // Encontrar el texto no alcanza: un servidor caído lo deja en la página
      // igual. Se carga, y tiene que ser una lista de verdad.
      const cuerpo = await traer(c, referer);
      if (cuerpo?.trimStart().startsWith('#EXTM3U')) return { url: c, referer };
    }
    for (const otra of _adentro(html, pagina)) {
      const v = await mirar(otra, pagina, saltos - 1);
      if (v) return v;
    }
    return null;
  };

  return mirar(url, desde, _MAX_SALTOS);
}
