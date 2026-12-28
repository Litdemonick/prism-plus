// El sitio escribe el mismo género de varias formas («Fantasía» y «Fantasy»,
// «Shounen», «Shonen» y «Shōnen»), y no son las mismas en manga que en anime.
// Cada forma tiene obras distintas: medido 2026-12-27, «Fantasía» 1351 y
// «Fantasy» 1523 mangas, 2817 entre las dos. Pidiendo una sola faltaba la
// mitad, y en anime «Fantasy» o «Adventure» no existen y daban 0.
//
// La primera de cada familia es la que se muestra.
const FAMILIAS: string[][] = [
  ['Acción', 'Action'],
  ['Artes Marciales', 'Artes marciales', 'Martial Arts', 'Martial'],
  ['Aventura', 'Aventuras', 'Adventure'],
  ['Boys Love', 'BL (Boys Love)'],
  ['Carreras', 'Racing'],
  ['Ciberpunk', 'Cyberpunk'],
  ['Ciencia Ficción', 'Sci-Fi'],
  ['Comedia', 'Comedy'],
  ['Crimen', 'Crime', 'Organized Crime'],
  ['Deportes', 'Deporte', 'Sports', 'Team Sports'],
  ['Detectives', 'Detective'],
  ['Elenco Adulto', 'Adult Cast'],
  ['Escolar', 'Escolares', 'Vida escolar', 'School', 'School Life'],
  ['Fantasía', 'Fantasy'],
  ['Girls Love', 'GL (Girls love)'],
  ['Gourmet', 'Cocina'],
  ['Guerra', 'War'],
  ['Histórico', 'Historico', 'Historia', 'Historical'],
  ['Infantil', 'Niños', 'Kids', 'Kodomo / Kids'],
  ['Mahou Shoujo', 'Magical Girls'],
  ['Militar', 'Military'],
  ['Misterio', 'Mystery'],
  ['Música', 'Music'],
  ['Parodia', 'Parody'],
  ['Policía', 'Policiaco', 'Policial', 'Police'],
  ['Psicológico', 'Psychological', 'Psicológica'],
  ['Recuentos de la Vida', 'Slice of Life', 'Vida Cotidiana', 'Historias cotidianas'],
  ['Reencarnación', 'Reincarnation'],
  ['Shoujo', 'Shojo', 'Shōjo'],
  ['Shoujo Ai', 'Shoujo-ai', 'Shojo Ai', 'Shojo-ai (Yuri soft)'],
  ['Shounen', 'Shonen', 'Shōnen'],
  ['Shounen Ai', 'Shonen Ai', 'Shonen-ai', 'Shonen-ai (Yaoi Soft)'],
  ['Sobrenatural', 'Supernatural', 'Super Natural'],
  ['Superpoderes', 'Super Poderes', 'Super Power'],
  ['Supervivencia', 'Survival'],
  ['Suspenso', 'Suspense', 'Thriller'],
  ['Tragedia', 'Tragedy'],
  ['Vampiros', 'Vampire'],
];

// En anime el sitio no usa «Boys Love» ni «Girls Love»: lo mismo está acá.
const SOLO_EN_ANIME: Record<string, string> = { 'Boys Love': 'Yaoi', 'Girls Love': 'Yuri' };

const _familia: Record<string, string[]> = {};
for (const f of FAMILIAS) for (const n of f) _familia[n] = f;

// Cada variante es una consulta más por página: con las tres primeras que
// tenga el sitio entra casi todo (el resto son unas pocas obras).
const MAX_VARIANTES = 3;

/** Con qué nombres pedir `genero` en un lado del sitio. `disponibles` viene en
 * el orden del sitio, de más a menos obras. Vacío: ese lado no lo tiene. */
export function variantesDe(genero: string, disponibles: string[], esAnime: boolean): string[] {
  // Sin la lista (falló ese pedido) se prueba con el nombre tal cual.
  if (disponibles.length === 0) return [genero];
  const familia = _familia[genero] ?? [genero];
  const elegidas = disponibles.filter((n) => familia.includes(n)).slice(0, MAX_VARIANTES);
  if (elegidas.length === 0 && esAnime) {
    const otro = SOLO_EN_ANIME[familia[0]];
    if (otro && disponibles.includes(otro)) return [otro];
  }
  return elegidas;
}

/** Las opciones del filtro: cada género una sola vez, con su nombre principal. */
export function opcionesDeGenero(nombres: string[]): Record<string, string> {
  const unicos = new Set(nombres.map((n) => _familia[n]?.[0] ?? n));
  const opciones: Record<string, string> = { '': 'Todos' };
  for (const g of [...unicos].sort((a, b) => a.localeCompare(b))) opciones[g] = g;
  return opciones;
}
