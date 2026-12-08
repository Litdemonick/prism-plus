import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { comprobarLectura, muestraDeCapitulos } from './comprobar-lectura.mjs';

const codigo = readFileSync(new URL('../dist/tumangaonline.js', import.meta.url), 'utf8')
  .replace('export default class', 'globalThis.Adaptador = class');
async function paginas(html) {
  const ctx = { Extension: class {}, sendMessage: async () => JSON.stringify(html) };
  runInNewContext(codigo, ctx);
  const resultado = await new ctx.Adaptador().watch('/view_uploads/1075086');
  return JSON.parse(JSON.stringify(resultado));
}

test('TMO reconoce proxy actual y conserva query y orden, sin preloads ni portadas', async () => {
  const r = await paginas(`<link rel="preload" href="https://zonatmo.org/i/2?v=2">
    <img class="cover" src="https://zonatmo.org/covers/obra.jpg">
    <img class="reader-image" src="https://zonatmo.org/i/1?v=1&amp;x=2">
    <img src='/i/2?v=2' class='reader-image'>
    <img src='/i/2?v=2'>`);
  assert.deepEqual(r.urls, ['https://zonatmo.org/i/1?v=1&x=2', 'https://zonatmo.org/i/2?v=2']);
  assert.equal(r.headers.Referer, 'https://zonatmo.org/');
});
test('TMO mantiene los servidores antiguos, incluido puerto', async () => {
  const urls = ['https://storage.zonatmo.org/chapters/a/01.webp', 'https://storage2.zonatmo.org:8091/chapters/a/02.jpg'];
  assert.deepEqual((await paginas(urls.map((u) => `<img src="${u}">`).join(''))).urls, urls);
});
test('TMO usa carga diferida y clase de lector ante cambio de CDN', async () => {
  const r = await paginas(`<img src="data:image/gif;base64,a" data-src="//nuevo.example/01" class="reader-image extra">
    <script>const anuncio = '<img src="https://zonatmo.org/i/no">';</script>
    <!-- <img src="https://zonatmo.org/i/no2"> -->
    <img src="https://anuncio.example/ad.jpg">`);
  assert.deepEqual(r.urls, ['https://nuevo.example/01']);
});
test('TMO no inventa páginas en respuestas vacías o bloqueadas', async () => {
  assert.deepEqual((await paginas('<title>Just a moment</title>')).urls, []);
});
for (const r of [null, {}, { urls: [] }, { urls: [''] }, { urls: [null] }, { urls: ['javascript:alert(1)'] }, { content: ['texto'] }]) {
  test(`Manga rechaza resultado inválido ${JSON.stringify(r)}`, () => assert.equal(comprobarLectura(r, 'manga').ok, false));
}
test('Manga acepta imágenes sin sufijo de archivo', () => {
  assert.equal(comprobarLectura({ urls: ['https://zonatmo.org/i/1?v=2'] }, 'manga').ok, true);
});
test('Novelas rechazan vacío y tipo equivocado, aceptan párrafos', () => {
  for (const r of [null, {}, { content: [] }, { content: ['  '] }, { content: [1] }, { urls: ['https://a.test/1'] }]) {
    assert.equal(comprobarLectura(r, 'fikushon').ok, false);
  }
  assert.equal(comprobarLectura({ content: ['Texto del capítulo'] }, 'fikushon').ok, true);
});
test('Mixtas resuelven lectura por respuesta y no convierten vídeo en lectura', () => {
  assert.equal(comprobarLectura({ urls: [] }, 'mixed').ok, false);
  assert.equal(comprobarLectura({}, 'mixedReading').ok, false);
  assert.equal(comprobarLectura({ content: ['Texto'] }, 'mixedReading').ok, true);
  assert.equal(comprobarLectura({ url: 'https://a.test/video' }, 'bangumi'), null);
});
test('Muestreo cubre primero, medio y último sin repetir ni inventar capítulos', () => {
  assert.deepEqual(muestraDeCapitulos([]), []);
  assert.deepEqual(muestraDeCapitulos([{ url: 'a' }]), [{ url: 'a' }]);
  assert.deepEqual(muestraDeCapitulos(['a','b','c','d','e'].map(url => ({url}))).map(c => c.url), ['a','c','e']);
});
