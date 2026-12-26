# Scan « style CamScanner » — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** l'image enregistrée devient le ticket seul, rendu comme un scan CamScanner (papier blanc, encre foncée et nette), avec vignettes de filtres, Rogner avec loupe, Pivoter, et caméra à la meilleure résolution.

**Architecture:** tout reste dans l'application web existante. `scan.js` gagne les filtres Auto / Gris / Noir et blanc (courbe de clarté en Lab + chroma + netteté sur la clarté) et perd la page A4. `index.html` remplace les boutons de mode par une bande de vignettes et ajoute Pivoter et la loupe de l'éditeur. `camera.js` demande la plus haute résolution proposée.

**Tech Stack:** HTML/JS sans build, OpenCV.js 4.10 (`cv/`), Tesseract.js (`tess/`), service worker ; tests Playwright (Chromium préinstallé) écrits dans le dossier de travail `S=/tmp/claude-0/s/689261523199/scratchpad`, sur la copie `$S/ticket-purca` (recopier `scan.js`, `index.html`, `camera.js`, `sw.js` avant chaque test). Les images de test (`$S/tickets-test/`) viennent de vrais tickets : elles ne vont jamais dans le dépôt.

**Spec:** `docs/superpowers/specs/2026-12-26-scan-style-camscanner-design.md`

## Global Constraints
- Image enregistrée = **le ticket seul**, droit, qui remplit toute l'image (plus de page A4).
- Ne jamais changer une information imprimée (texte, chiffres, tampon, signature).
- Ne pas faire baisser la lecture du N° BC sur les tickets de test.
- Ne pas changer le nom ou le dossier du fichier (N°BC.jpg dans TICKETS).
- iPhone Safari (mémoire, toile ≤ 16,7 Mpx), hors ligne (nouvelle version de cache), OpenCV.js 4.10, aucun envoi réseau.
- Textes de l'interface en français simple ; commits avec `-c user.name="yassine1158" -c user.email="yassine1158@users.noreply.github.com"` et les lignes `Co-Authored-By` / `Claude-Session` ; push direct sur `main` (consigne de l'utilisateur pour ce dépôt).

## Review Focus
1. Toucher un filtre ou **Pivoter pendant la lecture du N° BC** : pas d'erreur, la rotation choisie à la main reste après la lecture (test dans la tâche 2).
2. **Réglage déjà enregistré** sur le téléphone (`mode-scan` = `couleur`) : l'écran s'ouvre sur **Auto**, pas sur un filtre inconnu (tâche 2).
3. **Photo 12 Mpx** de l'appareil photo iPhone : pas de plantage ni de toile trop grande ; aperçu et vignettes s'affichent (tâche 2, image 4032 × 3024).
4. **Image de caméra petite** (≈ 0,5 Mpx) : les 4 vignettes s'affichent quand même (tâche 2, `petit_50`).
5. **Tampon rouge** : la date reste rouge (pas bleuie ni noircie) en Auto ; en Gris / Noir et blanc l'image est neutre (tâche 1).

## Base de comparaison (résultats actuels, à garder)
`t4.js` : sansbc `""`, net `2000000817`, couche_g / droit / couche_d `2000000819`, après cadre `2000000819` ;
`t4n.js capture_live` : `""` (haut du ticket coupé) ; `tcam.js` : `2000000819` ; `tcam2.js` : Manuel `2000000819`, Importer `2000000817` ;
`tclean.js` (7 images) : `encreTouchee 0`, `horsBandes 0`.

---

### Task 1: Filtres Auto / Gris / Noir et blanc dans `scan.js`, sans page A4

**Files:**
- Modify: `scan.js` (`ameliorer`, nouvelles aides `courbeEncre`, `L2GRIS` ; suppression de `pageA4` et de son export)
- Test: `$S/tfiltres.js` (nouveau), `$S/tclean.js` (mode en argument)

**Interfaces:**
- Produces: `ameliorer(canvas, mode, opts) → Promise<HTMLCanvasElement>` avec `mode ∈ 'auto' | 'gris' | 'nb' | 'photo' | 'lecture'` ; un mode inconnu (dont `'couleur'`) est traité comme `'auto'`. `'lecture'` = l'ancien rendu `couleur`, gardé à l'identique pour la lecture du N° BC. `opts.propre === false` saute le nettoyage. `window.Scanner` n'exporte plus `pageA4`.

- [ ] **Step 1: Écrire `$S/tfiltres.js`** (même serveur local que `tnb.js`). Sur `droit.jpg` (image entière, tournée de 90°, 1512 × 2016), pour chaque mode, mesurer et afficher `OK`/`ÉCHEC` :
  - papier (zone vide x 45–75 %, y 20–24 %) : médiane de la luminance ≥ 250 pour auto, gris, nb ;
  - encre (ligne « Nom de l'entreprise », x 8–58 %, y 42–46 %) : 10ᵉ centile de luminance en auto **au moins 20 niveaux plus foncé** que `'lecture'` ;
  - chroma moyenne des pixels d'encre (luminance < 200) en auto > celle de `'lecture'` ;
  - date du tampon (x 81–93 %, y 72–75 %) en auto : au moins 150 pixels avec R − B > 40 ;
  - gris et nb : chaque pixel neutre (|R−G| ≤ 2 et |G−B| ≤ 2) ;
  - `Scanner.pageA4 === undefined`.
- [ ] **Step 2: Lancer** `node $S/tfiltres.js` → attendu : ÉCHEC (modes `auto`/`gris` absents, `pageA4` encore là).
- [ ] **Step 3: Implémenter dans `ameliorer`**, après la division par l'éclairage (étapes 1–2 inchangées) :
  - `'lecture'` : exactement l'ancien chemin `couleur` (courbe 30/236/1,4, netteté 1,6/−0,6, nettoyage) ;
  - `'auto' | 'gris' | 'nb'` : RVB → Lab ; L ← `courbeEncre(hi, lo, q, dz)` (encre i = clamp((hi − L)/(hi − lo)), i ← max(0, i − dz)/(1 − dz), sortie 255·(1 − i^q)) ; netteté sur L seulement (flou σ 1, poids `1 + s` / `−s`) ; puis
    - auto : a, b ← 128 + (a − 128)·k·w avec w = min(1, (255 − L)/60), retour en RVB ;
    - gris / nb : sortie grise = `L2GRIS[L]` (clarté Lab → gris sRVB), masque d'encre calculé comme aujourd'hui (`encreM`) avant le passage en gris ;
  - réglages de départ (maquette validée) : auto et gris `hi 228, lo 30, q 0.45, dz 0.06, s 1.0, k 1.9` ; nb `hi 215, lo 70, q 0.35, dz 0.05, s 1.2` (à ajuster à l'œil, étape 5) ;
  - nettoyage `nettoyerBords` comme aujourd'hui (couleur pour auto, gris + `encreM` pour gris/nb) ; libérer chaque Mat dès que possible.
  - Supprimer `pageA4` et son export.
- [ ] **Step 4: Lancer** `node $S/tfiltres.js` → attendu : tout `OK`. Puis `node $S/tclean.js <mode> scan_live couche_d couche_g rose droit net camvideo` pour auto, gris, nb → `encreTouchee 0`, `horsBandes 0` partout.
- [ ] **Step 5: Contrôle à l'œil** : planche auto / gris / nb pour droit, couche_d, rose, scan_live, net (papier blanc, texte foncé net, pas de halo coloré, tampon vif). Ajuster les réglages nb si le texte se bouche ; relancer les étapes 4.
- [ ] **Step 6: Commit** `scan.js` (« Filtres Auto, Gris, Noir et blanc ; fin de la page A4 »).

### Task 2: Écran de résultat style CamScanner dans `index.html` (ticket seul, vignettes, Pivoter)

**Files:**
- Modify: `index.html` (balisage `#etape2`, styles, `S`, `rendu`, `afficherScan`, `lire`, nouvelles `vignettes()` et gestion de `#pivoter`)
- Test: `$S/tui.js` (nouveau), `$S/t4.js` et `$S/t4n.js` (sélecteurs de mode), base de comparaison

**Interfaces:**
- Consumes: `Scanner.ameliorer(canvas, mode, opts)` (tâche 1).
- Produces: `#filtres button[data-mode]` (auto, gris, nb, photo ; chacun une `<img>` + un libellé : « Auto », « Gris », « Noir et blanc », « Original ») ; `#ajuster` (libellé « Rogner ») et `#pivoter` (« Pivoter ») dans `#outils` ; `rendu(mode = S.mode)` ; `vignettes() → Promise<void>` ; `S.rotMain` (booléen : rotation choisie à la main).

- [ ] **Step 1: Écrire `$S/tui.js`** (iPhone 13 émulé, import de fichiers) qui vérifie :
  - après import de `net` : 4 vignettes avec une image chargée (`naturalWidth > 0`), Auto `aria-pressed=true` ;
  - toucher « Noir et blanc » : `aria-pressed` suit, l'aperçu change (src différent) ;
  - fichier enregistré (`#save`) : mêmes dimensions que l'aperçu, et **pas** 1654 × 2339 ;
  - `#pivoter` : largeur et hauteur de l'aperçu échangées ;
  - Pivoter pendant « Recherche du N° BC… » (couche_g) : après la lecture, la rotation choisie reste (dimensions de l'aperçu inchangées par la fin de lecture), BC lu `2000000819` ;
  - `localStorage['mode-scan']='couleur'` avant chargement → Auto actif ;
  - import d'une image 4032 × 3024 (agrandissement de `droit` créé par le test) : aperçu et 4 vignettes, aucune erreur de page ;
  - import de `petit_50` : 4 vignettes.
- [ ] **Step 2: Lancer** `node $S/tui.js` → attendu : ÉCHEC (`#filtres` absent).
- [ ] **Step 3: Implémenter** :
  - balisage : bande `#filtres` (4 boutons-vignettes, défilement horizontal si besoin), puis `#outils` avec `#ajuster` « Rogner » et `#pivoter` « Pivoter » (petites icônes SVG en ligne) ; aperçu sur fond gris clair avec ombre, comme une feuille (`max-height` ≈ 62vh) ;
  - `S.mode` : défaut `'auto'`, ancien `'couleur'` → `'auto'` ;
  - `afficherScan()` : rendu → rotation `S.rot` → `versBlob(…, 0.9)` → `montrer`, sans page A4 ;
  - `vignettes()` : `S.brut` réduit à 320 px max, tourné de `S.rot`, rendu dans les 4 modes, URL d'objet anciennes révoquées ; appelée après chaque `afficherScan` lié à un nouveau cadrage ou une rotation ;
  - `#pivoter` : `S.rot = (S.rot + 90) % 360`, `S.rotMain = true`, `afficherScan()` puis `vignettes()` ;
  - `lire()` : image de lecture = `rendu('auto')` **si** la base de comparaison reste identique avec elle, sinon `rendu('lecture')` (essayer `'auto'` d'abord, garder `'lecture'` au moindre écart) ; `S.rot = res.rot` seulement si `!S.rotMain` ; `traiterImage` remet `S.rotMain = false` ;
  - messages : « Ajuster le cadre » → « Rogner » partout.
- [ ] **Step 4: Lancer** `node $S/tui.js` → tout `OK` ; puis `t4.js sansbc net couche_g droit couche_d`, `t4n.js capture_live` → identiques à la base de comparaison.
- [ ] **Step 5: Commit** `index.html` (« Écran de résultat style CamScanner : ticket seul, vignettes, Pivoter »).

### Task 3: Loupe de l'écran Rogner

**Files:**
- Modify: `index.html` (`#cadre` : `<canvas id="loupe">`, style ; `ouvrirCadre` : affichage pendant le glissement)
- Test: `$S/tloupe.js` (nouveau)

**Interfaces:**
- Consumes: `Z` (`k`, `ox`, `oy`, `pts`), `#cImg` (image réduite à 1400 px), `S.im`.
- Produces: `#loupe` visible seulement pendant qu'un coin est tiré.

- [ ] **Step 1: Écrire `$S/tloupe.js`** : import de `net`, Rogner, glisser un coin pas à pas → `#loupe` visible, placée au-dessus du doigt (son bas au-dessus du point touché), contenu non uniforme (écart-type des pixels > 5) ; relâcher → cachée ; Valider → BC toujours `2000000817`.
- [ ] **Step 2: Lancer** → ÉCHEC (`#loupe` absent).
- [ ] **Step 3: Implémenter** : disque de 120 px, grossissement ×2,5 par rapport à l'affichage, croix au centre, dessiné depuis `#cImg` autour du coin, à 90 px au-dessus du doigt (en dessous s'il n'y a pas la place) ; caché sur `pointerup` / `pointercancel`.
- [ ] **Step 4: Lancer** `node $S/tloupe.js` → `OK`.
- [ ] **Step 5: Commit** `index.html` (« Rogner : loupe sous le doigt »).

### Task 4: Caméra à la meilleure résolution

**Files:**
- Modify: `camera.js` (nouvelle `meilleureResolution`, appelée après `attendreVideo`)
- Test: `$S/tcam.js` (script d'init qui remplace `getCapabilities` / `applyConstraints` pour noter les appels)

**Interfaces:**
- Produces: `meilleureResolution(piste: MediaStreamTrack) → Promise<void>` ; ne lève jamais d'erreur.

- [ ] **Step 1: Modifier `$S/tcam.js`** : `addInitScript` qui fait renvoyer à `getCapabilities()` `width.max 4032, height.max 3024` et enregistre les arguments d'`applyConstraints` dans `window.__contraintes` ; vérifier qu'un appel demande `width.ideal 4032` et `height.ideal 3024`, puis que la capture automatique et le BC `2000000819` marchent toujours. Une 2ᵉ passe où `applyConstraints` rejette : la caméra marche quand même.
- [ ] **Step 2: Lancer** → ÉCHEC (aucun appel).
- [ ] **Step 3: Implémenter** : si `getCapabilities` existe et que `max.width × max.height` dépasse d'au moins 20 % la taille actuelle (`getSettings`), `applyConstraints({ width: { ideal: max.width }, height: { ideal: max.height } })` ; toute erreur ignorée ; la lampe garde son test actuel.
- [ ] **Step 4: Lancer** `tcam.js` puis `tcam2.js` → `OK` et base de comparaison identique.
- [ ] **Step 5: Commit** `camera.js` (« Caméra : meilleure résolution proposée »).

### Task 5: Version hors ligne, guide, contrôle final et mise en ligne

**Files:**
- Modify: `sw.js` (`const C = 'ticket-purca-v8'`), `README.md` (section « Le scanner » : ticket seul, filtres, Rogner avec loupe, Pivoter ; plus de page A4)
- Test: `$S/tmaj2.js` (ancienne version = commit en ligne, nouvelle = copie de travail ; noms de cache v7 → v8), `$S/tlive2.js` (cache v8)

- [ ] **Step 1:** passer `sw.js` en v8, mettre le README à jour.
- [ ] **Step 2:** `tmaj2.js` → cache unique `ticket-purca-v8`, 0 gros fichier retéléchargé, `scan.js` en cache contient `courbeEncre`, marche hors ligne, un seul rechargement automatique.
- [ ] **Step 3:** relancer toute la base de comparaison + `tui.js`, `tloupe.js`, `tfiltres.js`, `tclean.js` (3 modes).
- [ ] **Step 4:** commit (`sw.js`, `README.md`, ce plan), `git push origin main` (réessais), puis vérifier en ligne : `sw.js` = v8, `scan.js` contient `courbeEncre`, `tlive2.js` → BC `2000000819`, cache v8 de 14 fichiers, fichier enregistré ≠ 1654 × 2339.
- [ ] **Step 5:** planche avant / après pour l'utilisateur (même ticket : page A4 d'hier → nouveau rendu), envoyée avec les étapes de mise à jour.
