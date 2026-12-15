/* WAV-Parser (PCM 8/16/24/32 Bit, IEEE-Float 32/64 Bit, WAVE_FORMAT_EXTENSIBLE).
 * Läuft im Web Worker und in Node (Tests). Liefert Float32-Kanäle. */
(function (root) {
  'use strict';

  function fourCC(view, off) {
    return String.fromCharCode(view.getUint8(off), view.getUint8(off + 1),
      view.getUint8(off + 2), view.getUint8(off + 3));
  }

  function parseWav(arrayBuffer) {
    var view = new DataView(arrayBuffer);
    if (view.byteLength < 44 || fourCC(view, 0) !== 'RIFF' || fourCC(view, 8) !== 'WAVE') {
      throw new Error('Keine gültige WAV-Datei.');
    }
    var pos = 12, fmt = null, dataOff = -1, dataLen = 0;
    while (pos + 8 <= view.byteLength) {
      var id = fourCC(view, pos);
      var size = view.getUint32(pos + 4, true);
      var body = pos + 8;
      if (id === 'fmt ') {
        fmt = {
          tag: view.getUint16(body, true),
          channels: view.getUint16(body + 2, true),
          sampleRate: view.getUint32(body + 4, true),
          bits: view.getUint16(body + 14, true)
        };
        if (fmt.tag === 0xFFFE && size >= 26) fmt.tag = view.getUint16(body + 24, true);
      } else if (id === 'data') {
        dataOff = body;
        // Streaming-WAVs können 0 oder 0xFFFFFFFF als Länge enthalten.
        dataLen = Math.min(size, view.byteLength - body);
        if (size === 0 || size === 0xFFFFFFFF) dataLen = view.byteLength - body;
        break;
      }
      pos = body + size + (size & 1);
    }
    if (!fmt) throw new Error('fmt-Block fehlt.');
    if (dataOff < 0) throw new Error('data-Block fehlt.');
    if (fmt.channels < 1) throw new Error('Ungültige Kanalzahl.');

    var isFloat = fmt.tag === 3, isPcm = fmt.tag === 1;
    if (!isFloat && !isPcm) throw new Error('Nicht unterstütztes WAV-Format (Code ' + fmt.tag + ').');
    var bytes = fmt.bits >> 3;
    var okPcm = isPcm && (bytes === 1 || bytes === 2 || bytes === 3 || bytes === 4);
    var okFloat = isFloat && (bytes === 4 || bytes === 8);
    if (!okPcm && !okFloat) throw new Error('Nicht unterstützte Bittiefe: ' + fmt.bits);

    var frames = Math.floor(dataLen / (bytes * fmt.channels));
    var chans = [];
    for (var c = 0; c < fmt.channels; c++) chans.push(new Float32Array(frames));
    var stride = bytes * fmt.channels;
    for (var c2 = 0; c2 < fmt.channels; c2++) {
      var out = chans[c2];
      var p = dataOff + c2 * bytes;
      for (var i = 0; i < frames; i++, p += stride) {
        var v;
        if (isFloat) v = bytes === 4 ? view.getFloat32(p, true) : view.getFloat64(p, true);
        else if (bytes === 2) v = view.getInt16(p, true) / 32768;
        else if (bytes === 1) v = (view.getUint8(p) - 128) / 128;
        else if (bytes === 3) {
          var s = view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getInt8(p + 2) << 16);
          v = s / 8388608;
        } else v = view.getInt32(p, true) / 2147483648;
        out[i] = v;
      }
    }
    return { sampleRate: fmt.sampleRate, channels: chans, frames: frames };
  }

  var MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

  /** Lineares Resampling (nur für Raten, die MP3 nicht kennt, z. B. 88,2/96 kHz). */
  function resample(data, from, to) {
    if (from === to) return data;
    var ratio = from / to;
    var n = Math.floor(data.length / ratio);
    var out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var t = i * ratio, i0 = Math.floor(t), f = t - i0;
      var a = data[i0], b = i0 + 1 < data.length ? data[i0 + 1] : a;
      out[i] = a + (b - a) * f;
    }
    return out;
  }

  function pickTargetRate(rate) {
    if (MP3_RATES.indexOf(rate) >= 0) return rate;
    if (rate % 11025 === 0) return 44100;
    return 48000;
  }

  /** Auf max. 2 Kanäle bringen (Mehrkanal: Mischung in L/R). */
  function toStereoOrMono(chans) {
    if (chans.length <= 2) return chans;
    var n = chans[0].length, L = new Float32Array(n), R = new Float32Array(n);
    for (var c = 0; c < chans.length; c++) {
      var dst = c % 2 === 0 ? L : R;
      for (var i = 0; i < n; i++) dst[i] += chans[c][i];
    }
    var k = 2 / chans.length;
    for (var j = 0; j < n; j++) { L[j] *= k; R[j] *= k; }
    return [L, R];
  }

  function floatToInt16(f) {
    var o = new Int16Array(f.length);
    for (var i = 0; i < f.length; i++) {
      var s = f[i];
      s = s < -1 ? -1 : s > 1 ? 1 : s;
      o[i] = s < 0 ? s * 32768 : s * 32767;
    }
    return o;
  }

  var api = { parseWav: parseWav, resample: resample, pickTargetRate: pickTargetRate,
    toStereoOrMono: toStereoOrMono, floatToInt16: floatToInt16 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WavTools = api;
})(typeof self !== 'undefined' ? self : this);
