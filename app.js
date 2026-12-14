/* Editor shell: template list, preview, controls, PNG export. */
(function () {
  var qs = new URLSearchParams(location.search);
  var SHOT = qs.has('shot');

  window.ASSETS = {};
  window.MC = {};

  /* Real Minecraft art from the game files. Pages without them fall back
     to the flat colours in templates.js. */
  var MC_FILES = [
    'ascii', 'grass_block_top', 'grass_block_side', 'dirt', 'stone', 'oak_planks',
    'cobblestone', 'diamond_block', 'gold_block', 'emerald_block', 'netherite_block',
    'redstone_block', 'amethyst_block', 'diamond_sword', 'iron_sword', 'golden_sword',
    'netherite_sword', 'trident', 'steve', 'alex', 'ari', 'kai'
  ];
  var mcLeft = MC_FILES.length;
  MC_FILES.forEach(function (name) {
    var im = new Image();
    im.onload = function () {
      window.MC[name] = im;
      mcLeft--;
      if (mcLeft === 0 && window.mcFontBuild) window.mcFontBuild();
    };
    im.onerror = function () {
      mcLeft--;
      if (mcLeft === 0 && window.mcFontBuild) window.mcFontBuild();
    };
    im.src = 'assets/mc/' + name + '.png';
  });

  var canvas = document.getElementById('canvas');
  var ctx = canvas.getContext('2d');
  var templatesEl = document.getElementById('templates');
  var controlsEl = document.getElementById('controls');
  var scrub = document.getElementById('scrub');
  var timecode = document.getElementById('timecode');
  var playBtn = document.getElementById('playBtn');
  var sizeSel = document.getElementById('sizeSel');
  var fpsSel = document.getElementById('fpsSel');
  var guidesBox = document.getElementById('guidesBox');
  var progress = document.getElementById('progress');
  var progressFill = document.getElementById('progressFill');
  var progressLabel = document.getElementById('progressLabel');
  var exportBtn = document.getElementById('exportBtn');
  var frameBtn = document.getElementById('frameBtn');
  var cancelBtn = document.getElementById('cancelBtn');

  var state = {
    id: TEMPLATES[0].id,
    params: {},
    w: 1920,
    h: 1080,
    fps: 30,
    time: 0,
    playing: false,
    exporting: false,
    cancel: false
  };

  TEMPLATES.forEach(function (tpl) {
    var obj = {};
    tpl.fields.forEach(function (f) { obj[f.key] = f.value; });
    state.params[tpl.id] = obj;
  });

  function tpl() {
    for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].id === state.id) return TEMPLATES[i];
    return TEMPLATES[0];
  }

  /* ---------- drawing ---------- */

  function drawFrame(c, time, w, h) {
    var t = tpl();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    var fit = Math.min(w / STAGE_W, h / STAGE_H);
    c.save();
    c.translate((w - STAGE_W * fit) / 2, (h - STAGE_H * fit) / 2);
    c.scale(fit, fit);
    try {
      t.draw(c, time, state.params[t.id], t.duration);
    } catch (err) {
      c.restore();
      drawError(c, err, w, h);
      console.error(err);
      return;
    }
    c.restore();
  }

  function drawError(c, err, w, h) {
    c.save();
    c.fillStyle = 'rgba(255,0,60,0.92)';
    c.fillRect(40, 40, w - 80, 150);
    c.fillStyle = '#fff';
    c.font = '26px Consolas, monospace';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillText('Template error: ' + (err && err.message ? err.message : String(err)), 60, 62);
    c.restore();
  }

  function drawGuides(c, w, h) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.strokeStyle = 'rgba(124,92,255,0.55)';
    c.lineWidth = 1;
    c.setLineDash([8, 8]);
    var m = 0.05;
    c.strokeRect(w * m, h * m, w * (1 - 2 * m), h * (1 - 2 * m));
    c.beginPath();
    c.moveTo(w / 2, 0); c.lineTo(w / 2, h);
    c.moveTo(0, h / 2); c.lineTo(w, h / 2);
    c.stroke();
    c.restore();
  }

  function previewSize() {
    var k = Math.min(1, 1280 / Math.max(state.w, state.h));
    return [Math.round(state.w * k), Math.round(state.h * k)];
  }

  function resizeCanvas() {
    var d = previewSize();
    if (canvas.width !== d[0] || canvas.height !== d[1]) {
      canvas.width = d[0];
      canvas.height = d[1];
    }
  }

  /* ---------- loop ---------- */

  var last = performance.now();

  function tick(now) {
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    var dur = tpl().duration;

    if (state.playing && !state.exporting) {
      state.time += dt;
      if (state.time > dur) state.time = 0;
    }

    if (!SHOT) resizeCanvas();
    drawFrame(ctx, state.time, canvas.width, canvas.height);
    if (state.guides) drawGuides(ctx, canvas.width, canvas.height);

    if (!SHOT) {
      scrub.value = String(Math.round((state.time / dur) * 999));
      timecode.textContent = state.time.toFixed(2) + ' / ' + dur.toFixed(2) + ' s';
    }
    requestAnimationFrame(tick);
  }

  /* ---------- template list ---------- */

  function buildTemplateList() {
    templatesEl.innerHTML = '';
    var groups = [];
    TEMPLATES.forEach(function (t) {
      if (groups.indexOf(t.group) === -1) groups.push(t.group);
    });
    groups.forEach(function (g) {
      var h = document.createElement('div');
      h.className = 'groupTitle';
      h.textContent = g;
      templatesEl.appendChild(h);
      TEMPLATES.filter(function (t) { return t.group === g; }).forEach(function (t) {
        var b = document.createElement('button');
        b.className = 'tplBtn' + (t.id === state.id ? ' on' : '');
        b.textContent = t.name;
        b.onclick = function () {
          state.id = t.id;
          state.time = 0;
          buildTemplateList();
          buildControls();
        };
        templatesEl.appendChild(b);
      });
    });
  }

  /* ---------- controls ---------- */

  function fieldInput(f) {
    var p = state.params[state.id];
    var wrap = document.createElement('div');
    wrap.className = 'field';
    var lab = document.createElement('label');
    lab.textContent = f.label;
    wrap.appendChild(lab);

    var el;
    if (f.type === 'textarea') {
      el = document.createElement('textarea');
      el.value = p[f.key] || '';
      el.oninput = function () { p[f.key] = el.value; };
    } else if (f.type === 'number') {
      el = document.createElement('input');
      el.type = 'number';
      el.value = p[f.key];
      el.oninput = function () { p[f.key] = Number(el.value) || 0; };
    } else if (f.type === 'color') {
      el = document.createElement('input');
      el.type = 'color';
      el.value = p[f.key] || '#ffffff';
      el.oninput = function () { p[f.key] = el.value; };
    } else if (f.type === 'select') {
      el = document.createElement('select');
      (f.options || []).forEach(function (opt) {
        var o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === p[f.key]) o.selected = true;
        el.appendChild(o);
      });
      el.onchange = function () { p[f.key] = el.value; };
    } else if (f.type === 'font') {
      el = document.createElement('select');
      FONTS.forEach(function (opt) {
        var o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === p[f.key]) o.selected = true;
        el.appendChild(o);
      });
      el.onchange = function () { p[f.key] = el.value; };
    } else if (f.type === 'image') {
      el = document.createElement('div');
      el.className = 'imgRow';
      var file = document.createElement('input');
      file.type = 'file';
      file.accept = 'image/*';
      var thumb = document.createElement('img');
      thumb.alt = '';
      var key = state.id + '_' + f.key;
      if (window.ASSETS[key]) thumb.src = window.ASSETS[key].src;
      file.onchange = function () {
        var img = file.files && file.files[0];
        if (!img) return;
        var url = URL.createObjectURL(img);
        var im = new Image();
        im.onload = function () {
          window.ASSETS[key] = im;
          thumb.src = url;
          p[f.key] = key;
        };
        im.src = url;
      };
      el.appendChild(file);
      el.appendChild(thumb);
      wrap.appendChild(el);
      return wrap;
    } else {
      el = document.createElement('input');
      el.type = 'text';
      el.value = p[f.key] || '';
      el.oninput = function () { p[f.key] = el.value; };
    }
    wrap.appendChild(el);
    return wrap;
  }

  function buildControls() {
    var t = tpl();
    controlsEl.innerHTML = '';
    var title = document.createElement('div');
    title.className = 'ctlTitle';
    title.textContent = t.name;
    var meta = document.createElement('div');
    meta.className = 'ctlMeta';
    meta.textContent = 'Length ' + t.duration + ' s';
    controlsEl.appendChild(title);
    controlsEl.appendChild(meta);

    t.fields.forEach(function (f) {
      controlsEl.appendChild(fieldInput(f));
    });

    var reset = document.createElement('button');
    reset.textContent = 'Reset fields';
    reset.onclick = function () {
      var obj = {};
      t.fields.forEach(function (f) { obj[f.key] = f.value; });
      state.params[t.id] = obj;
      buildControls();
    };
    controlsEl.appendChild(reset);

    var note = document.createElement('div');
    note.className = 'note';
    note.innerHTML =
      '<b>How to use the frames</b><br>' +
      'The zip holds numbered PNG files with a transparent background.<br>' +
      'In Premiere or Resolve: import the folder as an image sequence, then put it on a track above your video.<br>' +
      'Keep the frame rate the same as your project, or the clip will run at the wrong speed.';
    controlsEl.appendChild(note);
  }

  /* ---------- export ---------- */

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function setProgress(f, label) {
    progressFill.style.width = Math.round(f * 100) + '%';
    progressLabel.textContent = label;
  }

  function toBlob(cv) {
    return new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
  }

  function pulse() {
    return new Promise(function (res) { setTimeout(res, 0); });
  }

  async function exportFrames() {
    if (state.exporting) return;
    var t = tpl();
    var total = Math.round(t.duration * state.fps);
    var mb = Math.round((total * state.w * state.h * 0.35) / 1e6);
    if (total > 900) {
      alert('That is ' + total + ' frames. Reduce the length or the frame rate first.');
      return;
    }
    if (mb > 700 && !confirm('This can use about ' + mb + ' MB of memory in the browser. Continue?')) return;

    var off = document.createElement('canvas');
    off.width = state.w;
    off.height = state.h;
    var octx = off.getContext('2d');
    var zip = new window.ZipStore();

    state.exporting = true;
    state.cancel = false;
    exportBtn.disabled = true;
    progress.classList.add('on');
    setProgress(0, 'Rendering 0 / ' + total);

    try {
      for (var i = 0; i < total; i++) {
        if (state.cancel) break;
        drawFrame(octx, i / state.fps, state.w, state.h);
        var blob = await toBlob(off);
        if (!blob) throw new Error('Frame ' + i + ' was empty.');
        zip.add('frame_' + String(i).padStart(4, '0') + '.png', new Uint8Array(await blob.arrayBuffer()));
        setProgress((i + 1) / total, 'Rendering ' + (i + 1) + ' / ' + total);
        if (i % 2 === 0) await pulse();
      }

      if (state.cancel) {
        setProgress(0, 'Cancelled');
      } else {
        setProgress(1, 'Packing the zip');
        await pulse();
        download(zip.finish(), t.id + '_' + state.w + 'x' + state.h + '_' + state.fps + 'fps.zip');
        setProgress(1, 'Saved ' + total + ' frames');
      }
    } catch (err) {
      console.error(err);
      setProgress(0, 'Export failed: ' + err.message);
    }

    state.exporting = false;
    exportBtn.disabled = false;
    setTimeout(function () { progress.classList.remove('on'); }, 2500);
  }

  function saveFrame() {
    var off = document.createElement('canvas');
    off.width = state.w;
    off.height = state.h;
    var octx = off.getContext('2d');
    drawFrame(octx, state.time, state.w, state.h);
    off.toBlob(function (b) {
      if (b) download(b, tpl().id + '_' + Math.round(state.time * 100) + '.png');
    }, 'image/png');
  }

  /* ---------- wiring ---------- */

  playBtn.onclick = function () {
    state.playing = !state.playing;
    playBtn.textContent = state.playing ? 'Pause' : 'Play';
  };
  scrub.oninput = function () {
    state.playing = false;
    playBtn.textContent = 'Play';
    state.time = (Number(scrub.value) / 999) * tpl().duration;
  };
  sizeSel.onchange = function () {
    var parts = sizeSel.value.split('x');
    state.w = Number(parts[0]);
    state.h = Number(parts[1]);
  };
  fpsSel.onchange = function () { state.fps = Number(fpsSel.value); };
  guidesBox.onchange = function () { state.guides = guidesBox.checked; };
  exportBtn.onclick = exportFrames;
  frameBtn.onclick = saveFrame;
  cancelBtn.onclick = function () { state.cancel = true; };

  window.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); playBtn.click(); }
    if (e.code === 'ArrowRight') { state.playing = false; state.time = Math.min(tpl().duration, state.time + 1 / state.fps); }
    if (e.code === 'ArrowLeft') { state.playing = false; state.time = Math.max(0, state.time - 1 / state.fps); }
  });

  /* ---------- screenshot mode (used for checks) ---------- */

  function shotMode() {
    document.body.classList.add('shot');
    if (qs.has('w')) state.w = Number(qs.get('w')) || 1920;
    if (qs.has('h')) state.h = Number(qs.get('h')) || 1080;
    if (qs.has('t')) {
      for (var i = 0; i < TEMPLATES.length; i++) {
        if (TEMPLATES[i].id === qs.get('t')) state.id = TEMPLATES[i].id;
      }
    }
    var p = state.params[state.id];
    var t = tpl();
    t.fields.forEach(function (f) {
      if (!qs.has(f.key)) return;
      var v = qs.get(f.key);
      p[f.key] = f.type === 'number' ? Number(v) : v;
    });
    state.time = Number(qs.get('time') || 0);
    canvas.width = state.w;
    canvas.height = state.h;
    drawFrame(ctx, state.time, state.w, state.h);
  }

  buildTemplateList();
  buildControls();
  if (SHOT) {
    shotMode();
  } else {
    state.playing = true;
    playBtn.textContent = 'Pause';
  }
  requestAnimationFrame(tick);
})();
