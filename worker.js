/* Web Worker: WAV -> MP3 (lamejs). Alles lokal, kein Netzwerk. */
importScripts('vendor/lame.min.js', 'wav.js');

self.onmessage = function (e) {
  var m = e.data;
  try {
    var wav = m.channels ? { sampleRate: m.sampleRate, channels: m.channels, frames: m.channels[0].length } : WavTools.parseWav(m.buffer);
    if (wav.frames === 0) throw new Error('Die Datei enthält keine Audiodaten.');
    var rate = WavTools.pickTargetRate(wav.sampleRate);
    var chans = WavTools.toStereoOrMono(wav.channels).map(function (c) {
      return WavTools.floatToInt16(WavTools.resample(c, wav.sampleRate, rate));
    });
    var enc = new lamejs.Mp3Encoder(chans.length, rate, m.bitrate);
    var total = chans[0].length, block = 1152 * 16, parts = [], size = 0;
    for (var i = 0; i < total; i += block) {
      var l = chans[0].subarray(i, i + block);
      var buf = chans.length === 2 ? enc.encodeBuffer(l, chans[1].subarray(i, i + block)) : enc.encodeBuffer(l);
      if (buf.length) { parts.push(new Int8Array(buf)); size += buf.length; }
      if ((i / block) % 8 === 0) self.postMessage({ id: m.id, progress: i / total });
    }
    var end = enc.flush();
    if (end.length) parts.push(new Int8Array(end));
    self.postMessage({ id: m.id, progress: 1, blob: new Blob(parts, { type: 'audio/mpeg' }),
      info: { rate: rate, channels: chans.length, seconds: total / rate } });
  } catch (err) {
    self.postMessage({ id: m.id, error: err && err.message ? err.message : String(err) });
  }
};
