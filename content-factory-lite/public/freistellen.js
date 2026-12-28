// Kleidung aus einem Foto lösen: Kopf, Hände, Hose und Bügel weg, nur das Teil bleibt.
// Apple Vision liefert Vordergrund, Gesicht, Hände und Körper (cf-vision teile). Daraus entstehen Startflächen
// "behalten" (1) und "weg" (2), die beide so weit wachsen, bis sie sich an der stärksten Kante treffen.
// Striche aus "Nachputzen" sind weitere Startflächen und haben Vorrang.
// Rechenteil ohne Browser, damit er testbar ist (src/lib/freistellen.test.mjs). Zeichnen nur in cut().
(() => {
  const KEEP = 1, OFF = 2;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // Umrisslinie (konvexe Hülle) um Punkte
  function hullOf(pts) {
    const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (q) => { const o = []; for (const c of q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (c[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (c[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(c); } return o.slice(0, -1); };
    return [...half(p), ...half(p.reverse())];
  }

  function painter(w, h) {
    const m = new Uint8Array(w * h);
    const disc = (x, y, r, v) => {
      for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(h - 1, y + r); j++)
        for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(w - 1, x + r); i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) m[j * w + i] = v;
    };
    const line = (p, r, v) => {
      if (p.length === 1) return disc(p[0][0], p[0][1], r, v);
      for (let k = 1; k < p.length; k++) { const n = Math.max(1, Math.ceil(dist(p[k - 1], p[k]) / Math.max(1, r / 2))); for (let i = 0; i <= n; i++) disc(...mix(p[k - 1], p[k], i / n), r, v); }
    };
    const poly = (p, v) => {
      for (let j = 0; j < h; j++) {
        const xs = [];
        for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; if ((a[1] <= j) !== (b[1] <= j)) xs.push(a[0] + (j - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil(xs[k])); i <= Math.min(w - 1, xs[k + 1]); i++) m[j * w + i] = v;
      }
    };
    return { m, disc, line, poly };
  }

  const onChest = (c, t, w, h) => (t.bodies ?? []).some((b) => {
    const n = b.neck_1_joint, s = b.left_shoulder_1_joint ?? b.right_shoulder_1_joint;
    return n && s && Math.abs(c[0] - n[0] * w) < Math.abs(s[0] - n[0]) * w * 0.8 && c[1] > n[1] * h;
  });
  // Automatische Startflächen, jede einzeln: Streicht jemand mit dem Gegenteil darüber, fällt die ganze Fläche weg.
  function autoSeeds(w, h, t, d, fg) {
    const P = (p) => [p[0] * w, p[1] * h], out = [], add = (v, fn, head) => { const q = painter(w, h); fn(q); out.push({ v, m: q.m, head }); };
    for (const f of t?.faces ?? []) {
      const [x, y, bw, bh] = [f.box[0] * w, f.box[1] * h, f.box[2] * w, f.box[3] * h], c = [x + bw / 2, y + bh / 2];
      add(OFF, (q) => {
        if (f.contour.length > 4) q.poly(f.contour.map((p) => mix(c, P(p), 0.86)), OFF);
        q.poly([[x + bw * 0.12, y - bh * 0.45], [x + bw * 0.88, y - bh * 0.45], [x + bw * 0.88, y + bh * 0.4], [x + bw * 0.12, y + bh * 0.4]], OFF);
      }, true);
    }
    for (const hand of t?.hands ?? []) {
      const by = {};
      for (const [k, p] of Object.entries(hand)) if (!/WRI|CMC/.test(k)) // Handgelenk und Daumenwurzel stecken oft im Ärmel
        (by[k[5]] ??= []).push(P(p));
      const all = Object.values(by).flat();
      if (all.length < 4) continue;
      const c = all.reduce((a, p) => [a[0] + p[0] / all.length, a[1] + p[1] / all.length], [0, 0]), r = Math.max(2, Math.max(...all.map((p) => dist(p, c))) * 0.12);
      if (!onChest(c, t, w, h)) add(OFF, (q) => { for (const p of all) q.line([mix(p, c, 0.1), c], r, OFF); });
    }
    for (const b of t?.bodies ?? []) {
      const g = (k) => (b[k] ? P(b[k]) : null), neck = g('neck_1_joint'), head = g('head_joint');
      if (!neck) continue;
      const flip = (p) => p && [2 * neck[0] - p[0], p[1]];
      const L = g('left_shoulder_1_joint') ?? flip(g('right_shoulder_1_joint')), R = g('right_shoulder_1_joint') ?? flip(L);
      if (head && !(t.faces ?? []).length) { const r = dist(head, neck) * 0.36; add(OFF, (q) => q.line([[head[0], 0], head], r, OFF), true); }
      if (!L || !R) continue;
      const sw = dist(L, R), hl = g('left_upLeg_joint'), hr = g('right_upLeg_joint'), one = hl ?? hr, hip = hl && hr ? mix(hl, hr, 0.5) : g('root') ?? (one && [neck[0], one[1]]); // eine Hüfte allein reicht
      const top = mix(neck, mix(L, R, 0.5), 0.5), len = hip ? hip[1] - top[1] : sw * 1.25, low = hip ?? [top[0], top[1] + len];
      add(KEEP, (q) => q.poly([[...mix(L, R, 0.12)], [...mix(R, L, 0.12)], [low[0] - sw * 0.3, top[1] + len * 0.8], [low[0] + sw * 0.3, top[1] + len * 0.8]].map(([x, y], i) => [x, i < 2 ? y + sw * 0.16 : y]), KEEP));
      for (const s of ['left', 'right']) { const a = g(s + '_shoulder_1_joint'), e = g(s + '_forearm_joint'); if (a && e) add('arm', (q) => q.line([mix(a, e, 0.25), mix(a, e, 0.95)], sw * 0.05, KEEP)); }
      // shortcut: Hüfthöhe = Saum, passt für Jacken und Pullover. Bei langen Mänteln einmal mit "Behalten" unten darüberstreichen.
      const strip = (y, k) => add(OFF, (q) => q.poly([[low[0] - sw * k, y], [low[0] + sw * k, y], [low[0] + sw * k, h + 2], [low[0] - sw * k, h + 2]], OFF));
      if (hip) strip(hip[1] + len * 0.1, 0.9);
      else if (h - neck[1] > sw * 1.9) { // Hüfte nicht erkannt: unterer Bildrand zählt als Hose, wenn er eine klar andere Farbe hat als die Brust
        const mean = (y0, y1) => { const a = [0, 0, 0]; let c = 0; for (let y = Math.round(y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, Math.round(low[0] - sw * 0.3)); x < Math.min(w, low[0] + sw * 0.3); x++) { const i = y * w + x; if (fg[i]) { a[0] += d[i * 4]; a[1] += d[i * 4 + 1]; a[2] += d[i * 4 + 2]; c++; } } return c > 20 ? a.map((v) => v / c) : null; };
        const a = mean(top[1] + len * 0.2, top[1] + len * 0.6), b = mean(h * 0.95, h);
        if (a && b && dist(a, b) + Math.abs(a[2] - b[2]) > 70) strip(h * 0.95, 0.5);
      }
    }
    if (!(t?.bodies ?? []).length && !(t?.faces ?? []).length) { // Bügel oder Haken: oberster Zipfel mit klar anderer Farbe als die Mitte
      let y0 = h, y1 = 0;
      for (let i = 0; i < w * h; i++) if (fg[i]) { const y = (i / w) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const part = (a, b) => { const px = [], m = [0, 0, 0]; for (let i = w * Math.round(y0 + (y1 - y0) * a); i < w * Math.round(y0 + (y1 - y0) * b); i++) if (fg[i]) { px.push(i); for (let z = 0; z < 3; z++) m[z] += d[i * 4 + z]; } return { px, c: m.map((v) => v / (px.length || 1)) }; };
      const tip = part(0, 0.045), mid = part(0.35, 0.7), far = (q) => Math.abs(q[0] - mid.c[0]) + Math.abs(q[1] - mid.c[1]) + Math.abs(q[2] - mid.c[2]);
      if (tip.px.length > 10 && far(tip.c) > 90) { add(OFF, (q) => { for (const i of tip.px) q.m[i] = OFF; }, true); add(KEEP, (q) => { for (const i of mid.px) if (far([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) < 110) q.m[i] = KEEP; }); }
    }
    return out;
  }

  const joints = (hand, w, h) => Object.entries(hand).filter(([k]) => !/WRI|CMC/.test(k)).map(([, p]) => [p[0] * w, p[1] * h]);
  const middle = (pts) => pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  const gap = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const rgb = (d, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
  const typical = (d, idx) => [0, 1, 2].map((z) => idx.map((i) => d[i * 4 + z]).sort((a, b) => a - b)[idx.length >> 1] ?? 0);

  // Hände vor dem Teil: Fläche, die danach mit Stoff überdeckt wird. Dazu Hautreste direkt daneben.
  function fists(d, w, h, fg, t, strokes = []) {
    const out = [];
    for (const hand of t?.hands ?? []) {
      const pts = joints(hand, w, h); if (pts.length < 4) continue;
      const c = middle(pts), size = Math.max(...pts.map((p) => dist(p, c)));
      if (!onChest(c, t, w, h) || strokes.some((k) => k.v === KEEP && k.p.some((p) => dist([p[0] * w, p[1] * h], c) < size))) continue;
      const o = hullOf(pts).map((p) => mix(c, p, 1.15)), q = painter(w, h); q.poly(o, 1); q.line([...o, o[0]], size * 0.12, 1);
      const skin = typical(d, pts.map((p) => Math.round(p[1]) * w + Math.round(p[0])).filter((i) => i >= 0 && i < w * h));
      const wide = painter(w, h); wide.poly(o, 1); wide.line([...o, o[0]], size * 0.6, 1);
      const ring = []; for (let i = 0; i < w * h; i++) if (wide.m[i] && !q.m[i] && fg[i]) ring.push(i);
      const cloth = typical(d, ring), rest = painter(w, h);
      const red = (v) => v[0] - (v[1] + v[2]) / 2; // Haut ist rötlicher als der Stoff daneben
      for (const i of ring) { const v = rgb(d, i); if (gap(v, skin) < gap(v, cloth) * 0.8 || red(v) > red(cloth) + Math.max(9, (red(skin) - red(cloth)) * 0.35)) rest.disc(i % w, (i / w) | 0, 2, 1); }
      const px = []; for (let i = 0; i < w * h; i++) if (fg[i] && (q.m[i] || (rest.m[i] && wide.m[i]))) px.push(i);
      out.push(px);
    }
    return out;
  }

  // Bündchen gerade abschließen: quer zum Handgelenk dort schneiden, wo das Teil im Mittel aufhört
  function cuffs(keep, d, fg, w, h, t, strokes = []) {
    const wrists = (t?.bodies ?? []).flatMap((b) => [b.left_hand_joint, b.right_hand_joint]).filter(Boolean).map((p) => [p[0] * w, p[1] * h]);
    for (const hand of t?.hands ?? []) {
      const pts = joints(hand, w, h); if (pts.length < 4) continue;
      const c = middle(pts), own = Object.entries(hand).find(([k]) => k.endsWith('WRI'))?.[1];
      const o = own ? [own[0] * w, own[1] * h] : [...wrists].sort((a, b) => dist(a, c) - dist(b, c))[0]; // Vision findet das Handgelenk im Ärmel oft nur über die Körperhaltung
      if (!o) continue;
      const len = dist(o, c), size = Math.max(...pts.map((p) => dist(p, c)));
      if (len < 4 || len > size * 4 || onChest(c, t, w, h)) continue;
      if (strokes.some((k) => k.p.some((p) => Math.hypot(p[0] * w - o[0], p[1] * h - o[1]) < len * 1.5))) continue; // von Hand nachgeputzt
      const u = [(c[0] - o[0]) / len, (c[1] - o[1]) / len], at = (q, v) => { const x = Math.round(o[0] + u[0] * q - u[1] * v), y = Math.round(o[1] + u[1] * q + u[0] * v); return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
      const wide = Math.ceil(size * 1.5), row = (q) => { const px = []; for (const dir of [1, -1]) for (let v = dir > 0 ? 0 : -1; Math.abs(v) <= wide; v += dir) { const i = at(q, v); if (i < 0 || !fg[i]) break; px.push(i); } return px; };
      let cut = null;
      for (let q = Math.round(len); q > -len * 1.5 && cut === null; q--) { const px = row(q); if (px.length > 3 && px.filter((i) => keep[i]).length > px.length * 0.6) cut = q; }
      if (cut === null) continue;
      const skin = typical(d, pts.map((p) => Math.round(p[1]) * w + Math.round(p[0])).filter((i) => i >= 0 && i < w * h));
      for (let q = cut + 1, end = cut + size * 0.6; q < end; q++) { const px = row(q); if (px.length > 3 && gap(typical(d, px), skin) > 110) cut = q; else if (q > cut + size * 0.25) break; } // andersfarbiges Bündchen mitnehmen
      for (let q = cut - size; q <= len + size * 1.8; q += 0.5) for (const i of row(q)) keep[i] = q <= cut ? 1 : 0;
    }
    return keep;
  }

  // d = RGBA in Arbeitsgröße, fg = Vordergrund 0/1, strokes = [{ v, r, p }] in Anteilen von Breite/Höhe (r von der Breite)
  function seeds(d, w, h, fg, t, strokes = []) {
    const n = w * h, user = painter(w, h), id = new Uint8Array(n), auto = autoSeeds(w, h, t, d, fg), s = new Uint8Array(n);
    for (const k of strokes) user.line(k.p.map((p) => [p[0] * w, p[1] * h]), Math.max(1, k.r * w), k.v);
    const avg = (m, v) => { const a = [0, 0, 0]; let c = 0; for (let i = 0; i < n; i++) if (m[i] === v && fg[i]) { a[0] += d[i * 4]; a[1] += d[i * 4 + 1]; a[2] += d[i * 4 + 2]; c++; } return c ? a.map((x) => x / c) : null; };
    const face = auto.find((a) => a.v === OFF), skin = face && (t.faces ?? []).length ? avg(face.m, OFF) : null;
    for (const v of [KEEP, OFF]) for (const a of auto) { // "weg" zuletzt: eine Hand vor der Jacke gewinnt gegen die Brust
      if ((a.v === 'arm' ? KEEP : a.v) !== v) continue;
      if (a.v === 'arm' && skin) { const c = avg(a.m, KEEP); if (c && Math.hypot(c[0] - skin[0], c[1] - skin[1], c[2] - skin[2]) < 45) continue; } // nackter Arm
      let hit = false;
      for (let i = 0; i < n && !hit; i++) hit = a.m[i] && user.m[i] && user.m[i] !== v;
      if (!hit) for (let i = 0; i < n; i++) if (a.m[i] && fg[i]) { s[i] = v; id[i] = v === OFF && !a.head ? 2 : 1; } // 2 = Hand oder Hose
    }
    let keep = false, off = false;
    for (let i = 0; i < n; i++) { if (user.m[i] && fg[i]) { s[i] = user.m[i]; id[i] = 1; } if (s[i] === KEEP) keep = true; if (s[i] === OFF) off = true; }
    if (off && !keep) { // nichts erkannt, aber jemand hat etwas weggestrichen: Mitte des Teils behalten
      let x = 0, y = 0, c = 0;
      for (let i = 0; i < n; i++) if (fg[i] && !s[i]) { x += i % w; y += (i / w) | 0; c++; }
      const q = painter(w, h), r = Math.sqrt(c) * 0.22;
      if (c) q.disc(x / c, y / c, r, KEEP);
      for (let i = 0; i < n; i++) if (q.m[i] && fg[i] && !s[i]) s[i] = KEEP;
    }
    return { s, off, id };
  }

  function segment(d, w, h, fg, s, id = s) {
    const n = w * h, B = 16, hist = [null, new Float32Array(B ** 3), new Float32Array(B ** 3)], sum = [0, 0, 0];
    const bin = (i) => ((d[i * 4] >> 4) * B + (d[i * 4 + 1] >> 4)) * B + (d[i * 4 + 2] >> 4);
    for (let i = 0; i < n; i++) if (s[i]) { // Farben der Startflächen, auf Nachbarfarben verschmiert
      sum[s[i]]++;
      const r = d[i * 4] >> 4, g = d[i * 4 + 1] >> 4, b = d[i * 4 + 2] >> 4;
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const R = r + x, G = g + y, Z = b + z; if (R >= 0 && G >= 0 && Z >= 0 && R < B && G < B && Z < B) hist[s[i]][(R * B + G) * B + Z] += 1 / (1 + 2 * (Math.abs(x) + Math.abs(y) + Math.abs(z))); }
    }
    const own = [null, new Uint8Array(n), new Uint8Array(n)]; // Aufpreis 0..24, wenn die Farbe eher zur anderen Seite passt
    for (let i = 0; i < n; i++) if (fg[i]) { const c = bin(i), a = hist[1][c] / sum[1] + 1e-5, b = hist[2][c] / sum[2] + 1e-5; own[1][i] = Math.round(24 * b / (a + b)); own[2][i] = Math.round(24 * a / (a + b)); }
    const MAX = 255, best = new Uint32Array(n).fill(0xffffffff), lab = new Uint8Array(n), from = Uint8Array.from(id), ring = Array.from({ length: MAX + 1 }, () => []);
    let left = 0;
    for (let i = 0; i < n; i++) if (s[i]) { best[i] = 0; lab[i] = s[i]; ring[0].push(i); left++; }
    for (let c = 0; left; c++) {
      const b = ring[c % (MAX + 1)];
      for (let q = 0; q < b.length; q++) {
        const i = b[q]; left--;
        if (best[i] !== c) continue;
        const x = i % w, l = lab[i];
        for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= n || !fg[j]) continue;
          const e = Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2]);
          const k = c + Math.min(MAX, 1 + own[l][j] + ((e * e) >> 6));
          if (k < best[j]) { best[j] = k; lab[j] = l; from[j] = from[i]; ring[k % (MAX + 1)].push(j); left++; }
        }
      }
      b.length = 0;
    }
    const keep = new Uint8Array(n);
    for (let i = 0; i < n; i++) keep[i] = fg[i] && lab[i] === KEEP && (s[i] === KEEP || hist[2][bin(i)] / sum[2] < 25 * (hist[1][bin(i)] / sum[1] + 1e-5)) ? 1 : 0; // Hautreste raus
    // Bündchen und Saum: der Streifen zwischen Teil und Hand/Hose gehört zum Teil, wenn er anders aussieht als Hand oder Hose
    const c = [0, 0, 0]; let m = 0;
    const near = Math.round(h * 0.022), far = (i) => { const q = local(i); return q && Math.abs(d[i * 4] - q[0]) + Math.abs(d[i * 4 + 1] - q[1]) + Math.abs(d[i * 4 + 2] - q[2]) > 150; };
    const cell = 24, cw = Math.ceil(w / cell), sums = new Float32Array(cw * Math.ceil(h / cell) * 4);
    for (let i = 0; i < n; i++) if (fg[i] && lab[i] === OFF && from[i] === 2) { const k = (((i / w) | 0) / cell | 0) * cw + ((i % w) / cell | 0); for (let z = 0; z < 3; z++) { sums[k * 4 + z] += d[i * 4 + z]; c[z] += d[i * 4 + z]; } sums[k * 4 + 3]++; m++; }
    const local = (i) => { // mittlere Farbe der Hand/Hose rund um den Punkt
      const X = (i % w) / cell | 0, Y = ((i / w) | 0) / cell | 0, a = [0, 0, 0]; let q = 0;
      for (let y = Y; y <= Y + 2; y++) for (let x = X - 1; x <= X + 1; x++) { const k = (y * cw + x) * 4; if (x < 0 || x >= cw || !(sums[k + 3] > 0)) continue; for (let z = 0; z < 3; z++) a[z] += sums[k + z]; q += sums[k + 3]; }
      return q ? a.map((v) => v / q) : m ? c.map((v) => v / m) : null;
    };
    let edge = [];
    for (let i = 0; i < n; i++) if (keep[i]) edge.push(i);
    for (let q = 0; q < near; q++) { const next = []; for (const i of edge) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i + w]) if (j >= 0 && j < n && fg[j] && !keep[j] && from[j] === 2 && s[j] !== OFF && far(j)) { keep[j] = 1; next.push(j); } } edge = next; }
    return keep;
  }

  // Zusammenhängende Flächen von val; fn(pixel) je Fläche
  function areas(m, w, h, val, fn) {
    const seen = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (m[i] === val && !seen[i]) {
      const px = [i]; seen[i] = 1;
      for (let q = 0; q < px.length; q++) { const k = px[q], x = k % w; for (const j of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (j >= 0 && j < w * h && m[j] === val && !seen[j]) { seen[j] = 1; px.push(j); } }
      fn(px);
    }
  }
  // Einfarbiger Hintergrund, der zwischen Arm und Körper stehen geblieben ist, gehört nicht zum Vordergrund
  function backdrop(d, fg, w, h) {
    const n = w * h, out = []; for (let i = 0; i < n; i += 3) if (!fg[i]) out.push(i);
    if (out.length < 200) return fg;
    const bg = typical(d, out), like = (i, k) => gap(rgb(d, i), bg) < k;
    if (out.filter((i) => like(i, 45)).length < out.length * 0.8) return fg; // unruhiger Hintergrund
    const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = fg[i] && like(i, 16) ? 1 : 0;
    const res = fg.slice(), outer = new Uint8Array(n);
    areas(fg, w, h, 0, (p) => { if (p.some((i) => { const x = i % w, y = (i / w) | 0; return !x || !y || x === w - 1 || y === h - 1; })) for (const i of p) outer[i] = 1; });
    areas(m, w, h, 1, (p) => {
      const open = p.some((i) => { const x = i % w; return [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].some((j) => j >= 0 && j < n && outer[j]); });
      if (!open && p.length > n * 0.0003 && p.length < n * 0.02) for (const i of p) res[i] = 0; // am Außenrand wäre es eher ein Glanzlicht auf der Schulter
    });
    return res;
  }
  // Umriss glätten, Krümel weg, kleine Löcher zu
  function tidy(keep, fg, w, h) {
    for (let q = 0; q < 2; q++) { const o = keep.slice(); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (!fg[i]) continue; let c = 0, t = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const j = i + b * w + a; if (fg[j]) { t++; c += o[j]; } } keep[i] = c * 2 > t ? 1 : 0; } }
    let big = 0; const parts = [];
    areas(keep, w, h, 1, (p) => { big = Math.max(big, p.length); parts.push(p); });
    for (const p of parts) if (p.length < big * 0.02) for (const i of p) keep[i] = 0;
    areas(keep, w, h, 0, (p) => { if (p.length < w * h * 0.0006 && p.every((i) => fg[i])) for (const i of p) keep[i] = 1; });
    return keep;
  }

  // Halsöffnung und Löcher: was weggenommen wurde und trotzdem innerhalb der Umrisslinie liegt.
  // top = offene Fläche oben (Kopf, Hals, Bügel) mit linker und rechter Spitze, holes = ganz vom Teil umschlossen (Hand davor)
  function inside(keep, fg, w, h) {
    const pts = []; let y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (keep[y * w + x]) { if (a < 0) a = x; b = x; } if (a >= 0) { pts.push([a, y], [b, y]); y0 = Math.min(y0, y); y1 = y; } }
    if (pts.length < 6) return { top: null, holes: [] };
    const hull = painter(w, h); hull.poly(hullOf(pts), 1);
    const m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) m[i] = hull.m[i] && !keep[i] ? 1 : 0;
    let top = null; const holes = [];
    areas(m, w, h, 1, (p) => {
      const gone = p.filter((i) => fg[i]).length;
      if (gone < w * h * 0.0004) return;
      const open = p.some((i) => { const x = i % w; return [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].some((j) => j < 0 || j >= w * h || !hull.m[j]); });
      const ys = p.map((i) => (i / w) | 0), hi = ys.reduce((a, b) => Math.min(a, b), h);
      if (!open && gone > p.length * 0.7) { holes.push(p); return; }
      if (open && gone > p.length * 0.4 && hi < y0 + (y1 - y0) * 0.3 && (!top || p.length > top.px.length)) {
        const xs = p.map((i) => i % w), xl = xs.reduce((a, b) => Math.min(a, b), w), xr = xs.reduce((a, b) => Math.max(a, b), 0);
        const edge = (x) => { let y = h; for (const i of p) if (i % w === x) y = Math.min(y, (i / w) | 0); return y; };
        top = { px: p, l: [xl, edge(xl)], r: [xr, edge(xr)], bottom: ys.reduce((a, b) => Math.max(a, b), 0) };
      }
    });
    return { top, holes };
  }

  // Alles zusammen im Browser. src = Bild (Canvas), mask = Vordergrund von Vision (gleich groß), o = { strokes, fill, mirror: { side, x, y } }
  function cut(src, mask, t, o = {}) {
    const W = src.width, H = src.height, f = Math.min(1, 900 / Math.max(W, H)), w = Math.round(W * f), h = Math.round(H * f);
    const cv = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const k = c.getContext('2d', { willReadFrequently: true }); k.imageSmoothingQuality = 'high'; return [c, k]; };
    const [, sk] = cv(w, h); sk.drawImage(src, 0, 0, w, h); const d = sk.getImageData(0, 0, w, h).data;
    const [, mk] = cv(w, h); mk.drawImage(mask, 0, 0, w, h); const md = mk.getImageData(0, 0, w, h).data, raw = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) raw[i] = md[i * 4] > 110 ? 1 : 0;
    const back = painter(w, h); for (const k of o.strokes ?? []) back.line(k.p.map((p) => [p[0] * w, p[1] * h]), Math.max(1, k.r * w), k.v === KEEP ? 1 : 0);
    const fg = backdrop(d, raw, w, h).map((v, i) => v || back.m[i]), cleaned = raw.some((v, i) => v !== fg[i]);
    const { s, off, id: from } = seeds(d, w, h, fg, t, o.strokes), keep = off ? cuffs(tidy(segment(d, w, h, fg, s, from), fg, w, h), d, fg, w, h, t, o.strokes) : fg;
    const grown = back.m.some(Boolean);
    const { top, holes } = off ? inside(keep, fg, w, h) : { top: null, holes: [] };
    const hands = fists(d, w, h, fg, t, o.strokes);
    const stencil = (test) => { const [c, k] = cv(w, h), id = k.createImageData(w, h); for (let i = 0; i < w * h; i++) id.data[i * 4 + 3] = test(i) ? 255 : 0; k.putImageData(id, 0, 0); return c; };
    const white = (c) => { const k = c.getContext('2d'); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#fff'; k.fillRect(0, 0, w, h); return c; };
    // Maske in voller Größe: Vordergrund von Vision mal weichgezeichnete Auswahl
    const [, m2] = cv(W, H); m2.drawImage(mask, 0, 0, W, H); if (grown) m2.drawImage(white(stencil((i) => back.m[i])), 0, 0, W, H);
    const [, k2] = cv(W, H); k2.filter = `blur(${0.9 / f}px)`; k2.drawImage(stencil((i) => keep[i]), 0, 0, W, H); k2.filter = 'none';
    const [out, c] = cv(W, H); c.drawImage(src, 0, 0);
    const id = c.getImageData(0, 0, W, H), a = id.data, vm = m2.getImageData(0, 0, W, H).data, km = k2.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i++) a[i * 4 + 3] = off || cleaned ? Math.min(vm[i * 4], Math.max(0, Math.min(255, (km[i * 4 + 3] - 90) * 3.4))) : vm[i * 4];
    for (const p of [...hands, ...holes]) if (p.length) patch(a, W, H, p, w, f);
    if (o.mirror?.side) mirror(a, W, H, o.mirror);
    edges(a, W, H, Math.max(1, Math.round(Math.max(W, H) / 1100)));
    c.putImageData(id, 0, 0);
    if (top && o.fill !== false) opening(c, cv, keep, d, w, h, f, top);
    const res = crop(out, cv);
    if (res) { let low = 0; for (let x = 0; x < W; x++) low += a[((H - 3) * W + x) * 4 + 3] > 200; res.flat = low > W * 0.2; } // Teil reicht bis an den unteren Bildrand
    return res;
  }
  // Loch (Hand vor dem Teil): das Stück Stoff direkt darüber in gespiegelten Bahnen nach unten legen, so läuft auch ein Reißverschluss durch
  function patch(a, W, H, px, w, f) {
    const hole = new Set(px), ys = px.map((i) => (i / w) | 0), xs = px.map((i) => i % w), lo = (v) => v.reduce((p, q) => Math.min(p, q)), hi = (v) => v.reduce((p, q) => Math.max(p, q));
    const pad = Math.ceil(5 / f), y0 = Math.floor(lo(ys) / f) - pad, y1 = Math.ceil(hi(ys) / f) + pad, x0 = Math.floor(lo(xs) / f) - pad, x1 = Math.ceil(hi(xs) / f) + pad;
    const run = Math.min(y0 - 1, Math.max(12, Math.round((y1 - y0) * 0.13)));
    if (run < 8) return;
    const src = a.slice(), R = 5; // Abstand zum Loch in Arbeitspunkten = weicher Übergang
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      const X = Math.round(x * f), Y = Math.round(y * f); let near = 99;
      for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) if (hole.has((Y + b) * w + X + c)) near = Math.min(near, Math.hypot(b, c));
      if (near > R) continue;
      let k = (y - y0) % (2 * run); if (k >= run) k = 2 * run - 1 - k;
      const to = (y * W + x) * 4, from = ((y0 - 1 - k) * W + x) * 4, t = near < 3 ? 1 : 1 - (near - 3) / (R - 2);
      if (y0 - 1 - k < 0 || src[from + 3] < 250) continue;
      for (let z = 0; z < 4; z++) a[to + z] = src[from + z] * t + src[to + z] * (1 - t);
    }
  }
  // Untere Hälfte einer Seite aus der anderen spiegeln (Arm verdeckt das Teil)
  function mirror(a, W, H, { side, x = 0.5, y = 0.6 }) {
    const ax = x * W, y0 = y * H, band = H * 0.05, src = a.slice();
    for (let j = Math.max(0, Math.floor(y0)); j < H; j++) {
      const t = Math.min(1, (j - y0) / band);
      for (let i = side === 'l' ? 0 : Math.ceil(ax); i < (side === 'l' ? ax : W); i++) {
        const k = Math.round(2 * ax - i), to = (j * W + i) * 4, from = (j * W + k) * 4, A = k >= 0 && k < W ? src[from + 3] : 0, B = src[to + 3], al = A * t + B * (1 - t);
        for (let z = 0; z < 3; z++) a[to + z] = al ? ((A ? src[from + z] : 0) * A * t + src[to + z] * B * (1 - t)) / al : 0;
        a[to + 3] = al;
      }
    }
  }
  // Rand enger ziehen und Farbe von innen nehmen, sonst bleibt ein heller Saum vom alten Hintergrund
  function edges(a, W, H, r) {
    const A = new Uint8Array(W * H), S = a.slice(), R = r * 3;
    for (let i = 0; i < W * H; i++) A[i] = a[i * 4 + 3];
    const low = (x, y, q) => { for (let b = -q; b <= q; b += q) for (let c = -q; c <= q; c += q) { const X = x + c, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H && A[Y * W + X] < 250) return true; } return false; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!A[i] || !low(x, y, r)) continue;
      let q = 0; const p = [0, 0, 0];
      for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const X = x + c, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H || A[Y * W + X] < 250 || low(X, Y, r)) continue; const g = 1 / (1 + b * b + c * c), j = (Y * W + X) * 4; q += g; p[0] += S[j] * g; p[1] += S[j + 1] * g; p[2] += S[j + 2] * g; }
      if (q) for (let z = 0; z < 3; z++) a[i * 4 + z] = p[z] / q;
      a[i * 4 + 3] = Math.max(0, Math.min(255, (A[i] - 110) / 125 * 255));
    }
  }
  // Kragen oder Kapuze innen: dunkler Verlauf in der Farbe des Teils, oben ein Stoffrand
  function opening(c, cv, keep, d, w, h, f, top) {
    const s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < w * h; i += 7) if (keep[i]) { s[0] += d[i * 4]; s[1] += d[i * 4 + 1]; s[2] += d[i * 4 + 2]; n++; }
    const tone = (k) => `rgb(${s.map((v) => Math.min(255, v / n * k)).join()})`, W = c.canvas.width, H = c.canvas.height;
    const [l, r] = [top.l, top.r].map((p) => [p[0] / f, p[1] / f]), wide = r[0] - l[0], up = wide * 0.07, y0 = Math.min(l[1], r[1]) - up, y1 = top.bottom / f;
    const [m, q] = cv(w, h), id = q.createImageData(w, h);
    for (const i of top.px) id.data[i * 4 + 3] = 255;
    q.putImageData(id, 0, 0);
    const [g, k] = cv(W, H); k.filter = `blur(${1.5 / f}px)`; for (let i = 0; i < 4; i++) k.drawImage(m, 0, 0, W, H); k.filter = 'none';
    k.globalCompositeOperation = 'source-in'; const lg = k.createLinearGradient(0, y0, 0, y1); lg.addColorStop(0, tone(0.62)); lg.addColorStop(0.45, tone(0.33)); lg.addColorStop(1, tone(0.1)); k.fillStyle = lg; k.fillRect(0, 0, W, H);
    const arc = (x, e) => { x.moveTo(...l); x.quadraticCurveTo((l[0] + r[0]) / 2, (l[1] + r[1]) / 2 - e * 2, ...r); };
    c.save(); c.globalCompositeOperation = 'destination-over'; c.drawImage(g, 0, 0);
    c.beginPath(); arc(c, up * 0.45); c.closePath(); c.fillStyle = tone(0.62); c.fill();
    c.beginPath(); arc(c, up); c.closePath(); c.fillStyle = tone(0.93); c.fill(); c.restore();
  }
  function crop(cnv, cv) {
    const { width: W, height: H } = cnv, a = cnv.getContext('2d').getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < W * H; i++) if (a[i * 4 + 3] > 30) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const [o, k] = cv(x1 - x0 + 9, y1 - y0 + 9); k.drawImage(cnv, 4 - x0, 4 - y0); o.x = x0 - 4; o.y = y0 - 4; return o;
  }
  globalThis.Frei = { KEEP, OFF, seeds, segment, tidy, inside, cut };
})();
