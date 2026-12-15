// E2E: lokalen Server starten, WAV konvertieren, dann offline neu laden. Aufruf: node tests/e2e.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(root, q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => e ? (r.writeHead(404), r.end()) : (r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }), r.end(d)));
});
function wav() {
  const rate = 44100, n = rate * 2, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const v = Math.round(Math.sin(i / 20) * 12000); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
(async () => {
  await new Promise(r => srv.listen(8123, r));
  const br = await chromium.launch(); const ctx = await br.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = d => { window.__shared = d.files[0].name; return Promise.resolve(); }; });
  await p.goto('http://localhost:8123/'); await p.waitForSelector('#status.ready');
  await ctx.setOffline(true); await p.reload(); await p.waitForSelector('#drop');
  console.log('Offline-Reload ok');
  await p.fill('#bpm-orig', '112'); await p.fill('#bpm-target', '114');
  if ((await p.textContent('#tempo-out')) !== '101,79 %') throw new Error('Tempo-Rechner: ' + await p.textContent('#tempo-out'));
  await p.fill('#bpm-target', '100,8');
  if ((await p.textContent('#tempo-out')) !== '90,00 %') throw new Error('Tempo-Rechner Komma');
  console.log('Tempo-Rechner ok');
  await p.setInputFiles('#file', { name: 'test.wav', mimeType: 'audio/wav', buffer: wav() });
  await p.click('#convert'); await p.waitForSelector('li.done .dl', { timeout: 20000 });
  const dl = await Promise.all([p.waitForEvent('download'), p.click('li.done a.dl')]);
  await p.click('li.done .share'); 
  if (await p.evaluate(() => window.__shared) !== 'test.mp3') throw new Error('Teilen fehlgeschlagen');
  console.log('Teilen-Button ok');
  await p.setInputFiles('#file', { name: 'song.m4a', mimeType: 'audio/mp4', buffer: wav() });
  await p.click('#convert'); await p.waitForSelector('li.done:nth-child(2) .dl', { timeout: 20000 });
  console.log('Dekodier-Pfad (m4a) ok');
  const out = '/tmp/claude-0/s/316876505525/scratchpad/out.mp3'; await dl[0].saveAs(out);
  const buf = fs.readFileSync(out); console.log('MP3', dl[0].suggestedFilename(), buf.length, 'Byte');
  if (buf.length < 10000 || !(buf[0] === 0xFF || buf.slice(0, 3).toString() === 'ID3')) throw new Error('MP3 ungültig');
  await p.screenshot({ path: '/tmp/claude-0/s/316876505525/scratchpad/shot.png' });
  if (errs.length) throw new Error(errs.join(';'));
  console.log('E2E bestanden'); await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
