// ─── InkaPelis · MixDrop ⚡ nativo ───────────────────────────────────────────
//
// Medido el 2026-12-23 (Interstellar, vía PlayLatinSRC):
//
//   embed   https://mxdrop.to/e/363l17mqs8qkxl
//   sale    https://<nodo>.mxcontent.net/v2/<código>.mp4?s=…&e=…&_t=…
//   se abre 206 video/mp4 por tramos (1,3 GB: se adelanta sin bajarlo entero)
//   tarda   0,7–1,3 s el primer tramo
//
// La dirección viene empaquetada en `MDCore.wurl`; el genérico no la saca
// (busca m3u8/mp4 con `https:` y esta empieza con `//`). Igual que el de
// ShadeManga, copia propia. La firma vence a las ~3,7 h (`e=`): la app la
// pide de nuevo al volver a abrir.
import { pedir, desempaquetarTodo, UA_NAVEGADOR, type ServidorResuelto } from './comun';

export async function resolver(url: string, referer: string): Promise<ServidorResuelto | null> {
  const html = await pedir(url, referer);
  if (!html) return null;
  const destino = /MDCore\.wurl\s*=\s*["']([^"']+)["']/.exec(desempaquetarTodo(html))?.[1];
  if (!destino) return null;
  return {
    url: destino.indexOf('http') === 0 ? destino : `https:${destino}`,
    headers: { 'User-Agent': UA_NAVEGADOR, Referer: 'https://mixdrop.top/' },
  };
}
