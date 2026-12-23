// ─── Lector de protobuf, sin esquema ────────────────────────────────────────
//
// La API de MANGA Plus solo contesta en protobuf (binario): con `format=json`
// responde 403 (medido el 2026-12-23). Acá se lee el formato a mano, sin
// librerías: el motor de PrismHub (QuickJS) no trae `Buffer` ni garantiza
// `TextDecoder`, así que también el base64 y el UTF-8 van a mano.
//
// Un mensaje se lee como un mapa «número de campo → valores». Un mismo campo
// puede repetirse (listas). Los submensajes y los textos llegan igual en el
// cable (bytes con largo); quien lee decide cómo interpretarlos con
// `mensaje()` o `texto()`. Los números de campo de cada mensaje salen del
// propio código de la web (`app.*.js`, funciones `decode`), anotados en
// `api.ts`.

/** Un mensaje leído: por cada campo, sus valores en orden. */
export type Mensaje = Map<number, Array<number | Uint8Array>>;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_VALOR: Record<string, number> = {};
for (let i = 0; i < B64.length; i++) B64_VALOR[B64[i]] = i;

/** base64 → bytes. */
export function desdeBase64(b64: string): Uint8Array {
  const limpio = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const largo = Math.floor((limpio.length * 3) / 4);
  const salida = new Uint8Array(largo);
  let j = 0;
  for (let i = 0; i < limpio.length; i += 4) {
    const a = B64_VALOR[limpio[i]] ?? 0;
    const b = B64_VALOR[limpio[i + 1]] ?? 0;
    const c = B64_VALOR[limpio[i + 2]] ?? 0;
    const d = B64_VALOR[limpio[i + 3]] ?? 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (j < largo) salida[j++] = (n >> 16) & 0xff;
    if (j < largo) salida[j++] = (n >> 8) & 0xff;
    if (j < largo) salida[j++] = n & 0xff;
  }
  return salida;
}

/** bytes UTF-8 → texto. */
export function utf8(bytes: Uint8Array): string {
  let s = '';
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i++];
    let cp: number;
    if (b < 0x80) cp = b;
    else if (b >= 0xf0) {
      cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    } else if (b >= 0xe0) {
      cp = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    } else {
      cp = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    }
    s += String.fromCodePoint(cp);
  }
  return s;
}

/** Lee un mensaje entero. */
export function leer(bytes: Uint8Array): Mensaje {
  const m: Mensaje = new Map();
  let p = 0;
  const varint = (): number => {
    // Hasta 2^53: los números de la API (ids, fechas, contadores) entran.
    let r = 0;
    let mult = 1;
    for (;;) {
      if (p >= bytes.length) throw new Error('protobuf cortado');
      const b = bytes[p++];
      r += (b & 0x7f) * mult;
      if (!(b & 0x80)) return r;
      mult *= 128;
    }
  };
  const poner = (campo: number, valor: number | Uint8Array) => {
    const lista = m.get(campo);
    if (lista) lista.push(valor);
    else m.set(campo, [valor]);
  };
  while (p < bytes.length) {
    const tag = varint();
    const campo = Math.floor(tag / 8);
    const tipo = tag & 7;
    if (tipo === 0) poner(campo, varint());
    else if (tipo === 2) {
      const largo = varint();
      poner(campo, bytes.subarray(p, p + largo));
      p += largo;
    } else if (tipo === 5) p += 4; // ningún campo que se use es de 32 bits fijos
    else if (tipo === 1) p += 8;
    else throw new Error(`protobuf: tipo ${tipo} desconocido`);
  }
  return m;
}

// ── Atajos para leer campos ────────────────────────────────────────────────

/** El submensaje del campo (el primero), o null. */
export function mensaje(m: Mensaje | null, campo: number): Mensaje | null {
  const v = m?.get(campo)?.[0];
  return v instanceof Uint8Array ? leer(v) : null;
}

/** Todos los submensajes de un campo repetido. */
export function mensajes(m: Mensaje | null, campo: number): Mensaje[] {
  return (m?.get(campo) ?? [])
    .filter((v): v is Uint8Array => v instanceof Uint8Array)
    .map(leer);
}

/** El texto del campo, o ''. */
export function texto(m: Mensaje | null, campo: number): string {
  const v = m?.get(campo)?.[0];
  return v instanceof Uint8Array ? utf8(v) : '';
}

/** El número del campo, o el valor por defecto de protobuf (0). */
export function numero(m: Mensaje | null, campo: number): number {
  const v = m?.get(campo)?.[0];
  return typeof v === 'number' ? v : 0;
}
