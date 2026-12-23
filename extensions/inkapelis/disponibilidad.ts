// ─── InkaPelis · qué títulos tienen vídeo ───────────────────────────────────
//
// El sitio arma sus listas con TMDB, que trae TODO lo que existe: también lo
// que ningún reproductor tiene (novelas turcas, programas coreanos, Naruto…).
// En el banco del 2026-12-23, 19 de 57 episodios no tenían vídeo en ningún
// servidor. Las demás extensiones solo muestran lo que se puede ver, así que
// acá también: un título entra si lo tiene VixSrc o si lo tiene Vimeus.
//
// · VixSrc publica la lista entera (`/api/list/movie/` 41 093 películas,
//   1,7 MB; `/api/list/tv/` 12 584 series, 0,5 MB). Se baja una vez y se
//   guarda 6 h como números ordenados en un Int32Array (unos 200 KB), no como
//   objetos: es lo único que hace falta para preguntar.
// · Vimeus no tiene lista (su API solo recibe estadísticas). Se le pregunta
//   solo por lo que VixSrc no tiene, de a 4 a la vez para no castigar al
//   sitio (con SoloLatino una ráfaga terminó en un bloqueo de la IP), y cada
//   respuesta se guarda 6 h con un tope de 2000.
//
// La lista por episodio de VixSrc pesa 17 MB: no se baja. Un episodio suelto
// que no esté lo dice la app al abrirlo.
import type { PrismItem } from '../../sdk/types';
import { enlacesDe as enlacesDeVimeus } from './servidores/vimeus';
import { referenciaDe, type Clase } from './tmdb';

declare function sendMessage(channel: string, data: string): Promise<string>;

const VIDA_MS = 6 * 60 * 60 * 1000;
const A_LA_VEZ = 4;
const TOPE_VIMEUS = 2000;

// ─── VixSrc ─────────────────────────────────────────────────────────────────
interface Lista { ids: Int32Array; vence: number }
const listas: Partial<Record<Clase, Lista>> = {};
const pidiendo: Partial<Record<Clase, Promise<Lista | null>>> = {};

async function bajarLista(clase: Clase): Promise<Lista | null> {
  try {
    const raw = await sendMessage('request', JSON.stringify([
      `https://vixsrc.to/api/list/${clase}/`,
      { method: 'get', headers: { Referer: 'https://vixsrc.to/' } },
    ]));
    // Solo los números: sin armar 41 000 objetos.
    const nums: number[] = [];
    const re = /"tmdb_id":(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw || ''))) nums.push(parseInt(m[1], 10));
    if (nums.length < 100) return null;
    const ids = Int32Array.from(nums).sort();
    return { ids, vence: Date.now() + VIDA_MS };
  } catch (e) {
    console.log(`[inkapelis] no se pudo bajar la lista de VixSrc (${clase}): ${e}`);
    return null;
  }
}

/** La lista de VixSrc vigente, bajándola si hace falta (un solo pedido a la vez). */
async function listaDe(clase: Clase): Promise<Lista | null> {
  const l = listas[clase];
  if (l && l.vence > Date.now()) return l;
  if (!pidiendo[clase]) {
    pidiendo[clase] = bajarLista(clase).then((nueva) => {
      delete pidiendo[clase];
      // Si falló, se queda la vieja (vencida) antes que nada.
      if (nueva) listas[clase] = nueva;
      return nueva ?? listas[clase] ?? null;
    });
  }
  return pidiendo[clase] as Promise<Lista | null>;
}

function contiene(ids: Int32Array, id: number): boolean {
  let lo = 0;
  let hi = ids.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ids[mid] === id) return true;
    if (ids[mid] < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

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
/** Solo los títulos que tienen vídeo en algún servidor, en el mismo orden. */
export async function conVideo(items: PrismItem[]): Promise<PrismItem[]> {
  if (!items.length) return items;
  const [pelis, series] = await Promise.all([listaDe('movie'), listaDe('tv')]);
  const queda: boolean[] = new Array(items.length).fill(false);
  const preguntar: number[] = [];
  items.forEach((it, i) => {
    const ref = referenciaDe(it.url);
    const lista = ref.clase === 'tv' ? series : pelis;
    if (!ref.id) return;
    if (lista && contiene(lista.ids, ref.id)) queda[i] = true;
    else preguntar.push(i);
  });
  for (let k = 0; k < preguntar.length; k += A_LA_VEZ) {
    await Promise.all(preguntar.slice(k, k + A_LA_VEZ).map(async (i) => {
      const ref = referenciaDe(items[i].url);
      if (ref.id) queda[i] = await vimeusTiene(ref.clase, ref.id);
    }));
  }
  return items.filter((_, i) => queda[i]);
}
