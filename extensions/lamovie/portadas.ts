// Portadas que el sitio tiene cambiadas.
//
// El sitio guarda cada imagen con un nombre que sale SOLO del número de TMDB,
// sin mirar si es película o serie. Cuando una película y una serie comparten
// número, la última que se subió pisa a la otra, y la obra queda con la
// portada ajena: «Las aventuras de Jackie Chan» mostraba la de El Padrino II.
//
// No hay nada en la respuesta que lo delate, así que se corrigen a mano las
// que se comprobaron comparando la imagen del sitio con las de TMDB de las dos
// obras (2026-12-27, sobre lo más visto). La clave es el `_id` del sitio.
const PORTADAS: Record<string, string> = {
  // Series
  '46182': '/ng3cMtxYKt1OSQYqFlnKWnVsqNO.jpg', // The Walking Dead
  '22119': '/mIKfKo2uDk3itzAPYIcSeYr4KtF.jpg', // Matabot
  '1577': '/2urdwqEL9FRkGMKAkhfvWTALG00.jpg', // El Continental
  '48': '/At5aZIKkN8zHTAXOnQR9D3b7usW.jpg', // X-Men: Evolution
  '105524': '/by2GTFpd2BQ5uJxWPlfcmfrNrfB.jpg', // Las aventuras de Jackie Chan
  '82661': '/468mmhMd21pY4Yx0S0woqeEcxtL.jpg', // Las chicas superpoderosas
  // Películas
  '44242': '/aqfeqtqnuCk2zCG7QxVkvm7kf1O.jpg', // Los infiltrados
  // Animes
  '724': '/onCLyCOgszTIyyVs2XKYSkKPOPG.jpg', // Dragon Ball
  '7674': '/AsfCVSHnFnUnbepLucvIB1N30Il.jpg', // Fairy Tail
};

/** La portada corregida de esa obra, si es una de las cambiadas. */
export function portadaCorregida(id: number): string | undefined {
  const ruta = PORTADAS[String(id)];
  return ruta ? `https://image.tmdb.org/t/p/w500${ruta}` : undefined;
}
