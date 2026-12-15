// Node-Test: WAV-Parser + MP3-Kodierung. Aufruf: node tests/wav.test.js
const assert = require('assert');
const W = require('../wav.js');
const fs = require('fs'), vm = require('vm');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../vendor/lame.min.js', 'utf8'), ctx);

function makeWav(rate, ch, secs, bits) {
  const frames = Math.floor(rate * secs), bytes = bits / 8;
  const buf = new ArrayBuffer(44 + frames * ch * bytes), v = new DataView(buf);
  const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + frames * ch * bytes, true); s(8, 'WAVE'); s(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, bits === 32 ? 3 : 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * bytes, true); v.setUint16(32, ch * bytes, true);
  v.setUint16(34, bits, true); s(36, 'data'); v.setUint32(40, frames * ch * bytes, true);
  for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) {
    const x = Math.sin(2 * Math.PI * 440 * i / rate) * 0.5, o = 44 + (i * ch + c) * bytes;
    if (bits === 16) v.setInt16(o, x * 32767, true);
    else if (bits === 24) { const n = Math.round(x * 8388607); v.setUint8(o, n & 255); v.setUint8(o + 1, (n >> 8) & 255); v.setUint8(o + 2, (n >> 16) & 255); }
    else v.setFloat32(o, x, true);
  }
  return buf;
}
for (const [rate, ch, bits] of [[44100, 2, 16], [48000, 1, 24], [96000, 2, 32], [22050, 1, 16]]) {
  const w = W.parseWav(makeWav(rate, ch, 1, bits));
  assert.strictEqual(w.sampleRate, rate); assert.strictEqual(w.channels.length, ch);
  assert.ok(Math.abs(w.channels[0][11] - 0.5 * Math.sin(2 * Math.PI * 440 * 11 / rate)) < 1e-3, 'Samplewert ' + bits);
  const tr = W.pickTargetRate(rate), chans = W.toStereoOrMono(w.channels).map(c => W.floatToInt16(W.resample(c, rate, tr)));
  const enc = new ctx.lamejs.Mp3Encoder(chans.length, tr, 128);
  let n = 0; for (let i = 0; i < chans[0].length; i += 1152) {
    const b = chans.length === 2 ? enc.encodeBuffer(chans[0].subarray(i, i + 1152), chans[1].subarray(i, i + 1152)) : enc.encodeBuffer(chans[0].subarray(i, i + 1152));
    n += b.length; }
  n += enc.flush().length;
  assert.ok(n > 10000 && n < 30000, 'MP3-Größe ' + n);
  console.log('ok', rate, ch + 'ch', bits + 'bit ->', tr, 'Hz,', n, 'Byte MP3');
}
assert.throws(() => W.parseWav(new ArrayBuffer(100)), /gültige/);
console.log('Alle Tests bestanden');
