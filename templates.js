/* Animation templates.
   Every template draws on a fixed 1920 x 1080 stage. The app fits and centres
   that stage inside any output size, so one template works in 16:9, 9:16 and 1:1.
   A template is: { id, name, group, duration, fields[], draw(ctx, t, params, duration) }
   t is the time in seconds. Draw only what is visible at t. Never keep state. */

var STAGE_W = 1920;
var STAGE_H = 1080;

/* ---------- helpers ---------- */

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

function wrapText(c, text, maxW) {
  var words = String(text || '').split(/\s+/).filter(Boolean);
  var lines = [];
  var line = '';
  for (var i = 0; i < words.length; i++) {
    var test = line ? line + ' ' + words[i] : words[i];
    if (line && c.measureText(test).width > maxW) { lines.push(line); line = words[i]; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function fmtNum(v) {
  return Math.round(v).toLocaleString('en-US');
}

function hexA(hex, a) {
  var s = String(hex || '#ffffff').replace('#', '');
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  var n = parseInt(s, 16);
  if (isNaN(n)) return 'rgba(255,255,255,' + a + ')';
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function drawCover(c, img, x, y, w, h, scale) {
  var s = scale || 1;
  var iw = img.naturalWidth || img.width;
  var ih = img.naturalHeight || img.height;
  var k = Math.max(w / iw, h / ih) * s;
  var dw = iw * k;
  var dh = ih * k;
  c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function bellPath(c, s) {
  c.beginPath();
  c.moveTo(-0.95 * s, 0.55 * s);
  c.bezierCurveTo(-0.9 * s, -0.75 * s, -0.42 * s, -1 * s, 0, -1 * s);
  c.bezierCurveTo(0.42 * s, -1 * s, 0.9 * s, -0.75 * s, 0.95 * s, 0.55 * s);
  c.lineTo(1.15 * s, 0.78 * s);
  c.lineTo(-1.15 * s, 0.78 * s);
  c.closePath();
  c.moveTo(-0.26 * s, 0.95 * s);
  c.arc(0, 0.95 * s, 0.26 * s, Math.PI, 0, true);
  c.closePath();
}

function cursorPath(c, s) {
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, 1.05 * s);
  c.lineTo(0.26 * s, 0.8 * s);
  c.lineTo(0.46 * s, 1.25 * s);
  c.lineTo(0.66 * s, 1.15 * s);
  c.lineTo(0.46 * s, 0.72 * s);
  c.lineTo(0.8 * s, 0.72 * s);
  c.closePath();
}

/* ---------- shared field sets ---------- */

var FONTS = [
  { label: 'Segoe UI', value: "'Segoe UI', system-ui, sans-serif" },
  { label: 'System UI', value: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { label: 'Arial Black', value: "'Arial Black', 'Segoe UI', sans-serif" },
  { label: 'Impact', value: "Impact, 'Arial Black', sans-serif" },
  { label: 'Trebuchet', value: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { label: 'Georgia', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Consolas', value: "Consolas, 'Courier New', monospace" }
];

var F_ACCENT = { key: 'accent', label: 'Accent colour', type: 'color', value: '#7c5cff' };
var F_TEXT = { key: 'textColor', label: 'Text colour', type: 'color', value: '#ffffff' };
var F_SUB = { key: 'subColor', label: 'Second text colour', type: 'color', value: '#a5a5bb' };
var F_FONT = { key: 'font', label: 'Font', type: 'font', value: FONTS[0].value };

/* ---------- templates ---------- */

var TEMPLATES = [

  /* 1. Lower third ------------------------------------------------------ */
  {
    id: 'lowerthird',
    name: 'Lower Third',
    group: 'Titles',
    duration: 4,
    fields: [
      { key: 'name', label: 'Name', type: 'text', value: 'Alex Carter' },
      { key: 'role', label: 'Role or channel', type: 'text', value: 'Editor' },
      F_ACCENT, F_TEXT, F_SUB, F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.6, dur));
      if (o <= 0) return;
      var a1 = E.outCubic(seg(t, 0.05, 0.5));
      var a2 = E.outCubic(seg(t, 0.16, 0.7));
      var a3 = E.outCubic(seg(t, 0.3, 0.86));
      var x = 180;
      var yb = 960;

      c.save();
      c.globalAlpha = o;
      c.translate(-70 * (1 - o), 0);

      c.save();
      c.shadowColor = 'rgba(0,0,0,.45)';
      c.shadowBlur = 40;
      c.shadowOffsetY = 8;
      c.fillStyle = p.accent;
      var barH = 150 * a1;
      rr(c, x, yb - 10 - barH, 12, barH, 6);
      c.fill();
      c.restore();

      c.save();
      c.shadowColor = 'rgba(0,0,0,.55)';
      c.shadowBlur = 30;
      c.shadowOffsetY = 4;
      setFont(c, 88, 800, p.font);
      c.fillStyle = p.textColor;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.globalAlpha = o * a2;
      c.translate(-46 * (1 - a2), 0);
      c.fillText(p.name, x + 56, yb - 80);
      c.restore();

      c.save();
      ls(c, '6px');
      setFont(c, 38, 600, p.font);
      c.fillStyle = p.subColor;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.globalAlpha = o * a3;
      c.translate(-26 * (1 - a3), 0);
      c.fillText(String(p.role || '').toUpperCase(), x + 58, yb - 14);
      c.restore();

      c.restore();
    }
  },

  /* 2. Number counter --------------------------------------------------- */
  {
    id: 'counter',
    name: 'Number Counter',
    group: 'Data',
    duration: 4,
    fields: [
      { key: 'value', label: 'Number', type: 'number', value: 128000 },
      { key: 'prefix', label: 'Prefix', type: 'text', value: '' },
      { key: 'suffix', label: 'Suffix', type: 'text', value: '+' },
      { key: 'label', label: 'Label', type: 'text', value: 'Subscribers' },
      F_ACCENT, F_TEXT, F_SUB, F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.55, dur));
      if (o <= 0) return;
      var cont = E.outExpo(seg(t, 0.08, 1.15));
      var val = Math.max(0, Number(p.value) || 0) * cont;
      var numTxt = fmtNum(val);
      var suf = String(p.suffix || '');
      var pre = String(p.prefix || '');
      var cx = 960;
      var cy = 500;
      var numSize = 230;

      setFont(c, numSize, 900, p.font);
      var wNum = c.measureText(numTxt).width;
      var wPre = 0, wSuf = 0;
      if (pre) { setFont(c, numSize * 0.5, 800, p.font); wPre = c.measureText(pre).width + 16; }
      if (suf) { setFont(c, numSize * 0.4, 800, p.font); wSuf = c.measureText(suf).width + 12; }
      var total = wPre + wNum + wSuf;

      c.save();
      c.globalAlpha = o;
      c.translate(0, -26 * (1 - o));
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';

      var base = cy + numSize * 0.34;
      var x = cx - total / 2;

      if (pre) {
        setFont(c, numSize * 0.5, 800, p.font);
        c.fillStyle = p.subColor;
        c.fillText(pre, x, base);
        x += wPre;
      }

      c.save();
      setFont(c, numSize, 900, p.font);
      c.fillStyle = p.textColor;
      c.shadowColor = 'rgba(0,0,0,.45)';
      c.shadowBlur = 34;
      c.shadowOffsetY = 8;
      c.translate(x, base);
      var sc = 0.94 + 0.06 * cont;
      c.scale(sc, sc);
      c.fillText(numTxt, 0, 0);
      c.restore();
      x += wNum;

      if (suf) {
        setFont(c, numSize * 0.4, 800, p.font);
        c.fillStyle = p.accent;
        c.fillText(suf, x, base - numSize * 0.04);
      }

      var uw = 340 * E.outCubic(seg(t, 0.45, 1.1));
      if (uw > 2) {
        c.fillStyle = p.accent;
        rr(c, cx - uw / 2, cy + numSize * 0.52, uw, 10, 5);
        c.fill();
      }

      var la = E.outCubic(seg(t, 0.55, 1.15));
      if (la > 0) {
        c.save();
        ls(c, '8px');
        setFont(c, 44, 700, p.font);
        c.fillStyle = p.subColor;
        c.textAlign = 'center';
        c.globalAlpha = o * la;
        c.fillText(String(p.label || '').toUpperCase(), cx, cy + numSize * 0.52 + 112);
        c.restore();
      }

      c.restore();
    }
  },

  /* 3. Kinetic title ---------------------------------------------------- */
  {
    id: 'title',
    name: 'Kinetic Title',
    group: 'Titles',
    duration: 4,
    fields: [
      { key: 'title', label: 'Title', type: 'textarea', value: 'I built this in one afternoon' },
      { key: 'highlight', label: 'Highlight word', type: 'text', value: 'afternoon' },
      F_ACCENT, F_TEXT, F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.55, dur));
      if (o <= 0) return;

      var maxW = 1520;
      var sizes = [118, 106, 94, 84, 74, 64, 56];
      var size = sizes[0];
      var lines = [];
      for (var i = 0; i < sizes.length; i++) {
        size = sizes[i];
        setFont(c, size, 900, p.font);
        lines = wrapText(c, p.title, maxW);
        if (lines.length <= 3) break;
      }

      var totalH = lines.length * size * 1.12;
      var y = 540 - totalH / 2 + size * 0.8;
      var hl = String(p.highlight || '').trim().toLowerCase();
      var idx = 0;

      c.save();
      c.globalAlpha = o;
      c.translate(0, -44 * (1 - o));

      for (var li = 0; li < lines.length; li++) {
        setFont(c, size, 900, p.font);
        var words = lines[li].split(' ');
        var spaceW = c.measureText(' ').width;
        var widths = [];
        var lineW = 0;
        for (var wi = 0; wi < words.length; wi++) {
          var ww = c.measureText(words[wi]).width;
          widths.push(ww);
          lineW += ww;
        }
        lineW += spaceW * (words.length - 1);

        var x = 960 - lineW / 2;
        for (var k = 0; k < words.length; k++) {
          var pl = seg(t, 0.12 + idx * 0.09, 0.12 + idx * 0.09 + 0.55);
          if (pl > 0) {
            var e = E.outBack(pl, 1.5);
            c.save();
            c.globalAlpha = Math.min(1, pl * 1.8) * o;
            c.translate(x + widths[k] / 2, y + (1 - e) * 56);
            var s2 = 0.86 + 0.14 * e;
            c.scale(s2, s2);
            var clean = words[k].replace(/[^A-Za-z0-9]/g, '').toLowerCase();
            var isHl = hl && clean === hl.replace(/[^A-Za-z0-9]/g, '');
            c.fillStyle = isHl ? p.accent : p.textColor;
            c.textAlign = 'center';
            c.textBaseline = 'alphabetic';
            c.shadowColor = 'rgba(0,0,0,.4)';
            c.shadowBlur = 26;
            c.shadowOffsetY = 6;
            c.fillText(words[k], 0, 0);
            c.restore();
          }
          x += widths[k] + spaceW;
          idx++;
        }
        y += size * 1.12;
      }

      c.restore();
    }
  },

  /* 4. Subscribe reminder ----------------------------------------------- */
  {
    id: 'subscribe',
    name: 'Subscribe Reminder',
    group: 'Social',
    duration: 3.5,
    fields: [
      { key: 'label', label: 'Button text', type: 'text', value: 'Subscribe' },
      { key: 'accent', label: 'Button colour', type: 'color', value: '#ff2d55' },
      { key: 'accent2', label: 'Button colour 2', type: 'color', value: '#ff6a3d' },
      { key: 'btnText', label: 'Button text colour', type: 'color', value: '#ffffff' },
      F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.5, dur));
      if (o <= 0) return;
      var inA = E.outBack(seg(t, 0.04, 0.66), 1.6);
      var cx = 960, cy = 520, bw = 580, bh = 148;
      var bx = cx - bw / 2, by = cy - bh / 2;
      var clickT = 1.2;
      var clicked = seg(t, clickT, clickT + 0.22);
      var press = 1 - 0.045 * Math.sin(Math.PI * clicked);

      c.save();
      c.globalAlpha = o;
      c.translate(0, 26 * (1 - inA));

      if (clicked > 0.01) {
        var rp = E.outCubic(seg(t, clickT, clickT + 0.75));
        if (rp < 1) {
          c.save();
          c.globalAlpha = o * (1 - rp) * 0.85;
          c.strokeStyle = p.btnText || '#ffffff';
          c.lineWidth = 5 + 10 * rp;
          rr(c, bx - 20 * rp, by - 20 * rp, bw + 40 * rp, bh + 40 * rp, bh / 2 + 20 * rp);
          c.stroke();
          c.restore();
        }
      }

      c.save();
      c.translate(cx, cy);
      c.scale(inA * press, inA * press);
      c.translate(-cx, -cy);

      c.save();
      c.shadowColor = 'rgba(0,0,0,.45)';
      c.shadowBlur = 44;
      c.shadowOffsetY = 16;
      var g = c.createLinearGradient(bx, by, bx + bw, by + bh);
      g.addColorStop(0, p.accent);
      g.addColorStop(1, p.accent2 || p.accent);
      c.fillStyle = g;
      rr(c, bx, by, bw, bh, bh / 2);
      c.fill();
      c.restore();

      var bs = bh * 0.29;
      var swing = -0.42 * Math.sin(Math.PI * seg(t, clickT, clickT + 0.55)) * (1 - seg(t, clickT + 0.3, clickT + 0.7));
      c.save();
      c.translate(bx + 70 + bs, cy - 4);
      c.rotate(swing);
      c.fillStyle = p.btnText || '#ffffff';
      bellPath(c, bs);
      c.fill();
      c.restore();

      c.save();
      ls(c, '3px');
      setFont(c, 48, 800, p.font);
      c.fillStyle = p.btnText || '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(p.label || 'Subscribe').toUpperCase(), cx + 78, cy + 3);
      c.restore();

      c.restore();

      var ca = E.outCubic(seg(t, 0.3, clickT));
      var px = lerp(cx + 330, cx + 176, ca);
      var py = lerp(cy + 230, cy + 74, ca);
      var fadeCursor = seg(t, clickT + 0.7, dur - 0.4);
      var dip = 1 - 0.1 * Math.sin(Math.PI * seg(t, clickT - 0.04, clickT + 0.14));

      c.save();
      c.globalAlpha = o * (1 - fadeCursor);
      c.translate(px, py);
      c.scale(dip, dip);
      c.fillStyle = '#ffffff';
      c.strokeStyle = 'rgba(0,0,0,.55)';
      c.lineWidth = 3;
      c.lineJoin = 'round';
      cursorPath(c, 62);
      c.fill();
      c.stroke();
      c.restore();

      c.restore();
    }
  },

  /* 5. Bar chart card --------------------------------------------------- */
  {
    id: 'statcard',
    name: 'Bar Chart Card',
    group: 'Data',
    duration: 4.5,
    fields: [
      { key: 'title', label: 'Card title', type: 'text', value: 'Views this month' },
      { key: 'l1', label: 'Label 1', type: 'text', value: 'Shorts' },
      { key: 'v1', label: 'Value 1', type: 'number', value: 820 },
      { key: 'l2', label: 'Label 2', type: 'text', value: 'Long form' },
      { key: 'v2', label: 'Value 2', type: 'number', value: 1460 },
      { key: 'l3', label: 'Label 3', type: 'text', value: 'Live' },
      { key: 'v3', label: 'Value 3', type: 'number', value: 380 },
      { key: 'unit', label: 'Unit after value', type: 'text', value: 'K' },
      F_ACCENT, F_TEXT, F_SUB, F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.5, dur));
      if (o <= 0) return;
      var inA = E.outCubic(seg(t, 0.05, 0.6));
      var cw = 1240, ch = 640, cx = 960, cy = 520;
      var x = cx - cw / 2, y = cy - ch / 2;

      c.save();
      c.globalAlpha = o;
      c.translate(0, 26 * (1 - inA));

      c.save();
      c.shadowColor = 'rgba(0,0,0,.5)';
      c.shadowBlur = 60;
      c.shadowOffsetY = 24;
      c.fillStyle = 'rgba(255,255,255,0.06)';
      rr(c, x, y, cw, ch, 44);
      c.fill();
      c.restore();

      c.strokeStyle = 'rgba(255,255,255,0.10)';
      c.lineWidth = 2;
      rr(c, x, y, cw, ch, 44);
      c.stroke();

      c.save();
      ls(c, '3px');
      setFont(c, 40, 700, p.font);
      c.fillStyle = p.subColor;
      c.globalAlpha = o * inA;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.fillText(String(p.title || '').toUpperCase(), x + 70, y + 100);
      c.restore();

      var items = [
        [p.l1, Math.max(0, Number(p.v1) || 0)],
        [p.l2, Math.max(0, Number(p.v2) || 0)],
        [p.l3, Math.max(0, Number(p.v3) || 0)]
      ];
      var maxV = Math.max(1, items[0][1], items[1][1], items[2][1]);
      var bw = 120, gap = 130;
      var baseY = y + ch - 150;
      var maxH = ch - 330;
      var totalW = items.length * bw + (items.length - 1) * gap;
      var bx = cx - totalW / 2;
      var unit = String(p.unit || '');

      for (var i = 0; i < items.length; i++) {
        var pl = E.outQuint(seg(t, 0.3 + i * 0.14, 1.3 + i * 0.14));
        var h = Math.max(2, (maxH * items[i][1]) / maxV * pl);

        var grad = c.createLinearGradient(0, baseY - h, 0, baseY);
        grad.addColorStop(0, p.accent);
        grad.addColorStop(1, hexA(p.accent, 0.22));
        c.fillStyle = grad;
        rr(c, bx, baseY - h, bw, h, 20);
        c.fill();

        c.save();
        c.globalAlpha = o * Math.min(1, pl * 2.2);
        setFont(c, 52, 800, p.font);
        c.fillStyle = p.textColor;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText(fmtNum(items[i][1] * pl) + unit, bx + bw / 2, baseY - h - 30);

        setFont(c, 32, 600, p.font);
        c.fillStyle = p.subColor;
        c.fillText(String(items[i][0] || '').toUpperCase(), bx + bw / 2, baseY + 58);
        c.restore();

        bx += bw + gap;
      }

      c.restore();
    }
  },

  /* 6. Image card ------------------------------------------------------- */
  {
    id: 'imagecard',
    name: 'Image Card',
    group: 'Cards',
    duration: 4,
    fields: [
      { key: 'image', label: 'Image', type: 'image', value: '' },
      { key: 'caption', label: 'Caption', type: 'text', value: 'Episode 04' },
      F_ACCENT, F_TEXT, F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.55, dur));
      if (o <= 0) return;
      var cw = 1180, ch = 680, cx = 960, cy = 500;
      var x = cx - cw / 2, y = cy - ch / 2;
      var reveal = E.inOutCubic(seg(t, 0.06, 0.95));
      var img = window.ASSETS && window.ASSETS[p.image];

      c.save();
      c.globalAlpha = o;
      c.translate(cx, cy);
      var shrink = 1 - 0.02 * (1 - o);
      c.scale(shrink, shrink);
      c.translate(-cx, -cy);

      c.save();
      rr(c, x, y, cw, ch, 36);
      c.clip();
      if (!img) {
        var g = c.createLinearGradient(x, y, x + cw, y + ch);
        g.addColorStop(0, hexA(p.accent, 0.4));
        g.addColorStop(1, 'rgba(255,255,255,0.05)');
        c.fillStyle = g;
        c.fillRect(x, y, cw, ch);
        c.fillStyle = 'rgba(255,255,255,0.55)';
        setFont(c, 38, 600, p.font);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('Add an image on the right', cx, cy);
      } else if (reveal > 0) {
        c.save();
        c.beginPath();
        c.rect(x, y, cw * reveal, ch);
        c.clip();
        drawCover(c, img, x, y, cw, ch, 1.06 - 0.06 * reveal);
        c.restore();
      }

      var capA = E.outCubic(seg(t, 0.6, 1.1));
      if (capA > 0 && p.caption) {
        var barH = 124;
        var by2 = y + ch - barH;
        c.fillStyle = 'rgba(8,8,12,0.82)';
        c.fillRect(x, by2, cw, barH);
        c.fillStyle = p.accent;
        c.fillRect(x, by2, cw * capA, 8);
        c.globalAlpha = o * capA;
        setFont(c, 48, 700, p.font);
        c.fillStyle = p.textColor;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText(p.caption, x + 56, by2 + barH / 2 + 8);
        c.globalAlpha = o;
      }
      c.restore();

      c.strokeStyle = 'rgba(255,255,255,0.14)';
      c.lineWidth = 2;
      rr(c, x, y, cw, ch, 36);
      c.stroke();

      c.restore();
    }
  },

  /* 7. Quote card ------------------------------------------------------- */
  {
    id: 'quote',
    name: 'Quote Card',
    group: 'Cards',
    duration: 5,
    fields: [
      { key: 'text', label: 'Quote', type: 'textarea', value: 'The edit is where the story actually happens.' },
      { key: 'author', label: 'Author', type: 'text', value: 'Alex Carter' },
      F_ACCENT, F_TEXT, F_SUB, F_FONT
    ],
    draw: function (c, t, p, dur) {
      var o = 1 - E.inCubic(seg(t, dur - 0.5, dur));
      if (o <= 0) return;
      var x = 380;
      var maxW = 1160;

      setFont(c, 76, 600, p.font);
      var lines = wrapText(c, p.text, maxW).slice(0, 5);
      var lh = 100;

      c.save();
      c.globalAlpha = o;

      c.save();
      setFont(c, 300, 700, "Georgia, 'Times New Roman', serif");
      c.fillStyle = p.accent;
      c.globalAlpha = o * E.outCubic(seg(t, 0.04, 0.7));
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.fillText('\u201C', x - 30, 330);
      c.restore();

      var y = 450;
      for (var i = 0; i < lines.length; i++) {
        var pl = seg(t, 0.16 + i * 0.13, 0.72 + i * 0.13);
        if (pl > 0) {
          var e = E.outCubic(pl);
          c.save();
          c.beginPath();
          c.rect(x - 24, y - lh * 0.9, maxW * e + 24, lh * 1.2);
          c.clip();
          c.globalAlpha = o;
          setFont(c, 76, 600, p.font);
          c.fillStyle = p.textColor;
          c.textAlign = 'left';
          c.textBaseline = 'alphabetic';
          c.fillText(lines[i], x, y + (1 - e) * lh * 0.55);
          c.restore();
        }
        y += lh;
      }

      var aA = E.outCubic(seg(t, 0.85, 1.35));
      if (aA > 0) {
        c.save();
        c.globalAlpha = o * aA;
        c.fillStyle = p.accent;
        c.beginPath();
        c.arc(x + 10, y + 34, 9, 0, 7);
        c.fill();
        setFont(c, 40, 700, p.font);
        c.fillStyle = p.subColor;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText(p.author, x + 40, y + 35);
        c.restore();
      }

      c.restore();
    }
  }
];
