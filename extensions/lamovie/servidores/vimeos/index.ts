// ─── LaMovie · vimeos.net ⚡ nativo ──────────────────────────────────────────
//
// El reproductor propio del sitio, y el que más aparece: sale en TODOS los
// títulos que se probaron. La API lo publica con el nombre "LaMovie" o
// "Online" según el título, pero es siempre el mismo.
//
// Nada que ver con vimeo.com: es la misma plataforma que hay detrás de
// unlimplay en FuegoCine (sus direcciones terminan en vimeos.net / vimeos.zip).
//
// **Medido el 2026-08-06: 9 de 9.** No se miró si "resolvía": de cada uno se
// bajó el primer segmento de vídeo, y llegaron entre 250 KB y 2,6 MB. Reproduce
// en la app, sin navegador de por medio.
//
// ── El formulario de entrada ────────────────────────────────────────────────
//
// El embed ya no trae la dirección. Contesta con una pantalla de carga y un
// formulario que el navegador envía solo: un POST con los mismos campos, con la
// cookie de sesión del primer pedido. Esa respuesta sí trae el `master.m3u8`,
// pero el CDN no entrega la lista sin la cabecera `X-XVS-Playback`. Acá se hace
// lo mismo que el navegador: se envía el formulario tal cual llega y la
// credencial viaja con las cabeceras del vídeo.
//
// El camino de antes (la dirección directo en el embed) sigue siendo el primer
// intento: si el embed vuelve a traerla, no se envía nada.
//
// ── La credencial ───────────────────────────────────────────────────────────
//
// `XVSPlaybackGuard.create({url, credential})`: `credential` es un valor fijo de
// 64 hex, no se firma por URL, y sirve para la lista, las variantes y cada
// segmento. Lo que el guard valida es otra cosa: mismo origen que el master, la
// misma query (`ps`, `pg`, `po`) en cada petición y el directorio dentro de
// `ps`. Por eso el `Referer` y el `Origin` del stream van con el host del embed
// y la query tiene que venir en cada URI de la lista.
//
// ── Calidad ─────────────────────────────────────────────────────────────────
//
// Con el formato viejo se leía en la propia dirección, en el tramo `_,n,h,`:
// `n` era 480p y `h` 720p, y los 9 medidos traían solo esas dos. Con el
// formulario la dirección pasa a `/hls2/pg/…` y el player ofrece además 1080p
// marcado PREMIUM. No se fija ninguna: mpv elige la de mayor bitrate de la
// lista y, si la 1080p viene restringida, se queda en 720p sola.
import {
  buscarDireccion,
  camposAUrlencoded,
  direccionAbsoluta,
  enviar,
  hostDe,
  leerCredencial,
  leerFormulario,
  leerGuard,
  pedir,
  UA_NAVEGADOR,
  type ServidorResuelto,
} from '../comun';

/** Cuánto se reusa una credencial para el mismo embed. */
const VIDA_DEL_GUARD_MS = 10 * 60 * 1000;

/** Credencial por embed. Se poda al guardar: nunca crece más que lo vivo. */
const guards = new Map<string, { valor: string; vence: number }>();

function guardGuardado(embed: string): string | null {
  const g = guards.get(embed);
  if (!g) return null;
  if (g.vence <= Date.now()) {
    guards.delete(embed);
    return null;
  }
  return g.valor;
}

function guardarGuard(embed: string, valor: string): void {
  const ahora = Date.now();
  for (const [k, g] of guards) {
    if (g.vence <= ahora) guards.delete(k);
  }
  guards.set(embed, { valor, vence: ahora + VIDA_DEL_GUARD_MS });
}

/**
 * Repite del guard lo que hace falta para no devolver una dirección que el CDN
 * va a rechazar: origen https, directorio dentro de `ps`, `pg` de 32 hex y `po`
 * igual al host del embed.
 */
function grantValido(master: string, host: string): boolean {
  if (!/^https:\/\//i.test(master) || !master.includes('/hls2/pg/')) return false;
  const q = master.slice(master.indexOf('?') + 1);
  const uno = (k: string) => new RegExp(`(?:^|&)${k}=([^&]+)`).exec(q)?.[1];
  const ps = uno('ps');
  if (!ps || !/^[a-f0-9]{32}$/.test(uno('pg') ?? '') || uno('po') !== host) return false;
  try {
    return decodeURIComponent(ps).split('~').every((d) => d.startsWith('/hls2/pg/'));
  } catch {
    return false;
  }
}

/**
 * El embed de una dirección de vídeo YA resuelta, o null si no lo es.
 *
 * La app guarda de cada servidor la dirección que se le devolvió (el
 * `master.m3u8`), no el embed, y es lo que vuelve a mandar al cambiar de
 * servidor o al descargar con uno que no es el primero. Esa dirección sola no
 * sirve: el CDN pide la credencial, que no viaja con ella, y además vence a las
 * 3 h (`e=10800`). El código del vídeo sí viaja (`fr=`), así que se rearma el
 * embed y se resuelve de nuevo, con credencial fresca.
 */
export function embedDeResuelta(url: string): string | null {
  const m = /\/hls2\/[^?]*\?(?:[^#]*&)?fr=([a-z0-9]+)/i.exec(url);
  if (!m) return null;
  return embedDeArchivo.get(m[1]) ?? `https://vimeos.net/embed-${m[1]}.html`;
}

// ── `fr=` es el ARCHIVO, no el embed ─────────────────────────────────────────
//
// Medido el 2026-12-23 con Dune: Parte dos: el embed es `kuyys5orh2c6` y la
// lista resuelta trae `fr=4rixak5egg9k`. Rearmar el embed con `fr` daba «File
// is no longer available», la extensión contestaba «sin servidores» y la app
// terminaba abriendo la dirección vieja: 403. En otros títulos los dos códigos
// coinciden, y por eso no se había visto.
//
// Se anota qué embed dio cada archivo al resolverlo. La app vuelve a pedir la
// misma dirección segundos después (ver `volverAResolver`), con el motor de la
// extensión vivo. Si se perdiera, queda el rearmado de antes.
const embedDeArchivo = new Map<string, string>();
const TOPE_DE_EMBEDS = 200;

function anotarEmbed(master: string, embed: string): void {
  const fr = /[?&]fr=([a-z0-9]+)/i.exec(master)?.[1];
  if (!fr || fr === /embed-([a-z0-9]+)/i.exec(embed)?.[1]) return;
  if (embedDeArchivo.size >= TOPE_DE_EMBEDS) {
    const viejo = embedDeArchivo.keys().next().value;
    if (viejo !== undefined) embedDeArchivo.delete(viejo);
  }
  embedDeArchivo.set(fr, embed);
}

// ── Recién subido ────────────────────────────────────────────────────────────
//
// Un título nuevo aparece en el sitio antes de que Vimeos termine de
// prepararlo: el reproductor dice «El video se está procesando» (visto el
// 2027-01-01 con Hotel sin salida). No está caído ni borrado, y se dice así.
const enProceso = new Set<string>();

/** Si lo último que contestó ese embed fue que todavía se está procesando. */
export function seEstaProcesando(embed: string): boolean {
  return enProceso.has(embed);
}

export async function resolver(
  pedida: string,
  referer: string,
): Promise<ServidorResuelto | null> {
  const url = embedDeResuelta(pedida) ?? pedida;
  const host = hostDe(url);
  const delHost: Record<string, string> = host
    ? { Referer: `https://${host}/`, Origin: `https://${host}` }
    : {};

  // 1 y 2. El camino de siempre: la dirección en el propio embed.
  const html = await pedir(url, referer);
  if (!html) return null;
  const previo = guardGuardado(url);
  const directo = buscarDireccion(
    html,
    previo ? { ...delHost, 'X-XVS-Playback': previo } : delHost,
  );
  if (directo) {
    anotarEmbed(directo.url, url);
    return directo;
  }

  // 3. Si no está, la página es el formulario de entrada.
  const form = leerFormulario(html);
  if (!form || !form.campos.length) return null;

  // 4. Se envía como el navegador: mismos campos, el embed como Referer.
  const destino = form.action ? direccionAbsoluta(form.action, url) : url;
  const res = await enviar(destino, url, camposAUrlencoded(form.campos));
  if (!res) return null;
  if (/id=["']enc_pp["']/.test(res.body)) {
    enProceso.add(url);
    return null;
  }
  enProceso.delete(url);

  // 5. La credencial, y con ella la dirección.
  const grant = leerCredencial(res.body);
  const guard = grant?.credential ?? leerGuard(res.body, res.headers) ?? previo;
  if (guard && guard !== previo) guardarGuard(url, guard);
  const conCredencial = guard ? { ...delHost, 'X-XVS-Playback': guard } : delHost;

  // 6. El master sale del grant; si no, se busca en la respuesta.
  const master = grant?.url ?? buscarDireccion(res.body, conCredencial)?.url;
  if (!master) return null;

  // Una dirección de `/hls2/pg/` sin credencial no se puede pedir: mejor null
  // que ofrecer un botón que da 403.
  if (!guard && master.includes('/hls2/pg/')) return null;
  if (guard && host && !grantValido(master, host)) {
    return buscarDireccion(res.body, conCredencial);
  }

  // 7. Las cabeceras con las que se pide el vídeo: el mismo UA con el que se
  //    resolvió, el embed como Referer y la credencial.
  anotarEmbed(master, url);
  return {
    url: master,
    headers: { 'User-Agent': UA_NAVEGADOR, Referer: url, ...delHost, 'X-XVS-Playback': guard ?? '' },
  };
}