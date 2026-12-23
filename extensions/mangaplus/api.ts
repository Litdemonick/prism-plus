import {
  desdeBase64, leer, mensaje, mensajes, numero, texto, type Mensaje,
} from './proto';

declare function sendMessage(channel: string, data: string): Promise<string>;

// ─── La API de MANGA Plus ───────────────────────────────────────────────────
//
// Es la misma que usa su web (`jumpg-webapi.tokyo-cdn.com/api`), medida el
// 2026-12-23. Lo que hace falta saber:
//
//   · Solo contesta en protobuf. Con `format=json` da 403.
//   · Pide una cabecera `SESSION-TOKEN`: un identificador al azar que la web
//     inventa la primera vez y guarda (no hay cuenta ni inicio de sesión).
//   · Las páginas de un capítulo vienen cifradas (ver `watch` en index.ts).
//
// Los números de campo de cada mensaje salen de las funciones `decode` del
// código de la web (`/js/app.*.js`). Solo se leen los que se usan.

const API = 'https://jumpg-webapi.tokyo-cdn.com/api';
export const WEB = 'https://mangaplus.shueisha.co.jp';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** Cabeceras que manda la web en cada pedido. */
export const CABECERAS: Record<string, string> = {
  'User-Agent': UA,
  Referer: WEB + '/',
  Origin: WEB,
};

// Uno por motor de la extensión, como la web uno por navegador.
const SESION = (() => {
  const h = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) s += '-';
    else if (i === 14) s += '4';
    else s += h[Math.floor(Math.random() * 16)];
  }
  return s;
})();

/** Avisa que esta app todavía no sabe pasar respuestas binarias. */
export class AppSinBytes extends Error {
  constructor() {
    super('MANGA Plus necesita una versión más nueva de PrismHub. Actualizá la app.');
    this.name = 'AppSinBytes';
  }
}

/**
 * Pide un punto de la API y devuelve el resultado bueno (`SuccessResult`).
 *
 * Con `comoBytes`: la app devuelve el cuerpo en base64 en vez de texto, que
 * es lo único que no rompe un binario. Una app anterior a esa opción contesta
 * el texto roto de siempre, sin `base64`: se avisa que hay que actualizar.
 */
export async function pedir(
  ruta: string,
  parametros: Record<string, string | number> = {},
): Promise<Mensaje> {
  const consulta = Object.entries(parametros)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
  const url = `${API}${ruta}${consulta ? '?' + consulta : ''}`;
  let crudo: string;
  for (let intento = 0; ; intento++) {
    crudo = await sendMessage(
      'request',
      JSON.stringify([
        url,
        { headers: { ...CABECERAS, 'SESSION-TOKEN': SESION }, comoBytes: true },
      ]),
    );
    let r: { status?: number; base64?: string };
    try {
      r = JSON.parse(crudo);
    } catch {
      throw new AppSinBytes();
    }
    if (typeof r?.base64 !== 'string') throw new AppSinBytes();
    // Un 5xx de un momento: una vez más, sin espera larga.
    if ((r.status ?? 0) >= 500 && intento === 0) continue;
    if ((r.status ?? 0) >= 400) {
      throw new Error(`MANGA Plus respondió ${r.status} en ${ruta}`);
    }
    const respuesta = leer(desdeBase64(r.base64));
    // Response: 1 success, 2 error (ErrorResult: 4 debugInfo, 3 popup en
    // español, 2 en inglés; cada popup: 1 asunto, 2 cuerpo).
    const bien = mensaje(respuesta, 1);
    if (bien) return bien;
    const mal = mensaje(respuesta, 2);
    const aviso = mensaje(mal, 3) ?? mensaje(mal, 2);
    throw new Error(
      texto(aviso, 2) || texto(aviso, 1) || texto(mal, 4) || 'MANGA Plus no devolvió datos.',
    );
  }
}

// ─── Mensajes que se usan ───────────────────────────────────────────────────

/** Title: 1 titleId, 2 name, 3 author, 4 portraitImageUrl, 6 viewCount, 7 language. */
export interface Obra {
  id: number;
  nombre: string;
  autor: string;
  portada: string;
  vistas: number;
  idioma: number;
}

export function obra(m: Mensaje | null): Obra | null {
  if (!m) return null;
  const id = numero(m, 1);
  if (!id) return null;
  return {
    id,
    nombre: texto(m, 2),
    autor: texto(m, 3),
    portada: texto(m, 4),
    vistas: numero(m, 6),
    idioma: numero(m, 7),
  };
}

/** AllTitlesGroup: 1 theTitle, 2 titles (una por idioma), 3 tags (1 tag, 2 slug). */
export interface Grupo {
  nombreOriginal: string;
  obras: Obra[];
  etiquetas: string[];
}

function grupo(m: Mensaje): Grupo {
  return {
    nombreOriginal: texto(m, 1),
    obras: mensajes(m, 2).map(obra).filter((o): o is Obra => o !== null),
    etiquetas: mensajes(m, 3).map((t) => texto(t, 2)).filter(Boolean),
  };
}

/**
 * El catálogo de un tipo: `serializing`, `completed` o `one-shot`.
 * SuccessResult 35 searchView → 3 allTitlesGroup. Cada grupo es una obra con
 * sus versiones por idioma.
 */
export async function catalogo(tipo: string, idioma: string): Promise<Grupo[]> {
  const r = await pedir('/title_list/all_v3', { type: tipo, lang: idioma, clang: idioma });
  return mensajes(mensaje(r, 35), 3).map(grupo);
}

/** Todas las etiquetas (géneros) del catálogo: SearchView 2 allTags. */
export async function etiquetas(idioma: string): Promise<Array<{ nombre: string; slug: string }>> {
  const r = await pedir('/title_list/all_v3', { type: 'serializing', lang: idioma, clang: idioma });
  return mensajes(mensaje(r, 35), 2)
    .map((t) => ({ nombre: texto(t, 1).trim(), slug: texto(t, 2) }))
    .filter((t) => t.nombre && t.slug);
}

/**
 * Ranking: `hottest`, `trending` o `completed`.
 * SuccessResult 37 titleRankingViewV2 → 3 rankedTitles (2 titles por idioma).
 */
export async function ranking(tipo: string, idioma: string): Promise<Obra[][]> {
  const r = await pedir('/title_list/rankingV2', { lang: idioma, type: tipo, clang: idioma });
  return mensajes(mensaje(r, 37), 3).map((g) =>
    mensajes(g, 2).map(obra).filter((o): o is Obra => o !== null));
}

/**
 * Lo último que salió, como la sección «Reciente» de la web.
 * SuccessResult 38 webHomeViewV4 → 2 groups → 2 titleGroups →
 * 3 titles (UpdatedTitle: 1 title, 2 chapterId, 3 chapterName, 4 chapterSubTitle).
 *
 * Cada titleGroup es UNA obra con sus versiones por idioma (medido: One
 * Piece llega 8 veces, Dandadan 6), aunque se pida en un solo idioma. Por
 * eso sale agrupado: quien la usa elige una versión por grupo.
 */
/**
 * El idioma de la interfaz de PrismHub (`es` o `en`), con la clave reservada
 * que la app contesta por `getSetting`. Una app que no la conoce devuelve
 * vacío (o el banco de pruebas tira error): ahí queda `''`.
 */
export async function idiomaDeLaInterfaz(): Promise<string> {
  try {
    const r = await sendMessage('getSetting', JSON.stringify(['prism:idioma-de-la-app']));
    return String(r ?? '').replace(/"/g, '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export async function recientes(
  idioma: string,
): Promise<Array<Array<{ obra: Obra; capitulo: string }>>> {
  const r = await pedir('/web/web_homeV4', { lang: idioma, clang: idioma });
  const salida: Array<Array<{ obra: Obra; capitulo: string }>> = [];
  for (const g of mensajes(mensaje(r, 38), 2)) {
    for (const tg of mensajes(g, 2)) {
      const versiones: Array<{ obra: Obra; capitulo: string }> = [];
      for (const u of mensajes(tg, 3)) {
        const o = obra(mensaje(u, 1));
        if (o) versiones.push({ obra: o, capitulo: texto(u, 3) || texto(tg, 2) });
      }
      if (versiones.length) salida.push(versiones);
    }
  }
  return salida;
}

/** Chapter: 2 chapterId, 3 name (#001), 4 subTitle, 5 thumbnailUrl, 6 startTimeStamp. */
export interface Capitulo {
  id: number;
  numero: string;
  titulo: string;
  miniatura: string;
  fecha: number;
}

function capitulo(m: Mensaje | null): Capitulo | null {
  const id = numero(m, 2);
  if (!m || !id) return null;
  return {
    id,
    numero: texto(m, 3),
    titulo: texto(m, 4),
    miniatura: texto(m, 5),
    fecha: numero(m, 6),
  };
}

/**
 * TitleDetailView (SuccessResult 8): 1 title, 2 titleImageUrl, 3 overview,
 * 5 nextTimeStamp, 7 viewingPeriodDescription, 24 hasChaptersBetween,
 * 31 tags, 47 chapterContentList (1 chapter), y la forma vieja de la lista:
 * 9 firstChapterList, 10 lastChapterList, 28 chapterListGroup (2 first,
 * 3 mid, 4 last), y 27 titleLanguages: las versiones de la obra en cada
 * idioma (1 titleId, 2 language; sin 2 es inglés, el 0 del enum).
 */
export interface Ficha {
  obra: Obra | null;
  portada: string;
  sinopsis: string;
  proximo: number;
  aviso: string;
  conHueco: boolean;
  etiquetas: string[];
  capitulos: Capitulo[];
  /** La obra en cada idioma que el sitio la tiene, esta incluida. */
  versiones: Array<{ id: number; idioma: number }>;
}

export async function ficha(id: string): Promise<Ficha> {
  const r = await pedir('/title_detailV4', { title_id: id });
  const d = mensaje(r, 8);
  const lista: Array<Mensaje | null> = [];
  for (const c of mensajes(d, 47)) lista.push(mensaje(c, 1));
  if (!lista.length) {
    // Forma anterior de la misma lista, por si la API vuelve a ella.
    for (const g of mensajes(d, 28)) {
      for (const k of [2, 3, 4]) lista.push(...mensajes(g, k));
    }
    lista.push(...mensajes(d, 9), ...mensajes(d, 10));
  }
  const vistos = new Set<number>();
  const capitulos: Capitulo[] = [];
  for (const m of lista) {
    const c = capitulo(m);
    if (!c || vistos.has(c.id)) continue;
    vistos.add(c.id);
    capitulos.push(c);
  }
  return {
    obra: obra(mensaje(d, 1)),
    portada: texto(d, 2),
    sinopsis: texto(d, 3),
    proximo: numero(d, 5),
    aviso: texto(d, 7),
    conHueco: numero(d, 24) === 1,
    etiquetas: mensajes(d, 31).map((t) => texto(t, 1).trim()).filter(Boolean),
    capitulos,
    versiones: mensajes(d, 27)
      .map((v) => ({ id: numero(v, 1), idioma: numero(v, 2) }))
      .filter((v) => v.id > 0),
  };
}

/**
 * MangaViewer (SuccessResult 10): 1 pages (1 mangaPage: 1 imageUrl,
 * 5 encryptionKey), 19 vwToken. Las páginas de publicidad (banners, la
 * última página con recomendaciones) no tienen `mangaPage` y se saltean.
 */
export async function visor(
  capituloId: string,
): Promise<{ paginas: Array<{ url: string; clave: string }>; token: string }> {
  const r = await pedir('/manga_viewer_v3', {
    chapter_id: capituloId,
    split: 'yes',
    // La misma calidad que usa su web. `super_high` pesa unas 4 veces más
    // (medido: 550 KB contra 133 KB la misma página) y la app igual decodifica
    // al ancho de la pantalla.
    img_quality: 'high',
    viewer_mode: 'horizontal',
  });
  const v = mensaje(r, 10);
  const paginas: Array<{ url: string; clave: string }> = [];
  for (const p of mensajes(v, 1)) {
    const mp = mensaje(p, 1);
    const url = texto(mp, 1);
    if (url) paginas.push({ url, clave: texto(mp, 5) });
  }
  return { paginas, token: texto(v, 19) };
}
