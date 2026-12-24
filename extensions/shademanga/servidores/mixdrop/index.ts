// ─── mixdrop ⚡ nativo ────────────────────────────────────────────────────────
//
// Medido el 2026-08-04: **~19 botones**.
//
//   embed   https://mixdrop.ps/e/9w1gvovjfqp43r
//   sale    https://usx2f826m.mxcontent.net/v2/9w1gvovjfqp43r.mp4?s=…
//   tarda   360–700 ms
//   se abre 206 video/mp4
//
// La dirección viene empaquetada con el `eval(p,a,c,k,e,d)` de siempre, en una
// variable `MDCore.wurl`. Hay que desempaquetar sí o sí: el genérico —que busca
// m3u8/mp4 sueltos— **no lo saca** (medido, devuelve null), así que este
// resolver no es redundante.
//
// El sitio usa el espejo `mixdrop.ps`; el Referer, en cambio, va con
// `mixdrop.top`, que es el que acepta el CDN.
//
// La firma `?s=` cambia en cada pedido: la dirección es de un solo uso.

import { pedir, desempaquetarTodo, type ServidorResuelto } from '../comun';

/**
 * La dirección del vídeo queda ATADA al navegador que pidió la página
 * (medido 2026-12-24: con el mismo identificador abre, 206; con cualquier
 * otro, 403, y el reproductor usa el suyo). Por eso la página se pide con el
 * mismo que usa el reproductor de la app y se le devuelve en las cabeceras.
 * Tiene que seguir siendo el mismo que `_browserUA` en video_controller.dart.
 */
const UA_DEL_REPRODUCTOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

/**
 * `mixdrop.top/e/…` y `mixdrop.ps/e/…` redirigen a `mxdrop.st/e/…`, y en ese salto la app NO
 * conserva el identificador que mandamos: el cliente de red pone el suyo
 * («Dart/3.x (dart:io)»), la dirección queda atada a ese y el reproductor
 * recibe 403 (medido 2026-12-24: página pedida con el salto → 403; pedida
 * directo en `mxdrop.st` → 206). Se pide directo el destino, sin salto.
 */
const SIN_SALTO = 'https://mxdrop.st/';

function sinSalto(url: string): string {
  // Todos sus dominios terminan ahí: `mixdrop.top`/`.ps` y `mxdrop.to` saltan,
  // y `mixdrop.is` quedó en venta (los enlaces viejos ya no llevan al vídeo).
  return url.replace(/^https?:\/\/(?:www\.)?(?:mixdrop|mxdrop)\.[a-z]+\//i, SIN_SALTO);
}

/** La dirección del vídeo, si la página la trae. */
async function direccionDesde(url: string, referer: string): Promise<string | null> {
  const html = await pedir(url, referer, { 'User-Agent': UA_DEL_REPRODUCTOR });
  if (!html) return null;
  const desempaquetado = desempaquetarTodo(html);
  const wurl = /MDCore\.wurl\s*=\s*["']([^"']+)["']/.exec(desempaquetado);
  if (wurl?.[1]) return wurl[1];
  const mp4 = /(\/\/[^"'\s]+\.mp4[^"'\s]*)/.exec(desempaquetado);
  return mp4?.[1] ?? null;
}

export async function resolver(url: string, referer: string): Promise<ServidorResuelto | null> {
  // Si algún día cambian el destino y el directo no responde, se vuelve a
  // pedir como antes: no queda peor que sin este arreglo.
  const directo = sinSalto(url);
  const destino =
    (directo !== url ? await direccionDesde(directo, referer) : null) ??
    (await direccionDesde(url, referer));
  if (!destino) return null;

  const completa = destino.indexOf('http') === 0 ? destino : `https:${destino}`;
  return {
    url: completa,
    headers: { Referer: 'https://mixdrop.top/', 'User-Agent': UA_DEL_REPRODUCTOR },
  };
}

/**
 * Si el vídeo sigue en Mixdrop: false si la página dice «We can't find the
 * video/file» (medido 2026-12-24), null si no se sabe. Nunca se usa «Removed»
 * suelto: el código de la página trae `listenerRemoved` aunque el vídeo esté.
 */
export async function estaVivo(url: string, referer: string): Promise<boolean | null> {
  // Donde está de verdad: en un dominio en venta la marca no aparece nunca.
  const html = await pedir(sinSalto(url), referer, { 'User-Agent': UA_DEL_REPRODUCTOR });
  if (!html) return null;
  if (/We can.t find the (?:video|file)/i.test(html)) return false;
  return /MDCore|delivery|wurl/i.test(html) ? true : null;
}
