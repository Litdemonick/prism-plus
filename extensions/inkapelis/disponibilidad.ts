// ─── InkaPelis · qué títulos tienen vídeo ───────────────────────────────────
//
// El sitio arma sus listas con TMDB, que trae TODO lo que existe: también lo
// que ningún reproductor tiene (novelas turcas, programas coreanos, Naruto…).
// En el banco del 2026-12-23, 19 de 57 episodios no tenían vídeo. Las demás
// extensiones solo muestran lo que se puede ver, así que acá también: un
// título entra si Vimeus lo tiene (desde la 1.0.5 es el único servidor).
//
// Vimeus no publica una lista (su API solo recibe estadísticas): se le
// pregunta título por título, de a 4 a la vez para no castigar al sitio (con
// SoloLatino una ráfaga terminó en un bloqueo de la IP), y cada respuesta se
// guarda 6 h con un tope de 2000. Una serie se pregunta por su 1x01.
import type { PrismItem } from '../../sdk/types';
import { enlacesDe as enlacesDeVimeus } from './servidores/vimeus';
import { referenciaDe, type Clase } from './tmdb';

const VIDA_MS = 6 * 60 * 60 * 1000;
const A_LA_VEZ = 4;
const TOPE_VIMEUS = 2000;

// ─── Vimeus ─────────────────────────────────────────────────────────────────
const enVimeus = new Map<string, { tiene: boolean; vence: number }>();

async function vimeusTiene(clase: Clase, id: number): Promise<boolean> {
  const clave = `${clase}:${id}`;
  const guardado = enVimeus.get(clave);
  if (guardado && guardado.vence > Date.now()) return guardado.tiene;
  // Una serie se pregunta por su primer episodio.
  const tiene = (await enlacesDeVimeus(id, clase === 'tv' ? 1 : undefined, clase === 'tv' ? 1 : undefined)
    .catch(() => [])).length > 0;
  if (enVimeus.size >= TOPE_VIMEUS) {
    // Se va primero lo vencido; si no hay, lo más viejo.
    const ahora = Date.now();
    for (const [k, v] of enVimeus) if (v.vence <= ahora) enVimeus.delete(k);
    if (enVimeus.size >= TOPE_VIMEUS) {
      const viejo = enVimeus.keys().next().value;
      if (viejo !== undefined) enVimeus.delete(viejo);
    }
  }
  enVimeus.set(clave, { tiene, vence: Date.now() + VIDA_MS });
  return tiene;
}

// ─── El filtro ──────────────────────────────────────────────────────────────
/** Solo los títulos que tienen vídeo, en el mismo orden. */
export async function conVideo(items: PrismItem[]): Promise<PrismItem[]> {
  const queda: boolean[] = new Array(items.length).fill(false);
  for (let k = 0; k < items.length; k += A_LA_VEZ) {
    await Promise.all(items.slice(k, k + A_LA_VEZ).map(async (it, j) => {
      const ref = referenciaDe(it.url);
      if (ref.id) queda[k + j] = await vimeusTiene(ref.clase, ref.id);
    }));
  }
  return items.filter((_, i) => queda[i]);
}
