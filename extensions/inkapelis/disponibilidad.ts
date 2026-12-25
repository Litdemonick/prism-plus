// ─── InkaPelis · qué títulos tienen vídeo ───────────────────────────────────
//
// El sitio arma sus listas con TMDB, que trae TODO lo que existe: también lo
// que ningún reproductor tiene (novelas turcas, programas coreanos, Naruto…).
// En el banco del 2026-12-23, 19 de 57 episodios no tenían vídeo. Las demás
// extensiones solo muestran lo que se puede ver, así que acá también: un
// título entra si lo tiene Vimeus o, desde la 1.0.8, PlayLatinSRC.
//
// Ninguno de los dos publica una lista: se pregunta título por título, con
// pocos a la vez para no castigar a los sitios (con SoloLatino una ráfaga
// terminó en un bloqueo de la IP), y cada respuesta se guarda 6 h con un tope
// de 2000. A Vimeus una serie se le pregunta por su 1x01; a PlayLatinSRC solo
// se le pregunta lo que Vimeus no tiene (Dexter, medido 2026-12-24), así lo
// que ya entraba cuesta lo mismo que antes.
import type { PrismItem } from '../../sdk/types';
import { enlacesDe as enlacesDeVimeus } from './servidores/vimeus';
import { tiene as playLatinTiene } from './servidores/playlatinsrc';
import { referenciaDe, type Clase } from './tmdb';

const VIDA_MS = 6 * 60 * 60 * 1000;
const A_LA_VEZ = 6;
const TOPE_GUARDADOS = 2000;

// ─── Vimeus o PlayLatinSRC ──────────────────────────────────────────────────
const conVideoGuardado = new Map<string, { tiene: boolean; vence: number }>();

async function tieneVideo(clase: Clase, id: number): Promise<boolean> {
  const clave = `${clase}:${id}`;
  const guardado = conVideoGuardado.get(clave);
  if (guardado && guardado.vence > Date.now()) return guardado.tiene;
  // Una serie se pregunta por su primer episodio.
  const enVimeus = (await enlacesDeVimeus(id, clase === 'tv' ? 1 : undefined, clase === 'tv' ? 1 : undefined)
    .catch(() => [])).length > 0;
  const tiene = enVimeus || (await playLatinTiene(clase, id).catch(() => false));
  if (conVideoGuardado.size >= TOPE_GUARDADOS) {
    // Se va primero lo vencido; si no hay, lo más viejo.
    const ahora = Date.now();
    for (const [k, v] of conVideoGuardado) if (v.vence <= ahora) conVideoGuardado.delete(k);
    if (conVideoGuardado.size >= TOPE_GUARDADOS) {
      const viejo = conVideoGuardado.keys().next().value;
      if (viejo !== undefined) conVideoGuardado.delete(viejo);
    }
  }
  conVideoGuardado.set(clave, { tiene, vence: Date.now() + VIDA_MS });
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
      if (ref.id) queda[i] = await tieneVideo(ref.clase, ref.id);
    }
  };
  await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, items.length) }, trabajador));
  return items.filter((_, i) => queda[i]);
}
