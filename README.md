# Ticket PURCA

Application web pour iPhone : photographier un ticket de bascule, le lire directement sur le téléphone (sans internet, aucune photo envoyée) — N° BC, pesées, net, code et nom du fournisseur, date, heure, véhicule — puis enregistrer la photo `N°BC.jpg` et sa fiche `N°BC.csv` dans le dossier `TICKETS`. Dans Excel, une requête Power Query (code dans l'application, rubrique « Relier au classeur Excel ») rassemble toutes les fiches dans une feuille TICKETS, mise à jour automatiquement.

## Utilisation
1. Ouvrir l'adresse GitHub Pages du dépôt dans **Safari**.
2. **Partager → Sur l'écran d'accueil**.
3. Photographier le ticket, vérifier les cases (le contrôle Pesage 1 − Pesage 2 = Net doit être vert), **Enregistrer → Enregistrer dans Fichiers → iCloud Drive › PURCA › TICKETS**.

Après la première ouverture, l'application marche hors ligne.

## Contenu
- `index.html` : l'application.
- `tess/` : moteur de lecture du texte [Tesseract.js](https://github.com/naptha/tesseract.js) (licence Apache 2.0, voir `tess/LICENSE-tesseract.md`) avec les données de langue anglaises.
- `sw.js`, `manifest.webmanifest`, icônes : installation sur l'écran d'accueil et fonctionnement hors ligne.
