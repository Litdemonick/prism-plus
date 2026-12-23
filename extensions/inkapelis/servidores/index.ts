// ─── InkaPelis · servidores ─────────────────────────────────────────────────
//
// El sitio ofrece seis reproductores (su `/js/config.js`), todos por número de
// TMDB. Acá solo entran los que reproducen en la app, medidos bajando vídeo de
// verdad. Estado al 2026-12-23:
//
//   Vimeus (vimeus.net)        ⚡ lista de enlaces a vimeos.net — hecho
//   VixSrc (vixsrc.to)         ⚡ hecho; audio italiano/inglés, va último
//   PlayLatinSRC               ⚡ solo películas: lista de enlaces a
//                                Dropload, SuperVideo y MixDrop (hechos) y
//                                DoodStream (✗: corta la conexión en el
//                                saludo TLS, ni la página se puede pedir)
//   VsEmbed / VidSrc.sh        ✗ no: las direcciones vienen cifradas con
//                                ChaCha20 y una clave que cambia cada 5 min,
//                                que se descifra con un WebAssembly que también
//                                rota (`vsdec.js`). El motor de la app no corre
//                                WebAssembly y es una protección hecha a
//                                propósito: no se esquiva.
//   CineSrc (cinesrc.st)       ✗ no: antes del vídeo exige una cadena de retos
//                                (`/api/c/bootstrap` → `issue` → `stage2`) con
//                                un `challenge` que calcula su `donut.js`. Es una
//                                verificación anti-robots: no se esquiva.
import { type ServidorResuelto } from './comun';
import * as dropload from './dropload';
import * as mixdrop from './mixdrop';
import * as vimeos from './vimeos';
import * as vixsrc from './vixsrc';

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
  { boton: 'MixDrop', hosts: ['mxdrop', 'mixdrop'], resolver: mixdrop.resolver },
  { boton: 'SuperVideo', hosts: ['superplayer', 'supervideo'], resolver: dropload.resolver },
  // Último: casi siempre italiano/inglés, y a veces tarda en dar el vídeo.
  { boton: 'VixSrc', hosts: ['vixsrc'], resolver: vixsrc.resolver },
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
