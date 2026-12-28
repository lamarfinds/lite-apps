// Zeichnet das mitgelieferte Sticker-Paket nach assets/stickers/<Kategorie>/<Name>.svg. Aufruf: node scripts/stickers.mjs
// Alles selbst gezeichnet, keine fremden Bilder. Die App kopiert das Paket beim Start in die Bibliothek (server/index.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'stickers');
const INK = '#2a1f3d';
const pack = {};
const FIT = { Party: [0.86, 256, 480], 'Herz gebrochen': [0.9, 256, 270], Ziel: [0.94, 200, 300], Rakete: [0.84, 256, 256], Flugzeug: [0.93, 256, 256], Nachdenken: [0.95, 256, 240] }; // ragt sonst über den Rand
const add = (cat, name, body, w = 512, h = 512) => {
  if (FIT[name]) { const [k, x, y] = FIT[name]; body = `<g transform="translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})">${body}</g>`; }
  (pack[cat] ??= {})[name] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
};
const lg = (id, a, b, angle = 90) => `<linearGradient id="${id}" gradientTransform="rotate(${angle} .5 .5)"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const rg = (id, a, b, cx = 0.38, cy = 0.3) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r=".8"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const L = (d, color = INK, w = 18) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const R = (x, y, w, h, r, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const G = (t, body) => `<g transform="${t}">${body}</g>`;
const T = (text, x, y, size, fill = '#fff', extra = '') => `<text x="${x}" y="${y}" font-family="Arial Rounded MT Bold, Arial Black, sans-serif" font-size="${size}" text-anchor="middle" fill="${fill}" ${extra}>${text}</text>`;
const heart = (x, y, s, fill, extra = '') => G(`translate(${x} ${y}) scale(${s})`, P('M0 88C-70 40-100 6-100-34C-100-70-73-94-42-94C-22-94-8-84 0-68C8-84 22-94 42-94C73-94 100-70 100-34C100 6 70 40 0 88Z', fill, extra));
const starPts = (cx, cy, R1, r, n = 5, rot = -90) => Array.from({ length: n * 2 }, (_, i) => { const a = (rot + (i * 180) / n) * Math.PI / 180, q = i % 2 ? r : R1; return `${(cx + Math.cos(a) * q).toFixed(1)} ${(cy + Math.sin(a) * q).toFixed(1)}`; }).join(' ');
const star = (cx, cy, r, fill, extra = '') => `<polygon points="${starPts(cx, cy, r, r * 0.5)}" fill="${fill}" stroke="${fill}" stroke-width="${r * 0.16}" stroke-linejoin="round" ${extra}/>`;
const burst = (cx, cy, r1, r2, n, fill, extra = '') => `<polygon points="${starPts(cx, cy, r1, r2, n)}" fill="${fill}" stroke-linejoin="round" ${extra}/>`;
const spark = (x, y, r, fill) => P(`M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`, fill);
const shine = (d) => L(d, 'rgba(255,255,255,.65)', 20);

// ---------- Reaktionen ----------
const face = (body, a = '#ffe27a', b = '#ffab2e') => `<defs>${rg('f', a, b)}</defs>${C(256, 256, 220, 'url(#f)')}${E(180, 120, 70, 34, 'rgba(255,255,255,.45)', 'transform="rotate(-28 180 120)"')}${body}`;
const eyes = (dx = 74, y = 214, r = 26) => C(256 - dx, y, r, INK) + C(256 + dx, y, r, INK) + C(256 - dx + r * 0.3, y - r * 0.35, r * 0.32, '#fff') + C(256 + dx + r * 0.3, y - r * 0.35, r * 0.32, '#fff');
const tear = (x, y, s = 1) => G(`translate(${x} ${y}) scale(${s})`, P('M0-46C22-14 32 4 32 22A32 32 0 0 1-32 22C-32 4-22-14 0-46Z', '#4db8ff') + E(-10, 22, 7, 12, 'rgba(255,255,255,.7)'));
const grin = P('M136 280Q256 312 376 280Q366 404 256 404Q146 404 136 280Z', '#7a1f2b') + P('M140 284Q256 314 372 284L366 316Q256 342 146 316Z', '#fff') + E(256, 384, 62, 30, '#ff6b7d');
const F = 'Reaktionen';
add(F, 'Lachen', face(L('M136 218Q176 172 216 218M296 218Q336 172 376 218') + grin));
add(F, 'Tränen lachen', face(L('M140 222Q176 176 214 214M298 214Q336 176 372 222') + grin + tear(92, 268, 1.25) + tear(420, 268, 1.25)));
add(F, 'Herzaugen', face(heart(174, 214, 0.62, '#ff3b5c') + heart(338, 214, 0.62, '#ff3b5c') + P('M168 316Q256 350 344 316Q332 396 256 396Q180 396 168 316Z', '#7a1f2b') + E(256, 378, 44, 20, '#ff6b7d')));
add(F, 'Cool', face(P('M78 178H434Q438 262 372 270Q306 274 286 212Q256 196 226 212Q206 274 140 270Q74 262 78 178Z', '#1b1830') + L('M124 206L160 206M318 206L354 206', 'rgba(255,255,255,.5)', 12) + L('M184 340Q276 384 346 316')));
add(F, 'Schock', face(C(180, 200, 44, '#fff') + C(332, 200, 44, '#fff') + C(180, 204, 19, INK) + C(332, 204, 19, INK) + E(256, 348, 50, 66, '#7a1f2b') + E(256, 386, 32, 24, '#ff6b7d') + L('M132 128Q172 100 204 120M308 120Q340 100 380 128', INK, 14), '#ffe89a', '#ff9f43'));
add(F, 'Wütend', face(L('M124 168L216 212M388 168L296 212', INK, 24) + eyes(68, 240, 22) + P('M160 368Q256 286 352 368Q256 344 160 368Z', '#5b0f1c', 'stroke="#5b0f1c" stroke-width="16" stroke-linejoin="round"'), '#ff8a65', '#e02f44'));
add(F, 'Weinen', face(L('M132 200Q172 236 212 212M380 200Q340 236 300 212') + P('M142 236Q176 254 202 238V408Q172 432 142 400Z', '#58bdff', 'opacity=".9"') + P('M310 238Q336 254 370 236V400Q340 432 310 408Z', '#58bdff', 'opacity=".9"') + P('M206 346Q256 284 306 346Q256 366 206 346Z', '#7a1f2b')));
add(F, 'Zwinkern', face(eyes(74, 214, 28).replace(/<circle cx="330".*?\/>/, '') .replace(/<circle cx="33[0-9.]+" cy="20.*$/, '') + L('M296 218Q336 188 376 222') + L('M160 304Q256 398 352 304') + E(120, 292, 34, 20, 'rgba(255,90,90,.4)') + E(392, 292, 34, 20, 'rgba(255,90,90,.4)')));
add(F, 'Nachdenken', face(eyes(70, 208, 24) + L('M136 150Q176 128 212 150M300 134Q340 104 380 130', INK, 16) + L('M206 316Q256 296 310 320') + P('M176 470Q136 440 150 398Q158 372 190 380L286 372Q312 372 310 392Q308 408 286 410L252 414Q276 446 250 476Z', '#ffc34d', `stroke="#d97f1c" stroke-width="10" stroke-linejoin="round"`)));
add(F, 'Schläfrig', face(L('M136 226Q176 252 214 226M298 226Q336 252 376 226') + E(256, 344, 34, 26, '#7a1f2b') + T('z', 400, 150, 90, '#5b7cff') + T('z', 452, 92, 64, '#5b7cff')));
add(F, 'Geldaugen', face(C(176, 212, 52, '#3fbf62') + C(336, 212, 52, '#3fbf62') + T('$', 176, 240, 80) + T('$', 336, 240, 80) + P('M150 304Q256 340 362 304Q352 400 256 400Q160 400 150 304Z', '#7a1f2b') + R(206, 372, 100, 58, 22, '#6fdc8c')));
add(F, 'Party', face(L('M136 220Q176 176 216 220M296 220Q336 176 376 220') + L('M170 308Q256 384 342 308') + P('M150 92L262-6L326 82Q236 60 150 92Z', '#8b5cf6') + L('M196 62L292 40', '#ffd23f', 16) + C(262, 10, 24, '#ff5d8f') + R(66, 330, 34, 18, 6, '#4cc9f0', 'transform="rotate(30 80 340)"') + R(410, 340, 34, 18, 6, '#ff5d8f', 'transform="rotate(-40 430 350)"') + C(440, 130, 14, '#3dd6b5')));
add(F, 'Kopf explodiert', `<defs>${rg('f', '#ffe27a', '#ffab2e')}${rg('b', '#fff3b0', '#ff7a1a', 0.5, 0.7)}</defs>${P('M40 262A216 216 0 0 0 472 262Q440 232 404 254Q370 220 328 250Q290 216 250 250Q210 216 172 252Q132 222 100 254Q66 234 40 262Z', 'url(#f)')}${P('M150 226Q56 214 84 142Q36 70 126 62Q148-8 226 26Q282-24 334 32Q424 8 420 88Q486 126 434 186Q420 238 346 222Q300 196 256 222Q200 200 150 226Z', 'url(#b)')}${C(256, 124, 48, 'rgba(255,255,255,.55)')}${C(184, 320, 40, '#fff')}${C(328, 320, 40, '#fff')}${C(184, 322, 16, INK)}${C(328, 322, 16, INK)}${E(256, 410, 34, 36, '#7a1f2b')}`);
add(F, 'Peinlich', face(eyes(74, 206, 24) + E(112, 284, 44, 28, 'rgba(255,60,90,.5)') + E(400, 284, 44, 28, 'rgba(255,60,90,.5)') + `<rect x="168" y="306" width="176" height="60" rx="26" fill="#fff" stroke="${INK}" stroke-width="12"/>` + L('M172 336H340M212 310V362M256 310V362M300 310V362', INK, 9) + tear(430, 150, 0.9)));
add(F, 'Übel', face(L('M132 196L204 214M380 196L308 214', INK, 16) + eyes(74, 236, 20) + P('M192 318Q256 296 320 318Q336 420 300 476Q256 500 214 470Q184 420 192 318Z', '#7ed957') + E(236, 372, 14, 28, 'rgba(255,255,255,.4)'), '#dff28a', '#86b82e'));
add(F, 'Kuss', face(L('M140 216Q176 190 212 216') + C(332, 212, 26, INK) + C(340, 203, 8, '#fff') + L('M244 304Q290 310 262 336Q296 350 250 372', INK, 16) + heart(424, 330, 0.62, '#ff3b5c') + E(124, 288, 36, 20, 'rgba(255,90,90,.45)')));
add(F, 'Geist', `<defs>${lg('g', '#ffffff', '#cfd6ff')}</defs>${P('M96 470V232A160 180 0 0 1 416 232V470Q390 500 362 466Q336 432 308 466Q282 500 256 466Q230 432 204 466Q176 500 150 466Q122 436 96 470Z', 'url(#g)')}${E(204, 224, 26, 36, INK)}${E(308, 224, 26, 36, INK)}${E(256, 316, 32, 42, INK)}${E(148, 286, 26, 15, '#ffb3c8')}${E(364, 286, 26, 15, '#ffb3c8')}`);
add(F, 'Totenkopf', `<defs>${rg('s', '#ffffff', '#d5d8e8')}</defs>${P('M56 230A200 196 0 0 1 456 230Q456 310 384 350L376 424Q374 456 342 456H170Q138 456 136 424L128 350Q56 310 56 230Z', 'url(#s)')}${E(172, 246, 56, 60, INK)}${E(340, 246, 56, 60, INK)}${P('M256 300L284 348H228Z', INK)}${L('M204 398V452M256 398V452M308 398V452', INK, 12)}`);

// ---------- Symbole ----------
const S = 'Symbole';
add(S, 'Herz', `<defs>${lg('h', '#ff6b8b', '#e0123e')}</defs>${heart(256, 262, 2.3, 'url(#h)')}${shine('M96 190Q100 124 160 110')}`);
add(S, 'Herz gebrochen', `<defs>${lg('h', '#ff6b8b', '#c2103a')}</defs>${G('rotate(-7 256 460) translate(-14 0)', P('M256 464C95 354 26 276 26 184C26 101 88 46 159 46C205 46 238 69 256 106L222 188L278 244L228 316Z', 'url(#h)'))}${G('rotate(7 256 460) translate(14 0)', P('M256 464C417 354 486 276 486 184C486 101 424 46 353 46C307 46 274 69 256 106L222 188L278 244L228 316Z', 'url(#h)'))}`);
add(S, 'Herzchen', `<defs>${lg('h', '#ff8fb0', '#ff2e63')}</defs>${G('rotate(-14 180 300)', heart(180, 310, 1.35, 'url(#h)'))}${G('rotate(14 366 180)', heart(366, 180, 0.95, 'url(#h)'))}${G('rotate(10 390 400)', heart(390, 402, 0.6, '#ffb3c8'))}`);
add(S, 'Schwarzes Herz', `${heart(256, 262, 2.3, '#17131f')}${L('M96 190Q100 124 160 110', 'rgba(255,255,255,.35)', 20)}`);
add(S, 'Stern', `<defs>${lg('s', '#ffe66b', '#ff9d1f')}</defs>${star(256, 272, 218, 'url(#s)').replaceAll('stroke="url(#s)"', 'stroke="#ffb42e"')}${shine('M222 150L196 214')}`);
add(S, 'Funkeln', spark(210, 290, 190, '#ffd23f') + spark(404, 124, 96, '#ffe680') + spark(416, 408, 64, '#ffb42e'));
add(S, 'Funkeln weiß', spark(210, 290, 190, '#ffffff') + spark(404, 124, 96, '#ffffff') + spark(416, 408, 64, '#ffffff'));
add(S, 'Flamme', `<defs>${lg('a', '#ffb02e', '#f0321e')}${lg('b', '#fff27a', '#ff9d1f')}</defs>${P('M262 20C300 120 430 190 430 324A174 170 0 0 1 82 324C82 246 130 210 150 140C178 160 190 186 194 214C240 170 268 100 262 20Z', 'url(#a)')}${P('M262 236C284 296 340 322 340 386A84 88 0 0 1 172 386C172 344 200 326 210 288C228 300 236 312 240 328C258 304 266 274 262 236Z', 'url(#b)')}`);
add(S, 'Blitz', `<defs>${lg('z', '#fff06b', '#ffa51f')}</defs>${P('M300 20L88 292H232L196 492L424 200H278Z', 'url(#z)', 'stroke="#ffb42e" stroke-width="20" stroke-linejoin="round"')}`);
add(S, 'Krone', `<defs>${lg('k', '#ffe66b', '#ff9d1f')}</defs>${P('M60 150L156 262L256 90L356 262L452 150L416 400H96Z', 'url(#k)', 'stroke="#ffb42e" stroke-width="24" stroke-linejoin="round"')}${C(60, 142, 28, '#ff5d8f')}${C(256, 82, 32, '#4cc9f0')}${C(452, 142, 28, '#ff5d8f')}${R(92, 392, 328, 48, 18, '#f28a12')}${C(170, 416, 13, '#fff')}${C(256, 416, 13, '#fff')}${C(342, 416, 13, '#fff')}`);
add(S, 'Diamant', P('M136 80H376L484 206L256 466L28 206Z', '#3ec6f5', 'stroke="#3ec6f5" stroke-width="20" stroke-linejoin="round"') + P('M136 80L176 206H28Z', '#8fe4ff') + P('M136 80H376L336 206H176Z', '#c9f4ff') + P('M376 80L484 206H336Z', '#62d3f8') + P('M176 206H336L256 466Z', '#7bdcfb') + P('M28 206H176L256 466Z', '#4bc9f3'));
add(S, 'Pokal', `<defs>${lg('p', '#ffe66b', '#f79a14')}</defs>${L('M140 110H70Q66 240 178 250M372 110H442Q446 240 334 250', '#f7a823', 30)}${P('M134 64H378Q388 296 256 320Q124 296 134 64Z', 'url(#p)')}${R(232, 306, 48, 84, 6, '#e8860c')}${R(150, 384, 212, 64, 20, '#5b3a8c')}${star(256, 178, 56, '#fff')}`);
add(S, 'Platz 1', `${P('M156 26H240L282 230H200Z', '#ff5d6c')}${P('M356 26H272L230 230H312Z', '#4c7dff')}<defs>${rg('m', '#fff0a0', '#ffa51f')}</defs>${C(256, 336, 146, '#f08c12')}${C(256, 336, 120, 'url(#m)')}${T('1', 256, 398, 176, '#a85706')}`);
add(S, 'Hundert', G('rotate(-8 256 256)', `${T('100', 250, 300, 236, '#ff2e4d', 'font-style="italic" stroke="#ff2e4d" stroke-width="10"')}${L('M60 368Q250 326 440 352', '#ff2e4d', 26)}${L('M110 426Q260 392 400 410', '#ff2e4d', 22)}`));
add(S, 'Explosion', burst(256, 256, 246, 150, 13, '#ff5a1f') + burst(256, 256, 186, 112, 13, '#ffb02e', 'transform="rotate(10 256 256)"') + burst(256, 256, 116, 70, 11, '#fff6c2'));
add(S, 'Wecker', `${L('M112 96L62 146M400 96L450 146', '#e0364c', 44)}${L('M150 430L112 476M362 430L400 476', INK, 26)}${C(256, 276, 188, '#ff5266')}${C(256, 276, 146, '#fff')}${L('M256 184V280L322 318', INK, 22)}${C(256, 280, 16, INK)}`);
add(S, 'Glühbirne', `<defs>${rg('g', '#fffbd1', '#ffcb2e')}</defs>${L('M256 14V46M80 88L104 112M432 88L408 112M18 250H52M494 250H460', '#ffcb2e', 20)}${P('M256 76A152 152 0 0 1 340 354Q328 366 326 388H186Q184 366 172 354A152 152 0 0 1 256 76Z', 'url(#g)')}${L('M216 256L256 226L296 256M256 230V380', '#f0930c', 14)}${R(186, 396, 140, 32, 14, '#8d93a8')}${R(204, 436, 104, 30, 14, '#6d7288')}`);
add(S, 'Rakete', G('rotate(40 256 256)', `<defs>${lg('r', '#ffffff', '#cfd6ea', 0)}</defs>${P('M206 400Q256 520 306 400Z', '#ffb02e')}${P('M226 400Q256 470 286 400Z', '#fff27a')}${P('M176 270L104 372L188 372ZM336 270L408 372L324 372Z', '#ff4d5e')}${P('M256 14C340 90 356 230 326 392H186C156 230 172 90 256 14Z', 'url(#r)')}${P('M256 14C294 48 318 92 330 140H182C194 92 218 48 256 14Z', '#ff4d5e')}${C(256, 212, 42, '#3a6bff')}${C(256, 212, 27, '#a9dcff')}`));
add(S, 'Ziel', C(246, 266, 226, '#ff4256') + C(246, 266, 174, '#fff') + C(246, 266, 122, '#ff4256') + C(246, 266, 68, '#fff') + C(246, 266, 28, '#ff4256') + L('M250 262L430 82', '#3b2a5c', 18) + P('M410 102L416 40L470 -2L474 40L514 46L472 98Z', '#4c7dff'));
add(S, 'Auge', `${P('M20 256Q136 96 256 96Q376 96 492 256Q376 416 256 416Q136 416 20 256Z', '#fff', `stroke="${INK}" stroke-width="22" stroke-linejoin="round"`)}${C(256, 256, 104, '#35a7ff')}${C(256, 256, 52, INK)}${C(290, 218, 24, '#fff')}`);

// ---------- Zeigen ----------
const Z = 'Pfeile & Marker';
const arrowD = 'M40 200H270V96L476 256L270 416V312H40Z';
const arrow = (a, b, st) => `<defs>${lg('a', a, b)}</defs>${P(arrowD, 'url(#a)', `stroke="${st}" stroke-width="26" stroke-linejoin="round"`)}`;
add(Z, 'Pfeil rot', arrow('#ff6a6a', '#e01e37', '#ffffff'));
add(Z, 'Pfeil gelb', arrow('#ffe66b', '#ffb01f', '#1b1626'));
add(Z, 'Pfeil Limette', arrow('#e8f29b', '#c3d052', '#14161a'));
add(Z, 'Pfeil runter', G('rotate(90 256 256)', arrow('#ff6a6a', '#e01e37', '#ffffff')));
add(Z, 'Pfeil Bogen', L('M54 400Q90 130 390 172', '#ff3048', 40) + L('M300 74L414 176L292 262', '#ff3048', 40));
add(Z, 'Pfeil Bogen weiß', L('M54 400Q90 130 390 172', '#fff', 34) + L('M300 74L414 176L292 262', '#fff', 34));
add(Z, 'Pfeil Schleife', L('M36 330Q180 420 268 300Q326 206 250 176Q176 164 196 254Q230 392 440 262', '#ffffff', 28) + L('M348 226L452 252L404 352', '#ffffff', 28));
add(Z, 'Pfeil gemalt', L('M50 268Q230 236 440 252', '#ff3048', 32) + L('M352 162Q400 224 452 252Q386 284 344 346', '#ff3048', 32) + L('M70 300Q220 274 380 282', '#ff3048', 12));
add(Z, 'Kringel rot', L('M400 118Q250 20 118 118Q0 230 110 344Q250 460 420 340Q530 220 380 114Q250 56 150 104', '#ff3048', 22));
add(Z, 'Kringel gelb', L('M400 118Q250 20 118 118Q0 230 110 344Q250 460 420 340Q530 220 380 114Q250 56 150 104', '#ffd21f', 22));
add(Z, 'Unterstrich', L('M24 70Q250 24 488 56Q240 74 110 116Q260 96 400 112', '#ff3048', 22), 512, 150);
add(Z, 'Marker-Strich', P('M14 40Q250 8 500 30L492 116Q260 100 20 126Z', '#ffe500', 'opacity=".85"'), 512, 140);
add(Z, 'Haken', C(256, 256, 230, '#22b455') + C(256, 256, 196, '#34d26c') + L('M146 266L226 344L374 180', '#fff', 46));
add(Z, 'Kreuz', C(256, 256, 230, '#d61f38') + C(256, 256, 196, '#ff4256') + L('M172 172L340 340M340 172L172 340', '#fff', 46));
add(Z, 'Haken gemalt', L('M60 280Q140 330 196 420Q290 180 460 70', '#2fd069', 46));
add(Z, 'Kreuz gemalt', L('M80 84Q250 240 436 430', '#ff3048', 46) + L('M430 74Q270 230 84 434', '#ff3048', 46));
add(Z, 'Ausrufezeichen', P('M196 30H316L288 320H224Z', '#ff3048', 'stroke="#fff" stroke-width="22" stroke-linejoin="round"') + C(256, 420, 50, '#ff3048', 'stroke="#fff" stroke-width="22"'));
add(Z, 'Fragezeichen', L('M140 170Q150 50 262 50Q382 56 372 166Q360 236 290 262Q256 278 256 330', '#fff', 104) + C(256, 440, 58, '#fff') + L('M140 170Q150 50 262 50Q382 56 372 166Q360 236 290 262Q256 278 256 330', '#7c4dff', 66) + C(256, 440, 40, '#7c4dff'));
add(Z, 'Strahlen', L('M256 26V120M256 392V486M26 256H120M392 256H486M94 94L160 160M352 352L418 418M418 94L352 160M160 352L94 418', '#ffd21f', 30));
add(Z, 'Fokus-Ecken', L('M36 150V36H150M362 36H476V150M476 362V476H362M150 476H36V362', '#ffffff', 26));
add(Z, 'Zeigefinger', `<defs>${lg('z', '#ffd98a', '#ffb23e')}</defs>${P('M40 236Q40 170 110 164L236 160L470 160Q502 164 502 196Q502 228 470 232L300 236Q330 262 310 292Q326 322 298 342Q304 372 274 384Q262 408 224 408H130Q40 400 40 320Z', 'url(#z)', 'stroke="#d98718" stroke-width="16" stroke-linejoin="round"')}${L('M300 236L236 238M310 292L240 290M298 342L236 340', '#d98718', 14)}`);

// ---------- Wörter ----------
const Wd = 'Wörter';
const word = (t, size, fill, ink, y = 300, extra = '') => T(t, 256, y, size, fill, `stroke="${ink}" stroke-width="${size * 0.16}" stroke-linejoin="round" paint-order="stroke" ${extra}`);
const boom = (t, size, a, b, fill = '#fff', ink = '#1b1626') => burst(256, 256, 250, 188, 16, b) + burst(256, 256, 222, 168, 16, a) + G('rotate(-8 256 256)', word(t, size, fill, ink, 256 + size * 0.36));
const pill = (t, size, bg, fg = '#fff', w = 512, h = 200) => [R(12, 12, w - 24, h - 24, (h - 24) / 2, bg) + T(t, w / 2, h / 2 + size * 0.36, size, fg), w, h];
add(Wd, 'WOW', boom('WOW', 142, '#ffd21f', '#ff5d2e', '#ff2e63', '#fff'));
add(Wd, 'OMG', boom('OMG', 140, '#ff6ab0', '#7c3aed'));
add(Wd, 'BOOM', boom('BOOM', 116, '#ff8a1f', '#d61f38', '#ffe93b'));
add(Wd, 'NEU', boom('NEU', 144, '#34d26c', '#0f8a45'));
add(Wd, 'TOP', boom('TOP', 146, '#4c9dff', '#1d3fd1'));
add(Wd, 'KRASS', boom('KRASS', 98, '#a56bff', '#4a17b8', '#e9ff5e'));
add(Wd, 'LOL', G('rotate(-6 256 180)', T('LOL', 256, 260, 220, '#ffd21f', 'stroke="#1b1626" stroke-width="34" stroke-linejoin="round" paint-order="stroke"')), 512, 340);
add(Wd, 'Hä', G('rotate(5 256 190)', T('Hä?', 256, 270, 210, '#fff', 'stroke="#7c3aed" stroke-width="34" stroke-linejoin="round" paint-order="stroke"')), 512, 350);
add(Wd, 'JA', C(256, 256, 236, '#1f9e4e') + C(256, 256, 206, '#34d26c') + word('JA!', 176, '#fff', '#0f6b34', 318));
add(Wd, 'NEIN', C(256, 256, 236, '#b8142e') + C(256, 256, 206, '#ff4256') + word('NEIN', 126, '#fff', '#7d0b1e', 302));
add(Wd, 'SALE', ...(() => { const b = G('rotate(-7 256 140)', R(16, 40, 480, 200, 26, '#e01e37') + R(34, 58, 444, 164, 16, 'none', 'stroke="#fff" stroke-width="8" stroke-dasharray="20 14"') + T('SALE', 256, 194, 150)); return [b, 512, 290]; })());
for (const n of [20, 50, 70]) add(Wd, `Minus ${n} Prozent`, boom(`-${n}%`, 124, '#ff4256', '#8f0f2b', '#fff', '#5c0719'));
add(Wd, 'GRATIS', ...pill('GRATIS', 106, '#22b455'));
add(Wd, 'TIPP', ...pill('TIPP', 116, '#ffd21f', '#1b1626', 400));
add(Wd, 'WICHTIG', ...pill('WICHTIG', 96, '#ff3048'));
add(Wd, 'ACHTUNG', P('M256 40L486 440H26Z', '#ffd21f', 'stroke="#1b1626" stroke-width="30" stroke-linejoin="round"') + R(234, 172, 44, 146, 20, '#1b1626') + C(256, 370, 28, '#1b1626'));
add(Wd, 'LIVE', R(12, 12, 376, 156, 34, '#ff2e4d') + C(84, 90, 27, '#fff') + T('LIVE', 244, 126, 104), 400, 180);
add(Wd, 'REC', R(12, 12, 376, 156, 34, 'rgba(15,15,20,.78)') + C(84, 90, 30, '#ff2e4d') + T('REC', 240, 126, 104), 400, 180);
add(Wd, 'STOPP', `<polygon points="${Array.from({ length: 8 }, (_, i) => { const a = (22.5 + i * 45) * Math.PI / 180; return `${(256 + 232 * Math.cos(a)).toFixed(1)},${(256 + 232 * Math.sin(a)).toFixed(1)}`; }).join(' ')}" fill="#e01e37" stroke="#fff" stroke-width="22" stroke-linejoin="round"/>` + T('STOPP', 256, 296, 108));
for (const n of [1, 2, 3]) add(Wd, `Teil ${n}`, ...pill(`Teil ${n}`, 110, '#14161a', '#e0ea8e', 440, 190));
add(Wd, 'LINK IN BIO', ...pill('LINK IN BIO', 84, '#3a6bff', '#fff', 620, 170));
add(Wd, 'WARTE', G('rotate(-4 300 120)', T('WARTE …', 300, 160, 118, '#fff', 'stroke="#1b1626" stroke-width="24" stroke-linejoin="round" paint-order="stroke"')), 600, 230);
add(Wd, 'ECHT JETZT', G('rotate(-5 256 190)', T('ECHT', 256, 170, 150, '#ff6ab0', 'stroke="#fff" stroke-width="28" stroke-linejoin="round" paint-order="stroke"') + T('JETZT?!', 256, 320, 122, '#7c3aed', 'stroke="#fff" stroke-width="26" stroke-linejoin="round" paint-order="stroke"')), 512, 380);

// ---------- Shopping ----------
const Sh = 'Shopping';
add(Sh, 'Preisschild', G('rotate(-12 256 256)', P('M60 256L196 104H440Q470 104 470 134V378Q470 408 440 408H196Z', '#ffc21f', 'stroke="#fff" stroke-width="18" stroke-linejoin="round"') + C(176, 256, 30, '#fff') + T('€', 336, 324, 190, '#1b1626')));
add(Sh, 'Tüte', `<defs>${lg('t', '#ff8fb0', '#f2386f')}</defs>${L('M170 190V140Q172 44 256 44Q340 44 342 140V190', '#a81a4a', 24)}${P('M84 160H428L456 452Q458 482 428 482H84Q54 482 56 452Z', 'url(#t)')}${C(170, 206, 16, '#a81a4a')}${C(342, 206, 16, '#a81a4a')}${heart(256, 350, 0.75, '#fff')}`);
add(Sh, 'Paket', P('M256 50L470 150V368L256 474L42 368V150Z', '#d79a5b', 'stroke="#d79a5b" stroke-width="18" stroke-linejoin="round"') + P('M256 256L470 150V368L256 474Z', '#b87a3e') + P('M256 50L470 150L256 256L42 150Z', '#ecb97c') + P('M140 102L354 204V286L316 270L302 294V230L92 126Z', '#fff1d6') );
add(Sh, 'Einkaufswagen', L('M30 90H100L160 340H410L460 160H120', '#3a6bff', 34) + L('M196 168L216 334M286 168V334M372 168L356 334M140 246H434', '#3a6bff', 14) + C(196, 422, 36, INK) + C(376, 422, 36, INK) + C(196, 422, 13, '#fff') + C(376, 422, 13, '#fff'));
add(Sh, 'T-Shirt', `<defs>${lg('t', '#6fb4ff', '#2d6bea')}</defs>${P('M176 60Q256 130 336 60L482 136L432 252L372 226V450H140V226L80 252L30 136Z', 'url(#t)', 'stroke="#2459c9" stroke-width="18" stroke-linejoin="round"')}${star(256, 280, 50, '#fff')}`);
add(Sh, 'Hoodie', `<defs>${lg('t', '#454b5c', '#22252f')}</defs>${P('M160 116L60 190L28 430H112L132 288V474H380V288L400 430H484L452 190L352 116Z', 'url(#t)', 'stroke="#15171d" stroke-width="16" stroke-linejoin="round"')}${P('M156 122Q150 24 256 24Q362 24 356 122Q320 196 256 200Q192 196 156 122Z', '#5b6275', 'stroke="#15171d" stroke-width="16"')}${P('M198 112Q200 66 256 66Q312 66 314 112Q290 154 256 156Q222 154 198 112Z', '#15171d')}${L('M226 190V276M286 190V276', '#fff', 11)}${P('M176 344H336L358 430H154Z', '#2c303c', 'stroke="#15171d" stroke-width="10" stroke-linejoin="round"')}`);
add(Sh, 'Sneaker', `${P('M40 150Q70 180 120 160Q170 130 190 108Q290 220 400 256Q488 278 490 344H30Q20 230 40 150Z', '#ff5d4a', `stroke="${INK}" stroke-width="16" stroke-linejoin="round"`)}${P('M24 336H494Q500 402 456 402H64Q22 402 24 336Z', '#fff', `stroke="${INK}" stroke-width="16" stroke-linejoin="round"`)}${L('M206 176L166 208M246 210L206 244M290 238L254 274', '#fff', 16)}${P('M40 150Q70 180 120 160L110 336H30Q20 230 40 150Z', '#c93425')}${L('M96 370H420', '#d5d8e8', 10)}`);
add(Sh, 'Cap', `<defs>${lg('c', '#8bd450', '#4a9d22')}</defs>${P('M70 306Q70 110 246 104Q420 106 424 306Z', 'url(#c)')}${P('M200 306Q380 262 498 342Q510 380 470 376Q340 336 196 352Q70 360 70 306Z', '#357a15')}${L('M246 108Q188 190 194 302M246 108Q318 176 326 286', '#357a15', 9)}${C(246, 104, 17, '#357a15')}`);
add(Sh, 'Geldscheine', G('rotate(-14 256 256)', R(66, 150, 400, 200, 22, '#2f8f4e') + R(50, 130, 400, 200, 22, '#5cc47a') + R(72, 152, 356, 156, 14, 'none', 'stroke="#c9f2d3" stroke-width="9"') + C(250, 230, 58, '#c9f2d3') + T('$', 250, 264, 98, '#2f8f4e')));
add(Sh, 'Münze', `<defs>${rg('m', '#fff0a0', '#ffb01f')}</defs>${C(256, 256, 228, '#e8890c')}${C(256, 256, 192, 'url(#m)')}${T('€', 250, 342, 250, '#c66c05')}`);
add(Sh, 'Geldsack', `<defs>${rg('s', '#e2b878', '#a8743a')}</defs>${P('M190 130Q40 250 60 392Q76 486 256 486Q436 486 452 392Q472 250 322 130Z', 'url(#s)')}${P('M176 40Q212 70 256 44Q300 70 336 40L318 130H194Z', '#c99552')}${R(172, 116, 168, 34, 17, '#7c4f1f')}${T('$', 256, 392, 190, '#fff')}`);
add(Sh, 'Lupe', L('M330 330L462 462', '#3b2a5c', 60) + C(212, 212, 172, '#3b2a5c') + C(212, 212, 134, '#bfeaff') + L('M130 190Q146 128 204 118', '#fff', 22));
add(Sh, 'Waage', R(56, 150, 400, 320, 56, '#e8ebf5') + R(56, 150, 400, 320, 56, 'none', 'stroke="#aeb4c9" stroke-width="16"') + R(146, 190, 220, 100, 24, '#1b2b1f') + T('5,0 kg', 256, 262, 60, '#7dff8a') + R(96, 96, 320, 40, 20, '#aeb4c9') + C(176, 380, 24, '#ff5d6c') + C(256, 380, 24, '#ffd21f') + C(336, 380, 24, '#34d26c'));
add(Sh, 'Flugzeug', G('rotate(-24 256 256)', P('M20 250Q30 212 90 214L190 216L120 60H184L306 218L420 222Q496 230 496 264Q490 294 420 296L300 298L190 456H126L186 302L96 300L56 352H22L38 280Z', '#f3f6ff', 'stroke="#3a6bff" stroke-width="16" stroke-linejoin="round"') + C(410, 256, 13, '#3a6bff') + C(366, 256, 13, '#3a6bff') + C(322, 256, 13, '#3a6bff')));
add(Sh, 'Lieferwagen', R(20, 130, 300, 220, 24, '#ff9f1f') + P('M320 190H414Q430 190 440 206L488 280Q494 290 494 304V350H320Z', '#ffc35c') + P('M346 216H408L444 276H346Z', '#d9f2ff') + R(16, 334, 482, 34, 12, '#3b2a5c') + C(130, 378, 50, INK) + C(130, 378, 20, '#fff') + C(398, 378, 50, INK) + C(398, 378, 20, '#fff') + L('M66 200H190M66 246H150', '#fff', 16));

// ---------- Social ----------
const So = 'Social';
add(So, 'Daumen hoch', `<defs>${lg('d', '#6fb1ff', '#2463eb')}</defs>${R(30, 220, 100, 246, 28, '#1b3f9e')}${P('M152 232L236 60Q246 34 274 40Q322 54 312 122L298 200H438Q484 206 478 252L446 420Q436 464 390 466H190Q152 464 152 426Z', 'url(#d)')}`);
add(So, 'Daumen runter', G('rotate(180 256 256)', `<defs>${lg('d', '#d61f38', '#ff7a88')}</defs>${R(30, 220, 100, 246, 28, '#7d0b1e')}${P('M152 232L236 60Q246 34 274 40Q322 54 312 122L298 200H438Q484 206 478 252L446 420Q436 464 390 466H190Q152 464 152 426Z', 'url(#d)')}`));
add(So, 'Glocke', `<defs>${lg('g', '#ffe66b', '#ffa51f')}</defs>${C(256, 424, 48, '#e8860c')}${P('M256 40Q290 40 292 78Q396 110 396 236Q396 326 448 372Q458 408 420 410H92Q54 408 64 372Q116 326 116 236Q116 110 220 78Q222 40 256 40Z', 'url(#g)')}${C(394, 118, 62, '#ff2e4d')}${T('1', 394, 146, 78)}`);
add(So, 'Kommentar', `<defs>${lg('k', '#7ee0a0', '#22b455')}</defs>${P('M256 50Q484 54 484 230Q480 404 256 408Q214 408 180 398L82 462L104 360Q28 314 28 230Q32 54 256 50Z', 'url(#k)')}${C(160, 230, 28, '#fff')}${C(256, 230, 28, '#fff')}${C(352, 230, 28, '#fff')}`);
add(So, 'Teilen', `<defs>${lg('t', '#7c9bff', '#4a3aff')}</defs>${P('M290 56L488 232L290 404V300Q130 292 34 440Q40 180 290 168Z', 'url(#t)', 'stroke="#4a3aff" stroke-width="18" stroke-linejoin="round"')}`);
add(So, 'Speichern', `<defs>${lg('t', '#ffd84d', '#ff9d1f')}</defs>${P('M106 40H406Q430 40 430 66V462L256 344L82 462V66Q82 40 106 40Z', 'url(#t)', 'stroke="#ff9d1f" stroke-width="18" stroke-linejoin="round"')}${star(256, 190, 66, '#fff')}`);
add(So, 'Folgen', R(12, 12, 488, 156, 78, '#ff2e4d') + T('+ Folgen', 256, 126, 96), 512, 180);
add(So, 'Gefolgt', R(12, 12, 488, 156, 78, '#2b2f3a') + L('M52 92L80 118L126 64', '#7dff8a', 20) + T('Gefolgt', 312, 122, 78), 512, 180);
add(So, 'Like Zähler', R(12, 12, 376, 156, 44, '#ff2e4d') + heart(104, 94, 0.5, '#fff') + T('1K', 252, 132, 116) + P('M170 160H230L200 204Z', '#ff2e4d'), 400, 210);
add(So, 'Kamera', R(40, 130, 432, 312, 56, '#3b2a5c') + R(170, 74, 172, 90, 28, '#3b2a5c') + C(256, 286, 116, '#fff') + C(256, 286, 90, '#35a7ff') + C(256, 286, 46, '#132a5c') + C(290, 250, 20, '#fff') + C(414, 190, 20, '#ff5d6c'));
add(So, 'Play', `${C(256, 256, 236, 'rgba(12,12,14,.72)')}${C(256, 256, 214, 'none', 'stroke="#fff" stroke-width="16"')}${P('M208 168L352 256L208 344Z', '#fff', 'stroke="#fff" stroke-width="26" stroke-linejoin="round"')}`);
add(So, 'Mikrofon', L('M116 236Q120 380 256 382Q392 380 396 236M256 384V466M176 470H336', '#3b2a5c', 28) + `<defs>${lg('m', '#c9cfe4', '#7a819c')}</defs>` + R(168, 30, 176, 300, 88, 'url(#m)') + L('M206 118H306M206 170H306M206 222H306', '#565d78', 13));
add(So, 'Handy', R(130, 20, 252, 472, 46, '#14161a') + R(148, 40, 216, 432, 30, '#7c5cff') + R(222, 52, 68, 18, 9, '#14161a') + heart(256, 250, 0.72, '#fff') + R(186, 380, 140, 36, 18, 'rgba(255,255,255,.55)'));
add(So, 'Kopfhörer', L('M76 310Q60 60 256 60Q452 60 436 310', '#3b2a5c', 38) + R(40, 270, 104, 180, 46, '#ff5d8f') + R(368, 270, 104, 180, 46, '#ff5d8f') + R(116, 286, 34, 148, 15, '#3b2a5c') + R(362, 286, 34, 148, 15, '#3b2a5c'));
add(So, 'Musiknote', L('M196 380V104L412 60V336', '#7c3aed', 38) + E(144, 390, 72, 54, '#7c3aed', 'transform="rotate(-18 144 390)"') + E(360, 346, 72, 54, '#7c3aed', 'transform="rotate(-18 360 346)"') + P('M196 104L412 60V136L196 180Z', '#7c3aed'));

// Aufrufe: Profilbild mit Plus (verschwindet, wenn man folgt) und Link im Profil
const avatar = (x, y, r) => C(x, y, r, '#fff') + `<defs>${lg('av', '#cfd3e2', '#9aa0b8')}</defs>` + C(x, y, r * 0.9, 'url(#av)') + C(x, y - r * 0.2, r * 0.32, '#fff') + P(`M${x - r * 0.56} ${y + r * 0.62}Q${x - r * 0.5} ${y + r * 0.2} ${x} ${y + r * 0.2}Q${x + r * 0.5} ${y + r * 0.2} ${x + r * 0.56} ${y + r * 0.62}Q${x} ${y + r * 0.98} ${x - r * 0.56} ${y + r * 0.62}Z`, '#fff');
const plus = (x, y, r) => C(x, y, r, '#fff') + C(x, y, r * 0.86, '#ff2e4d') + L(`M${x - r * 0.4} ${y}H${x + r * 0.4}M${x} ${y - r * 0.4}V${y + r * 0.4}`, '#fff', r * 0.24);
const chain = (x, y, k, color) => G(`translate(${x} ${y}) rotate(-45) scale(${k})`, L('M-12 -26H-44A26 26 0 0 0-44 26H-12M12 -26H44A26 26 0 0 1 44 26H12M-26 0H26', color, 15));
add(So, 'Mach das Plus weg', R(10, 10, 700, 220, 64, '#14161a') + avatar(126, 108, 74) + plus(126, 186, 34) + T('Mach das', 450, 106, 78) + T('Plus weg!', 450, 192, 78, '#ff5d73'), 720, 240);
add(So, 'Plus weg', avatar(210, 220, 180) + plus(210, 400, 82) + L('M470 210Q476 372 336 396M384 344L332 396L394 440', INK, 44) + L('M470 210Q476 372 336 396M384 344L332 396L394 440', '#ffd21f', 24), 512, 512);
add(So, 'Link in meiner Bio', R(10, 10, 700, 220, 64, '#fff') + C(126, 120, 78, '#2463eb') + chain(126, 120, 0.82, '#fff') + T('Link in', 450, 106, 78, '#14161a') + T('meiner Bio', 450, 192, 78, '#2463eb'), 720, 240);
add(So, 'Link im Profil', R(26, 14, 460, 484, 60, '#fff') + avatar(256, 128, 84) + R(156, 232, 200, 30, 15, '#14161a') + R(116, 282, 280, 20, 10, '#c9cddb') + R(148, 314, 216, 20, 10, '#c9cddb') + R(66, 366, 380, 96, 48, '#2463eb') + chain(136, 414, 0.46, '#fff') + T('Mein Link', 294, 432, 48));

// ---------- Sprechblasen & Zettel (zum Beschriften) ----------
const B = 'Blasen & Zettel';
add(B, 'Sprechblase', P('M70 30H530Q576 30 576 76V244Q576 290 530 290H238L140 376L152 290H70Q24 290 24 244V76Q24 30 70 30Z', '#fff', `stroke="${INK}" stroke-width="16" stroke-linejoin="round"`), 600, 400);
add(B, 'Sprechblase schwarz', P('M70 30H530Q576 30 576 76V244Q576 290 530 290H362L460 376L448 290H70Q24 290 24 244V76Q24 30 70 30Z', '#14161a'), 600, 400);
add(B, 'Gedankenblase', `<g fill="#fff" stroke="${INK}" stroke-width="16">${P('M150 270Q40 276 40 184Q40 110 120 104Q150 24 250 44Q330 0 400 62Q500 40 536 122Q588 220 484 262Q440 312 360 284Q260 330 150 270Z', '#fff')}${C(140, 340, 34, '#fff')}${C(80, 392, 20, '#fff')}</g>`, 600, 430);
add(B, 'Schrei-Blase', burst(300, 200, 290, 196, 15, '#fff', `stroke="${INK}" stroke-width="16" transform="translate(0 66) scale(1 .67)"`), 600, 400);
add(B, 'Notizzettel', `<defs>${lg('n', '#fff3a0', '#ffe05c')}</defs>${G('rotate(-3 256 256)', P('M40 50H472V400L400 472H40Z', 'url(#n)') + P('M472 400H400V472Z', '#e0b52c'))}${G('rotate(-4 256 40)', R(176, 10, 160, 60, 4, 'rgba(255,255,255,.7)'))}`);
add(B, 'Papierstreifen', P('M10 26L40 14L90 24L180 12L300 22L420 10L520 24L590 12L592 128L540 140L440 128L330 142L200 128L90 142L12 130Z', '#fdfaf0'), 600, 154);
add(B, 'Klebeband', P('M10 20L22 30L10 42L22 54L10 66L22 78L10 90L22 102L10 114H390L378 102L390 90L378 78L390 66L378 54L390 42L378 30L390 20Z', '#ffe9a8', 'opacity=".85"'), 400, 134);
add(B, 'Polaroid', `<path d="M20 20H492V592H20ZM56 56V436H456V56Z" fill="#fdfdfb" fill-rule="evenodd"/>`, 512, 612);
add(B, 'Pin', L('M256 300V480', '#8d93a8', 16) + E(256, 306, 116, 34, '#b8142e') + P('M196 170L180 300H332L316 170Z', '#e01e37') + E(256, 140, 104, 60, '#ff4256') + E(226, 122, 34, 16, 'rgba(255,255,255,.55)'));
add(B, 'Namensschild', R(12, 12, 576, 176, 30, '#ffffff') + R(12, 12, 24, 176, 12, '#d4de7f'), 600, 200);

// ---------- Deko ----------
const D = 'Deko';
add(D, 'Sonne', burst(256, 256, 246, 172, 12, '#ffb01f', 'stroke="#ffb01f" stroke-width="14"') + `<defs>${rg('s', '#fff3a0', '#ffcb2e')}</defs>` + C(256, 256, 146, 'url(#s)'));
add(D, 'Wolke', `<defs>${lg('w', '#ffffff', '#cfe4ff')}</defs>${P('M130 400Q24 396 28 300Q34 214 124 214Q150 92 268 98Q376 106 392 208Q488 212 486 306Q480 400 384 400Z', 'url(#w)')}`);
add(D, 'Gewitter', P('M130 300Q24 296 28 208Q34 130 124 130Q150 26 268 32Q376 40 392 126Q488 130 486 214Q480 300 384 300Z', '#6f7a99') + P('M280 260L190 390H256L226 492L352 350H284L322 260Z', '#ffd21f') + L('M130 340L108 400M400 340L378 400', '#5bb8ff', 18));
add(D, 'Mond', `<defs>${lg('m', '#fff3a0', '#ffc62e')}</defs>${P('M330 40A220 220 0 1 0 472 360A190 190 0 0 1 330 40Z', 'url(#m)')}${spark(410, 150, 56, '#fff3a0')}`);
add(D, 'Schneeflocke', [0, 60, 120].map((a) => G(`rotate(${a} 256 256)`, L('M256 30V482M256 110L200 60M256 110L312 60M256 402L200 452M256 402L312 452', '#8fd8ff', 24))).join(''));
add(D, 'Regenbogen', ['#ff4d5e', '#ffa51f', '#ffe14d', '#4cd07a', '#3aa0ff', '#8b5cf6'].map((c, i) => L(`M${40 + i * 30} 380A${216 - i * 30} ${216 - i * 30} 0 0 1 ${472 - i * 30} 380`, c, 31)).join('').replaceAll('stroke-linecap="round"', '') + E(90, 390, 84, 46, '#fff') + E(422, 390, 84, 46, '#fff'));
add(D, 'Blume', [0, 60, 120, 180, 240, 300].map((a) => G(`rotate(${a} 256 256)`, E(256, 120, 74, 104, a % 120 ? '#ff8fc0' : '#ff6aa8'))).join('') + C(256, 256, 72, '#ffd21f'));
add(D, 'Ballon', L('M256 372Q226 420 262 452Q288 478 256 508', '#8d93a8', 9) + `<defs>${rg('b', '#ff9bb0', '#f0264a')}</defs>` + P('M256 20Q404 26 404 184Q398 306 256 362Q114 306 108 184Q108 26 256 20Z', 'url(#b)') + P('M232 386L256 354L280 386Z', '#c2103a') + E(196, 118, 26, 46, 'rgba(255,255,255,.55)', 'transform="rotate(24 196 118)"'));
add(D, 'Geschenk', R(60, 214, 392, 262, 26, '#e01e37') + R(36, 148, 440, 92, 24, '#ff4d5e') + R(220, 148, 72, 328, 4, '#ffd21f') + L('M256 146Q150 150 146 88Q152 28 210 66Q246 96 256 146Q266 96 302 66Q360 28 366 88Q362 150 256 146', '#ffd21f', 28));
add(D, 'Tannenbaum', R(222, 420, 68, 72, 8, '#8a5a2b') + P('M256 40L350 190H310L404 316H356L456 440H56L156 316H108L202 190H162Z', '#2ca659', 'stroke="#2ca659" stroke-width="16" stroke-linejoin="round"') + star(256, 46, 40, '#ffd21f') + C(222, 230, 17, '#ff4d5e') + C(300, 270, 17, '#ffd21f') + C(188, 366, 17, '#4cc9f0') + C(276, 386, 17, '#ff4d5e') + C(356, 392, 17, '#ffd21f'));
add(D, 'Kaffee', L('M190 116Q160 82 190 50M256 116Q226 82 256 50M322 116Q292 82 322 50', '#b9bed0', 16) + L('M392 220Q474 220 468 290Q460 356 372 356', '#fff', 32) + P('M84 164H400L380 400Q374 446 326 446H158Q110 446 104 400Z', '#fff') + E(242, 178, 148, 26, '#7a4a26') + R(60, 456, 366, 28, 14, '#d5d8e8'));
add(D, 'Pizza', P('M50 110Q256 10 462 110L256 486Z', '#ffc94d', 'stroke="#ffc94d" stroke-width="16" stroke-linejoin="round"') + L('M50 112Q256 14 462 112', '#c97b2e', 46) + C(200, 200, 38, '#e0364c') + C(320, 190, 38, '#e0364c') + C(262, 312, 36, '#e0364c') + C(256, 130, 13, '#3fae4a') + C(230, 262, 11, '#3fae4a') + C(330, 256, 12, '#3fae4a'));
add(D, 'Pflaster', G('rotate(-35 256 256)', R(16, 176, 480, 160, 80, '#f2b98a') + R(176, 176, 160, 160, 10, '#e09c66') + [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => C(216 + i * 40, 216 + j * 40, 9, '#b8713d'))).join('')));

fs.rmSync(OUT, { recursive: true, force: true });
let n = 0;
for (const [cat, items] of Object.entries(pack)) {
  fs.mkdirSync(path.join(OUT, cat), { recursive: true });
  for (const [name, svg] of Object.entries(items)) { fs.writeFileSync(path.join(OUT, cat, `${name}.svg`), svg); n++; }
}
console.log(`${n} Sticker in ${Object.keys(pack).length} Kategorien`);
