// ─── Prism+ SDK — Tipos públicos ─────────────────────────────────────────────
// Contrato entre extensiones y apps cliente (PrismHub u otras).
// Todos los campos opcionales tienen compatibilidad hacia atrás garantizada.

/**
 * Categoría del contenido de la extensión.
 * El cliente usa este valor para mostrar el icono/sección correcta y
 * para filtrar búsquedas por tipo de media.
 */
export type MediaType =
  | 'anime'        // Animación japonesa / donghua
  | 'manga'        // Cómics japoneses, manhwa, manhua, webtoon
  | 'novel'        // Light novels, web novels, libros de texto
  | 'movie'        // Películas
  | 'series'       // Series de TV, dramas, doramas
  | 'documentary'  // Documentales
  | 'live'         // Canales de TV en vivo, IPTV
  | 'video'        // Contenido de vídeo general (YouTube, etc.)
  | 'music'        // Vídeos musicales, MVs
  | 'podcast'      // Podcasts con vídeo o audio
  | 'other';       // Cualquier otro tipo no listado

/** Estado de publicación del contenido */
export type ContentStatus = 'ongoing' | 'completed' | 'upcoming' | 'hiatus';

// ─── Paginación ──────────────────────────────────────────────────────────────

/**
 * Resultado paginado — versión enriquecida para latest() y search().
 * Permite al cliente saber si hay más páginas sin hacer un fetch extra.
 * Retrocompatible: las extensiones pueden seguir retornando PrismItem[] directamente.
 */
export interface PrismPage<T = PrismItem> {
  items:   T[];
  /** false = no hay más páginas, true = puede haber más */
  hasMore: boolean;
  /** Total de resultados si la API lo provee */
  total?:  number;
}

// ─── Listas ──────────────────────────────────────────────────────────────────

/** Ítem de lista — retornado por latest() y search() */
export interface PrismItem {
  title: string;
  url: string;
  cover?: string;
  description?: string;
  tags?: string[];
  /** Texto de actualización reciente (ej: "Cap. 123", "Ep. 5") */
  update?: string;
  /** Headers HTTP para cargar la portada (Referer, Cookie, etc.) */
  headers?: Record<string, string>;
  /** Año de estreno */
  year?: number;
  /** Puntuación de 0 a 10 */
  rating?: number;
  /** Tipo de media del ítem (sobreescribe el tipo de la extensión si es mixto) */
  type?: MediaType;
  /**
   * El SITIO clasifica esta obra puntual como contenido para adultos —
   * `true` solo cuando el sitio lo dice de verdad (un campo propio, ej.
   * `contentRating` de MangaDex), nunca inferido por género ni por cuál
   * filtro se usó para pedirla. Con eso ya alcanza para saberlo: `false`/
   * sin poner NO significa "confirmado normal", solo "el sitio no lo dijo
   * acá" — el resto de las señales (extensión `nsfw`, filtro de adultos,
   * géneros) siguen aplicando igual.
   */
  adult?: boolean;
}

// ─── Detalle ─────────────────────────────────────────────────────────────────

/** Episodio, capítulo, película o track */
export interface PrismEpisode {
  title: string;
  url: string;
  /** Miniatura del episodio */
  thumbnail?: string;
  /** Imágenes de vista previa del capítulo (pueden ser spoilers; la app las
   *  muestra solo si el usuario toca el ojo). Máximo 4. */
  previews?: string[];
  /** Duración en segundos */
  duration?: number;
  /** Fecha de estreno — ISO 8601 (YYYY-MM-DD) */
  airDate?: string;
  /** Número de episodio dentro de la temporada */
  number?: number;
}

/** Temporada o grupo de episodios dentro de un detalle */
export interface PrismSeason {
  title: string;
  episodes: PrismEpisode[];
  /** Año de la temporada */
  year?: number;
  cover?: string;
}

/** Resultado completo de detail() */
export interface PrismDetail {
  title: string;
  cover?: string;
  description?: string;
  /** Lista plana de episodios (para contenido sin temporadas) */
  episodes: PrismEpisode[];
  /** Temporadas — para series con múltiples temporadas */
  seasons?: PrismSeason[];
  /**
   * Qué son las temporadas, si no son temporadas. `'idioma'`: cada una es la
   * obra en un idioma (su `title` es el nombre del idioma), y PrismHub las
   * ofrece en un desplegable de idiomas en vez de pestañas. La primera es la
   * que se abre: conviene que sea la del idioma de la app.
   */
  grupos?: 'idioma';
  /** Géneros del contenido */
  genres?: string[];
  /** Estado de publicación */
  status?: ContentStatus;
  /** Año de estreno */
  year?: number;
  /** Puntuación de 0 a 10 */
  rating?: number;
  /** Metadatos adicionales clave-valor (Estado, Estudio, Director, etc.) */
  extra?: Record<string, string>;
  /** Headers HTTP globales para portada y recursos del detalle */
  headers?: Record<string, string>;
  /**
   * Solo para extensiones "mixed" (manga Y anime reales en un mismo sitio,
   * ej. ShadeManga) — PrismHub declara un único ExtensionType fijo por
   * extensión en su manifest, así que no puede saber si ESTE título en
   * particular se lee (manga) o se mira (bangumi) sin este campo. Nombres
   * calcados del ExtensionType de PrismHub (no de MediaType) porque esto
   * decide qué UI abrir (lector vs reproductor), no cómo se etiqueta el
   * contenido. El resto de extensiones no lo necesita — su tipo ya es fijo.
   */
  type?: 'manga' | 'bangumi' | 'fikushon';
  /** Igual que `PrismItem.adult` — ver ahí el porqué completo. */
  adult?: boolean;
}

// ─── Reproducción ─────────────────────────────────────────────────────────────

/**
 * Resultado de watch() para extensiones de tipo manga/cómic.
 * Retorna las URLs de las páginas en orden de lectura.
 * El build wrapper pasa este objeto sin modificar a PrismHub.
 */
export interface PrismMangaWatch {
  /** URLs de las páginas del capítulo en orden */
  urls: string[];
  /** Headers HTTP para cargar las imágenes (Referer, Cookie, etc.) */
  headers?: Record<string, string>;
}

/** Stream de vídeo, página de imagen o torrent */
export interface PrismStream {
  url: string;
  /** Etiqueta de calidad (1080p, 720p, Page 1, etc.) */
  quality?: string;
  /** Nombre para mostrar en el selector de fuente */
  label?: string;
  /** Headers HTTP necesarios (Referer, Cookie, Authorization, etc.) */
  headers?: Record<string, string>;
  /** MIME type del stream (application/x-mpegURL, video/mp4, etc.) */
  mimeType?: string;
  /**
   * Si este servidor reproduce en el reproductor de la app (rayo) o hay que
   * abrirlo en el navegador interno (mundo). Es lo que la app muestra en la
   * tira de servidores.
   *
   * Lo dice la extensión porque es la única que sabe: el mismo nombre de
   * servidor resuelve nativo en un sitio y no en otro. "StreamWish" es el
   * caso de manual — en JKAnime reproduce nativo y en hentaila y AnimeFenix
   * cae en premilkyway.com, que está bloqueado. Adivinándolo por el nombre no
   * hay forma de acertarle a los dos.
   *
   * **Solo se pone si se midió**, pidiendo un rango real y mirando que llegara
   * vídeo — no por si el resolver devuelve una dirección. Si se deja sin
   * poner, la app se las arregla como venía haciéndolo.
   */
  nativo?: boolean;
}

/** Pista de subtítulos */
export interface PrismSubtitle {
  label: string;
  url: string;
  /** Código de idioma BCP-47 (es, en, ja, etc.) */
  lang?: string;
}

/** Resultado de watch() — streams de vídeo o páginas de imagen */
export interface PrismWatch {
  streams: PrismStream[];
  subtitles?: PrismSubtitle[];
  /** Headers globales aplicados a todos los streams */
  headers?: Record<string, string>;
  /**
   * URL de la página del episodio en el sitio (ej: animeflv.net/ver/xxx).
   * El cliente la carga en un WebView oculto y captura el stream del player
   * que el propio sitio reproduce — fallback universal cuando los resolvers
   * nativos no logran extraer el stream directo.
   */
  pageUrl?: string;
  /**
   * Razón por la que streams[] está vacío — ayuda al cliente a mostrar
   * un mensaje útil en vez de un error genérico.
   * Ejemplos: "region_blocked", "premium_required", "js_eval_required"
   */
  reason?: string;
}

// ─── En vivo ─────────────────────────────────────────────────────────────────
//
// Extensiones `type: 'live'` (agenda deportiva, IPTV, radios en vivo...): sin
// catálogo ni fichas, así que NUNCA implementan latest/search/detail/watch —
// exportan en cambio schedule()/channels()/resolveSignal(). El cliente no las
// guarda en Historial, Descargas ni "Continuar viendo": no hay nada que
// retomar en algo que ya terminó de transmitirse.

export type LiveEventStatus = 'upcoming' | 'live' | 'finished';

/**
 * Una transmisión candidata de un evento o canal — el pickeable en el
 * selector de señales del cliente. La resolución de verdad (a un stream
 * reproducible) es aparte, en resolveSignal(id): acá solo va lo que hace
 * falta para MOSTRAR la opción antes de resolverla.
 */
export interface PrismLiveSignal {
  id: string;
  label: string;
}

/** Un evento de la agenda — un partido, pelea, torneo con hora fija */
export interface PrismLiveEvent {
  id: string;
  title: string;
  /** Categoría o liga ("UEFA Nations League", "NBA") */
  league?: string;
  leagueImage?: string;
  /** Deporte o categoría amplia, para filtrar (fútbol, tenis, golf, boxeo...) */
  sport?: string;
  /** Inicio en ISO 8601 CON zona horaria — el cliente lo pasa a la hora local */
  startsAt: string;
  /** Si no se manda, el cliente lo calcula comparando startsAt con la hora actual */
  status?: LiveEventStatus;
  signals: PrismLiveSignal[];
}

/** Un canal fijo, sin agenda — transmite 24/7 */
export interface PrismLiveChannel {
  id: string;
  name: string;
  icon?: string;
  /** Qué pasa en el canal, en una línea (opcional). La app lo muestra debajo
   * del nombre; una app vieja lo ignora sin romperse. */
  description?: string;
  signals: PrismLiveSignal[];
}
