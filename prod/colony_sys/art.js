/* First Colony · art.js
   Sprite registry + loader. Lilah's PNGs (assets/<category>/fc_<category>_<thing>[_<state>].png,
   described by assets/manifest.json) win; anything missing falls back to an original pixel-art
   placeholder drawn here at the same size and anchor. No lookbehind regex (iPad). */
(function () {
  "use strict";

  // ---------- tiny raster (low-res pixels, upscaled x4 with nearest-neighbour) ----------
  var PIX = 4;
  function hex(c) {
    if (!c) return null;
    if (typeof c !== "string") return c;
    var h = c.replace("#", "");
    var a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a];
  }
  function Px(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  Px.prototype.set = function (x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    c = hex(c); var i = (y * this.w + x) * 4, d = this.d;
    if (c[3] >= 255 || d[i + 3] === 0) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.max(c[3], d[i + 3]); return; }
    var a = c[3] / 255;
    d[i] = d[i] * (1 - a) + c[0] * a; d[i + 1] = d[i + 1] * (1 - a) + c[1] * a; d[i + 2] = d[i + 2] * (1 - a) + c[2] * a;
    d[i + 3] = Math.min(255, d[i + 3] + c[3] * (1 - d[i + 3] / 255));
  };
  Px.prototype.get = function (x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.d[(y * this.w + x) * 4 + 3]; };
  Px.prototype.rect = function (x, y, w, h, c) { c = hex(c); for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.set(x + i, y + j, c); return this; };
  Px.prototype.poly = function (pts, c) {
    c = hex(c);
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, k;
    for (k = 0; k < pts.length; k++) { minX = Math.min(minX, pts[k][0]); maxX = Math.max(maxX, pts[k][0]); minY = Math.min(minY, pts[k][1]); maxY = Math.max(maxY, pts[k][1]); }
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) for (var x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
      var px = x + 0.5, py = y + 0.5, inside = false;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
      }
      if (inside) this.set(x, y, c);
    }
    return this;
  };
  Px.prototype.ell = function (cx, cy, rx, ry, c, half) {
    c = hex(c);
    for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      if (half === "top" && y + 0.5 > cy) continue;
      if (half === "bottom" && y + 0.5 < cy) continue;
      for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
    return this;
  };
  Px.prototype.line = function (x0, y0, x1, y1, c) {
    c = hex(c); var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
    for (var i = 0; i <= n; i++) { var t = n ? i / n : 0; this.set(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), c); }
    return this;
  };
  Px.prototype.outline = function (c) {
    c = hex(c || "#2a140c"); var w = this.w, h = this.h, mark = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (this.get(x, y) > 40) continue;
      if (this.get(x - 1, y) > 140 || this.get(x + 1, y) > 140 || this.get(x, y - 1) > 140 || this.get(x, y + 1) > 140) mark.push([x, y]);
    }
    for (var k = 0; k < mark.length; k++) this.set(mark[k][0], mark[k][1], c);
    return this;
  };
  Px.prototype.canvas = function (scale) {
    scale = scale || PIX;
    var src = document.createElement("canvas"); src.width = this.w; src.height = this.h;
    var sctx = src.getContext("2d"); var id = sctx.createImageData(this.w, this.h); id.data.set(this.d); sctx.putImageData(id, 0, 0);
    var out = document.createElement("canvas"); out.width = this.w * scale; out.height = this.h * scale;
    var o = out.getContext("2d"); o.imageSmoothingEnabled = false; o.drawImage(src, 0, 0, out.width, out.height);
    return out;
  };

  // seeded noise so placeholders are stable
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; }; }

  // ---------- palette ----------
  var P = {
    g1: "#c4612f", g2: "#b05428", g3: "#d9773d", g4: "#9a4522", rock: "#7a3419", rockhi: "#e3925a",
    s1: "#6b331d", s2: "#4f2415", s3: "#86442a",
    m1: "#f1ede8", m2: "#cdc6bf", m3: "#9b938c", m4: "#6a625c", m5: "#3f3835",
    gl: "#b9f1ff55", glh: "#ffffffaa", glr: "#7fd6ee",
    gr1: "#a8e86a", gr2: "#68bd3e", gr3: "#3f862c", gr4: "#28591f",
    au1: "#ffe08a", au2: "#ffbf3c", au3: "#d88a1e", au4: "#8f5512",
    b1: "#b6ecff", b2: "#4fb0f2", b3: "#2367c4", b4: "#173d7a",
    win: "#86dcff", wind: "#2b6c99", or: "#ff8a3d", amb: "#ffb43d", ol: "#2a140c",
    cy: "#7ff7ff", vi: "#9a6bff", vi2: "#5b3bc4"
  };

  // ---------- iso helpers (low-res space) ----------
  // footprint diamond: bottom vertex at (cx, by), half-width hw (height hw)
  function isoBox(g, cx, by, hw, z, top, left, right) {
    var hh = hw / 2;
    var B = [cx, by], R = [cx + hw, by - hh], T = [cx, by - hw], L = [cx - hw, by - hh];
    g.poly([L, B, [B[0], B[1] - z], [L[0], L[1] - z]], left);
    g.poly([B, R, [R[0], R[1] - z], [B[0], B[1] - z]], right);
    g.poly([[L[0], L[1] - z], [B[0], B[1] - z], [R[0], R[1] - z], [T[0], T[1] - z]], top);
  }
  function diamond(g, cx, by, hw, c) { var hh = hw / 2; g.poly([[cx - hw, by - hh], [cx, by], [cx + hw, by - hh], [cx, by - hw]], c); }

  // ---------- placeholder painters ----------
  function ground(g, seed) {
    var r = rng(seed);
    diamond(g, 16, 16, 16, P.g1);
    for (var i = 0; i < 26; i++) { var x = (r() * 32) | 0, y = (r() * 16) | 0; if (g.get(x, y)) g.set(x, y, r() < 0.5 ? P.g2 : P.g3); }
    for (i = 0; i < 2; i++) { var rx = 6 + ((r() * 20) | 0), ry = 5 + ((r() * 6) | 0); g.set(rx, ry, P.rock); g.set(rx + 1, ry, P.rock); g.set(rx, ry - 1, P.rockhi); }
  }
  function plotBed(g) {
    isoBox(g, 16, 20, 15, 3, P.s1, P.s2, P.s3);
    for (var k = -2; k <= 2; k++) g.line(16 + k * 5 - 6, 10.5 + k * 2.5 - 3 + 3, 16 + k * 5 + 6, 10.5 + k * 2.5 + 3 + 3 - 6, P.s2);
    g.outline();
  }
  function dome(g, st) {
    g.ell(16, 20, 14, 7, P.m3, "bottom"); g.ell(16, 19, 14, 7, P.m2, "bottom");
    g.ell(16, 20, 13.5, 15, P.gl, "top");
    g.line(16, 5, 16, 19, "#ffffff33"); g.line(4, 16, 28, 16, "#ffffff22");
    g.line(9, 8, 7, 13, P.glh); g.line(10, 7, 12, 6, P.glh);
    var lamp = st === "ready" ? P.gr1 : st === "growing" ? P.amb : P.m3;
    g.set(5, 22, lamp); g.set(16, 26, lamp); g.set(27, 22, lamp);
    g.outline();
  }
  function plant(g, kind, stage) {
    var bx = 16, by = 17;
    if (kind === "withered") {
      g.line(12, by, 10, by - 6, "#7a5530"); g.line(16, by, 17, by - 8, "#6b4a28"); g.line(20, by, 23, by - 5, "#7a5530");
      g.set(9, by - 7, "#8d6a3e"); g.set(18, by - 9, "#8d6a3e"); g.outline(); return;
    }
    if (stage === 1) {
      g.line(bx, by, bx, by - 3, P.gr3); g.set(bx - 1, by - 4, P.gr1); g.set(bx + 1, by - 4, P.gr2); g.set(bx - 2, by - 3, P.gr2); g.set(bx + 2, by - 3, P.gr1);
      if (kind === "algae") { g.rect(bx - 3, by - 1, 7, 2, "#3fd0b4"); }
      g.outline(); return;
    }
    var big = stage === 3;
    if (kind === "potato") {
      g.ell(bx, by - 5, big ? 8 : 6, big ? 5 : 4, P.gr3); g.ell(bx - 2, by - 7, big ? 5 : 4, 3, P.gr2); g.ell(bx + 3, by - 6, 3, 2, P.gr1);
      if (big) { g.ell(bx - 6, by, 3, 2, "#b58ad8"); g.ell(bx + 5, by + 1, 3, 2, "#9d72c4"); g.set(bx - 7, by - 1, "#e2c8ff"); g.set(bx + 4, by, "#e2c8ff"); }
    } else if (kind === "tomato") {
      g.line(bx, by, bx, by - (big ? 16 : 11), P.m4);
      g.ell(bx - 2, by - 6, 5, 4, P.gr3); g.ell(bx + 2, by - 10, 5, 4, P.gr2); g.ell(bx, by - 13, 3, 2, P.gr1);
      if (big) { var T = [[bx - 4, by - 4], [bx + 4, by - 8], [bx - 3, by - 11]]; for (var i = 0; i < T.length; i++) { g.ell(T[i][0], T[i][1], 2.5, 2.5, "#f2603a"); g.set(T[i][0] - 1, T[i][1] - 1, "#ffb08a"); g.set(T[i][0] + 1, T[i][1] + 1, "#a83a22"); } }
    } else if (kind === "algae") {
      g.ell(bx, by, 9, 4, "#1d8f86"); g.ell(bx, by - 1, 8, 3, "#3fd0b4");
      for (var k = 0; k < (big ? 6 : 4); k++) { var fx = bx - 6 + k * 2.5; g.line(fx, by - 1, fx + (k % 2 ? 1 : -1), by - (big ? 9 : 5) + (k % 3), "#6ff0a8"); }
      if (big) { g.set(bx - 3, by - 10, P.cy); g.set(bx + 4, by - 8, P.cy); g.set(bx + 1, by - 12, "#ffffff"); }
    } else if (kind === "pumpkin") {
      g.ell(bx - 4, by - 3, 5, 3, P.gr3); g.ell(bx + 5, by - 4, 4, 3, P.gr2); g.line(bx - 9, by, bx + 9, by - 2, P.gr4);
      if (big) {
        g.ell(bx, by - 5, 9, 7, "#fff27a44");
        g.ell(bx, by - 3, 6, 4.5, "#ff9a2e"); g.line(bx - 2, by - 7, bx - 2, by + 1, "#e0701c"); g.line(bx + 2, by - 7, bx + 2, by + 1, "#e0701c");
        g.set(bx - 3, by - 5, "#ffe27a"); g.set(bx - 4, by - 4, "#ffe27a"); g.rect(bx, by - 9, 1, 2, P.gr4);
      } else { g.ell(bx + 1, by - 2, 3, 2, "#e8b34a"); }
    }
    g.outline();
  }
  function waferPad(g, st) {
    isoBox(g, 16, 20, 15, 4, P.m3, P.m4, P.m5);
    var top = { empty: P.m5, grey: "#8d8f97", blue: P.b2, gold: P.au2 }[st];
    var line = { empty: "#2e2826", grey: "#6c6e76", blue: P.b1, gold: P.au1 }[st];
    diamond(g, 16, 14, 12, top);
    if (st !== "empty") { for (var k = -2; k <= 2; k++) { g.line(16 + k * 4 - 6, 8 + k * 2 + 0, 16 + k * 4 + 5, 8 + k * 2 + 5.5, line); g.line(16 + k * 4 - 5, 8 - k * 2 + 5.5, 16 + k * 4 + 6, 8 - k * 2, line); } }
    if (st === "gold") { g.set(12, 6, "#ffffff"); g.set(20, 9, "#ffffff"); }
    if (st === "blue") { g.set(16, 5, "#ffffff"); }
    g.outline();
  }
  function habitat(g, big) {
    var by = g.h - 2;
    isoBox(g, 32, by, 29, 2, P.m4, P.m5, P.m5);
    isoBox(g, 30, by - 3, 22, big ? 22 : 18, P.m1, P.m2, P.m3);
    // stripe
    var z = big ? 22 : 18;
    g.poly([[30 - 22, by - 3 - 11 - z + 6], [30, by - 3 - z + 6], [30, by - 3 - z + 8], [30 - 22, by - 3 - 11 - z + 8]], P.or);
    g.poly([[30, by - 3 - z + 6], [52, by - 3 - 11 - z + 6], [52, by - 3 - 11 - z + 8], [30, by - 3 - z + 8]], "#d96a26");
    // door left face
    g.poly([[18, by - 3 - 5], [24, by - 3 - 2], [24, by - 3 - 12], [18, by - 3 - 15]], P.m4);
    g.poly([[19, by - 3 - 6], [23, by - 3 - 4], [23, by - 3 - 11], [19, by - 3 - 13]], P.wind);
    // windows right face
    for (var i = 0; i < 3; i++) { var wx = 34 + i * 6, wy = by - 3 - 4 - i * 3; g.poly([[wx, wy - 4], [wx + 4, wy - 6], [wx + 4, wy - 10], [wx, wy - 8]], P.win); g.set(wx + 1, wy - 8, "#ffffff"); }
    // roof vents
    isoBox(g, 30, by - 3 - z - 6, 5, 3, P.m2, P.m3, P.m4);
    if (big) {
      isoBox(g, 50, by - 4, 10, 12, P.m1, P.m2, P.m3);
      g.line(44, by - 30, 44, by - 46, P.m4); g.ell(44, by - 48, 5, 3, P.m2); g.set(44, by - 50, P.amb);
      g.poly([[46, by - 12], [49, by - 11], [49, by - 16], [46, by - 17]], P.win);
    }
    g.outline();
  }
  function solar(g) {
    var by = g.h - 2;
    diamond(g, 32, by, 28, "#00000022");
    for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) {
      var cx = 18 + i * 26 - j * 2, cy = by - 22 + j * 12 - i * 8;
      g.line(cx, cy + 6, cx, cy + 12, P.m4);
      var pts = [[cx - 11, cy + 2], [cx + 3, cy + 9], [cx + 13, cy - 1], [cx - 1, cy - 8]];
      g.poly(pts, P.b3);
      for (var k = 1; k < 4; k++) { g.line(cx - 11 + k * 3.5, cy + 2 + k * 1.75, cx - 1 + k * 3.5, cy - 8 + k * 1.75, P.b2); }
      g.line(cx - 6, cy - 3, cx + 8, cy + 4, P.b2);
      g.set(cx - 2, cy - 5, P.b1); g.set(cx - 1, cy - 5, P.b1);
    }
    g.outline();
  }
  function pad(g) {
    var by = g.h - 2;
    g.ell(32, by - 15, 30, 15, P.m5); g.ell(32, by - 17, 30, 15, P.m4); g.ell(32, by - 17, 24, 12, P.m3);
    g.ell(32, by - 17, 15, 7.5, P.m4); g.ell(32, by - 17, 13, 6.5, "#55504c");
    for (var a = 0; a < 8; a++) { var t = a / 8 * Math.PI * 2; g.set(32 + Math.cos(t) * 27, by - 17 + Math.sin(t) * 13.5, a % 2 ? P.amb : P.cy); }
    g.outline();
  }
  function rocket(g, st) {
    var cx = 32, base = g.h - 18, top = 10;
    if (st === "launching") {
      g.ell(cx, base + 10, 9, 9, "#ffd25e"); g.ell(cx, base + 7, 6, 8, "#ffffff"); g.ell(cx - 12, base + 12, 8, 5, "#e9d6c6aa"); g.ell(cx + 13, base + 13, 9, 5, "#e9d6c6aa");
    }
    // fins
    g.poly([[cx - 9, base - 22], [cx - 19, base - 2], [cx - 9, base - 4]], P.m4);
    g.poly([[cx + 9, base - 22], [cx + 19, base - 2], [cx + 9, base - 4]], P.m5);
    // body
    for (var x = -9; x <= 9; x++) { var col = x < -5 ? P.m2 : x < 2 ? P.m1 : x < 6 ? P.m2 : P.m3; g.rect(cx + x, top + 18, 1, base - top - 18, col); }
    // nose
    for (var y = 0; y < 20; y++) { var w = Math.round(9 * Math.sqrt(y / 20)); for (x = -w; x <= w; x++) g.set(cx + x, top + y, x < -w / 2 ? P.m2 : x < w / 3 ? P.m1 : P.m3); }
    g.rect(cx - 9, base - 4, 19, 4, P.m4); g.rect(cx - 6, base, 13, 3, P.m5);
    // bands + windows
    g.rect(cx - 9, top + 34, 19, 2, P.m3); g.rect(cx - 9, base - 30, 19, 2, P.m3);
    g.ell(cx - 1, top + 26, 3, 3, P.wind); g.set(cx - 2, top + 25, P.win); g.ell(cx - 1, top + 44, 2.5, 2.5, P.wind);
    // cargo door
    var doorOpen = st === "loading";
    g.rect(cx - 5, base - 26, 10, 12, doorOpen ? "#ffcf6e" : P.m3);
    if (doorOpen) { g.rect(cx - 4, base - 20, 4, 4, "#b8731f"); g.rect(cx + 1, base - 19, 3, 3, "#d88a1e"); g.rect(cx - 9, base - 14, 4, 1, "#ffffff"); }
    else { g.line(cx - 5, base - 20, cx + 4, base - 20, P.m4); }
    g.set(cx - 7, base - 34, P.amb);
    g.outline();
  }
  function etchLaser(g) {
    var by = g.h - 2;
    isoBox(g, 30, by, 18, 10, P.m2, P.m3, P.m4);
    isoBox(g, 30, by - 14, 10, 12, P.m1, P.m2, P.m3);
    g.rect(38, by - 34, 14, 5, P.m3); g.rect(50, by - 34, 4, 5, P.m5); g.rect(54, by - 33, 3, 3, P.cy);
    g.poly([[22, by - 24], [26, by - 22], [26, by - 26], [22, by - 28]], P.cy);
    g.set(33, by - 26, P.amb); g.set(35, by - 25, P.gr1);
    g.outline();
  }
  function litho(g) {
    var by = g.h - 2;
    isoBox(g, 32, by, 26, 8, P.m3, P.m4, P.m5);
    g.rect(18, by - 46, 20, 30, P.b3); g.ell(28, by - 46, 10, 5, P.b2); g.ell(28, by - 16, 10, 5, P.b4, "bottom");
    g.rect(20, by - 44, 3, 26, P.b2); g.rect(24, by - 38, 6, 8, P.b1);
    // drop icon
    g.ell(27, by - 33, 2, 2, P.b4); g.set(27, by - 36, P.b4);
    g.rect(38, by - 30, 12, 3, P.m3); g.rect(48, by - 30, 3, 12, P.m3);
    isoBox(g, 46, by - 8, 7, 8, P.m1, P.m2, P.m3);
    g.ell(52, by - 14, 4, 2, P.b1); g.set(53, by - 16, "#ffffff");
    g.outline();
  }
  function conveyor(g, corner) {
    var by = 20;
    isoBox(g, 16, by, 15, 3, "#4b4442", P.m5, "#2f2928");
    if (!corner) {
      g.poly([[5, 9.5 + 2], [9, 7.5 + 2], [27, 16.5 - 2 + 1], [23, 18.5 - 2 + 1]], "#2a2524");
      for (var k = 0; k < 5; k++) g.line(7 + k * 4, 9.5 + k * 2, 11 + k * 4, 7.5 + k * 2, P.m4);
      g.set(16, 12, P.amb);
    } else {
      g.poly([[5, 11], [9, 9], [18, 13.5], [14, 15.5]], "#2a2524"); g.poly([[14, 15.5], [18, 13.5], [27, 9], [23, 7]], "#2a2524");
      g.set(16, 13, P.amb);
    }
    g.outline();
  }
  function rover(g, driving) {
    var by = 26;
    isoBox(g, 16, by - 2, 11, 7, P.m1, P.m2, P.m3);
    g.poly([[8, by - 9], [14, by - 6], [14, by - 10], [8, by - 13]], P.wind); g.set(9, by - 12, P.win);
    g.rect(13, by - 16, 1, 4, P.m4); g.set(13, by - 17, P.amb);
    var wob = driving ? 1 : 0;
    var W = [[7, by - 4], [12, by - 1 + wob], [17, by + 1], [22, by - 1 - wob], [26, by - 4]];
    for (var i = 0; i < W.length; i++) { g.ell(W[i][0], W[i][1], 2, 2, "#2b2627"); g.set(W[i][0], W[i][1], P.m3); }
    g.rect(4, by - 6, 2, 1, P.or);
    g.outline();
  }
  function astronaut(g, pose, stripe, frame) {
    var cx = 16, by = 29;
    stripe = stripe || P.or;
    var lo = pose === "walk" && frame ? 1 : 0;
    // legs
    g.rect(cx - 3, by - 6, 2, 6 - lo, P.m2); g.rect(cx + 1, by - 6, 2, 6 - (1 - lo) * (pose === "walk" ? 1 : 0), P.m3);
    // body
    g.rect(cx - 4, by - 14, 8, 8, P.m1); g.rect(cx + 2, by - 14, 2, 8, P.m2); g.rect(cx - 4, by - 10, 8, 1, stripe);
    g.rect(cx - 6, by - 13, 2, 3, P.m3); // backpack
    // head
    g.ell(cx, by - 18, 4.5, 4.5, P.m1); g.ell(cx + 1, by - 18, 3, 2.5, "#2b3442"); g.set(cx, by - 19, "#9fe0ff"); g.set(cx + 1, by - 19, "#ffffff");
    // arms
    if (pose === "carry") { g.rect(cx - 3, by - 16, 7, 5, "#d88a1e"); g.rect(cx - 2, by - 15, 5, 1, "#ffbf3c"); }
    else if (pose === "water") { g.rect(cx + 4, by - 12, 3, 2, P.m2); g.rect(cx + 6, by - 13, 4, 3, P.b2); g.set(cx + 10, by - 12, P.b1); g.set(cx + 11, by - 10, P.b1); g.set(cx + 11, by - 8, P.b2); }
    else { g.rect(cx - 5, by - 12 + lo, 1, 4, P.m2); g.rect(cx + 4, by - 12 + (1 - lo), 1, 4, P.m3); }
    g.outline();
  }
  // portraits 64x64 low-res
  function portraitBase(g, bg, bg2) {
    g.rect(0, 0, 64, 64, bg);
    for (var y = 0; y < 64; y += 4) for (var x = (y / 4) % 2 ? 0 : 2; x < 64; x += 4) g.set(x, y, bg2);
  }
  function human(g, o) {
    // shoulders / suit
    g.ell(32, 66, 26, 18, o.suit); g.rect(10, 56, 44, 8, o.suit); g.rect(14, 54, 36, 3, o.stripe);
    g.rect(27, 46, 10, 9, o.skin2);
    // head
    g.ell(32, 32, 14, 16, o.skin); g.ell(37, 34, 8, 12, o.skin2 + "55");
    // hair
    if (o.hair === "bun") { g.ell(32, 20, 15, 9, o.hc, "top"); g.ell(32, 12, 6, 5, o.hc); g.rect(17, 20, 4, 10, o.hc); g.rect(43, 20, 4, 8, o.hc); }
    else if (o.hair === "curly") { for (var i = 0; i < 9; i++) g.ell(19 + i * 3.3, 19 + (i % 2) * 2, 4, 4, o.hc); g.rect(17, 20, 4, 12, o.hc); g.rect(44, 20, 3, 10, o.hc); }
    else if (o.hair === "buzz") { g.ell(32, 22, 14, 8, o.hc, "top"); }
    else if (o.hair === "bob") { g.ell(32, 22, 16, 11, o.hc, "top"); g.rect(16, 22, 5, 18, o.hc); g.rect(43, 22, 5, 18, o.hc); g.rect(20, 20, 24, 4, o.hc); }
    else if (o.hair === "headset") { g.ell(32, 22, 15, 9, o.hc, "top"); g.rect(15, 28, 4, 9, "#3a3a44"); g.ell(32, 18, 16, 6, "#3a3a44", "top"); g.line(17, 37, 26, 43, "#3a3a44"); g.rect(26, 42, 3, 2, "#55556a"); }
    // face
    var ey = 33;
    g.rect(25, ey, 3, 3, "#2a1d1a"); g.rect(36, ey, 3, 3, "#2a1d1a"); g.set(25, ey, "#ffffff"); g.set(36, ey, "#ffffff");
    g.rect(24, ey - 4, 5, 1, o.hc); g.rect(35, ey - 4, 5, 1, o.hc);
    if (o.cheek) { g.rect(22, 38, 3, 2, o.cheek); g.rect(39, 38, 3, 2, o.cheek); }
    if (o.mouth === "open") { g.rect(29, 41, 6, 3, "#5a1f1f"); g.rect(30, 41, 4, 1, "#ffffff"); }
    else if (o.mouth === "o") { g.ell(32, 42, 2, 2, "#5a1f1f"); }
    else { g.rect(28, 41, 8, 1, "#7a2f2a"); g.set(27, 40, "#7a2f2a"); g.set(36, 40, "#7a2f2a"); }
    if (o.glasses) { g.rect(23, ey - 1, 7, 6, "#00000000"); g.line(23, ey - 1, 29, ey - 1, "#2a1d1a"); g.line(34, ey - 1, 40, ey - 1, "#2a1d1a"); g.line(29, ey, 34, ey, "#2a1d1a"); }
    if (o.badge) { g.rect(40, 57, 5, 4, o.badge); }
    g.outline("#1c0e08");
  }
  var CREW = {
    juno: { bg: "#3c6b3a", bg2: "#467a43", suit: "#f1ede8", stripe: "#68bd3e", skin: "#8a5a3c", skin2: "#6e452d", hair: "curly", hc: "#2a1a12", cheek: "#a8694c" },
    priya: { bg: "#294f7a", bg2: "#2f5a8a", suit: "#e6e1dc", stripe: "#4fb0f2", skin: "#d8a27a", skin2: "#b9845e", hair: "buzz", hc: "#3b2618", glasses: true },
    otis: { bg: "#7a4a24", bg2: "#875429", suit: "#efe9e2", stripe: "#ff8a3d", skin: "#f0c7a2", skin2: "#d6a983", hair: "bob", hc: "#c4552a", cheek: "#e8a08a" },
    bo: { bg: "#4b3a7a", bg2: "#56448a", suit: "#ece7e1", stripe: "#9a6bff", skin: "#e8bb90", skin2: "#c99a70", hair: "bun", hc: "#141018" }
  };
  function crewPortrait(g, id, mood) {
    var o = CREW[id]; portraitBase(g, o.bg, o.bg2);
    var m = {}; for (var k in o) m[k] = o[k];
    m.mouth = mood === "talk" ? "open" : mood === "sad" ? "o" : "smile";
    human(g, m);
  }
  function grokFace(g, mood, mouthOpen) {
    portraitBase(g, "#1b1d2b", "#22253a");
    // round screen head
    g.ell(32, 34, 25, 23, "#0d0f17"); g.ell(32, 33, 23, 21, "#262a3d"); g.ell(32, 33, 21, 19, "#10121c");
    g.ell(20, 22, 4, 2, "#ffffff22");
    var eye = mood === "worried" ? P.amb : P.cy;
    if (mood === "happy") {
      g.line(19, 32, 23, 28, eye); g.line(23, 28, 27, 32, eye); g.line(37, 32, 41, 28, eye); g.line(41, 28, 45, 32, eye);
      g.line(19, 33, 23, 29, eye); g.line(23, 29, 27, 33, eye); g.line(37, 33, 41, 29, eye); g.line(41, 29, 45, 33, eye);
    } else {
      g.rect(20, 27, 6, 8, eye); g.rect(38, 27, 6, 8, eye); g.rect(21, 28, 2, 2, "#ffffff"); g.rect(39, 28, 2, 2, "#ffffff");
      if (mood === "worried") { g.line(18, 23, 27, 25, eye); g.line(37, 25, 46, 23, eye); }
    }
    if (mouthOpen) { g.ell(32, 44, 6, 3.5, eye); g.ell(32, 44.5, 4, 2, "#10121c"); }
    else if (mood === "worried") { g.line(26, 45, 29, 43, eye); g.line(29, 43, 32, 45, eye); g.line(32, 45, 35, 43, eye); g.line(35, 43, 38, 45, eye); }
    else { g.line(26, 43, 29, 45, eye); g.line(29, 45, 35, 45, eye); g.line(35, 45, 38, 43, eye); }
    // antenna ears
    g.rect(5, 30, 4, 8, "#3a3f58"); g.rect(55, 30, 4, 8, "#3a3f58"); g.set(6, 31, eye); g.set(57, 31, eye);
    g.outline("#05060a");
  }
  function gcFace(g, mood, mouthOpen) {
    portraitBase(g, "#1f3b5c", "#24456b");
    // little earth in corner
    g.ell(53, 11, 8, 8, "#2f7fd0"); g.ell(51, 9, 3, 2, "#5fbf5a"); g.ell(56, 13, 2.5, 2, "#5fbf5a"); g.set(48, 7, "#ffffff");
    human(g, { suit: "#2c3f63", stripe: mood === "urgent" ? P.amb : "#8fd0ff", skin: "#c48a62", skin2: "#a26e4b", hair: "headset", hc: "#d9d4cc", mouth: mouthOpen ? "open" : (mood === "urgent" ? "o" : "smile"), badge: "#ffd25e" });
    if (mood === "urgent") { g.rect(4, 4, 6, 6, P.amb); g.rect(5, 5, 4, 4, "#ffe08a"); }
  }
  // UI icons 16x16
  var ICON = {
    coins: function (g) { g.ell(8, 8, 7, 7, P.au3); g.ell(8, 7.5, 6, 6, P.au2); g.poly([[8, 3], [9.5, 6.5], [13, 7], [10.2, 9.2], [11, 13], [8, 10.8], [5, 13], [5.8, 9.2], [3, 7], [6.5, 6.5]], P.au1); g.outline(); },
    food: function (g) { g.rect(2, 9, 12, 5, "#a8642a"); g.rect(2, 9, 12, 1, "#d08a44"); g.ell(6, 7, 3, 3, "#f2603a"); g.ell(10, 7, 3, 3, "#b58ad8"); g.set(5, 5, "#ffb08a"); g.set(7, 4, P.gr2); g.outline(); },
    o2: function (g) { g.ell(8, 8, 7, 7, P.b3); g.ell(8, 8, 6, 6, P.b2); g.ell(6, 6, 2, 2, P.b1); g.rect(6, 7, 3, 4, "#ffffff"); g.rect(7, 8, 1, 2, P.b2); g.rect(10, 10, 2, 1, "#ffffff"); g.set(11, 9, "#ffffff"); g.set(10, 11, "#ffffff"); g.outline(); },
    power: function (g) { g.poly([[9, 1], [3, 9], [7.5, 9], [6, 15], [13, 6], [8.5, 6], [10, 1]], P.au2); g.line(8, 3, 5, 8, P.au1); g.outline(); },
    silicon: function (g) { g.poly([[8, 1], [13, 6], [11, 14], [5, 14], [3, 6]], P.vi2); g.poly([[8, 1], [10, 6], [8, 14], [5, 14], [3, 6]], P.vi); g.line(6, 4, 5, 9, "#d8c6ff"); g.outline(); },
    chips: function (g) { for (var i = 0; i < 4; i++) { g.rect(1, 3 + i * 3, 2, 1, P.m2); g.rect(13, 3 + i * 3, 2, 1, P.m2); g.rect(3 + i * 3, 1, 1, 2, P.m2); g.rect(3 + i * 3, 13, 1, 2, P.m2); } g.rect(3, 3, 10, 10, P.au3); g.rect(4, 4, 8, 8, P.au2); g.rect(6, 6, 4, 4, P.au1); g.outline(); },
    colonists: function (g) { g.ell(8, 7, 6, 6, P.m1); g.ell(9, 7, 4, 3, "#2b3442"); g.set(8, 6, P.b1); g.rect(3, 12, 10, 3, P.m2); g.rect(3, 12, 10, 1, P.or); g.outline(); },
    xp: function (g) { g.poly([[8, 1], [10, 6], [15, 6], [11, 9.5], [12.5, 15], [8, 11.5], [3.5, 15], [5, 9.5], [1, 6], [6, 6]], P.au2); g.poly([[8, 3], [9.3, 6.8], [8, 10], [6.5, 7]], P.au1); g.outline(); },
    plow: function (g) { g.line(3, 13, 11, 3, "#8a5a32"); g.line(4, 13, 12, 3, "#a8703e"); g.poly([[9, 2], [15, 4], [13, 7], [10, 5]], P.m2); g.line(11, 4, 14, 5, P.m1); g.outline(); },
    seed: function (g) { g.ell(8, 9, 5, 6, "#b07a3e"); g.ell(7, 8, 3, 4, "#d8a25e"); g.line(8, 3, 8, 14, "#8a5a28"); g.rect(9, 1, 3, 2, P.gr2); g.outline(); },
    harvest: function (g) { g.rect(2, 8, 12, 6, "#a8642a"); g.rect(1, 7, 14, 2, "#d08a44"); g.line(3, 7, 8, 2, "#8a5a32"); g.line(8, 2, 13, 7, "#8a5a32"); g.ell(5, 7, 2, 2, "#f2603a"); g.ell(9, 6, 2, 2, "#b58ad8"); g.ell(12, 7, 2, 2, "#ff9a2e"); g.outline(); },
    feed: function (g) { g.ell(8, 9, 7, 4, P.m2, "bottom"); g.rect(1, 9, 14, 1, P.m1); g.ell(6, 8, 2, 1.5, "#b58ad8"); g.ell(10, 8, 2, 1.5, "#f2603a"); g.line(12, 2, 9, 8, P.m3); g.line(13, 3, 10, 8, P.m3); g.outline(); },
    wafer: function (g) { g.ell(8, 9, 7, 5, "#6c6e76"); g.ell(8, 8, 7, 5, "#a6a8b0"); g.line(4, 8, 12, 8, "#8d8f97"); g.line(8, 5, 8, 11, "#8d8f97"); g.set(5, 6, "#ffffff"); g.outline(); },
    etch: function (g) { g.rect(2, 6, 8, 4, P.m2); g.rect(2, 6, 8, 1, P.m1); g.rect(3, 10, 3, 4, P.m3); g.rect(10, 7, 2, 2, P.m4); g.rect(12, 7, 4, 2, P.cy); g.set(15, 6, "#ffffff"); g.outline(); },
    collect: function (g) { g.rect(4, 2, 8, 8, P.au2); g.rect(5, 3, 6, 6, P.au1); g.rect(7, 5, 2, 2, P.au3); g.poly([[3, 11], [13, 11], [8, 15]], P.gr2); g.outline(); },
    ship: function (g) { g.poly([[8, 1], [11, 5], [11, 11], [5, 11], [5, 5]], P.m1); g.rect(9, 5, 2, 6, P.m3); g.poly([[5, 8], [2, 12], [5, 11]], P.m3); g.poly([[11, 8], [14, 12], [11, 11]], P.m3); g.ell(8, 6, 1.5, 1.5, P.wind); g.poly([[6, 12], [10, 12], [8, 15]], P.or); g.outline(); },
    build: function (g) { g.rect(6, 6, 2, 9, "#8a5a32"); g.rect(3, 2, 9, 4, P.m3); g.rect(3, 2, 9, 1, P.m2); g.rect(11, 3, 3, 2, P.m4); g.outline(); },
    farm: function (g) { g.rect(1, 12, 14, 3, P.s1); g.ell(8, 12, 6, 7, "#b9f1ff88", "top"); g.ell(8, 11, 3, 2, P.gr2); g.set(8, 8, P.gr1); g.set(5, 7, "#ffffff"); g.outline(); },
    terrafab: function (g) { g.rect(2, 7, 12, 8, P.m2); g.rect(2, 7, 12, 1, P.m1); g.rect(4, 3, 3, 4, P.m3); g.rect(9, 9, 4, 4, P.au2); g.rect(4, 10, 3, 3, P.b2); g.set(5, 2, "#ffffffaa"); g.outline(); },
    rover: function (g) { g.rect(2, 6, 12, 5, P.m1); g.rect(3, 7, 4, 2, P.wind); g.ell(4, 12, 2, 2, "#2b2627"); g.ell(8, 12, 2, 2, "#2b2627"); g.ell(12, 12, 2, 2, "#2b2627"); g.outline(); },
    move: function (g) { g.rect(7, 3, 2, 10, P.m2); g.rect(3, 7, 10, 2, P.m2); g.poly([[8, 0], [5, 4], [11, 4]], P.au1); g.poly([[8, 16], [5, 12], [11, 12]], P.au1); g.poly([[0, 8], [4, 5], [4, 11]], P.au1); g.poly([[16, 8], [12, 5], [12, 11]], P.au1); g.rect(7, 7, 2, 2, P.au3); g.outline(); },
    rare: function (g) { g.poly([[8, 1], [14, 7], [8, 15], [2, 7]], P.au1); g.poly([[8, 3], [12, 7], [8, 13], [4, 7]], P.au2); g.set(7, 5, "#ffffff"); g.outline(); }
  };

  // ---------- registry ----------
  // key -> {cat, w, h, draw(g), alias:[...]}  (w/h = spec size in px; low-res = w/4 x h/4)
  var REG = {};
  function add(key, cat, w, h, draw, alias) { REG[key] = { key: key, cat: cat, w: w, h: h, draw: draw, alias: alias || [] }; }
  add("fc_tile_mars_ground", "tile", 128, 64, function (g) { ground(g, 7); }, ["fc_ground_mars", "fc_tile_ground", "fc_ground_mars_1"]);
  add("fc_tile_mars_ground_2", "tile", 128, 64, function (g) { ground(g, 99); }, ["fc_tile_mars_crater", "fc_ground_mars_2", "fc_tile_ground_2"]);
  add("fc_plot_farm", "plot", 128, 80, plotBed, ["fc_plot_empty", "fc_plot_farm_empty", "fc_plot_soil", "fc_plot_empty"]);
  ["empty", "growing", "ready"].forEach(function (s) { add("fc_plot_dome_" + s, "plot", 128, 128, function (g) { dome(g, s); }, ["fc_dome_" + s, "fc_plot_" + s]); });
  ["potato", "tomato", "algae", "pumpkin"].forEach(function (c) {
    var long = { potato: "space_potato", tomato: "crater_tomato", algae: "algae_bloom", pumpkin: "glow_pumpkin" }[c];
    for (var s = 1; s <= 3; s++) (function (s) { add("fc_crop_" + long + "_" + s, "crop", 128, 128, function (g) { plant(g, c, s); }); })(s);
  });
  add("fc_crop_withered", "crop", 128, 128, function (g) { plant(g, "withered"); });
  ["space_potato", "crater_tomato", "algae_bloom", "glow_pumpkin"].forEach(function (c) {
    add("fc_crop_" + c + "_withered", "crop", 128, 128, function (g) { plant(g, "withered"); });
  });
  ["empty", "grey", "blue", "gold"].forEach(function (s) { add("fc_wafer_" + s, "wafer", 128, 80, function (g) { waferPad(g, s); }, s === "empty" ? ["fc_wafer_pad_empty", "fc_wafer_plot", "fc_wafer_pad"] : ["fc_wafer_plot_" + s]); });
  add("fc_building_habitat_small", "building", 256, 224, function (g) { habitat(g, false); }, ["fc_habitat_small", "fc_building_habitat_1", "fc_habitat_module_small"]);
  add("fc_building_habitat_large", "building", 256, 288, function (g) { habitat(g, true); }, ["fc_habitat_large", "fc_building_habitat_2", "fc_habitat_module_large"]);
  add("fc_building_solar_array", "building", 256, 192, solar, ["fc_solar_array", "fc_building_solar"]);
  add("fc_rocket_pad", "rocket", 256, 160, pad, ["fc_rocket_pad_empty", "fc_rocket_launch_pad", "fc_launch_pad", "fc_building_launch_pad"]);
  add("fc_ui_icon_habitat", "ui", 64, 64, ICON.colonists, ["fc_icon_habitat"]);
  add("fc_ui_icon_locked", "ui", 64, 64, function (g) { g.rect(4, 7, 8, 7, P.au2); g.rect(5, 3, 1, 4, P.m2); g.rect(10, 3, 1, 4, P.m2); g.rect(5, 2, 6, 1, P.m2); g.outline(); }, ["fc_icon_locked"]);
  ["idle", "loading", "launching"].forEach(function (s) { add("fc_rocket_" + s, "rocket", 256, 512, function (g) { rocket(g, s); }, ["fc_rocket_cargo_" + s]); });
  add("fc_machine_etch_laser", "machine", 256, 192, etchLaser, ["fc_etch_laser"]);
  add("fc_machine_litho_h2o", "machine", 256, 256, litho, ["fc_litho_h2o", "fc_machine_lithography_h2o", "fc_machine_lithography"]);
  add("fc_machine_conveyor_straight", "machine", 128, 80, function (g) { conveyor(g, false); }, ["fc_conveyor_straight"]);
  add("fc_machine_conveyor_corner", "machine", 128, 80, function (g) { conveyor(g, true); }, ["fc_conveyor_corner"]);
  add("fc_rover_idle", "rover", 128, 128, function (g) { rover(g, false); }, ["fc_rover"]);
  add("fc_rover_driving", "rover", 128, 128, function (g) { rover(g, true); }, ["fc_rover_drive", "fc_rover"]);
  ["juno", "otis", "priya", "bo"].forEach(function (id) {
    var full = { juno: "juno_park", otis: "otis_ruiz", priya: "priya_vance", bo: "bo_achebe" }[id];
    var st = CREW[id].stripe;
    add("fc_colonist_" + id + "_walk", "colonist", 128, 128, function (g) { astronaut(g, "walk", st, 0); }, ["fc_colonist_walk"]);
    add("fc_colonist_" + id + "_walk_1", "colonist", 128, 128, function (g) { astronaut(g, "walk", st, 0); }, ["fc_colonist_walk_1"]);
    add("fc_colonist_" + id + "_walk_2", "colonist", 128, 128, function (g) { astronaut(g, "walk", st, 1); }, ["fc_colonist_walk_2"]);
    add("fc_colonist_" + id + "_carry", "colonist", 128, 128, function (g) { astronaut(g, "carry", st); }, ["fc_colonist_carry"]);
    add("fc_colonist_" + id + "_water", "colonist", 128, 128, function (g) { astronaut(g, "water", st); }, ["fc_colonist_water"]);
    add("fc_portrait_" + id, "portrait", 256, 256, function (g) { crewPortrait(g, id, "smile"); }, ["fc_portrait_" + full]);
    add("fc_portrait_" + id + "_talking", "portrait", 256, 256, function (g) { crewPortrait(g, id, "talk"); }, ["fc_portrait_" + full]);
    add("fc_portrait_" + id + "_sad", "portrait", 256, 256, function (g) { crewPortrait(g, id, "sad"); }, ["fc_portrait_" + full]);
  });
  ["talking", "happy", "worried"].forEach(function (m) {
    add("fc_portrait_grok_" + m, "portrait", 256, 256, function (g) { grokFace(g, m === "talking" ? "normal" : m, false); }, ["fc_grok_" + m, "fc_face_grok_" + m]);
    add("fc_portrait_grok_" + m + "_open", "portrait", 256, 256, function (g) { grokFace(g, m === "talking" ? "normal" : m, true); }, ["fc_grok_" + m + "_open"]);
  });
  ["talking", "urgent"].forEach(function (m) {
    add("fc_portrait_ground_control_" + m, "portrait", 256, 256, function (g) { gcFace(g, m, false); }, ["fc_groundcontrol_" + m, "fc_ground_control_" + m, "fc_face_ground_control_" + m, "fc_portrait_gc_" + m]);
    add("fc_portrait_ground_control_" + m + "_open", "portrait", 256, 256, function (g) { gcFace(g, m, true); }, ["fc_groundcontrol_" + m + "_open", "fc_ground_control_" + m + "_open"]);
  });
  Object.keys(ICON).forEach(function (k) {
    var tool = ["plow", "seed", "harvest", "feed", "wafer", "etch", "collect", "ship", "build", "farm", "terrafab", "rover", "move"].indexOf(k) >= 0;
    var extra = { feed: ["fc_icon_food"], wafer: ["fc_wafer_grey"], rover: ["fc_rover"], farm: ["fc_dome_ready"], terrafab: ["fc_wafer_gold"], build: [], colonists: ["fc_icon_colonists"] }[k] || [];
    add((tool ? "fc_ui_tool_" : "fc_ui_icon_") + k, "ui", 64, 64, ICON[k], (tool ? ["fc_tool_" + k, "fc_ui_icon_" + k, "fc_ui_" + k] : ["fc_icon_" + k, "fc_ui_" + k, "fc_ui_topbar_" + k]).concat(extra));
  });
  // crop icons for panels (64x64) reuse the stage-3 crop, cropped
  ["space_potato", "crater_tomato", "algae_bloom", "glow_pumpkin"].forEach(function (c) {
    var k = { space_potato: "potato", crater_tomato: "tomato", algae_bloom: "algae", glow_pumpkin: "pumpkin" }[c];
    add("fc_ui_icon_" + c, "ui", 64, 64, function (g) { var t = new Px(32, 32); plant(t, k, 3); for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) { var i = ((y + 5) * 32 + (x + 8)) * 4; if (t.d[i + 3]) g.set(x, y, [t.d[i], t.d[i + 1], t.d[i + 2], t.d[i + 3]]); } }, ["fc_ui_" + c, "fc_crop_" + c + "_icon", "fc_crop_" + c + "_3"]);
  });
  // optional card art (DOM backgrounds; no placeholder needed)
  var CARD_KEYS = ["fc_ui_card_grok_call", "fc_ui_card_earth_transmission", "fc_ui_panel_cargo"];
  var CARD_ALIAS = { fc_ui_card_grok_call: ["fc_ui_grok_call_card", "fc_ui_card_grok"], fc_ui_card_earth_transmission: ["fc_ui_earth_transmission_card", "fc_ui_card_earth"], fc_ui_panel_cargo: ["fc_ui_cargo_panel", "fc_ui_card_cargo"] };

  // ---------- loader ----------
  var ART = { sprites: {}, cards: {}, lilah: [], placeholder: [], ready: false, manifest: null };
  function baseName(p) { var s = String(p || "").split("/").pop().split("\\").pop(); var i = s.lastIndexOf("."); return (i > 0 ? s.slice(0, i) : s).toLowerCase(); }
  function normAnchor(a, w, h, cat) {
    var def = (cat === "ui" || cat === "portrait" || cat === "card") ? [0, 0] : [w / 2, h];
    if (a == null) return def;
    if (typeof a === "string") {
      var s = a.toLowerCase().replace(/[^a-z]/g, "");
      if (s === "bottomcenter" || s === "bc" || s === "centerbottom") return [w / 2, h];
      if (s === "center" || s === "middle") return [w / 2, h / 2];
      if (s === "topleft" || s === "tl") return [0, 0];
      if (s === "bottomleft") return [0, h];
      return def;
    }
    var x, y;
    if (Array.isArray(a)) { x = a[0]; y = a[1]; } else { x = a.x; y = a.y; }
    if (typeof x !== "number" || typeof y !== "number") return def;
    if (x <= 1 && y <= 1) return [x * w, y * h];
    return [x, y];
  }
  // accepts: [ {file|path|name, w,h|size, anchor} ], {files:[...]}, {sprites:[...]}, or { "<name>": {...} }
  function readManifest(m) {
    var out = {};
    if (!m) return out;
    var list = Array.isArray(m) ? m : (m.files || m.sprites || m.assets || m.items || null);
    if (!list && typeof m === "object") { list = []; Object.keys(m).forEach(function (k) { var v = m[k]; if (v && typeof v === "object" && !Array.isArray(v)) { var e = {}; for (var q in v) e[q] = v[q]; if (!e.file && !e.path) e.name = e.name || k; list.push(e); } }); }
    (list || []).forEach(function (e) {
      if (typeof e === "string") e = { file: e };
      var path = e.file || e.path || e.src || e.name; if (!path) return;
      if (path.indexOf(".") < 0) path += ".png";
      var w = e.w || e.width, h = e.h || e.height;
      if (e.size) { if (Array.isArray(e.size)) { w = e.size[0]; h = e.size[1]; } else if (typeof e.size === "string") { var mm = e.size.match(/(\d+)\s*[x×]\s*(\d+)/); if (mm) { w = +mm[1]; h = +mm[2]; } } else if (typeof e.size === "object") { w = e.size.w || e.size.width; h = e.size.h || e.size.height; } }
      var k = (e.key || e.id || "").toLowerCase() || baseName(path);
      out[k] = { path: path.replace(/^\.?\//, ""), w: w, h: h, anchor: e.anchor, frames: e.frames, frame_w: e.frame_w, frame_h: e.frame_h, fps: e.fps };
      if (baseName(path) !== k) out[baseName(path)] = out[k];
    });
    return out;
  }
  var ASSET_V = "fishbowl"; // bump when the PNGs change so a running server hands out the new art, not cached copies
  function loadImg(src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src + (src.indexOf("?") < 0 ? "?v=" + ASSET_V : ""); }); }

  ART.load = function (base) {
    base = base || "assets/";
    var man = null, files = null;
    var getMan = fetch(base + "manifest.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    var getList = fetch("api/assets", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return Promise.all([getMan, getList]).then(function (rs) {
      man = readManifest(rs[0]); ART.manifest = rs[0];
      files = {};
      ((rs[1] && rs[1].files) || []).forEach(function (p) { files[baseName(p)] = { path: p }; });
      function find(key, alias) {
        var names = [key].concat(alias || []);
        for (var i = 0; i < names.length; i++) if (man[names[i]]) return man[names[i]];
        for (i = 0; i < names.length; i++) if (files[names[i]]) return files[names[i]];
        return null;
      }
      function ingest(key, hit, im, cat) {
        if (!im) return null;
        var frames = Math.max(1, +hit.frames || 1);
        // a 2/4/8-wide strip with no frames field still counts as a strip
        if (frames === 1 && im.naturalHeight && im.naturalWidth % im.naturalHeight === 0) {
          var n = im.naturalWidth / im.naturalHeight;
          if (n === 2 || n === 4 || n === 8) frames = n;
        }
        var fwN = im.naturalWidth / frames, fhN = im.naturalHeight;
        var W = frames > 1 ? (+hit.frame_w || fwN) : (+hit.w || fwN);
        var H = frames > 1 ? (+hit.frame_h || fhN) : (+hit.h || (fwN ? fhN * W / fwN : fhN));
        var nat = normAnchor(hit.anchor, W, H, cat);
        ART.sprites[key] = { img: im, w: W, h: H, ax: nat[0], ay: nat[1], lilah: true, file: hit.path, frames: frames, fw: fwN, fh: fhN, fps: +hit.fps || 8 };
        ART.lilah.push(key); return true;
      }
      var jobs = Object.keys(REG).map(function (key) {
        var d = REG[key], hit = find(key, d.alias);
        if (!hit) return Promise.resolve(null);
        return loadImg(base + hit.path).then(function (im) { return ingest(key, hit, im, d.cat); });
      });
      CARD_KEYS.forEach(function (k) { var hit = find(k, CARD_ALIAS[k]); if (hit) jobs.push(loadImg(base + hit.path).then(function (im) { if (im) { ART.cards[k] = base + hit.path; ART.lilah.push(k); } })); });
      // optional 4-direction walk/carry/water strips, when Lilah adds them
      var seenExtra = {};
      function guessCat(k) {
        if (/colonist/.test(k)) return "colonist";
        if (/portrait|grok|groundcontrol|ground_control/.test(k)) return "portrait";
        if (/^fc_ui_|^fc_icon_|^fc_tool_/.test(k)) return "ui";
        if (/crop|withered/.test(k)) return "crop";
        if (/rocket/.test(k)) return "rocket";
        if (/wafer/.test(k)) return "wafer";
        return "sprite";
      }
      function queueExtra(k, hit) {
        if (!k || seenExtra[k] || ART.sprites[k] || !hit || !/^fc_/.test(k)) return;
        seenExtra[k] = true;
        jobs.push(loadImg(base + hit.path).then(function (im) { return ingest(k, hit, im, guessCat(k)); }));
      }
      Object.keys(man).forEach(function (k) { queueExtra(k, man[k]); });
      Object.keys(files).forEach(function (k) { queueExtra(k, man[k] || files[k]); });
      return Promise.all(jobs);
    }).then(function () {
      Object.keys(REG).forEach(function (key) {
        if (ART.sprites[key]) return;
        var d = REG[key], g = new Px(d.w / PIX, d.h / PIX); d.draw(g);
        var c = g.canvas(PIX);
        var anc = (d.cat === "ui" || d.cat === "portrait") ? [0, 0] : [d.w / 2, d.h];
        ART.sprites[key] = { img: c, w: d.w, h: d.h, ax: anc[0], ay: anc[1], lilah: false };
        ART.placeholder.push(key);
      });
      ART.ready = true;
      return ART;
    });
  };
  ART.get = function (key) { return ART.sprites[key] || null; };
  // url for <img> use (icons / portraits)
  var urlCache = {};
  ART.url = function (key) {
    if (urlCache[key]) return urlCache[key];
    var s = ART.sprites[key]; if (!s) return "";
    var u = s.lilah ? s.img.src : s.img.toDataURL("image/png");
    urlCache[key] = u; return u;
  };
  ART.registry = REG;
  ART.CREW_COLORS = CREW;
  window.FCArt = ART;
})();
