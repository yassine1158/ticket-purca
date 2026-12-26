// Scanner de document v2 — tout se fait sur le téléphone (OpenCV.js) :
// 1) détection du ticket : lignes droites + contours + couleur du papier, chaque cadre possible est noté
//    sur les vrais bords trouvés, le contraste papier / fond et la blancheur du papier ;
// 2) affinage des 4 bords en haute résolution ;
// 3) redressement aux vraies proportions (même photo prise de biais) ;
// 4) rendu « scan » : ombres enlevées, papier blanc, encre plus foncée, netteté.
(function(){
'use strict';
let cvPret = null;
function chargerCV(){
  if (!cvPret) cvPret = new Promise((ok, ko) => {
    // attend que cv.Mat existe (ne jamais faire « await cv » : l'objet se résout sur lui-même à l'infini)
    const fin = () => { let n = 0; const t = setInterval(() => { const c = window.cv; if (c && c.Mat && c.imread){ clearInterval(t); ok(true); } else if (++n > 600){ clearInterval(t); cvPret = null; ko(new Error('opencv')); } }, 100); };
    if (window.cv) return fin();
    const s = document.createElement('script'); s.src = 'cv/opencv.js'; s.async = true; s.onload = fin; s.onerror = () => { cvPret = null; ko(new Error('opencv')); }; document.head.append(s);
  });
  return cvPret.then(() => ({ cv: window.cv })); // emballé : cv lui-même ne doit jamais passer dans une promesse
}

// ---------- outils ----------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function taille(src){ return { W: src.naturalWidth || src.videoWidth || src.width, H: src.naturalHeight || src.videoHeight || src.height }; }
function dessinerReduit(src, max, toile){
  const { W, H } = taille(src), k = Math.min(1, max / Math.max(W, H));
  const c = toile || document.createElement('canvas'), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  if (c.width !== w) c.width = w; if (c.height !== h) c.height = h;
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, h); return { c, k };
}
function aireQuad(q){ let s = 0; for (let i = 0; i < 4; i++){ const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; } return s / 2; }
function ordonner(p){ // haut-gauche, haut-droit, bas-droit, bas-gauche (sens des aiguilles à l'écran)
  const cx = (p[0].x + p[1].x + p[2].x + p[3].x) / 4, cy = (p[0].y + p[1].y + p[2].y + p[3].y) / 4;
  const q = p.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let i0 = 0, m = Infinity; q.forEach((r, i) => { if (r.x + r.y < m){ m = r.x + r.y; i0 = i; } });
  return [0, 1, 2, 3].map(k => q[(i0 + k) % 4]);
}
// droite sous forme normale : x·cos t + y·sin t = r
function inter(l1, l2){
  const c1 = Math.cos(l1.t), s1 = Math.sin(l1.t), c2 = Math.cos(l2.t), s2 = Math.sin(l2.t), d = c1 * s2 - s1 * c2;
  if (Math.abs(d) < 1e-6) return null;
  return { x: (l1.r * s2 - s1 * l2.r) / d, y: (c1 * l2.r - l1.r * c2) / d };
}
function ecartAngle(a, b){ let d = Math.abs(a - b) % Math.PI; return d > Math.PI / 2 ? Math.PI - d : d; }
function droiteDe(a, b){ let t = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2; let r = a.x * Math.cos(t) + a.y * Math.sin(t); if (r < 0){ t += Math.PI; r = -r; } return { t, r }; }
function mediane(v){ if (!v.length) return 0; v.sort((a, b) => a - b); return v[v.length >> 1]; }

// regroupe les segments de Hough en droites (angle, distance), triées par longueur cumulée
function fusionner(segs, diag){
  const out = [], tolT = 2.5 * Math.PI / 180, tolR = 0.012 * diag;
  const ls = segs.map(s => {
    const dx = s[2] - s[0], dy = s[3] - s[1], len = Math.hypot(dx, dy);
    let t = Math.atan2(dy, dx) + Math.PI / 2, r = (s[0] + s[2]) / 2 * Math.cos(t) + (s[1] + s[3]) / 2 * Math.sin(t);
    while (t >= Math.PI){ t -= Math.PI; r = -r; } while (t < 0){ t += Math.PI; r = -r; }
    return { t, r, len };
  }).sort((a, b) => b.len - a.len);
  for (const s of ls){
    let pris = false;
    for (const o of out){
      let dt = s.t - o.t, r = s.r;
      if (dt > Math.PI / 2){ dt -= Math.PI; r = -r; } else if (dt < -Math.PI / 2){ dt += Math.PI; r = -r; }
      if (Math.abs(dt) < tolT && Math.abs(r - o.r) < tolR){
        const w = s.len / (o.len + s.len); o.t += dt * w; o.r += (r - o.r) * w; o.len += s.len;
        if (o.t >= Math.PI){ o.t -= Math.PI; o.r = -o.r; } else if (o.t < 0){ o.t += Math.PI; o.r = -o.r; }
        pris = true; break;
      }
    }
    if (!pris) out.push({ t: s.t, r: s.r, len: s.len });
  }
  return out.sort((a, b) => b.len - a.len);
}

// ---------- note d'un cadre candidat ----------
function surBord(a, b, X){
  const tx = X.tolBord;
  return (a.x < tx && b.x < tx) || (a.y < tx && b.y < tx) || (a.x > X.w - 1 - tx && b.x > X.w - 1 - tx) || (a.y > X.h - 1 - tx && b.y > X.h - 1 - tx);
}
function noter(q, X, dbg){
  const non = r => { if (dbg) dbg.r = r; return null; };
  const { w, h, D } = X, area = aireQuad(q);
  if (!(area > X.aireMin)) return non('aire');
  for (let i = 0; i < 4; i++){
    const a = q[(i + 3) % 4], b = q[i], c = q[(i + 1) % 4];
    const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y, l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    if (l1 < 0.12 * D || l2 < 0.12 * D) return non('court');
    if (Math.abs((v1x * v2x + v1y * v2y) / (l1 * l2)) > 0.62) return non('angle');      // angles entre 52° et 128°
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return non('convexe'); // convexe, sens horaire
  }
  const mx = X.horsMax * w, my = X.horsMax * h;
  for (const p of q) if (p.x < -mx || p.y < -my || p.x > w - 1 + mx || p.y > h - 1 + my) return non('dehors');
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  const cotes = [], G = X.G, lab = X.lab, off = X.off;
  for (let i = 0; i < 4; i++){
    const a = q[i], b = q[(i + 1) % 4], bord = surBord(a, b, X);
    const len = dist(a, b), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    let nx = -uy, ny = ux; if ((cx - a.x) * nx + (cy - a.y) * ny < 0){ nx = -nx; ny = -ny; }
    const n = Math.max(16, Math.min(90, Math.round(len / 3)));
    let ok = 0, vus = 0, okA = 0, vusA = 0, okB = 0, vusB = 0;
    const Li = [], Ai = [], Bi = [], Lo = [], Ao = [], Bo = [];
    for (let k = 0; k < n; k++){
      const t = 0.06 + 0.88 * k / (n - 1), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      const xi = Math.round(x + off * nx), yi = Math.round(y + off * ny);
      if (xi >= 0 && yi >= 0 && xi < w && yi < h){ const j = (yi * w + xi) * 3; Li.push(lab[j]); Ai.push(lab[j + 1]); Bi.push(lab[j + 2]); }
      if (bord || x < 2 || y < 2 || x > w - 3 || y > h - 3) continue;
      vus++;
      let g = 0;
      for (let d = -2; d <= 2; d++){ const v = G[Math.round(y + d * ny) * w + Math.round(x + d * nx)]; if (v > g) g = v; }
      if (g >= X.seuilG) ok++;
      if (t < 0.17){ vusA++; if (g >= X.seuilG) okA++; } else if (t > 0.83){ vusB++; if (g >= X.seuilG) okB++; }
      const xo = Math.round(x - off * nx), yo = Math.round(y - off * ny);
      if (xo >= 0 && yo >= 0 && xo < w && yo < h){ const j = (yo * w + xo) * 3; Lo.push(lab[j]); Ao.push(lab[j + 1]); Bo.push(lab[j + 2]); }
    }
    if (Li.length < 5) return non('interieur');
    const c = { bord, li: mediane(Li), ai: mediane(Ai), bi: mediane(Bi) };
    c.blanc = c.li * 100 / 255 - 1.5 * Math.hypot(c.ai - 128, c.bi - 128);
    if (!bord){
      if (vus < 0.6 * n || Lo.length < 5) return non('cote hors photo ' + i);
      c.sup = ok / vus; c.supA = vusA ? okA / vusA : 1; c.supB = vusB ? okB / vusB : 1;
      const lo = mediane(Lo), ao = mediane(Ao), bo = mediane(Bo);
      c.con = Math.hypot((c.li - lo) * 100 / 255, 1.5 * (c.ai - ao), 1.5 * (c.bi - bo)); c.pol = Math.sign(c.li - lo);
      if (dbg) (dbg.c = dbg.c || []).push({ i, sup: +c.sup.toFixed(2), con: +c.con.toFixed(1) });
      if (c.sup < X.supMin || c.con < X.conMin) return non('bord faible ' + i + ' sup ' + c.sup.toFixed(2) + ' con ' + c.con.toFixed(1));
    }
    cotes.push(c);
  }
  for (let i = 0; i < 4; i++){
    const c = cotes[i]; if (c.bord) continue;
    if (cotes[(i + 3) % 4].bord && c.supA < 0.6) return non('bout non appuye ' + i);
    if (cotes[(i + 1) % 4].bord && c.supB < 0.6) return non('bout non appuye ' + i);
  }
  const vrais = cotes.filter(s => !s.bord), nb = vrais.length;
  if (nb < 2 || nb < X.cotesMin) return non('cotes ' + nb);
  // couleur du papier = médiane de l'intérieur des vrais bords ; chaque côté doit voir le même papier à l'intérieur
  const ref = { l: mediane(vrais.map(s => s.li)), a: mediane(vrais.map(s => s.ai)), b: mediane(vrais.map(s => s.bi)) };
  let cohV = 0, cohB = 0;
  for (const s of cotes){
    // écart de teinte + écart de clarté au-delà d'une ombre normale (−30 %)
    const r = Math.min(s.li, ref.l) / Math.max(s.li, ref.l, 1);
    s.d = Math.hypot(1.5 * (s.ai - ref.a), 1.5 * (s.bi - ref.b)) + Math.max(0, 1 - r - 0.3) * 100;
    if (s.bord) cohB = Math.max(cohB, s.d); else cohV = Math.max(cohV, s.d);
  }
  let S = 0, C = 0, B = 0;
  for (const s of vrais){ S += s.sup; C += Math.min(s.con, 30) / 30; B += s.blanc; }
  S /= nb; C /= nb; B /= nb;
  // règles d'acceptation : un bord de la photo n'est accepté que si le papier le touche vraiment
  if (dbg){ dbg.cohB = cohB; dbg.cohV = cohV; dbg.S = S; dbg.C = C; dbg.B = B; }
  if (cohB > X.cohBord) return non('bord photo pas papier ' + cohB.toFixed(1));
  if (cohV > X.cohMax) return non('papier different selon les cotes ' + cohV.toFixed(1));
  if (nb === 2 && (S < 0.9 || C < 0.8)) return non('2 cotes trop faibles');
  const blancN = Math.max(0, Math.min(1, (B - 30) / 50)), cohN = 1 - Math.max(0, Math.min(1, (cohV - 6) / 18));
  const centre = 1 - Math.min(1, Math.hypot(cx - w / 2, cy - h / 2) / (0.5 * Math.hypot(w, h)));
  const score = 0.36 * S + 0.20 * C + 0.12 * area / (w * h) + 0.14 * blancN + 0.12 * cohN + 0.03 * centre + 0.03 * nb / 4;
  return { score, S, C, blanc: B, coh: cohV, cohB, cotes, nb };
}

function lirePts(m){ const p = []; for (let j = 0; j < m.rows; j++) p.push({ x: m.data32S[j * 2], y: m.data32S[j * 2 + 1] }); return p; }
function quadsDuContour(cv, ct, out){
  const hull = new cv.Mat(); cv.convexHull(ct, hull, false, true);
  const peri = cv.arcLength(hull, true); let pts = null;
  for (const e of [0.01, 0.02, 0.03, 0.045, 0.065, 0.09]){
    const ap = new cv.Mat(); cv.approxPolyDP(hull, ap, e * peri, true);
    const n = ap.rows;
    if (n === 4) out.push(lirePts(ap));
    if (n > 4 && n <= 8 && !pts) pts = lirePts(ap);
    ap.delete(); if (n <= 4) break;
  }
  if (pts){ // les 4 points de l'enveloppe qui couvrent la plus grande surface
    let best = null, ba = 0; const n = pts.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++){
      const q = [pts[a], pts[b], pts[c], pts[d]], ar = Math.abs(aireQuad(q)); if (ar > ba){ ba = ar; best = q; }
    }
    if (best) out.push(best);
  }
  hull.delete();
}

// analyse d'une image réduite : renvoie le meilleur cadre (coordonnées de l'image réduite) ou null
function analyser(cv, c, o){
  const w = c.width, h = c.height, D = Math.min(w, h), diag = Math.hypot(w, h);
  const mats = [], M = () => { const m = new cv.Mat(); mats.push(m); return m; };
  const cands = [];
  let X = null, nettete = 0;
  try {
    const src = cv.imread(c); mats.push(src);
    const rgb = M(); cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    const gris = M(); cv.cvtColor(rgb, gris, cv.COLOR_RGB2GRAY);
    if (o.nettete){ const lap = M(), mo = M(), sd = M(); cv.Laplacian(gris, lap, cv.CV_16S, 3); cv.meanStdDev(lap, mo, sd); nettete = sd.data64F[0] ** 2; }
    const med = M(); cv.medianBlur(rgb, med, 5);
    const lab = M(); cv.cvtColor(med, lab, cv.COLOR_RGB2Lab);
    const vec = new cv.MatVector(); cv.split(lab, vec);
    const Lm = vec.get(0), Am = vec.get(1), Bm = vec.get(2); mats.push(Lm, Am, Bm); vec.delete();
    // force des bords : luminosité + couleur (le blanc du ticket contre une chemise rose a peu d'écart de luminosité)
    const gx = M(), gy = M(), mag = M(), G32 = M(), G8 = M();
    [[Lm, 1], [Am, 2.2], [Bm, 2.2]].forEach(([m, k], i) => {
      cv.Sobel(m, gx, cv.CV_32F, 1, 0, 3); cv.Sobel(m, gy, cv.CV_32F, 0, 1, 3); cv.magnitude(gx, gy, mag);
      if (k !== 1) mag.convertTo(mag, -1, k, 0);
      if (i === 0) mag.copyTo(G32); else cv.max(G32, mag, G32);
    });
    G32.convertTo(G8, cv.CV_8U, 0.25, 0);
    // bords fins pour les lignes et les contours
    const E = M(), e2 = M();
    cv.Canny(Lm, E, o.canL[0], o.canL[1]);
    cv.Canny(Am, e2, o.canC[0], o.canC[1]); cv.bitwise_or(E, e2, E);
    cv.Canny(Bm, e2, o.canC[0], o.canC[1]); cv.bitwise_or(E, e2, E);
    X = { w, h, D, G: G8.data.slice(), lab: lab.data.slice(), off: Math.max(3, Math.round(0.012 * D)), tolBord: Math.max(3, 0.015 * Math.max(w, h)),
          aireMin: o.aireMin * w * h, seuilG: o.seuilG, supMin: o.supMin, conMin: o.conMin, cotesMin: o.cotesMin, cohBord: o.cohBord, cohMax: o.cohMax, horsMax: o.horsMax };
    // 1) lignes droites (Hough) → cadres formés de 2 paires de droites (+ les bords de la photo)
    const lignes = M();
    cv.HoughLinesP(E, lignes, 1, Math.PI / 180, Math.round(D * 0.10), D * 0.12, D * 0.025);
    const segs = []; for (let i = 0; i < lignes.rows; i++){ const d = lignes.data32S; segs.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]]); }
    const L = fusionner(segs, diag).filter(l => l.len >= 0.15 * D).slice(0, o.nLignes)
      .concat([{ t: Math.PI / 2, r: 0, b: 1 }, { t: Math.PI / 2, r: h - 1, b: 1 }, { t: 0, r: 0, b: 1 }, { t: 0, r: w - 1, b: 1 }]);
    const paires = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++){
      const a = L[i], b = L[j]; if (ecartAngle(a.t, b.t) > 30 * Math.PI / 180) continue;
      // écart entre les deux droites, mesuré au centre de l'image
      const pa = a.r - (w / 2 * Math.cos(a.t) + h / 2 * Math.sin(a.t)), pb = b.r - (w / 2 * Math.cos(b.t) + h / 2 * Math.sin(b.t));
      const sgn = Math.cos(a.t - b.t) < 0 ? -1 : 1;
      if (Math.abs(pa - sgn * pb) < 0.22 * D) continue;
      paires.push([a, b]);
    }
    for (let i = 0; i < paires.length; i++) for (let j = i + 1; j < paires.length; j++){
      const [a, b] = paires[i], [c2, d2] = paires[j];
      const ang = ecartAngle(a.t, c2.t); if (ang < 55 * Math.PI / 180) continue;
      const p = [inter(a, c2), inter(a, d2), inter(b, d2), inter(b, c2)];
      if (p.some(x => !x)) continue;
      cands.push(ordonner(p));
    }
    // 2) contours fermés : bords épaissis, zones claires, zones « papier blanc »
    const ker = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
    const Ed = M(); cv.dilate(E, Ed, ker);
    const clair = M(); cv.threshold(Lm, clair, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    const blanc = M(); { // blancheur = clarté − saturation
      const n = w * h, ld = Lm.data, ad = Am.data, bd = Bm.data, wb = new Uint8Array(n);
      for (let i = 0; i < n; i++){ const v = ld[i] - 2.2 * (Math.abs(ad[i] - 128) + Math.abs(bd[i] - 128)); wb[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
      const tmp = cv.matFromArray(h, w, cv.CV_8UC1, wb); cv.threshold(tmp, blanc, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); tmp.delete();
    }
    const ker7 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(7, 7));
    for (const m of [clair, blanc]){ cv.morphologyEx(m, m, cv.MORPH_OPEN, ker7); cv.morphologyEx(m, m, cv.MORPH_CLOSE, ker7); }
    ker.delete(); ker7.delete();
    for (const [m, mode] of [[Ed, cv.RETR_LIST], [clair, cv.RETR_EXTERNAL], [blanc, cv.RETR_EXTERNAL]]){
      const cs = new cv.MatVector(), hi = new cv.Mat();
      cv.findContours(m, cs, hi, mode, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < cs.size(); i++){
        const ct = cs.get(i), r = cv.boundingRect(ct);
        if (r.width * r.height >= o.aireMin * w * h) quadsDuContour(cv, ct, cands);
        ct.delete();
      }
      cs.delete(); hi.delete();
    }
  } finally { for (const m of mats) m.delete(); }
  if (o.essai){ const dbg = {}, q = ordonner(o.essai.map(v => ({ x: v.x * o.k, y: v.y * o.k }))), r = noter(q, X, dbg); return { essai: r ? { score: r.score, nb: r.nb, S: r.S, C: r.C, coh: r.coh, cohB: r.cohB } : dbg }; }
  const notes = [];
  for (const q0 of cands){ const q = ordonner(q0), s = noter(q, X); if (s) notes.push({ q, ...s }); }
  notes.sort((a, b) => b.score - a.score);
  let best = notes[0] || null;
  // ticket blanc posé sur une chemise / un support coloré : si un bon cadre plus blanc est DANS le meilleur, c'est lui le ticket
  if (best){
    const dedans = (p, Q) => { for (let i = 0; i < 4; i++){ const a = Q[i], b = Q[(i + 1) % 4]; if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < -2) return false; } return true; };
    const A = aireQuad(best.q);
    const inner = notes.find(n => n !== best && n.score >= 0.82 * best.score && n.blanc >= best.blanc + 10 && n.q.every(p => dedans(p, best.q)) && aireQuad(n.q) < 0.92 * A && aireQuad(n.q) > 0.2 * A);
    if (inner) best = inner;
  }
  return { best, nettete, nCands: cands.length, top: o.top ? notes.slice(0, o.top).map(n => ({ q: n.q.map(p => [Math.round(p.x / o.k), Math.round(p.y / o.k)]), score: +n.score.toFixed(3), nb: n.nb, S: +n.S.toFixed(2), C: +n.C.toFixed(2), blanc: Math.round(n.blanc), coh: Math.round(n.coh), cohB: Math.round(n.cohB) })) : null };
}

// ---------- affinage des bords en haute résolution ----------
function affiner(src, q, best){
  const { c, k } = dessinerReduit(src, 1600), w = c.width, h = c.height;
  const px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
  const bil = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y); if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return NaN; const fx = x - x0, fy = y - y0, i = y0 * w + x0; return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy; };
  const p = q.map(v => ({ x: v.x * k, y: v.y * k })), cx = (p[0].x + p[1].x + p[2].x + p[3].x) / 4, cy = (p[0].y + p[1].y + p[2].y + p[3].y) / 4;
  const R = Math.max(8, 0.012 * Math.max(w, h)), droites = [];
  for (let i = 0; i < 4; i++){
    const a = p[i], b = p[(i + 1) % 4], cote = best.cotes[i];
    let dr = droiteDe(a, b);
    if (!cote.bord){
      const len = dist(a, b), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      let nx = -uy, ny = ux; if ((cx - a.x) * nx + (cy - a.y) * ny < 0){ nx = -nx; ny = -ny; }
      const pts = [], n = 64;
      for (let s = 0; s < n; s++){
        const t = 0.08 + 0.84 * s / (n - 1), x0 = a.x + (b.x - a.x) * t, y0 = a.y + (b.y - a.y) * t;
        let bv = 0, bo = 0;
        for (let o = -R; o <= R; o += 0.5){
          const d = bil(x0 + (o + 1.5) * nx, y0 + (o + 1.5) * ny) - bil(x0 + (o - 1.5) * nx, y0 + (o - 1.5) * ny);
          const v = cote.pol ? d * cote.pol : Math.abs(d);
          if (v > bv){ bv = v; bo = o; }
        }
        if (bv >= 9) pts.push({ x: x0 + bo * nx, y: y0 + bo * ny });
      }
      let use = pts;
      if (use.length >= n * 0.35){
        let fit = null;
        for (let it = 0; it < 4; it++){
          let mx = 0, my = 0; for (const v of use){ mx += v.x; my += v.y; } mx /= use.length; my /= use.length;
          let sxx = 0, sxy = 0, syy = 0; for (const v of use){ const dx = v.x - mx, dy = v.y - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
          const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), dx = Math.cos(th), dy = Math.sin(th);
          fit = { mx, my, dx, dy };
          const tol = it === 0 ? R * 0.6 : it === 1 ? 3 : 1.8;
          const keep = use.filter(v => Math.abs((v.x - mx) * -dy + (v.y - my) * dx) <= tol);
          if (keep.length < n * 0.3) break;
          use = keep;
        }
        if (fit && use.length >= n * 0.3) dr = droiteDe({ x: fit.mx, y: fit.my }, { x: fit.mx + fit.dx, y: fit.my + fit.dy });
      }
    }
    droites.push(dr);
  }
  const out = [];
  for (let i = 0; i < 4; i++){
    const v = inter(droites[(i + 3) % 4], droites[i]);
    if (!v || dist(v, p[i]) > 0.03 * Math.max(w, h)) return q; // affinage douteux : on garde le cadre grossier
    out.push({ x: Math.min(Math.max(v.x, 0), w) / k, y: Math.min(Math.max(v.y, 0), h) / k });
  }
  return out;
}

// ---------- détection publique ----------
const REGLAGES = { max: 640, affiner: true, cotesMin: 2, aireMin: 0.12, seuilG: 14, supMin: 0.45, conMin: 7, cohBord: 18, cohMax: 24, horsMax: 0.12, canL: [18, 54], canC: [10, 30], nLignes: 12, nettete: false };
// renvoie { coins (coordonnées de l'image d'origine), score, cotes (nb de vrais bords), complet, nettete } ou null
async function detecter(src, opts){
  const o = Object.assign({}, REGLAGES, opts || {});
  const { cv } = await chargerCV(), { c, k } = dessinerReduit(src, o.max, o.toile);
  o.k = k;
  const an = analyser(cv, c, o);
  if (o.essai) return an.essai;
  const { best, nettete } = an;
  if (o.top) return an;
  if (!best) return o.nettete ? { coins: null, nettete } : null;
  let coins = best.q.map(v => ({ x: Math.min(Math.max(v.x, 0), c.width - 1) / k, y: Math.min(Math.max(v.y, 0), c.height - 1) / k }));
  if (o.affiner) coins = affiner(src, coins, best);
  return { coins, score: best.score, cotes: best.nb, complet: best.nb === 4, nettete, S: best.S, C: best.C, blanc: best.blanc, coh: best.coh, cohB: best.cohB };
}

// ---------- proportions réelles d'un rectangle vu en perspective (Zhang & He) ----------
function proportion(q, W, H){
  const naive = (dist(q[0], q[1]) + dist(q[3], q[2])) / (dist(q[0], q[3]) + dist(q[1], q[2]));
  const u0 = W / 2, v0 = H / 2, P = v => [v.x - u0, v.y - v0, 1];
  const m1 = P(q[0]), m2 = P(q[1]), m3 = P(q[3]), m4 = P(q[2]);
  const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], S = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = S(X(m1, m4), m3) / S(X(m2, m4), m3), k3 = S(X(m1, m4), m2) / S(X(m3, m4), m2);
  const n2 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 * m2[2] - m1[2]], n3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 * m3[2] - m1[2]];
  const den = n2[2] * n3[2]; if (Math.abs(den) < 1e-6) return naive;
  const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / den, L = Math.max(W, H);
  if (!(f2 > (0.5 * L) ** 2 && f2 < (2.2 * L) ** 2)) return naive; // focale plausible d'un téléphone, sinon estimation simple
  const r = Math.sqrt((n2[0] ** 2 + n2[1] ** 2 + f2 * n2[2] ** 2) / (n3[0] ** 2 + n3[1] ** 2 + f2 * n3[2] ** 2));
  return isFinite(r) && Math.abs(r / naive - 1) <= 0.15 ? r : naive;
}

// redresse la zone des 4 coins → canvas droit aux vraies proportions (max px de côté)
async function redresser(im, coins, max){
  const { cv } = await chargerCV(), { W, H } = taille(im), { c, k } = dessinerReduit(im, 3200);
  const p = coins.map(q => ({ x: q.x * k, y: q.y * k }));
  const larg = Math.max(dist(p[0], p[1]), dist(p[3], p[2])), haut = Math.max(dist(p[0], p[3]), dist(p[1], p[2])), r = proportion(coins, W, H);
  let w, h; if (larg >= haut){ w = larg; h = larg / r; } else { h = haut; w = haut * r; }
  const z = Math.min(1, max / Math.max(w, h)); w = Math.round(w * z); h = Math.round(h * z);
  const m = Math.round(0.003 * Math.max(w, h)); // léger rognage : pas de liseré de fond au bord
  const src = cv.imread(c), dst = new cv.Mat();
  const a = cv.matFromArray(4, 1, cv.CV_32FC2, p.flatMap(q => [q.x, q.y])), b = cv.matFromArray(4, 1, cv.CV_32FC2, [-m, -m, w + m, -m, w + m, h + m, -m, h + m]);
  const T = cv.getPerspectiveTransform(a, b);
  cv.warpPerspective(src, dst, T, new cv.Size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
  const out = document.createElement('canvas'); cv.imshow(out, dst);
  src.delete(); dst.delete(); a.delete(); b.delete(); T.delete();
  return out;
}

// ---------- rendu « scan » ; mode 'couleur' | 'nb' | 'photo' ----------
function courbe(lo, hi, gamma){ const t = new Uint8Array(256); for (let v = 0; v < 256; v++){ const x = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); t[v] = Math.round(255 * Math.pow(x, gamma)); } return t; }
async function ameliorer(canvas, mode){
  const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height;
  if (mode === 'photo'){ out.getContext('2d').drawImage(canvas, 0, 0); return out; }
  const { cv } = await chargerCV();
  // chaque image intermédiaire est libérée dès que possible (mémoire limitée sur iPhone)
  let cur = cv.imread(canvas), tmp = new cv.Mat();
  const suivant = () => { cur.delete(); cur = tmp; tmp = new cv.Mat(); };
  try {
    cv.cvtColor(cur, tmp, cv.COLOR_RGBA2RGB); suivant();
    const W = cur.cols, H = cur.rows, f = 8;
    // 1) éclairage du papier, estimé en petit : l'encre est effacée (max local), puis lissage
    const pt = new cv.Mat(); cv.resize(cur, pt, new cv.Size(Math.max(8, Math.round(W / f)), Math.max(8, Math.round(H / f))), 0, 0, cv.INTER_AREA);
    const ke = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)); cv.dilate(pt, pt, ke); ke.delete();
    cv.medianBlur(pt, pt, 9); cv.GaussianBlur(pt, pt, new cv.Size(0, 0), 2);
    const fond = new cv.Mat(); cv.resize(pt, fond, new cv.Size(W, H), 0, 0, cv.INTER_LINEAR); pt.delete();
    // 2) division par l'éclairage : papier blanc et neutre, ombres enlevées
    cv.divide(cur, fond, tmp, 255); fond.delete(); suivant();
    if (mode === 'nb'){ cv.cvtColor(cur, tmp, cv.COLOR_RGB2GRAY); suivant(); }
    // 3) courbe de tons : papier → blanc pur, encre plus foncée
    const t = mode === 'nb' ? courbe(45, 228, 1.7) : courbe(30, 236, 1.4);
    const lut = cv.matFromArray(1, 256, cv.CV_8UC1, Array.from(t)); cv.LUT(cur, lut, tmp); lut.delete(); suivant();
    // 4) netteté (masque flou)
    const fl = new cv.Mat(); cv.GaussianBlur(cur, fl, new cv.Size(0, 0), 1.0);
    cv.addWeighted(cur, 1.6, fl, -0.6, 0, tmp); fl.delete(); suivant();
    cv.cvtColor(cur, tmp, mode === 'nb' ? cv.COLOR_GRAY2RGBA : cv.COLOR_RGB2RGBA); suivant();
    cv.imshow(out, cur);
  } finally { cur.delete(); tmp.delete(); }
  return out;
}
window.Scanner = { chargerCV, detecter, redresser, ameliorer, ordonner, proportion, REGLAGES };
})();
