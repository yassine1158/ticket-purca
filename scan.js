// Scanner de document : détection des bords, redressement, fond blanchi (OpenCV.js, sur le téléphone)
(function(){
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
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function ordonner(p){ // haut-gauche, haut-droit, bas-droit, bas-gauche
  const s = p.map(q => q.x + q.y), d = p.map(q => q.y - q.x);
  return [p[s.indexOf(Math.min(...s))], p[d.indexOf(Math.min(...d))], p[s.indexOf(Math.max(...s))], p[d.indexOf(Math.max(...d))]];
}
function dessinerReduit(src, max){
  const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, k = Math.min(1, max / Math.max(W, H));
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return { c, k };
}
// forme plausible d'une feuille : 4 angles proches de 90°, côtés opposés de longueur voisine
function plausible(q){
  for (let i = 0; i < 4; i++){
    const a = q[(i + 3) % 4], b = q[i], c = q[(i + 1) % 4];
    const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
    const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1);
    if (Math.abs(cos) > 0.34) return false; // angle hors 70°–110°
  }
  const r1 = dist(q[0], q[1]) / (dist(q[3], q[2]) || 1), r2 = dist(q[0], q[3]) / (dist(q[1], q[2]) || 1);
  return r1 > 0.75 && r1 < 1.33 && r2 > 0.75 && r2 < 1.33;
}
// renvoie les 4 coins du ticket (coordonnées de l'image d'origine), ou null si rien de sûr
async function detecter(im){
  const { cv } = await chargerCV(), { c, k } = dessinerReduit(im, 900);
  const src = cv.imread(c), rgb = new cv.Mat(), gris = new cv.Mat(), flou = new cv.Mat(), hsv = new cv.Mat();
  const aire = c.width * c.height, masques = [], cands = [];
  try {
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB); cv.cvtColor(rgb, gris, cv.COLOR_RGB2GRAY); cv.GaussianBlur(gris, flou, new cv.Size(5, 5), 0);
    const ker = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(7, 7));
    // 1) papier clair et peu coloré (blanc / bleu pâle), différent d'un fond rose, bois ou sombre
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    const lo = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 0, 150, 0]), hi = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 55, 255, 255]);
    const m1 = new cv.Mat(); cv.inRange(hsv, lo, hi, m1); lo.delete(); hi.delete();
    cv.morphologyEx(m1, m1, cv.MORPH_CLOSE, ker); cv.morphologyEx(m1, m1, cv.MORPH_OPEN, ker); masques.push(m1);
    // 2) bords (Canny)
    const m2 = new cv.Mat(); cv.Canny(flou, m2, 40, 120); cv.dilate(m2, m2, ker); masques.push(m2);
    // 3) clair / sombre (Otsu)
    const m3 = new cv.Mat(); cv.threshold(flou, m3, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); cv.morphologyEx(m3, m3, cv.MORPH_CLOSE, ker); masques.push(m3);
    ker.delete();
    for (const m of masques){
      const cs = new cv.MatVector(), h = new cv.Mat();
      cv.findContours(m, cs, h, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < cs.size(); i++){
        const ct = cs.get(i), a = cv.contourArea(ct);
        if (a < aire * 0.15 || a > aire * 0.97){ ct.delete(); continue; }
        const hull = new cv.Mat(); cv.convexHull(ct, hull);
        const peri = cv.arcLength(hull, true);
        for (const e of [0.02, 0.03, 0.04, 0.06]){
          const ap = new cv.Mat(); cv.approxPolyDP(hull, ap, e * peri, true);
          if (ap.rows === 4){ const pts = []; for (let j = 0; j < 4; j++) pts.push({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] }); cands.push({ a: cv.contourArea(ap), q: ordonner(pts) }); ap.delete(); break; }
          ap.delete();
        }
        const r = cv.minAreaRect(hull), v = cv.RotatedRect.points(r);
        cands.push({ a: r.size.width * r.size.height * 0.98, q: ordonner(v.map(p => ({ x: p.x, y: p.y }))) });
        hull.delete(); ct.delete();
      }
      cs.delete(); h.delete(); m.delete();
    }
  } finally { src.delete(); rgb.delete(); gris.delete(); flou.delete(); hsv.delete(); }
  // la plus grande forme plausible, sans coin trop loin hors de l'image
  const bon = cands.filter(x => plausible(x.q) && x.q.every(p => p.x > -0.03 * c.width && p.y > -0.03 * c.height && p.x < 1.03 * c.width && p.y < 1.03 * c.height) && x.a < aire * 0.97).sort((a, b) => b.a - a.a)[0];
  if (!bon) return null;
  return bon.q.map(p => ({ x: Math.min(Math.max(p.x, 0), c.width) / k, y: Math.min(Math.max(p.y, 0), c.height) / k }));
}
// redresse la zone des 4 coins → canvas droit (max px de côté)
async function redresser(im, coins, max){
  const { cv } = await chargerCV(), { c, k } = dessinerReduit(im, 3200);
  const p = coins.map(q => ({ x: q.x * k, y: q.y * k }));
  let w = Math.max(dist(p[0], p[1]), dist(p[3], p[2])), h = Math.max(dist(p[0], p[3]), dist(p[1], p[2]));
  const z = Math.min(1, max / Math.max(w, h)); w = Math.round(w * z); h = Math.round(h * z);
  const src = cv.imread(c), dst = new cv.Mat();
  const a = cv.matFromArray(4, 1, cv.CV_32FC2, p.flatMap(q => [q.x, q.y])), b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w, 0, w, h, 0, h]);
  const M = cv.getPerspectiveTransform(a, b);
  cv.warpPerspective(src, dst, M, new cv.Size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
  const out = document.createElement('canvas'); cv.imshow(out, dst);
  src.delete(); dst.delete(); a.delete(); b.delete(); M.delete();
  return out;
}
// effet « scan » : fond blanc, ombres enlevées ; mode 'couleur' | 'nb' | 'photo'
async function ameliorer(canvas, mode){
  const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height;
  if (mode === 'photo'){ out.getContext('2d').drawImage(canvas, 0, 0); return out; }
  const { cv } = await chargerCV(), src = cv.imread(canvas), rgb = new cv.Mat(); cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
  const ch = new cv.MatVector(); cv.split(rgb, ch);
  const ks = Math.max(15, Math.round(Math.max(canvas.width, canvas.height) / 60) | 1);
  const ker = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 9)), res = new cv.MatVector();
  const n = mode === 'nb' ? 1 : 3;
  if (mode === 'nb'){ const g = new cv.Mat(); cv.cvtColor(rgb, g, cv.COLOR_RGB2GRAY); ch.set(0, g); g.delete(); }
  for (let i = 0; i < n; i++){
    const c1 = ch.get(i), bg = new cv.Mat(), r = new cv.Mat();
    cv.dilate(c1, bg, ker); cv.medianBlur(bg, bg, ks % 2 ? ks : ks + 1);
    // division par le fond : papier → blanc, encre gardée
    const f1 = new cv.Mat(), f2 = new cv.Mat(); c1.convertTo(f1, cv.CV_32F); bg.convertTo(f2, cv.CV_32F, 1, 1);
    cv.divide(f1, f2, f1, 255); f1.convertTo(r, cv.CV_8U, mode === 'nb' ? 1.25 : 1.12, mode === 'nb' ? -60 : -28);
    res.push_back(r); f1.delete(); f2.delete(); bg.delete(); c1.delete(); r.delete();
  }
  const m = new cv.Mat();
  if (mode === 'nb') cv.cvtColor(res.get(0), m, cv.COLOR_GRAY2RGBA); else { const t = new cv.Mat(); cv.merge(res, t); cv.cvtColor(t, m, cv.COLOR_RGB2RGBA); t.delete(); }
  cv.imshow(out, m);
  src.delete(); rgb.delete(); ch.delete(); ker.delete(); res.delete(); m.delete();
  return out;
}
window.Scanner = { chargerCV, detecter, redresser, ameliorer };
})();
