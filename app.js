(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var items = [], busy = false, seq = 0;
  var worker = null;

  // ---- Service Worker / Offline-Status ----
  var statusEl = $('status');
  function setStatus(t, ok) { statusEl.textContent = t; statusEl.classList.toggle('ready', !!ok); }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () { setStatus('Offline bereit', true); })
      .catch(function () { setStatus('Offline nicht verfügbar'); });
  } else setStatus('Offline nicht verfügbar');

  // ---- Hilfsfunktionen ----
  function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function fmtTime(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function mp3Name(n) { return n.replace(/\.[^.]+$/, '') + '.mp3'; }
  function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  function isWav(f) { return /\.wave?$/i.test(f.name) || /wav/i.test(f.type); }
  function decodeCompressed(buf) {
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new Ctx(2, 1, 44100);
    return new Promise(function (res, rej) { ctx.decodeAudioData(buf, res, rej); });
  }

  function getWorker() {
    if (worker) return worker;
    worker = new Worker('worker.js');
    worker.onmessage = onMsg;
    worker.onerror = function () { finishCurrent({ error: 'Worker-Fehler.' }); };
    return worker;
  }

  // ---- Liste ----
  function render() {
    var ul = $('list'); ul.innerHTML = '';
    items.forEach(function (it) {
      var li = document.createElement('li');
      li.className = it.state;
      var meta = fmtSize(it.file.size);
      if (it.state === 'done') meta = 'MP3 · ' + fmtSize(it.blob.size) + ' · ' + fmtTime(it.info.seconds) + ' · ' + it.info.rate + ' Hz';
      if (it.state === 'error') meta = it.error;
      if (it.state === 'working') meta = 'Wird umgewandelt … ' + Math.round(it.progress * 100) + ' %';
      li.innerHTML = '<div class="row"><span class="name">' + esc(it.state === 'done' ? mp3Name(it.file.name) : it.file.name) +
        '</span></div><div class="meta">' + esc(meta) + '</div><div class="bar"><i style="width:' +
        Math.round((it.state === 'done' ? 1 : it.progress) * 100) + '%"></i></div>';
      var row = li.firstChild;
      if (it.state === 'done') {
        var a = document.createElement('a');
        a.className = 'dl'; a.textContent = 'Laden';
        a.href = it.url; a.download = mp3Name(it.file.name);
        if (canShareFiles(it)) {
          var sh = document.createElement('button');
          sh.className = 'dl share'; sh.textContent = 'Teilen';
          sh.onclick = function () { share(it); };
          row.appendChild(sh);
        }
        row.appendChild(a);
      }
      if (!busy) {
        var rm = document.createElement('button');
        rm.className = 'rm'; rm.textContent = '✕'; rm.setAttribute('aria-label', 'Entfernen');
        rm.onclick = function () { remove(it); };
        row.appendChild(rm);
      }
      ul.appendChild(li);
    });
    var pending = items.some(function (i) { return i.state === 'queued' || i.state === 'error'; });
    var done = items.filter(function (i) { return i.state === 'done'; }).length;
    $('convert').disabled = busy || !items.some(function (i) { return i.state === 'queued'; });
    $('convert').textContent = busy ? 'Wandle um …' : 'In MP3 umwandeln';
    $('all').hidden = done < 2;
    $('clear').hidden = !items.length || busy;
    void pending;
  }

  function mp3File(it) { return new File([it.blob], mp3Name(it.file.name), { type: 'audio/mpeg' }); }
  function canShareFiles(it) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [mp3File(it)] })); }
    catch (e) { return false; }
  }
  // Teilen-Menü (AirDrop, „In Dateien sichern“, andere Apps). Abbruch durch den Nutzer ist kein Fehler.
  function share(it) {
    navigator.share({ files: [mp3File(it)] }).catch(function () {});
  }
  function remove(it) {
    if (it.url) URL.revokeObjectURL(it.url);
    items.splice(items.indexOf(it), 1); render();
  }

  function addFiles(list) {
    Array.prototype.forEach.call(list, function (f) {
      if (!/\.(wav|wave|m4a|mp4|aac)$/i.test(f.name) && !/wav|mp4|m4a|aac/i.test(f.type)) return;
      items.push({ id: ++seq, file: f, state: 'queued', progress: 0 });
    });
    render();
  }

  // ---- Konvertierung (sequenziell, im Worker) ----
  function next() {
    var it = items.filter(function (i) { return i.state === 'queued'; })[0];
    if (!it) { busy = false; render(); return; }
    busy = true; it.state = 'working'; render();
    it.file.arrayBuffer().then(function (buf) {
      if (isWav(it.file)) {
        getWorker().postMessage({ id: it.id, buffer: buf, bitrate: +$('bitrate').value }, [buf]);
        return;
      }
      // M4A/AAC: vom System-Decoder (Web Audio) dekodieren, PCM an den Worker geben.
      return decodeCompressed(buf).then(function (ab) {
        var chans = [], transfer = [];
        for (var c = 0; c < ab.numberOfChannels; c++) {
          var d = ab.getChannelData(c).slice(); chans.push(d); transfer.push(d.buffer);
        }
        getWorker().postMessage({ id: it.id, channels: chans, sampleRate: ab.sampleRate, bitrate: +$('bitrate').value }, transfer);
      });
    }).catch(function () { finishCurrent({ id: it.id, error: 'Datei konnte nicht gelesen oder dekodiert werden.' }); });
  }
  function finishCurrent(m) {
    var it = items.filter(function (i) { return i.state === 'working'; })[0];
    if (it) { it.state = 'error'; it.error = m.error; }
    next();
  }
  function onMsg(e) {
    var m = e.data;
    var it = items.filter(function (i) { return i.id === m.id; })[0];
    if (!it) { return; }
    if (m.error) { it.state = 'error'; it.error = m.error; next(); return; }
    if (m.blob) {
      it.state = 'done'; it.blob = m.blob; it.info = m.info; it.url = URL.createObjectURL(m.blob);
      next(); return;
    }
    it.progress = m.progress;
    var li = $('list').children[items.indexOf(it)];
    if (li) { li.querySelector('.bar i').style.width = Math.round(m.progress * 100) + '%'; li.querySelector('.meta').textContent = 'Wird umgewandelt … ' + Math.round(m.progress * 100) + ' %'; }
  }

  // ---- Events ----
  $('file').addEventListener('change', function (e) { addFiles(e.target.files); e.target.value = ''; });
  $('convert').onclick = next;
  $('clear').onclick = function () { items.forEach(function (i) { i.url && URL.revokeObjectURL(i.url); }); items = []; render(); };
  $('all').onclick = function () {
    var done = items.filter(function (i) { return i.state === 'done'; });
    done.forEach(function (it, n) {
      setTimeout(function () {
        var a = document.createElement('a'); a.href = it.url; a.download = mp3Name(it.file.name);
        document.body.appendChild(a); a.click(); a.remove();
      }, n * 700);
    });
  };
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { addFiles(e.dataTransfer.files); });

  // ---- Tempo-Rechner: Original-BPM = 100 %, Ergebnis = einzustellender Prozentwert ----
  function num(v) { return parseFloat(String(v).replace(',', '.')); }
  function fmt(n, d) { return n.toFixed(d).replace('.', ','); }
  function tempo() {
    var o = num($('bpm-orig').value), t = num($('bpm-target').value);
    var out = $('tempo-out'), diff = $('tempo-diff');
    if (!(o > 0) || !(t > 0)) { out.textContent = '–'; diff.textContent = ''; return; }
    var pct = t / o * 100, d = pct - 100;
    out.textContent = fmt(pct, 2) + ' %';
    diff.textContent = Math.abs(d) < 0.005 ? 'Unverändert' : (d > 0 ? '+' : '−') + fmt(Math.abs(d), 2) + ' % ' + (d > 0 ? 'schneller' : 'langsamer');
  }
  ['bpm-orig', 'bpm-target'].forEach(function (id) { $(id).addEventListener('input', tempo); });
  try { ['bpm-orig', 'bpm-target'].forEach(function (id) { var v = localStorage.getItem(id); if (v) $(id).value = v; }); } catch (e) {}
  ['bpm-orig', 'bpm-target'].forEach(function (id) {
    $(id).addEventListener('input', function () { try { localStorage.setItem(id, $(id).value); } catch (e) {} });
  });
  tempo();
  render();
})();
