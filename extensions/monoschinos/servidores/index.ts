// ─── Los servidores de monoschinos ───────────────────────────────────────────
//
// Una carpeta por servidor, con su nombre. Cada una lleva su propio resolver y
// arriba de todo lo que se midió de ese servidor.
//
// **Copiado y no importado del SDK, a propósito:** voe, mixdrop, mp4upload y
// byse los usan también otras extensiones. Con la copia, arreglar uno acá no
// puede romper otra extensión sin que nadie se entere. El precio, asumido:
// cuando un servidor cambia de formato hay que arreglarlo en cada una.
//
// ── Lo que trae el sitio, medido el 2026-12-24 ──────────────────────────────
//
// Cada episodio tiene botones `data-player` (base64) con estos servidores:
//
//   Voe         voe.sx           ⚡ nativo
//   Mixdrop     mixdrop.top      ⚡ nativo
//   Mp4upload   mp4upload.com    ⚡ nativo
//   Byse        bysekoze.com     ⚡ nativo (el sitio lo rotula «filemoon»)
//   Mega        mega.nz          ✗ cifra el archivo, no hay dirección que sacar
//   Doodstream  dsvplay.com      ✗ no resuelve por ningún camino
//   Lulu        luluvdo.com      ✗ el dominio ya no existe (NXDOMAIN)
//
// **La etiqueta no sirve para decidir nada:** el sitio llama «filemoon» a
// Byse, así que la tabla va por host y no por nombre.

import { type ServidorResuelto, pedir, hostDe, buscarDireccion } from './comun';
import * as byse from './byse';
import * as mixdrop from './mixdrop';
import * as mp4upload from './mp4upload';
import * as savefiles from './savefiles';
import * as uqload from './uqload';
import * as voe from './voe';

export { type ServidorResuelto } from './comun';

export interface Servidor {
  /** El botón como lo muestra el sitio. */
  boton: string;
  /** Trozos de host con los que se reconoce esta dirección. */
  hosts: string[];
  /** Cuántos botones tiene en el catálogo — para saber qué pesa y qué no. */
  botones: number;
  /** Si reproduce en el reproductor de la app (rayo) o en el navegador (mundo). */
  nativo: boolean;
  resolver: (url: string, referer: string) => Promise<ServidorResuelto | null>;
  /** `true` solo si el servidor confirma que el vídeo ya no está. */
  borrado: (url: string, referer: string) => Promise<boolean>;
}

/**
 * Ordenados por peso: primero los que más aparecen en el catálogo.
 *
 * **Salvo el envoltorio, que va primero de todo aunque sea el más chico.**
 * `fichaDe` busca el trozo de host en la dirección ENTERA, y la del envoltorio
 * lleva otra adentro (`…/aqua/fn?url=https://voe.sx/e/…`). Si Voe fuera antes,
 * se quedaría con el envoltorio y le pondría el rayo a algo que abre el
 * navegador. Medido: pasaba.
 *
 * Por lo mismo, ojo con el orden entre `savefiles.com` y `streamhls.to`, y
 * entre `bysekoze.com` y `byse.sx`: son el mismo resolver pero fichas
 * separadas, porque uno resuelve y el otro no. La más específica va ANTES.
 */
export const SERVIDORES: Servidor[] = [
  {
    boton: 'Savefiles',
    hosts: ['savefiles'],
    botones: 119,
    nativo: true,
    resolver: savefiles.resolver,
    borrado: savefiles.borrado,
  },
  {
    boton: 'Mixdrop',
    hosts: ['mixdrop', 'mxdrop', 'xdrop'],
    botones: 119,
    nativo: true,
    resolver: mixdrop.resolver,
    borrado: mixdrop.borrado,
  },
  {
    boton: 'Voe',
    hosts: ['voe.sx', 'voe.'],
    botones: 118,
    nativo: true,
    resolver: voe.resolver,
    borrado: voe.borrado,
  },
  {
    boton: 'Byse',
    hosts: ['bysekoze'],
    botones: 96,
    nativo: true,
    resolver: byse.resolver,
    borrado: byse.borrado,
  },
  {
    boton: 'Mp4upload',
    hosts: ['mp4upload'],
    botones: 101,
    nativo: true,
    resolver: mp4upload.resolver,
    borrado: mp4upload.borrado,
  },
  {
    boton: 'Uqload',
    hosts: ['uqload'],
    botones: 2,
    nativo: true,
    resolver: uqload.resolver,
    borrado: uqload.borrado,
  },
];

/**
 * Las direcciones cuyo vídeo el propio servidor dice que ya no existe.
 *
 * Medido el 2026-12-24 con todos los servidores en cada episodio: casi todos
 * los botones que no abrían eran vídeos BORRADOS (Voe 404, Mp4upload
 * «Removed», Mixdrop «can't find», Uqload y Savefiles «no longer available»).
 * El sitio los sigue listando, así que se pregunta a todos a la vez con tope
 * de 2,5 s y se saca solo el que lo confirma: ante la duda (no contestó a
 * tiempo, otro error) se ofrece. Todo botón que queda tiene que abrir.
 */
export async function borrados(urls: string[], referer: string): Promise<Set<string>> {
  const fuera = new Set<string>();
  await Promise.all(
    urls.map(async (u) => {
      const ficha = fichaDe(u);
      if (!ficha) return;
      const dice = await Promise.race([
        ficha.borrado(u, referer).catch(() => false),
        new Promise<boolean>((ok) => setTimeout(() => ok(false), 2500)),
      ]);
      if (dice) fuera.add(u);
    }),
  );
  return fuera;
}

/**
 * Por qué un episodio se queda sin ningún servidor, para que la app lo diga
 * bien (ver `reason` en el SDK). [candidatos]: las direcciones que la app
 * podría reproducir; [fuera]: las que `borrados` confirmó borradas. Si en
 * todas el vídeo fue borrado, es del sitio: «videos_borrados».
 */
export function motivoSinVideo(candidatos: string[], fuera: Set<string>): string {
  if (candidatos.length === 0) return 'sin_servidores';
  return candidatos.every((u) => fuera.has(u)) ? 'videos_borrados' : 'servidores_no_disponibles';
}

/** La ficha del servidor al que apunta esta dirección, o null si no es ninguno. */
export function fichaDe(url: string): Servidor | null {
  const u = url.toLowerCase();
  return SERVIDORES.find((s) => s.hosts.some((h) => u.indexOf(h) !== -1)) ?? null;
}

/**
 * Resuelve una dirección de servidor a algo que la app pueda abrir.
 *
 * Devuelve null cuando no se puede, y ahí la app prueba con otro servidor.
 */
export async function resolverServidor(
  url: string,
  referer: string,
): Promise<ServidorResuelto | null> {
  const ficha = fichaDe(url);
  if (ficha) return ficha.resolver(url, referer);
  // Un servidor que no está en la tabla: se prueba bajando la página y
  // buscando, en vez de darlo por perdido. Si el sitio suma uno nuevo, esto lo
  // agarra igual, y el registro deja ver que hay que agregarlo acá con su
  // carpeta.
  console.log(`[mc] servidor sin ficha, se prueba a mano: ${url.slice(0, 60)}`);
  const html = await pedir(url, referer);
  if (!html) return null;
  const host = hostDe(url);
  return buscarDireccion(html, host ? { Referer: `https://${host}/` } : undefined);
}
