// ─── InkaPelis · Dropload ⚡ nativo ──────────────────────────────────────────
//
// Medido el 2026-12-23 (Interstellar, vía PlayLatinSRC):
//
//   embed   https://dr0pstream.com/e/if0916cjhpxb   (Dropload)
//           https://superplayer.ws/e/a4v52n3wcxoy  (SuperVideo)
//   sale    https://r1.dropcdn.io/hls2/…/master.m3u8?t=…
//   tarda   0,4–0,9 s la página; 2,4–3,6 s hasta el primer pedazo de vídeo
//   calidad 720p (una sola variante)
//
// SuperVideo es la misma familia (la dirección viene en el `eval(p,a,c,k,e,d)`
// de siempre y la saca `buscarDireccion`), pero desde la 1.0.10 no se ofrece:
// ver `index.ts`. Suele entregar el MISMO archivo de dropcdn que Dropload.
//
// ── La firma queda atada al IDIOMA del pedido ────────────────────────────────
//
// Medido el 2026-12-24: el `t=` de la dirección vale solo para el mismo
// `Accept-Language` con que se pidió la página del reproductor.
//
//   mismo idioma        200 · ffprobe abre 1280x720 con audio
//   otro idioma         403
//   sin idioma          403
//
// Por eso se pide con uno FIJO y se devuelve en las cabeceras del vídeo: la
// app las pasa tal cual al reproductor y al descargador. Va SIN comas
// (`es-ES`, no `es-ES,es;q=0.9`): el reproductor separa las cabeceras por
// comas y partiría el valor en trozos que no son cabeceras.
//
// ── La verificación de persona ───────────────────────────────────────────────
//
// Medido el 2026-12-24: tras una tanda grande de pedidos desde la misma
// conexión, la página pasa a ser un formulario con Cloudflare Turnstile
// («verificación rápida antes de reproducir»). Se levanta sola al rato
// (Dropload a los ~25 min); a quien abre unos pocos episodios no se le
// presenta. NO se esquiva: si aparece, este servidor no se ofrece en ese
// momento (null) y la app sigue con el siguiente.
import { pedir, buscarDireccion, hostDe, type ServidorResuelto } from './comun';

const IDIOMA = 'es-ES';

/** La página pide la verificación de persona en vez de traer el vídeo. */
function pideVerificacion(html: string): boolean {
  return /challenges\.cloudflare\.com\/turnstile|class="g-recaptcha"/.test(html);
}

export async function resolver(url: string, referer: string): Promise<ServidorResuelto | null> {
  const html = await pedir(url, referer, { 'Accept-Language': IDIOMA });
  if (!html) return null;
  const host = hostDe(url);
  if (pideVerificacion(html)) {
    console.log(`[inkapelis] ${host ?? 'servidor'} pide verificación de persona: no se ofrece ahora`);
    return null;
  }
  return buscarDireccion(html, {
    ...(host ? { Referer: `https://${host}/` } : {}),
    'Accept-Language': IDIOMA,
  });
}
