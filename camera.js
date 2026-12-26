// Caméra en direct : le cadre suit le ticket, la photo se prend toute seule quand tout est immobile et net.
// Camera.ouvrir() → { image: canvas pleine résolution, coins | null, auto } ; null si l'utilisateur ferme.
(function(){
'use strict';
const $ = id => document.getElementById(id);
const DUREE_STABLE = 900;          // ms d'immobilité avant la capture automatique
const BOUGE = 0.015;               // déplacement max d'un coin entre deux analyses (part du grand côté)
const TOUR = 2 * Math.PI * 38;     // longueur de l'anneau du bouton (rayon 38)
let st = null;

function auto(v){ try { if (v === undefined) return localStorage.getItem('scan-auto') !== '0'; localStorage.setItem('scan-auto', v ? '1' : '0'); } catch {} return v === undefined ? true : v; }
function aide(t){ const p = $('camAide'); if (p.textContent !== t) p.textContent = t; }
function majAuto(){ const b = $('camAuto'); b.setAttribute('aria-pressed', String(st.auto)); b.textContent = st.auto ? 'Auto' : 'Manuel'; }

async function flux(){
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('absent'), { code: 'absent' });
  const essais = [
    { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } } },
    { audio: false, video: { facingMode: { ideal: 'environment' } } },
    { audio: false, video: true }];
  let err = null;
  for (const c of essais){
    try { return await navigator.mediaDevices.getUserMedia(c); }
    catch (e){ err = e; if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) break; }
  }
  throw Object.assign(new Error('camera'), { code: err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'refus' : 'absent' });
}
function attendreVideo(v){
  return new Promise((ok, ko) => {
    if (v.videoWidth) return ok();
    const t = setTimeout(() => ko(Object.assign(new Error('video'), { code: 'absent' })), 8000);
    v.addEventListener('loadedmetadata', () => { clearTimeout(t); ok(); }, { once: true });
  });
}

// demande à la caméra sa plus grande image quand elle peut faire nettement mieux (iPhone : 4032 × 3024) ;
// on attend la nouvelle taille de la vidéo avant de chercher le ticket ; ne lève jamais d'erreur
async function meilleureResolution(piste, v){
  try {
    if (!piste || !piste.getCapabilities || !piste.applyConstraints) return;
    const cap = piste.getCapabilities() || {}, cur = (piste.getSettings && piste.getSettings()) || {};
    const W = cap.width && cap.width.max, H = cap.height && cap.height.max; if (!W || !H) return;
    const aire = (cur.width || (v && v.videoWidth) || 0) * (cur.height || (v && v.videoHeight) || 0);
    if (aire && W * H < 1.2 * aire) return;
    // déjà ouverte en demandant au moins cette taille (cas normal de l'iPhone) : redemander ne changerait rien
    const dem = (piste.getConstraints && piste.getConstraints()) || {}, val = c => typeof c === 'number' ? c : c && (c.ideal || c.exact); // 4032 ou { ideal: 4032 }
    const iw = val(dem.width), ih = val(dem.height);
    if (iw && ih && W * H <= iw * ih) return;
    const taille = (a, b) => [a || 0, b || 0].sort((x, y) => x - y).join('x'), avant = taille(cur.width, cur.height);
    await Promise.race([piste.applyConstraints({ width: { ideal: W }, height: { ideal: H } }), new Promise(r => setTimeout(r, 2500))]);
    const apres = (piste.getSettings && piste.getSettings()) || {}, t1 = taille(apres.width, apres.height);
    if (!v || t1 === avant || taille(v.videoWidth, v.videoHeight) === t1) return; // pas de changement, ou déjà affiché
    await new Promise(r => { const t = setTimeout(r, 1200); v.addEventListener('resize', () => { clearTimeout(t); r(); }, { once: true }); });
  } catch {}
}

function fermer(res){
  if (!st) return;
  const s = st; st = null; s.actif = false;
  cancelAnimationFrame(s.raf);
  if (s.flux) s.flux.getTracks().forEach(t => t.stop());
  const v = $('camVideo'); v.pause(); v.srcObject = null;
  $('cam').classList.add('hide'); document.body.classList.remove('cam-ouverte');
  const c = $('camTrace'); c.getContext('2d').clearRect(0, 0, c.width, c.height);
  $('camProg').setAttribute('stroke-dasharray', '0 ' + TOUR);
  s.resolve(res);
}

function ouvrir(){
  if (st) fermer(null);
  return new Promise((resolve, reject) => {
    const s = st = { resolve, actif: true, raf: 0, occupe: false, dernier: 0, quad: null, aff: null, complet: false, vu: 0, stable: 0, net: [], debut: performance.now(), auto: auto(), toile: document.createElement('canvas'), flux: null, piste: null, lampe: false };
    $('cam').classList.remove('hide'); document.body.classList.add('cam-ouverte');
    $('camLampe').classList.add('hide'); majAuto(); aide('Ouverture de la caméra…');
    if (window.Scanner) Scanner.chargerCV().catch(() => {});
    (async () => {
      try {
        const f = await flux();
        if (st !== s){ f.getTracks().forEach(t => t.stop()); return; }
        s.flux = f; s.piste = f.getVideoTracks()[0];
        const v = $('camVideo'); v.muted = true; v.setAttribute('playsinline', ''); v.srcObject = f;
        await v.play().catch(() => {});
        await attendreVideo(v);
        if (st !== s) return;
        await meilleureResolution(s.piste, v);
        if (st !== s) return;
        try { const cap = s.piste.getCapabilities ? s.piste.getCapabilities() : null; $('camLampe').classList.toggle('hide', !(cap && cap.torch)); } catch {}
        aide('Cadrez tout le ticket');
        s.raf = requestAnimationFrame(tic);
      } catch (e){
        if (st === s){ s.resolve = () => {}; fermer(null); }
        reject(e);
      }
    })();
  });
}

function tic(t){
  const s = st; if (!s || !s.actif) return;
  s.raf = requestAnimationFrame(tic);
  dessiner();
  const v = $('camVideo');
  if (s.occupe || s.capture || !v.videoWidth || t - s.dernier < 110 || !window.Scanner) return;
  s.occupe = true; s.dernier = t;
  Scanner.detecter(v, { max: 480, affiner: false, nettete: true, toile: s.toile })
    .then(r => { if (st === s && !s.capture) analyser(r, performance.now(), v); })
    .catch(() => {})
    .finally(() => { s.occupe = false; });
}

function analyser(r, now, v){
  const s = st, L = Math.max(v.videoWidth, v.videoHeight);
  s.net.push({ t: now, v: r ? r.nettete || 0 : 0 }); while (s.net.length && now - s.net[0].t > 2500) s.net.shift();
  if (r && r.coins){
    const avant = s.quad, etaitComplet = s.complet;
    s.quad = r.coins; s.complet = r.complet; s.vu = now;
    if (r.complet){
      const mv = avant && etaitComplet ? Math.max(...r.coins.map((c, i) => Math.hypot(c.x - avant[i].x, c.y - avant[i].y))) / L : 1;
      if (!s.stable || mv > BOUGE) s.stable = now;
    } else s.stable = 0;
  } else {
    if (now - s.vu > 450){ s.quad = null; s.complet = false; }
    s.stable = 0;
  }
  if (!s.quad) aide(now - s.debut > 6000 && now - s.vu > 3000 ? 'Ticket non trouvé : posez-le sur un fond plus foncé' : 'Cadrez tout le ticket');
  else if (!s.complet) aide('Reculez un peu : tout le ticket doit être visible');
  else if (!s.auto) aide('Ticket trouvé : touchez le bouton rond');
  else aide('Ne bougez plus…');
  if (s.auto && s.complet && s.stable && now - s.stable >= DUREE_STABLE){
    const netMax = Math.max(...s.net.map(x => x.v));
    if ((r.nettete || 0) >= 0.55 * netMax || now - s.stable > 2500) capturer(true);
  }
}

function dessiner(){
  const s = st, v = $('camVideo'), c = $('camTrace'), vw = v.videoWidth, vh = v.videoHeight;
  const r = c.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (c.width !== W || c.height !== H){ c.width = W; c.height = H; }
  const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  let p = 0;
  if (s.auto && s.complet && s.stable) p = Math.min(1, (performance.now() - s.stable) / DUREE_STABLE);
  $('camProg').setAttribute('stroke-dasharray', (p * TOUR).toFixed(1) + ' ' + TOUR);
  if (!vw || !s.quad){ s.aff = null; return; }
  // lissage : le cadre glisse vers la nouvelle position
  s.aff = s.aff ? s.aff.map((a, i) => ({ x: a.x + (s.quad[i].x - a.x) * 0.4, y: a.y + (s.quad[i].y - a.y) * 0.4 })) : s.quad.map(a => ({ ...a }));
  const k = Math.min(r.width / vw, r.height / vh), ox = (r.width - vw * k) / 2, oy = (r.height - vh * k) / 2;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pts = s.aff.map(a => [ox + a.x * k, oy + a.y * k]);
  g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
  g.fillStyle = s.complet ? 'rgba(46,204,113,.22)' : 'rgba(255,255,255,.12)'; g.fill();
  g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = s.complet ? '#2ecc71' : 'rgba(255,255,255,.85)'; g.stroke();
  g.fillStyle = '#fff'; for (const [x, y] of pts){ g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
}

function capturer(estAuto){
  const s = st; if (!s || s.capture) return;
  const v = $('camVideo'), vw = v.videoWidth, vh = v.videoHeight; if (!vw) return;
  s.capture = true;
  const c = document.createElement('canvas'); c.width = vw; c.height = vh; c.getContext('2d').drawImage(v, 0, 0, vw, vh);
  const coins = s.complet && s.quad && performance.now() - s.vu < 500 ? s.quad.map(a => ({ ...a })) : null;
  const f = $('camFlash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  aide('Photo prise');
  setTimeout(() => fermer({ image: c, coins, auto: estAuto }), 220);
}

function brancher(){
  $('camFermer').addEventListener('click', () => fermer(null));
  $('camDeclencheur').addEventListener('click', () => capturer(false));
  $('camAuto').addEventListener('click', () => { if (!st) return; st.auto = !st.auto; auto(st.auto); st.stable = 0; majAuto(); });
  $('camImporter').addEventListener('click', () => fermer(null)); // c'est un <label> : le choix de photo s'ouvre tout seul
  $('camLampe').addEventListener('click', async () => {
    if (!st || !st.piste) return; st.lampe = !st.lampe;
    try { await st.piste.applyConstraints({ advanced: [{ torch: st.lampe }] }); $('camLampe').setAttribute('aria-pressed', String(st.lampe)); } catch { st.lampe = false; }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st) fermer(null); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher); else brancher();
window.Camera = { ouvrir, fermer: () => fermer(null) };
})();
