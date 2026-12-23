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
const A_LA_VEZ = 6;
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
  // Una fila de A_LA_VEZ trabajadores: apenas uno termina toma el siguiente.
  // Antes iban por tandas y cada tanda esperaba a la más lenta; ahora no hay
  // huecos entre tandas. Son 6 a la vez, lo mismo que abre un navegador
  // contra un sitio: con 4, tres páginas de lo último tardaban 4,7-5,0 s, y
  // con 6 tardan 3,5-3,6 s, con los mismos 135 pedidos (medido 2026-12-23).
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < items.length) {
      const i = siguiente++;
      const ref = referenciaDe(items[i].url);
      if (ref.id) queda[i] = await vimeusTiene(ref.clase, ref.id);
    }
  };
  await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, items.length) }, trabajador));
  return items.filter((_, i) => queda[i]);
}
