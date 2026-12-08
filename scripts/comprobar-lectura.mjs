// Contrato común: una lista vacía también es un resultado fallido.
// Un proxy de imágenes puede usar /i/<id>, sin extensión de archivo.
export function comprobarLectura(resultado, tipo) {
  const manga = tipo === 'manga' || (tipo !== 'fikushon' && Array.isArray(resultado?.urls));
  const novela = tipo === 'fikushon' || Array.isArray(resultado?.content);
  if (manga) {
    const paginas = resultado?.urls;
    if (!Array.isArray(paginas) || paginas.length === 0) {
      return { ok: false, detalle: 'El capítulo no entregó páginas', tipo: 'manga' };
    }
    const validas = paginas.every((p) => {
      if (typeof p !== 'string' || !p.trim()) return false;
      try { const u = new URL(p); return ['http:', 'https:'].includes(u.protocol) && !!u.hostname; }
      catch { return false; }
    });
    return { ok: validas, detalle: validas ? `${paginas.length} páginas` : 'Hay direcciones de página inválidas', tipo: 'manga' };
  }
  if (novela) {
    const texto = resultado?.content;
    const ok = Array.isArray(texto) && texto.length > 0 &&
      texto.every((p) => typeof p === 'string') && texto.some((p) => p.trim());
    return { ok: !!ok, detalle: ok ? `${texto.length} párrafos` : 'El capítulo no entregó texto válido', tipo: 'fikushon' };
  }
  if (tipo === 'mixedReading') return { ok: false, detalle: 'El capítulo no entregó páginas ni texto', tipo };
  return null;
}

export function muestraDeCapitulos(capitulos) {
  const validos = capitulos.filter((c) => typeof c?.url === 'string' && c.url.trim());
  const vistos = new Set();
  return [validos[0], validos[Math.floor(validos.length / 2)], validos.at(-1)]
    .filter((c) => c && !vistos.has(c.url) && vistos.add(c.url));
}
