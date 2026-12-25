// ─── InkaPelis · servidores ─────────────────────────────────────────────────
//
// El sitio ofrece seis reproductores (su `/js/config.js`), todos por número de
// TMDB. Quedan los que andan enteros en la app —en línea, al cambiar de
// calidad y de minuto, y en descargas—. Estado al 2026-12-24 (1.0.10):
//
//   Vimeus → Vimeos          ⚡ primero: la mejor calidad (hasta 1080p).
//   PlayLatinSRC → Dropload  ⚡ desde la 1.0.9: 480p o 720p según el archivo,
//                              ~3,6 s, en series y películas (con él entra
//                              Dexter). Confirmado en la app el 2026-12-24
//                              (Dexter 1x01, Interstellar en los tres
//                              idiomas). La firma va atada al User-Agent y al
//                              `Accept-Language`, y tras muchos pedidos
//                              seguidos pide Turnstile: ahí no se ofrece (ver
//                              `dropload.ts`).
//   PlayLatinSRC → MixDrop   fuera en la 1.0.10: el nodo del vídeo
//                              (mxcontent) contestó 403 en la app en los tres
//                              idiomas de Interstellar (2026-12-24), aunque el
//                              reproductor entregaba la dirección.
//   PlayLatinSRC → SuperVideo fuera en la 1.0.10: sin confirmar en la app y
//                              pidiendo verificación de persona la mayor parte
//                              del día.
//   VixSrc                   fuera (1.0.0–1.0.4): audio casi siempre italiano
//                              o inglés, a veces 20–30 s para arrancar.
//   DoodStream               nunca: corta la conexión en el saludo TLS.
//   VsEmbed / VidSrc.sh      nunca: direcciones cifradas con ChaCha20 y una
//                              clave que se calcula con un WebAssembly que
//                              rota cada 5 min. Protección a propósito.
//   CineSrc                  nunca: reto anti-robots (`donut.js`).
import { type ServidorResuelto } from './comun';
import * as dropload from './dropload';
import * as vimeos from './vimeos';

export { type ServidorResuelto } from './comun';

export interface Servidor {
  /** El nombre que ve el usuario en el selector de servidores. */
  boton: string;
  /** Trozos de host con los que se reconoce esta dirección. */
  hosts: string[];
  resolver: (url: string, referer: string) => Promise<ServidorResuelto | null>;
}

/** En orden: el primero es el que la app abre sola. */
export const SERVIDORES: Servidor[] = [
  { boton: 'Vimeos', hosts: ['vimeos'], resolver: vimeos.resolver },
  { boton: 'Dropload', hosts: ['dr0pstream', 'dropload'], resolver: dropload.resolver },
];

/** El servidor al que pertenece una dirección, si se lo reconoce. */
export function servidorDe(url: string): Servidor | null {
  const u = url.toLowerCase();
  for (const s of SERVIDORES) {
    for (const h of s.hosts) {
      if (u.indexOf(h) !== -1) return s;
    }
  }
  return null;
}

/** Resuelve un embed; null si no se reconoce o no salió el vídeo. */
export async function resolver(url: string, referer: string): Promise<ServidorResuelto | null> {
  const s = servidorDe(url);
  if (!s) return null;
  try {
    return await s.resolver(url, referer);
  } catch (e) {
    console.log(`[inkapelis/${s.boton}] no se pudo resolver: ${e}`);
    return null;
  }
}
