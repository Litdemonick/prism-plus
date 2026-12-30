// Las extensiones en vivo cuando el sitio cambia de servidores: una señal
// nueva tiene que llegar y abrir, venga de donde venga. Sin internet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const CryptoJS = createRequire(import.meta.url)('crypto-js');
const b64 = (s) => Buffer.from(s).toString('base64');
const LISTA = '#EXTM3U\n#EXT-X-TARGETDURATION:6\n';

function abrir(cual, paginas) {
  const pedidos = [];
  const ctx = {
    Extension: class {},
    CryptoJS,
    console,
    sendMessage: async (_, datos) => {
      const [url] = JSON.parse(datos);
      pedidos.push(url);
      const r = paginas[url];
      if (r === undefined) throw new Error('404 ' + url);
      return r;
    },
  };
  const codigo = readFileSync(new URL(`../dist/${cual}.js`, import.meta.url), 'utf8')
    .replace('export default class', 'globalThis.Adaptador = class');
  runInNewContext(codigo, ctx);
  return { ext: new ctx.Adaptador(), pedidos };
}
const limpio = (x) => JSON.parse(JSON.stringify(x));

for (const cual of ['futbollibre', 'tudeporte']) {
  const resolver = async (paginas, url = 'https://nuevo.example/p') => {
    const { ext, pedidos } = abrir(cual, paginas);
    return { r: limpio(await ext.resolveSignal(b64(url))), pedidos };
  };

  test(`${cual}: un servidor nuevo, con el vídeo a la vista`, async () => {
    const { r } = await resolver({
      'https://nuevo.example/p': '<script>var s="https:\\/\\/cdn.example\\/a.m3u8?t=1"</script>',
      'https://cdn.example/a.m3u8?t=1': LISTA,
    });
    assert.equal(r[0].url, 'https://cdn.example/a.m3u8?t=1');
  });
  test(`${cual}: con el vídeo en una página dentro de otra`, async () => {
    const { r } = await resolver({
      'https://nuevo.example/p': '<iframe src="/anuncio"></iframe><iframe src="//otro.example/x"></iframe>',
      'https://nuevo.example/anuncio': '<p>nada</p>',
      'https://otro.example/x': 'playbackURL = "https://cdn.example/b.m3u8"',
      'https://cdn.example/b.m3u8': LISTA,
    });
    assert.equal(r[0].url, 'https://cdn.example/b.m3u8');
    assert.match(r[0].headers.Referer, /^https:\/\/otro\.example\//);
  });
  test(`${cual}: una dirección que no carga no se da por buena`, async () => {
    const { r } = await resolver({
      'https://nuevo.example/p': '"https://caido.example/a.m3u8" "https://cdn.example/c.m3u8"',
      'https://cdn.example/c.m3u8': LISTA,
    });
    assert.equal(r[0].url, 'https://cdn.example/c.m3u8');
    const otra = await resolver({ 'https://nuevo.example/p': '"https://caido.example/a.m3u8"' });
    assert.deepEqual(otra.r, []);
  });
  test(`${cual}: páginas que se llaman entre sí no dan vueltas`, async () => {
    const { r, pedidos } = await resolver({
      'https://nuevo.example/p': '<iframe src="/q"></iframe>',
      'https://nuevo.example/q': '<iframe src="/p"></iframe>',
    });
    assert.deepEqual(r, []);
    assert.equal(pedidos.length, 2);
  });
}

test('futbollibre: una señal con otra forma de enlace también llega', async () => {
  const { ext } = abrir('futbollibre', {
    'https://api.wqxag.com/diaries.json': JSON.stringify({
      data: [{
        id: 7,
        attributes: {
          diary_description: 'Uno vs Dos', diary_hour: '20:00:00', date_diary: '2026-12-29',
          embeds: { data: [
            { attributes: { embed_name: 'A', embed_iframe: '/embed/eventos.html?r=' + b64('https://a.example/1') } },
            { attributes: { embed_name: '', embed_iframe: 'https://nuevo.example/p' } },
          ] },
        },
      }],
    }),
  });
  const [e] = limpio(await ext.schedule());
  assert.deepEqual(e.signals, [
    { id: b64('https://a.example/1'), label: 'A' },
    { id: b64('https://nuevo.example/p'), label: 'Señal 2' },
  ]);
});

test('tudeporte: el mismo partido con dos nombres es uno, con todas sus señales', async () => {
  const f = (title, link, time = '20:00') => ({ category: 'NBA', title, link, time, date: '2026-12-29', status: 'pronto' });
  const { ext } = abrir('tudeporte', {
    'https://tudeporte.lat/agenda.json': JSON.stringify([
      f('NBA: Bucks vs Thunder', '/iframe.html?iframe=' + encodeURIComponent('https://a.example/1')),
      f('NBA: Oklahoma City Thunder vs Milwaukee Bucks', '/iframe.html?iframe=' + encodeURIComponent('https://b.example/2')),
      f('NBA: Oklahoma City Thunder vs Milwaukee Bucks', 'https://nuevo.example/p'),
      f('NBA: Bucks vs Thunder', '/iframe.html?iframe=' + encodeURIComponent('https://c.example/3'), '23:00'),
    ]),
  });
  const l = limpio(await ext.schedule());
  assert.deepEqual(l.map((e) => e.signals.length), [3, 1]);
  assert.deepEqual(l[0].signals.map((s) => s.label), ['Señal 1', 'Señal 2', 'Señal 3']);
  assert.equal(l[0].title, 'NBA: Oklahoma City Thunder vs Milwaukee Bucks');
});
