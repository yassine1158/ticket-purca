# Ticket PURCA

Application web pour iPhone : scanner un ticket de bascule (bords détectés, ticket redressé, fond blanchi, coins réglables à la main), lire le N° BC directement sur le téléphone (sans internet, aucune photo envoyée), puis enregistrer la photo sous le nom `N°BC.jpg` dans le dossier `TICKETS` du classeur.

## Utilisation
1. Ouvrir l'adresse GitHub Pages du dépôt dans **Safari**.
2. **Partager → Sur l'écran d'accueil**.
3. Photographier le ticket, vérifier le N° BC, **Enregistrer → Enregistrer dans Fichiers → iCloud Drive › PURCA › TICKETS**.

Après la première ouverture, l'application marche hors ligne.

## Contenu
- `index.html` : l'application.
- `tess/` : moteur de lecture du texte [Tesseract.js](https://github.com/naptha/tesseract.js) (licence Apache 2.0, voir `tess/LICENSE-tesseract.md`) avec les données de langue anglaises.
- `scan.js` + `cv/opencv.js` : scanner de document avec [OpenCV.js](https://opencv.org) (licence Apache 2.0, voir `cv/LICENSE-opencv.txt`).
- `sw.js`, `manifest.webmanifest`, icônes : installation sur l'écran d'accueil et fonctionnement hors ligne.
