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
// terminó en un bloqueo de la IP), y cada respuesta se guarda (un día si
// se puede ver, media hora si no) con un tope de 2000. A Vimeus una serie se le pregunta por su 1x01; a PlayLatinSRC solo
// se le pregunta lo que Vimeus no tiene (Dexter, medido 2026-12-24), así lo
// que ya entraba cuesta lo mismo que antes.
import type { PrismItem } from '../../sdk/types';
import { dijoQueNo, enlacesDe as enlacesDeVimeus } from './servidores/vimeus';
import { tiene as playLatinTiene } from './servidores/playlatinsrc';
import { referenciaDe, type Clase } from './tmdb';

// Lo que se puede ver casi nunca deja de estar; lo que no contestó puede haber
// sido un tropiezo del sitio, y guardarlo horas escondía títulos que andaban.
const VIDA_SI_MS = 24 * 60 * 60 * 1000;
const VIDA_NO_MS = 30 * 60 * 1000;
// Cuando los DOS dijeron que no lo tienen (no que fallaron), se recuerda más:
// eran la mitad de las consultas de cada búsqueda (medido 2027-01-01, «one
// piece»: 20 títulos, 52 consultas). Unas horas y no un día: suben cosas
// nuevas todos los días.
const VIDA_NO_SEGURO_MS = 6 * 60 * 60 * 1000;
/**
 * Cuántos pedidos a la vez a CADA sitio, entre todas las listas juntas. Son 6,
 * lo mismo que abre un navegador: con 4, tres páginas de lo último tardaban
 * 4,7-5,0 s, y con 6, 3,5-3,6 s (medido 2026-12-23).
 *
 * Cada sitio tiene su fila (2027-01-01). Antes eran 6 por lista para la cadena
 * entera: un título que Vimeus no tenía ocupaba su lugar mientras PlayLatinSRC
 * contestaba, y «Todos» —películas y series a la vez— abría 12 contra Vimeus.
 */
const A_LA_VEZ = 6;

type Fila = <T>(tarea: () => Promise<T>) => Promise<T>;
function fila(cuantos: number): Fila {
  let libres = cuantos;
  const esperan: (() => void)[] = [];
  return async (tarea) => {
    if (libres > 0) libres--;
    else await new Promise<void>((seguir) => esperan.push(seguir));
    try {
      return await tarea();
    } finally {
      // El lugar pasa al siguiente, o queda libre.
      const otro = esperan.shift();
      if (otro) otro();
      else libres++;
    }
  };
}
const filaVimeus = fila(A_LA_VEZ);
const filaPlayLatin = fila(A_LA_VEZ);
const TOPE_GUARDADOS = 2000;

// ─── Vimeus o PlayLatinSRC ──────────────────────────────────────────────────
const conVideoGuardado = new Map<string, { tiene: boolean; vence: number }>();

const enCamino = new Map<string, Promise<boolean>>();

/** El mismo título en dos listas a la vez se pregunta una sola vez. */
function tieneVideo(clase: Clase, id: number): Promise<boolean> {
  const clave = `${clase}:${id}`;
  let p = enCamino.get(clave);
  if (!p) {
    const quitar = () => { enCamino.delete(clave); };
    p = preguntar(clase, id);
    enCamino.set(clave, p);
    p.then(quitar, quitar);
  }
  return p;
}

async function preguntar(clase: Clase, id: number): Promise<boolean> {
  const clave = `${clase}:${id}`;
  const guardado = conVideoGuardado.get(clave);
  if (guardado && guardado.vence > Date.now()) return guardado.tiene;
  // Una serie se pregunta por su primer episodio.
  const uno = clase === 'tv' ? 1 : undefined;
  const enVimeus = (await filaVimeus(() => enlacesDeVimeus(id, uno, uno)).catch(() => [])).length > 0;
  const enPlayLatin = enVimeus
    ? null
    : await filaPlayLatin(() => playLatinTiene(clase, id)).catch(() => null);
  const tiene = enVimeus || enPlayLatin === true;
  const seguro = enPlayLatin === false && dijoQueNo(id, uno, uno);
  if (conVideoGuardado.size >= TOPE_GUARDADOS) {
    // Se va primero lo vencido; si no hay, lo más viejo.
    const ahora = Date.now();
    for (const [k, v] of conVideoGuardado) if (v.vence <= ahora) conVideoGuardado.delete(k);
    if (conVideoGuardado.size >= TOPE_GUARDADOS) {
      const viejo = conVideoGuardado.keys().next().value;
      if (viejo !== undefined) conVideoGuardado.delete(viejo);
    }
  }
  conVideoGuardado.set(clave, { tiene, vence: Date.now() + (tiene ? VIDA_SI_MS : seguro ? VIDA_NO_SEGURO_MS : VIDA_NO_MS) });
  return tiene;
}

// ─── El filtro ──────────────────────────────────────────────────────────────
/** Solo los títulos que tienen vídeo, en el mismo orden. */
export async function conVideo(items: PrismItem[]): Promise<PrismItem[]> {
  const queda = await Promise.all(items.map((i) => {
    const ref = referenciaDe(i.url);
    return ref.id ? tieneVideo(ref.clase, ref.id) : false;
  }));
  return items.filter((_, i) => queda[i]);
}
