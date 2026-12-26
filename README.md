# Ticket PURCA

Application web pour iPhone : photographier un ticket de bascule, lire le N° BC directement sur le téléphone (sans internet, aucune photo envoyée), puis enregistrer la photo sous le nom `N°BC.jpg` dans le dossier `TICKETS` du classeur.

## Utilisation
1. Ouvrir l'adresse GitHub Pages du dépôt dans **Safari**.
2. **Partager → Sur l'écran d'accueil**.
3. Photographier le ticket, vérifier le N° BC, **Enregistrer → Enregistrer dans Fichiers → iCloud Drive › PURCA › TICKETS**.

Après la première ouverture, l'application marche hors ligne.

## Contenu
- `index.html` : l'application.
- `tess/` : moteur de lecture du texte [Tesseract.js](https://github.com/naptha/tesseract.js) (licence Apache 2.0, voir `tess/LICENSE-tesseract.md`) avec les données de langue anglaises.
- `sw.js`, `manifest.webmanifest`, icônes : installation sur l'écran d'accueil et fonctionnement hors ligne.
