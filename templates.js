/* Animation templates, Minecraft / YouTube gaming style.
   Every template draws on a fixed 1920 x 1080 stage. The app fits and centres
   that stage inside any output size, so 9:16 and 1:1 outputs show the same shot
   with side bars. The layouts are made for 16:9.
   A template is: { id, name, group, duration, fields[], draw(ctx, t, params, duration) }
   t is the time in seconds. Draw only what is visible at t. Never keep state. */

var STAGE_W = 1920;
var STAGE_H = 1080;

/* ---------- core helpers ---------- */

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function seg(t, a, b) { return b <= a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a), 0, 1); }

var E = {
  outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
  inCubic: function (t) { return t * t * t; },
  inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  outExpo: function (t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); },
  outQuint: function (t) { return 1 - Math.pow(1 - t, 5); },
  outBack: function (t, s) {
    s = s === undefined ? 1.70158 : s;
    var c3 = s + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
  }
};

function setFont(c, size, weight, family) {
  c.font = weight + ' ' + size + 'px ' + (family || "'Segoe UI', system-ui, sans-serif");
}

function ls(c, v) {
  if ('letterSpacing' in c) c.letterSpacing = v;
}

function rr(c, x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function fmtNum(v) { return Math.round(v).toLocaleString('en-US'); }

function hexA(hex, a) {
  var s = String(hex || '#ffffff').replace('#', '');
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  var n = parseInt(s, 16);
  if (isNaN(n)) return 'rgba(255,255,255,' + a + ')';
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function shade(hex, k) {
  var s = String(hex || '#ffffff').replace('#', '');
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  var n = parseInt(s, 16);
  if (isNaN(n)) return hex;
  var r = Math.min(255, Math.round(((n >> 16) & 255) * k));
  var g = Math.min(255, Math.round(((n >> 8) & 255) * k));
  var b = Math.min(255, Math.round((n & 255) * k));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/* ---------- pixel text ---------- */

var PX_CACHE = {};

/* ---------- Minecraft's own bitmap font ---------- */

var MCFONT = { ready: false, img: null, widths: [], tints: {} };

function mcFontBuild() {
  if (MCFONT.ready) return true;
  var img = window.MC && window.MC.ascii;
  if (!img || !img.width) return false;
  var cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  var g = cv.getContext('2d');
  g.drawImage(img, 0, 0);
  var data;
  try { data = g.getImageData(0, 0, cv.width, cv.height).data; } catch (e) { return false; }
  var widths = [];
  for (var i = 0; i < 256; i++) {
    var cx = (i % 16) * 8;
    var cy = Math.floor(i / 16) * 8;
    var w = 0;
    for (var py = 0; py < 8; py++) {
      for (var px = 0; px < 8; px++) {
        if (data[((cy + py) * cv.width + (cx + px)) * 4 + 3] > 10 && px + 1 > w) w = px + 1;
      }
    }
    widths[i] = w;
  }
  MCFONT.widths = widths;
  MCFONT.img = img;
  MCFONT.ready = true;
  return true;
}

function mcTint(color) {
  if (MCFONT.tints[color]) return MCFONT.tints[color];
  var cv = document.createElement('canvas');
  cv.width = MCFONT.img.width;
  cv.height = MCFONT.img.height;
  var g = cv.getContext('2d');
  g.drawImage(MCFONT.img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, cv.width, cv.height);
  MCFONT.tints[color] = cv;
  return cv;
}

function mcScale(height) {
  return Math.max(1, Math.round(height / 8));
}

function mcTextWidth(text, scale) {
  var w = 0;
  for (var i = 0; i < text.length; i++) {
    var code = text.charCodeAt(i);
    var adv = code === 32 ? 4 : (MCFONT.widths[code > 255 ? 63 : code] || 6);
    w += (adv + 1) * scale;
  }
  return Math.max(0, w - scale);
}

function mcPaint(c, tint, text, x, y, scale) {
  var cursor = x;
  for (var i = 0; i < text.length; i++) {
    var code = text.charCodeAt(i);
    if (code === 32) { cursor += 5 * scale; continue; }
    var idx = code < 32 || code > 255 ? 63 : code;
    c.drawImage(tint, (idx % 16) * 8, Math.floor(idx / 16) * 8, 8, 8, cursor, y, 8 * scale, 8 * scale);
    cursor += ((MCFONT.widths[idx] || 6) + 1) * scale;
  }
}

function mcTextDraw(c, text, x, y, height, color, o) {
  var scale = mcScale(height);
  var dh = 8 * scale;
  var total = mcTextWidth(text, scale);
  var dx = x - (o.align === 'center' ? total / 2 : o.align === 'right' ? total : 0);
  var dy = y - (o.baseline === 'middle' ? dh / 2 : 0);
  var base = c.globalAlpha;
  var smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;

  if (o.shadow) {
    c.globalAlpha = base * (o.shadowAlpha === undefined ? 0.6 : o.shadowAlpha);
    mcPaint(c, mcTint(o.shadowColor || '#3f3f3f'), text, dx + scale, dy + scale, scale);
    c.globalAlpha = base;
  }

  mcPaint(c, mcTint(color), text, dx, dy, scale);
  c.imageSmoothingEnabled = smooth;
  return { w: total, h: dh };
}

/* Draws blocky text. Uses the game font when the Minecraft files are present. */
function pixelText(c, text, x, y, height, color, o) {
  o = o || {};
  text = String(text);
  if (mcFontBuild()) return mcTextDraw(c, text, x, y, height, color, o);
  var res = 16;
  var scale = Math.max(1, Math.round(height / res));
  var font = o.font || "Consolas, 'Courier New', monospace";
  var weight = o.weight || 700;
  var key = color + '|' + text + '|' + scale + '|' + font + '|' + weight;
  var img = PX_CACHE[key];

  if (!img) {
    var meas = document.createElement('canvas').getContext('2d');
    meas.font = weight + ' ' + res + 'px ' + font;
    var w = Math.ceil(meas.measureText(text).width) + 6;
    img = document.createElement('canvas');
    img.width = Math.max(1, w);
    img.height = res + 8;
    var g = img.getContext('2d');
    g.font = weight + ' ' + res + 'px ' + font;
    g.fillStyle = color;
    g.textBaseline = 'top';
    g.fillText(text, 3, 3);
    PX_CACHE[key] = img;
  }

  var dw = img.width * scale;
  var dh = img.height * scale;
  var dx = x - (o.align === 'center' ? dw / 2 : o.align === 'right' ? dw : 0);
  var dy = y - (o.baseline === 'middle' ? dh / 2 : 0);
  var baseAlpha = c.globalAlpha;
  var smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;

  if (o.shadow) {
    c.globalAlpha = baseAlpha * (o.shadowAlpha === undefined ? 0.55 : o.shadowAlpha);
    pixelText(c, text, x + (o.shadowX === undefined ? 3 : o.shadowX),
      y + (o.shadowY === undefined ? 4 : o.shadowY), height,
      o.shadowColor || '#05050a', { align: o.align, baseline: o.baseline, font: font, weight: weight });
    c.globalAlpha = baseAlpha;
  }

  c.drawImage(img, dx, dy, dw, dh);
  c.imageSmoothingEnabled = smooth;
  return { w: dw, h: dh };
}

function pixelWidth(text, height, o) {
  o = o || {};
  if (mcFontBuild()) return mcTextWidth(String(text), mcScale(height));
  var res = 16;
  var scale = Math.max(1, Math.round(height / res));
  var font = o.font || "Consolas, 'Courier New', monospace";
  var weight = o.weight || 700;
  var meas = document.createElement('canvas').getContext('2d');
  meas.font = weight + ' ' + res + 'px ' + font;
  return (Math.ceil(meas.measureText(String(text)).width) + 6) * scale;
}

/* ---------- Minecraft looking parts ---------- */

/* Beveled GUI panel: hard edges, no rounding. */
function mcPanel(c, x, y, w, h, fill, edge) {
  c.fillStyle = fill || 'rgba(10,12,14,0.9)';
  c.fillRect(x, y, w, h);

  c.fillStyle = edge || 'rgba(0,0,0,0.92)';
  c.fillRect(x, y, w, 4);
  c.fillRect(x, y + h - 4, w, 4);
  c.fillRect(x, y, 4, h);
  c.fillRect(x + w - 4, y, 4, h);

  c.fillStyle = 'rgba(255,255,255,0.14)';
  c.fillRect(x + 4, y + 4, w - 8, 2);
  c.fillRect(x + 4, y + 4, 2, h - 8);

  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.fillRect(x + 4, y + h - 6, w - 8, 2);
  c.fillRect(x + w - 6, y + 4, 2, h - 8);
}

/* Segmented bar, like a game HUD bar. */
function pixelBar(c, x, y, w, h, p, color) {
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillRect(x, y, w, h);

  var fw = Math.max(0, w * clamp(p, 0, 1));
  c.fillStyle = color;
  c.fillRect(x, y, fw, h);

  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(x, y, fw, Math.max(2, h * 0.28));

  c.fillStyle = 'rgba(0,0,0,0.35)';
  for (var i = 1; i < 24; i++) c.fillRect(x + (w / 24) * i, y, 2, h);

  c.strokeStyle = 'rgba(255,255,255,0.3)';
  c.lineWidth = 2;
  c.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

/* Thick pixel square, used for icons and particles. */
function pxBlock(c, x, y, s, color, inset) {
  c.fillStyle = color;
  c.fillRect(x, y, s, s);
  if (inset) {
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.fillRect(x, y, s, Math.max(2, s * 0.18));
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(x, y + s - Math.max(2, s * 0.18), s, Math.max(2, s * 0.18));
  }
}

/* 8 x 8 pixel player face. */
function pixelFace(c, x, y, size, skin, hair) {
  var grid = [
    'HHHHHHHH',
    'HHHHHHHH',
    'HHSSSSHH',
    'HSSSSSSH',
    'SESSSSES',
    'SSSSSSSS',
    'SSMMMMSS',
    'SSSSSSSS'
  ];
  var cell = size / 8;
  var col = {
    H: hair || '#3f2d1f',
    S: skin || '#d9a06b',
    E: '#2a2a33',
    M: '#8a4b3a'
  };
  for (var ry = 0; ry < 8; ry++) {
    for (var rx = 0; rx < 8; rx++) {
      var ch = grid[ry][rx];
      c.fillStyle = col[ch] || col.S;
      c.fillRect(x + rx * cell, y + ry * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
}

var BLOCKS = {
  grass: { top: '#6ABE30', side: '#8B5A2B', bottom: '#6B4423' },
  diamond: { top: '#7BE3E8', side: '#4FC3CE', bottom: '#3AA6B0' },
  gold: { top: '#FFD95A', side: '#E8B52A', bottom: '#C99A18' },
  redstone: { top: '#F05A5A', side: '#C7323C', bottom: '#9E2530' },
  amethyst: { top: '#C08BFF', side: '#9B5CF0', bottom: '#7B42C9' },
  emerald: { top: '#5BE08B', side: '#2FB866', bottom: '#219350' }
};

/* Real 3D cube: 8 points, rotated, only the faces that look at the camera. */
function drawCube(c, cx, cy, size, rotY, rotX, style) {
  var V = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
  ];
  var cyA = Math.cos(rotY), syA = Math.sin(rotY);
  var cxA = Math.cos(rotX), sxA = Math.sin(rotX);

  function rot(v) {
    var x1 = v[0] * cyA + v[2] * syA;
    var z1 = -v[0] * syA + v[2] * cyA;
    var y1 = v[1] * cxA - z1 * sxA;
    var z2 = v[1] * sxA + z1 * cxA;
    return [x1, y1, z2];
  }

  var P = [];
  for (var i = 0; i < V.length; i++) P.push(rot(V[i]));

  var faces = [
    { i: [4, 5, 6, 7], n: [0, 0, 1], col: style.side, tex: 'front', dim: 0 },
    { i: [1, 0, 3, 2], n: [0, 0, -1], col: shade(style.side, 0.82), tex: 'back', dim: 0.2 },
    { i: [5, 1, 2, 6], n: [1, 0, 0], col: shade(style.side, 0.9), tex: 'right', dim: 0.1 },
    { i: [0, 4, 7, 3], n: [-1, 0, 0], col: shade(style.side, 0.72), tex: 'left', dim: 0.26 },
    { i: [3, 7, 6, 2], n: [0, 1, 0], col: style.top, tex: 'top', dim: -0.12 },
    { i: [0, 1, 5, 4], n: [0, -1, 0], col: style.bottom, tex: 'bottom', dim: 0.42 }
  ];

  var list = [];
  for (var f = 0; f < faces.length; f++) {
    var n = rot(faces[f].n);
    if (n[2] <= 0.001) continue;
    var pts = [];
    var depth = 0;
    for (var j = 0; j < 4; j++) {
      var q = P[faces[f].i[j]];
      pts.push([cx + q[0] * size, cy - q[1] * size]);
      depth += q[2];
    }
    list.push({
      pts: pts, col: faces[f].col, depth: depth / 4, dim: faces[f].dim,
      tex: style.tex ? style.tex[faces[f].tex] : null
    });
  }

  list.sort(function (a, b) { return a.depth - b.depth; });

  for (var k = 0; k < list.length; k++) {
    var it = list[k];
    var p0 = it.pts[0], p1 = it.pts[1], p3 = it.pts[3];

    if (it.tex) {
      c.save();
      c.imageSmoothingEnabled = false;
      c.transform(
        (p1[0] - p0[0]) / 16, (p1[1] - p0[1]) / 16,
        (p0[0] - p3[0]) / 16, (p0[1] - p3[1]) / 16,
        p3[0], p3[1]
      );
      c.drawImage(it.tex, 0, 0, 16, 16);
      c.restore();
    }

    c.beginPath();
    c.moveTo(p0[0], p0[1]);
    for (var m = 1; m < 4; m++) c.lineTo(it.pts[m][0], it.pts[m][1]);
    c.closePath();
    if (!it.tex) {
      c.fillStyle = it.col;
      c.fill();
    }
    if (it.dim) {
      c.fillStyle = it.dim < 0 ? 'rgba(255,255,255,' + (-it.dim) + ')' : 'rgba(0,0,0,' + it.dim + ')';
      c.fill();
    }
    c.strokeStyle = it.col;
    c.lineWidth = 1.5;
    c.stroke();
  }
}

/* Real block textures for the showcase, when the game files are loaded. */
function blockTex(key) {
  var mc = window.MC || {};
  if (key === 'grass') {
    if (!mc.grass_block_side) return null;
    return { front: mc.grass_block_side, back: mc.grass_block_side, left: mc.grass_block_side, right: mc.grass_block_side, top: mc.grass_block_top, bottom: mc.dirt };
  }
  var img = mc[key + '_block'];
  if (!img) return null;
  return { front: img, back: img, left: img, right: img, top: img, bottom: img };
}

function sparkles(c, cx, cy, radius, t, color, count) {
  for (var i = 0; i < (count || 14); i++) {
    var a = i * 2.399;
    var r = radius * (0.55 + ((i * 37) % 45) / 100);
    var x = cx + Math.cos(a + t * 0.25) * r;
    var y = cy + Math.sin(a + t * 0.25) * r * 0.6;
    var tw = 0.5 + 0.5 * Math.sin(t * 3 + i);
    var s = 4 + (i % 3) * 4;
    c.globalAlpha = 0.25 + 0.6 * tw;
    c.fillStyle = color;
    c.fillRect(x, y, s, s);
  }
  c.globalAlpha = 1;
}

/* ---------- shared fields ---------- */

var FONTS = [
  { label: 'Segoe UI', value: "'Segoe UI', system-ui, sans-serif" },
  { label: 'System UI', value: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { label: 'Arial Black', value: "'Arial Black', 'Segoe UI', sans-serif" },
  { label: 'Impact', value: "Impact, 'Arial Black', sans-serif" },
  { label: 'Georgia', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Consolas', value: "Consolas, 'Courier New', monospace" }
];

var F_ACCENT = { key: 'accent', label: 'Accent colour', type: 'color', value: '#3ddc84' };

/* ---------- tiny 3D engine for box models ---------- */

function m4mul(a, b) {
  var r = [];
  for (var i = 0; i < 3; i++) {
    for (var j = 0; j < 4; j++) {
      if (j < 3) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j];
      else r[i * 4 + 3] = a[i * 4] * b[3] + a[i * 4 + 1] * b[7] + a[i * 4 + 2] * b[11] + a[i * 4 + 3];
    }
  }
  return r;
}

function m4trans(x, y, z) { return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]; }

function m4rotX(r) {
  var c = Math.cos(r), s = Math.sin(r);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
}

function m4rotY(r) {
  var c = Math.cos(r), s = Math.sin(r);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
}

function m4rotZ(r) {
  var c = Math.cos(r), s = Math.sin(r);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
}

function m4scale(s) {
  return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0];
}

function m4apply(m, p) {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]
  ];
}

function m4dir(m, p) {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2]
  ];
}

var BOX_FACES = [
  { i: [4, 5, 6, 7], n: [0, 0, 1], k: 1.0 },
  { i: [1, 0, 3, 2], n: [0, 0, -1], k: 0.8 },
  { i: [5, 1, 2, 6], n: [1, 0, 0], k: 0.92 },
  { i: [0, 4, 7, 3], n: [-1, 0, 0], k: 0.74 },
  { i: [3, 7, 6, 2], n: [0, 1, 0], k: 1.07 },
  { i: [0, 1, 5, 4], n: [0, -1, 0], k: 0.58 }
];

function pushBox(list, m, w, h, d, color) {
  var X = w / 2, Y = h / 2, Z = d / 2;
  var V = [
    [-X, -Y, -Z], [X, -Y, -Z], [X, Y, -Z], [-X, Y, -Z],
    [-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]
  ];
  var P = [];
  for (var v = 0; v < 8; v++) P.push(m4apply(m, V[v]));

  for (var i = 0; i < BOX_FACES.length; i++) {
    var f = BOX_FACES[i];
    var n = m4dir(m, f.n);
    if (n[2] <= 0.0001) continue;
    var pts = [];
    var depth = 0;
    for (var j = 0; j < 4; j++) {
      pts.push(P[f.i[j]]);
      depth += P[f.i[j]][2];
    }
    list.push({ pts: pts, depth: depth / 4, col: shade(color, f.k) });
  }
}

function pushLimb(list, parent, px, py, pz, w, h, d, color, angle) {
  var pm = m4mul(parent, m4trans(px, py, pz));
  pm = m4mul(pm, m4rotX(angle));
  pushBox(list, m4mul(pm, m4trans(0, -h / 2, 0)), w, h, d, color);
  return pm;
}

/* UV layout of a 64 x 64 Minecraft skin. */
var SKIN_PARTS = {
  head: { u: 0, v: 0, w: 8, h: 8, d: 8 },
  body: { u: 16, v: 16, w: 8, h: 12, d: 4 },
  armR: { u: 32, v: 48, w: 4, h: 12, d: 4 },
  armL: { u: 40, v: 16, w: 4, h: 12, d: 4 },
  legR: { u: 16, v: 48, w: 4, h: 12, d: 4 },
  legL: { u: 0, v: 16, w: 4, h: 12, d: 4 }
};

/* One body part, textured with the real skin. */
function pushSkinBox(list, m, dims, img) {
  var w = dims.w, h = dims.h, d = dims.d;
  var X = w / 2, Y = h / 2, Z = d / 2;
  var V = [
    [-X, -Y, -Z], [X, -Y, -Z], [X, Y, -Z], [-X, Y, -Z],
    [-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]
  ];
  var P = [];
  for (var v = 0; v < 8; v++) P.push(m4apply(m, V[v]));

  var rects = [
    [dims.u + d, dims.v + d, w, h],
    [dims.u + d + w + d, dims.v + d, w, h],
    [dims.u, dims.v + d, d, h],
    [dims.u + d + w, dims.v + d, d, h],
    [dims.u + d, dims.v, w, d],
    [dims.u + d + w, dims.v, w, d]
  ];

  for (var i = 0; i < BOX_FACES.length; i++) {
    var f = BOX_FACES[i];
    var n = m4dir(m, f.n);
    if (n[2] <= 0.0001) continue;
    var pts = [];
    var depth = 0;
    for (var j = 0; j < 4; j++) {
      pts.push(P[f.i[j]]);
      depth += P[f.i[j]][2];
    }
    var r = rects[i];
    list.push({
      pts: pts, depth: depth / 4, k: f.k,
      tex: { img: img, sx: r[0], sy: r[1], sw: r[2], sh: r[3] }
    });
  }
}

/* A player built from real skin textures. */
function pushSkinCharacter(list, o) {
  var m = m4trans(o.x, o.y || 0, o.z || 0);
  m = m4mul(m, m4rotY(o.yaw || 0));
  if (o.tilt) m = m4mul(m, m4rotZ(o.tilt));
  if (o.scale) m = m4mul(m, m4scale(o.scale));

  var img = o.skinImg;
  var pants = o.pants || '#2a2a38';

  function limb(name, px, py, pz, angle, colour) {
    var pm = m4mul(m, m4trans(px, py, pz));
    pm = m4mul(pm, m4rotX(angle));
    var d = SKIN_PARTS[name];
    pushSkinBox(list, m4mul(pm, m4trans(0, -d.h / 2, 0)), d, img);
    return pm;
  }

  limb('legL', -2.05, 12, 0, o.legL || 0, pants);
  limb('legR', 2.05, 12, 0, o.legR || 0, pants);
  pushSkinBox(list, m4mul(m, m4trans(0, 18, 0)), SKIN_PARTS.body, img);
  limb('armL', -6, 24, 0, o.armL || 0, pants);
  var armR = limb('armR', 6, 24, 0, o.armR || 0, pants);
  pushSkinBox(list, m4mul(m, m4trans(0, 28, 0)), SKIN_PARTS.head, img);

  return armR;
}

/* A Minecraft style player: 8:12:4 body, 8 head, 4 wide limbs. 1 unit = 1 skin pixel. */
function pushCharacter(list, o) {
  if (o.skinImg) return pushSkinCharacter(list, o);
  var m = m4trans(o.x, o.y || 0, o.z || 0);
  m = m4mul(m, m4rotY(o.yaw || 0));
  if (o.tilt) m = m4mul(m, m4rotZ(o.tilt));
  if (o.scale) m = m4mul(m, m4scale(o.scale));

  var shirt = o.shirt || '#2f6fd0';
  var pants = o.pants || '#2a2a38';
  var skin = o.skin || '#d9a06b';

  pushLimb(list, m, -2.05, 12, 0, 3.9, 12, 4, shade(pants, 0.92), o.legL || 0);
  pushLimb(list, m, 2.05, 12, 0, 3.9, 12, 4, pants, o.legR || 0);

  pushBox(list, m4mul(m, m4trans(0, 18, 0)), 8, 12, 4, shirt);

  pushLimb(list, m, -6, 24, 0, 4, 12, 4, shirt, o.armL || 0);
  var armR = pushLimb(list, m, 6, 24, 0, 4, 12, 4, shirt, o.armR || 0);

  var hm = m4mul(m, m4trans(0, 28, 0));
  pushBox(list, hm, 8, 8, 8, o.hair || '#3f2d1f');
  pushBox(list, m4mul(hm, m4trans(0, -0.7, 4.02)), 7.2, 6.2, 0.4, skin);
  pushBox(list, m4mul(hm, m4trans(-2, 0.5, 4.3)), 1.3, 1.3, 0.3, '#2a2a33');
  pushBox(list, m4mul(hm, m4trans(2, 0.5, 4.3)), 1.3, 1.3, 0.3, '#2a2a33');
  pushBox(list, m4mul(hm, m4trans(0, -2.3, 4.3)), 2.6, 0.8, 0.3, '#8a4b3a');

  if (o.weapon) {
    var wm = m4mul(armR, m4trans(0, -11, 0));
    wm = m4mul(wm, m4rotX(0.22));
    pushBox(list, m4mul(wm, m4trans(0, -1.4, 0)), 1.2, 3.2, 1.2, '#3a2b1e');
    pushBox(list, m4mul(wm, m4trans(0, -3.6, 0)), 5.4, 1.3, 1.5, shade(o.weapon, 0.78));
    pushBox(list, m4mul(wm, m4trans(0, -11.4, 0)), 1.9, 14.4, 0.65, o.weapon);
    pushBox(list, m4mul(wm, m4trans(0, -18.9, 0)), 1.2, 1.8, 0.5, shade(o.weapon, 1.18));
  }
  return armR;
}

/* Blocky text with a 3D side, like extruded game type. */
function extrudeText(c, text, cx, cy, height, front, side, depth) {
  for (var i = depth; i > 0; i--) {
    pixelText(c, text, cx + i * 2.2, cy + i * 2.8, height, i > depth * 0.55 ? side : shade(side, 0.82), { align: 'center' });
  }
  pixelText(c, text, cx, cy, height, front, { align: 'center' });
}

/* ---------- templates ---------- */

var TEMPLATES = [

  /* 1. Channel stats panel ---------------------------------------------- */
  {
    id: 'statspanel',
    name: 'Stats Panel',
    group: 'Minecraft',
    duration: 5,
    fields: [
      { key: 'title', label: 'Panel title', type: 'text', value: 'CHANNEL STATS' },
      { key: 'l1', label: 'Row 1 label', type: 'text', value: 'SUBSCRIBERS' },
      { key: 'v1', label: 'Row 1 value', type: 'number', value: 128400 },
      { key: 'p1', label: 'Row 1 bar %', type: 'number', value: 72 },
      { key: 'l2', label: 'Row 2 label', type: 'text', value: 'WATCH TIME' },
      { key: 'v2', label: 'Row 2 value', type: 'number', value: 84200 },
      { key: 'p2', label: 'Row 2 bar %', type: 'number', value: 58 },
      { key: 'l3', label: 'Row 3 label', type: 'text', value: 'TOTAL VIEWS' },
      { key: 'v3', label: 'Row 3 value', type: 'number', value: 1240000 },
      { key: 'p3', label: 'Row 3 bar %', type: 'number', value: 91 },
      { key: 'note', label: 'Footer note', type: 'text', value: '+12% THIS MONTH' },
      F_ACCENT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.6, dur));
      if (o <= 0) return;
      var pop = E.outBack(seg(t, 0.03, 0.55), 1.2);
      var cx = 960, cy = 540, w = 1180, h = 620;
      var x = cx - w / 2, y = cy - h / 2;
      var rows = [
        [p.l1, p.v1, p.p1], [p.l2, p.v2, p.p2], [p.l3, p.v3, p.p3]
      ];

      c.save();
      c.globalAlpha = o;

      c.save();
      var s = 0.93 + 0.07 * Math.min(1, Math.max(0, pop));
      c.translate(cx, cy + 20 * (1 - Math.min(1, pop)));
      c.scale(s, s);
      c.translate(-cx, -cy);

      c.save();
      c.shadowColor = hexA(p.accent, 0.5);
      c.shadowBlur = 90;
      mcPanel(c, x, y, w, h, 'rgba(8,10,12,0.9)');
      c.restore();

      c.fillStyle = hexA(p.accent, 0.16);
      c.fillRect(x + 4, y + 4, w - 8, 92);
      c.fillStyle = p.accent;
      c.fillRect(x + 4, y + 96, w - 8, 5);

      drawCube(c, x + 62, y + 50, 22, t * 0.9, 0.5, BLOCKS.emerald);
      pixelText(c, p.title, x + 108, y + 26, 46, '#ffffff', { shadow: true });

      for (var i = 0; i < rows.length; i++) {
        var ry = y + 132 + i * 146;
        var app = seg(t, 0.3 + i * 0.12, 0.62 + i * 0.12);
        var grow = E.outExpo(seg(t, 0.45 + i * 0.12, 1.55 + i * 0.12));

        c.save();
        c.globalAlpha = o * E.outCubic(app);
        c.translate(-40 * (1 - app), 0);

        pxBlock(c, x + 44, ry, 58, hexA(p.accent, 0.22));
        c.save();
        c.translate(x + 73, ry + 29);
        drawCube(c, 0, 0, 17, 0.66 + i * 0.12 + Math.sin(t * 0.9 + i) * 0.18, 0.5, BLOCKS.emerald);
        c.restore();

        pixelText(c, String(rows[i][0]).toUpperCase(), x + 128, ry + 2, 32, '#d9dbe4');

        pixelBar(c, x + 128, ry + 52, 660, 26, (rows[i][2] / 100) * grow, p.accent);

        var val = Math.max(0, Number(rows[i][1]) || 0) * grow;
        pixelText(c, fmtNum(val), x + w - 44, ry + 8, 52, '#ffffff', { align: 'right', shadow: true });

        c.restore();
      }

      c.save();
      c.globalAlpha = o * E.outCubic(seg(t, 1.1, 1.6));
      c.fillStyle = hexA(p.accent, 0.16);
      c.fillRect(x + 44, y + h - 78, pixelWidth(String(p.note).toUpperCase(), 26) + 44, 44);
      c.fillStyle = p.accent;
      c.fillRect(x + 44, y + h - 78, 6, 44);
      pixelText(c, String(p.note).toUpperCase(), x + 68, y + h - 72, 26, p.accent);
      c.restore();

      c.restore();
      c.restore();
    }
  },

  /* 2. Elemental player stats ------------------------------------------- */
  {
    id: 'elemental',
    name: 'Player Stats',
    group: 'Player',
    duration: 5,
    fields: [
      { key: 'name', label: 'Player name', type: 'text', value: 'NOVA' },
      { key: 'element', label: 'Element', type: 'text', value: 'FIRE' },
      { key: 's1', label: 'Stat 1 label', type: 'text', value: 'POWER' },
      { key: 's1v', label: 'Stat 1 value', type: 'number', value: 92 },
      { key: 's2', label: 'Stat 2 label', type: 'text', value: 'DEFENCE' },
      { key: 's2v', label: 'Stat 2 value', type: 'number', value: 64 },
      { key: 's3', label: 'Stat 3 label', type: 'text', value: 'SPEED' },
      { key: 's3v', label: 'Stat 3 value', type: 'number', value: 78 },
      { key: 'accent', label: 'Element colour', type: 'color', value: '#ff6b2c' }
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.6, dur));
      if (o <= 0) return;
      var inA = E.outBack(seg(t, 0.05, 0.7), 1.15);
      var w = 1280, h = 640, cx = 960, cy = 530;
      var x = cx - w / 2, y = cy - h / 2;
      var stats = [[p.s1, p.s1v], [p.s2, p.s2v], [p.s3, p.s3v]];

      c.save();
      c.globalAlpha = o;

      sparkles(c, x + 190, y + 190, 190, t, p.accent, 12);

      c.save();
      c.translate(-90 * (1 - Math.min(1, Math.max(0, inA))), 0);

      c.save();
      c.shadowColor = hexA(p.accent, 0.55);
      c.shadowBlur = 100;
      mcPanel(c, x, y, w, h, 'rgba(10,10,14,0.9)');
      c.restore();

      c.fillStyle = hexA(p.accent, 0.14);
      c.fillRect(x + 4, y + 4, w - 8, 100);

      var frameX = x + 52, frameY = y + 132, frameS = 220;
      c.save();
      c.shadowColor = hexA(p.accent, 0.8);
      c.shadowBlur = 60;
      c.fillStyle = 'rgba(0,0,0,0.65)';
      c.fillRect(frameX, frameY, frameS, frameS);
      c.restore();
      c.strokeStyle = p.accent;
      c.lineWidth = 5;
      c.strokeRect(frameX, frameY, frameS, frameS);
      pixelFace(c, frameX + 18, frameY + 18, frameS - 36);

      pixelText(c, String(p.name).toUpperCase(), x + 320, y + 30, 72, '#ffffff', { shadow: true });

      c.save();
      c.fillStyle = p.accent;
      c.fillRect(x + 322, y + 122, pixelWidth(String(p.element).toUpperCase(), 26) + 36, 40);
      pixelText(c, String(p.element).toUpperCase(), x + 340, y + 129, 26, '#0b0b10');
      c.restore();

      for (var i = 0; i < stats.length; i++) {
        var ry = y + 210 + i * 118;
        var grow = E.outExpo(seg(t, 0.5 + i * 0.14, 1.6 + i * 0.14));
        var app = E.outCubic(seg(t, 0.3 + i * 0.12, 0.7 + i * 0.12));
        c.save();
        c.globalAlpha = o * app;
        pixelText(c, String(stats[i][0]).toUpperCase(), x + 320, ry, 30, '#c9ccd6');
        pixelText(c, String(Math.round(stats[i][1] * grow)), x + w - 60, ry - 6, 40, p.accent, { align: 'right' });
        pixelBar(c, x + 320, ry + 48, w - 380, 28, (stats[i][1] / 100) * grow, p.accent);
        c.restore();
      }

      c.save();
      c.globalAlpha = o * E.outCubic(seg(t, 1.2, 1.7));
      pixelText(c, String(p.element).toUpperCase() + ' ATTUNED', x + 52, y + h - 96, 40, '#8f93a3');
      c.fillStyle = p.accent;
      c.fillRect(x + 52, y + h - 42, 60, 6);
      c.restore();

      c.restore();
      c.restore();
    }
  },

  /* 3. Elimination overlay ---------------------------------------------- */
  {
    id: 'elimination',
    name: 'Elimination Overlay',
    group: 'Minecraft',
    duration: 3.6,
    fields: [
      { key: 'name', label: 'Player name', type: 'text', value: 'SHADOWHUNTER' },
      { key: 'place', label: 'Place', type: 'text', value: '#3' },
      { key: 'extra', label: 'Extra line', type: 'text', value: '4 KILLS' },
      { key: 'accent', label: 'Accent colour', type: 'color', value: '#ff3b3b' }
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.5, dur));
      if (o <= 0) return;
      var slam = E.outBack(seg(t, 0.06, 0.42), 2.2);
      var shakeAmp = Math.max(0, 1 - seg(t, 0.06, 0.7)) * 16;
      var sx = Math.sin(t * 97) * shakeAmp;
      var sy = Math.cos(t * 83) * shakeAmp;

      var bandY = 420, bandH = 300;
      c.save();
      c.globalAlpha = o;
      c.translate(sx, sy);

      var mid = 960;
      c.save();
      c.translate(mid, bandY + bandH / 2);
      var sc = 0.7 + 0.3 * Math.min(1, Math.max(0, slam));
      c.scale(sc * (2 - sc), 1);
      c.translate(-mid, -(bandY + bandH / 2));

      c.beginPath();
      c.moveTo(-80, bandY + 42);
      c.lineTo(2000, bandY - 18);
      c.lineTo(2000, bandY + bandH - 46);
      c.lineTo(-80, bandY + bandH + 22);
      c.closePath();
      c.save();
      c.shadowColor = hexA(p.accent, 0.85);
      c.shadowBlur = 70;
      var g = c.createLinearGradient(0, bandY, 0, bandY + bandH);
      g.addColorStop(0, 'rgba(20,6,8,0.94)');
      g.addColorStop(0.5, 'rgba(72,8,14,0.96)');
      g.addColorStop(1, 'rgba(16,4,6,0.94)');
      c.fillStyle = g;
      c.fill();
      c.restore();

      c.save();
      c.clip();
      c.fillStyle = hexA(p.accent, 0.95);
      c.fillRect(0, bandY - 30, 1920, 10);
      c.fillRect(0, bandY + bandH + 26, 1920, 10);
      c.fillStyle = 'rgba(0,0,0,0.28)';
      for (var l = 0; l < 14; l++) c.fillRect(0, bandY + l * 24 + (l % 2) * 6, 1920, 3);
      c.restore();

      c.shadowBlur = 0;
      c.shadowColor = 'transparent';
      c.shadowOffsetX = 0;
      c.shadowOffsetY = 0;
      pixelText(c, 'ELIMINATED', 960, bandY + 56, 150, '#ffffff', { align: 'center' });

      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(300, bandY + 232, 1320, 4);

      pixelText(c, String(p.name).toUpperCase(), 340, bandY + 258, 40, '#ffffff');
      pixelText(c, String(p.extra).toUpperCase(), 1580, bandY + 258, 40, '#c9ccd6', { align: 'right' });

      c.save();
      c.fillStyle = p.accent;
      c.fillRect(1180, bandY + 250, 96, 56);
      pixelText(c, String(p.place).toUpperCase(), 1228, bandY + 258, 34, '#ffffff', { align: 'center' });
      c.restore();

      c.restore();

      var flick = seg(t, 0.02, 0.3);
      if (flick < 1) {
        for (var gi = 0; gi < 3; gi++) {
          var gy = bandY + 40 + gi * 70;
          c.save();
          c.beginPath();
          c.rect(0, gy, 1920, 26);
          c.clip();
          c.globalAlpha = o * (1 - flick) * 0.7;
          pixelText(c, 'ELIMINATED', 960 + (gi % 2 ? 26 : -26), bandY + 56, 150,
            gi % 2 ? '#ff3355' : '#30e0ff', { align: 'center' });
          c.restore();
        }
      }

      c.restore();
    }
  },

  /* 4. 3D item showcase -------------------------------------------------- */
  {
    id: 'showcase',
    name: '3D Item Showcase',
    group: '3D',
    duration: 4.5,
    fields: [
      { key: 'item', label: 'Item name', type: 'text', value: 'DIAMOND SWORD' },
      { key: 'rarity', label: 'Rarity tag', type: 'text', value: 'LEGENDARY' },
      {
        key: 'block',
        label: 'Block style',
        type: 'select',
        value: 'diamond',
        options: [
          { label: 'Diamond', value: 'diamond' },
          { label: 'Grass', value: 'grass' },
          { label: 'Gold', value: 'gold' },
          { label: 'Redstone', value: 'redstone' },
          { label: 'Amethyst', value: 'amethyst' },
          { label: 'Emerald', value: 'emerald' }
        ]
      },
      { key: 'accent', label: 'Glow colour', type: 'color', value: '#7be3e8' }
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.55, dur));
      if (o <= 0) return;
      var inA = E.outBack(seg(t, 0.05, 0.7), 1.4);
      var base = BLOCKS[p.block] || BLOCKS.diamond;
      var style = { side: base.side, top: base.top, bottom: base.bottom, tex: blockTex(p.block) };
      var cx = 960, cy = 415;

      c.save();
      c.globalAlpha = o;

      c.save();
      var g = c.createRadialGradient(cx, cy, 40, cx, cy, 620);
      g.addColorStop(0, hexA(p.accent, 0.3));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(cx, cy, 620, 0, 7);
      c.fill();
      c.restore();

      c.save();
      c.globalAlpha = o * 0.5;
      c.fillStyle = p.accent;
      c.beginPath();
      c.ellipse(cx, cy + 275, 290, 30, 0, 0, 7);
      c.fill();
      c.restore();

      sparkles(c, cx, cy, 430, t, p.accent, 16);

      c.save();
      c.translate(cx, cy);
      var s = Math.max(0.001, inA);
      c.scale(s, s);
      c.translate(-cx, -cy);
      var bob = Math.sin(t * 1.8) * 18;
      drawCube(c, cx, cy + bob, 165, t * 0.9, 0.42 - Math.sin(t * 1.1) * 0.05, style);
      c.restore();

      c.save();
      c.globalAlpha = o * E.outCubic(seg(t, 0.7, 1.3));
      var labelW = pixelWidth(String(p.item).toUpperCase(), 64) + 30;
      pixelText(c, String(p.rarity).toUpperCase(), cx, 782, 30, p.accent, { align: 'center' });

      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(cx - labelW / 2, 828, labelW, 10);
      c.fillStyle = p.accent;
      c.fillRect(cx - labelW / 2, 828, labelW * E.outCubic(seg(t, 0.8, 1.5)), 10);

      pixelText(c, String(p.item).toUpperCase(), cx, 862, 64, '#ffffff', {
        align: 'center', shadow: true, shadowX: 3, shadowY: 4
      });
      c.restore();

      c.restore();
    }
  },

  /* 5. Pixel title ------------------------------------------------------- */
  {
    id: 'pixeltitle',
    name: 'Pixel Title',
    group: 'Minecraft',
    duration: 4,
    fields: [
      { key: 'title', label: 'Title', type: 'text', value: 'LAST PLAYER' },
      { key: 'subtitle', label: 'Subtitle', type: 'text', value: 'STANDING' },
      F_ACCENT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.5, dur));
      if (o <= 0) return;
      var title = String(p.title).toUpperCase();
      var tw = pixelWidth(title, 132);
      var startX = 960 - tw / 2;
      var type = E.outCubic(seg(t, 0.1, 1.15));

      c.save();
      c.globalAlpha = o;
      c.translate(0, -30 * (1 - o));

      c.save();
      c.globalAlpha = o * E.outCubic(seg(t, 0.05, 0.7));
      drawCube(c, 250, 540, 62, t * 0.7, 0.5, BLOCKS.emerald);
      drawCube(c, 1670, 540, 62, -t * 0.7, 0.5, BLOCKS.gold);
      c.restore();

      c.save();
      c.beginPath();
      c.rect(startX - 20, 360, Math.max(0, tw * type) + 20, 240);
      c.clip();
      pixelText(c, title, startX, 380, 132, '#ffffff', {
        shadow: true, shadowX: 4, shadowY: 6
      });
      c.restore();

      if (type < 1) {
        var curX = startX + tw * type;
        c.fillStyle = p.accent;
        c.fillRect(curX + 6, 392, 16, 128);
      }

      var sub = E.outCubic(seg(t, 0.9, 1.4));
      if (sub > 0) {
        c.save();
        c.globalAlpha = o * sub;
        var sw = pixelWidth(String(p.subtitle).toUpperCase(), 46);
        c.fillStyle = p.accent;
        c.fillRect(960 - sw / 2 - 34, 610, 20, 52);
        c.fillRect(960 + sw / 2 + 14, 610, 20, 52);
        pixelText(c, String(p.subtitle).toUpperCase(), 960, 612, 46, p.accent, { align: 'center' });
        c.restore();
      }

      c.restore();
    }
  },

  /* 6. Cinematic player attack ------------------------------------------ */
  {
    id: 'attack',
    name: 'Player Attack',
    group: '3D',
    duration: 3,
    fields: [
      { key: 'bgText', label: 'Background text', type: 'text', value: 'COMBAT' },
      {
        key: 'heroSkin', label: 'Hero skin', type: 'select', value: 'steve',
        options: [
          { label: 'Steve', value: 'steve' },
          { label: 'Alex', value: 'alex' },
          { label: 'Ari', value: 'ari' },
          { label: 'Kai', value: 'kai' }
        ]
      },
      { key: 'heroShirt', label: 'Glow colour', type: 'color', value: '#2fbfa0' },
      { key: 'accent', label: 'Text and frame colour', type: 'color', value: '#ff5cf0' }
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.4, dur));
      if (o <= 0) return;

      var HIT = 1.45;
      var shake = Math.max(0, 1 - seg(t, HIT, HIT + 0.35)) * 9;
      var sx = Math.sin(t * 131) * shake;
      var sy = Math.cos(t * 103) * shake;
      var push = 1 + 0.07 * E.outCubic(seg(t, 0, dur));
      var k = 13;
      var ground = 1248;

      c.save();
      c.globalAlpha = o;
      c.translate(960, 540);
      c.scale(push, push);
      c.translate(-960 + sx, -540 + sy);

      var gg = c.createRadialGradient(620, 790, 40, 620, 790, 900);
      gg.addColorStop(0, hexA(p.heroShirt, 0.5));
      gg.addColorStop(0.55, hexA(p.heroShirt, 0.16));
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gg;
      c.beginPath();
      c.arc(620, 790, 920, 0, 7);
      c.fill();

      var lgg = c.createRadialGradient(1380, 430, 20, 1380, 430, 520);
      lgg.addColorStop(0, hexA(p.accent, 0.26));
      lgg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = lgg;
      c.beginPath();
      c.arc(1380, 430, 540, 0, 7);
      c.fill();

      for (var d = 0; d < 52; d++) {
        var dx = (d * 97) % 1920;
        var drift = Math.sin(t * 0.6 + d) * 30;
        var dy = ((d * 173) % 1080) - t * (16 + (d % 5) * 7);
        dy = ((dy % 1180) + 1180) % 1180 - 60;
        c.globalAlpha = o * (0.1 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.4 + d)));
        c.fillStyle = d % 4 === 0 ? hexA(p.accent, 0.95) : '#ffffff';
        var ds = 3 + (d % 4) * 3;
        c.fillRect(dx + drift, dy, ds, ds);
      }
      c.globalAlpha = o;

      var rise = (1 - E.outCubic(seg(t, 0.15, 0.95))) * 90;
      extrudeText(c, String(p.bgText).toUpperCase(), 1010, 152 + rise, 236, p.accent, shade(p.accent, 0.42), 15);

      var inL = E.outBack(seg(t, 0.4, 1.05), 1.5);
      var inR = E.outBack(seg(t, 0.5, 1.15), 1.5);
      var bob = Math.sin(t * 3.2) * 9;
      var faces = [];

      var mc = window.MC || {};

      var armLft = pushCharacter(faces, {
        x: -62 + 10 * inL, y: 55 + bob, z: -6, yaw: 0.95,
        shirt: p.leftShirt, hair: '#241a2e', skinImg: mc.ari || null,
        armL: -0.55, armR: -0.62, legL: 0.55, legR: -0.35
      });
      var armRgt = pushCharacter(faces, {
        x: 56 - 10 * inR, y: 46 - bob, z: -4, yaw: -0.85,
        shirt: p.rightShirt, hair: '#2b1a16', skinImg: mc.kai || null,
        armL: 0.4, armR: -0.7, legL: -0.45, legR: 0.55
      });
      pushCharacter(faces, {
        x: -40, y: -26, z: 8, yaw: 0.28, scale: 2.35,
        shirt: p.heroShirt, hair: '#26705f', skinImg: mc[p.heroSkin] || mc.steve || null,
        armL: 0.12, armR: -0.16, legL: 0.05, legR: -0.05
      });

      function addItem(img, arm, size) {
        if (!img || !arm) return;
        var hand = m4apply(arm, [0, -10.5, 0]);
        var tip = m4apply(arm, [0, -22, 0]);
        var ang = Math.atan2(hand[1] - tip[1], tip[0] - hand[0]);
        faces.push({
          depth: hand[2] + 4,
          sprite: { img: img, x: hand[0], y: hand[1], angle: ang + Math.PI / 4, size: size }
        });
      }
      addItem(mc.trident, armLft, 172);
      addItem(mc.diamond_sword, armRgt, 150);

      faces.sort(function (a, b) { return a.depth - b.depth; });

      function project(pt) { return [960 + pt[0] * k, ground - pt[1] * k]; }

      for (var i = 0; i < faces.length; i++) {
        var f = faces[i];

        if (f.sprite) {
          var sp = f.sprite;
          var spx = project([sp.x, sp.y, 0]);
          c.save();
          c.translate(spx[0], spx[1]);
          c.rotate(sp.angle);
          c.imageSmoothingEnabled = false;
          var grip = sp.size * 0.22;
          c.drawImage(sp.img, -sp.size / 2 + grip, -sp.size / 2 + grip, sp.size, sp.size);
          c.restore();
          continue;
        }

        var q0 = project(f.pts[0]);
        var q1 = project(f.pts[1]);
        var q3 = project(f.pts[3]);

        if (f.tex) {
          var tex = f.tex;
          c.save();
          c.imageSmoothingEnabled = false;
          c.transform(
            (q1[0] - q0[0]) / tex.sw, (q1[1] - q0[1]) / tex.sw,
            (q0[0] - q3[0]) / tex.sh, (q0[1] - q3[1]) / tex.sh,
            q3[0], q3[1]
          );
          c.drawImage(tex.img, tex.sx, tex.sy, tex.sw, tex.sh, 0, 0, tex.sw, tex.sh);
          c.restore();

          var bright = f.k === undefined ? 1 : f.k;
          if (bright !== 1) {
            c.beginPath();
            c.moveTo(q0[0], q0[1]);
            for (var m2 = 1; m2 < 4; m2++) {
              var qm = project(f.pts[m2]);
              c.lineTo(qm[0], qm[1]);
            }
            c.closePath();
            c.fillStyle = bright < 1
              ? 'rgba(0,0,0,' + Math.min(0.45, (1 - bright) * 0.9) + ')'
              : 'rgba(255,255,255,' + Math.min(0.2, (bright - 1) * 1.1) + ')';
            c.fill();
          }
          continue;
        }

        c.beginPath();
        c.moveTo(q0[0], q0[1]);
        for (var j = 1; j < 4; j++) {
          var q = project(f.pts[j]);
          c.lineTo(q[0], q[1]);
        }
        c.closePath();
        c.fillStyle = f.col;
        c.fill();
        c.strokeStyle = f.col;
        c.lineWidth = 1;
        c.stroke();
      }

      var hit = seg(t, HIT, HIT + 0.45);
      if (hit > 0 && hit < 1) {
        var hx = 1640, hy = ground - 60 * k;
        c.save();
        c.globalAlpha = o * (1 - hit);
        var ig = c.createRadialGradient(hx, hy, 2, hx, hy, 120 + 90 * E.outCubic(hit));
        ig.addColorStop(0, 'rgba(255,255,255,1)');
        ig.addColorStop(0.45, hexA(p.accent, 0.55));
        ig.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = ig;
        c.beginPath();
        c.arc(hx, hy, 120 + 90 * E.outCubic(hit), 0, 7);
        c.fill();
        c.strokeStyle = p.accent;
        c.lineWidth = 10 * (1 - hit) + 2;
        c.beginPath();
        c.arc(hx, hy, 24 + 190 * E.outCubic(hit), 0, 7);
        c.stroke();
        c.restore();
      }

      var flash = Math.max(0, 1 - seg(t, HIT + 0.12, HIT + 0.4));
      if (flash > 0) {
        c.globalAlpha = o * flash * 0.18;
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, 1920, 1080);
        c.globalAlpha = o;
      }

      c.lineWidth = 5;
      c.strokeStyle = p.accent;
      var m2 = 46, ln = 74;
      c.beginPath();
      c.moveTo(m2, m2 + ln); c.lineTo(m2, m2 + 18); c.quadraticCurveTo(m2, m2, m2 + 18, m2); c.lineTo(m2 + ln, m2);
      c.moveTo(1920 - m2 - ln, m2); c.lineTo(1920 - m2 - 18, m2); c.quadraticCurveTo(1920 - m2, m2, 1920 - m2, m2 + 18); c.lineTo(1920 - m2, m2 + ln);
      c.moveTo(m2, 1080 - m2 - ln); c.lineTo(m2, 1080 - m2 - 18); c.quadraticCurveTo(m2, 1080 - m2, m2 + 18, 1080 - m2); c.lineTo(m2 + ln, 1080 - m2);
      c.moveTo(1920 - m2 - ln, 1080 - m2); c.lineTo(1920 - m2 - 18, 1080 - m2); c.quadraticCurveTo(1920 - m2, 1080 - m2, 1920 - m2, 1080 - m2 - 18); c.lineTo(1920 - m2, 1080 - m2 - ln);
      c.stroke();

      c.restore();
    }
  }
];
