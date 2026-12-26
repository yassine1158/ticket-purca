# Ticket PURCA

Application web pour iPhone : scanner un ticket de bascule, lire le N° BC directement sur le téléphone (sans internet, aucune photo envoyée), puis enregistrer le scan sous le nom `N°BC.jpg` dans le dossier `TICKETS` du classeur.

## Le scanner
- **Caméra en direct** : un cadre vert suit le ticket. Dès que tout le ticket est visible, immobile et net, la photo se prend toute seule. Le bouton **Auto / Manuel** permet de prendre la photo soi-même avec le bouton rond. La lampe s'affiche quand le téléphone la propose.
- **Recadrage automatique** : les bords du ticket sont trouvés même sur un fond clair ou coloré. Le ticket est redressé avec ses vraies proportions. En cas de doute, la photo n'est pas recadrée (rien n'est coupé par erreur).
- **Rendu scan** : papier blanc, ombres enlevées, encre nette. Filtres : **Scan couleur**, **Noir et blanc**, **Photo d'origine**. **Ajuster le cadre** permet de déplacer les coins à la main.
- **Page A4, comme un scanner d'imprimante** : le fichier enregistré est une page A4 blanche (200 ppp, 1654 × 2339 pixels), avec le ticket droit, à ses vraies proportions, centré en haut de la page. Un ticket photographié couché est remis droit.
- **Propreté sans toucher aux informations** : le fond resté collé aux bords et les trous d'entraînement du papier en continu deviennent blancs. Le texte, les chiffres, le tampon et la signature ne sont jamais effacés ni modifiés.
- **Lecture du N° BC** : recherche sur tout le ticket, puis lecture ciblée de la zone du N° BC, puis lecture précise avec vote. Une lecture incertaine propose les numéros possibles.
- Autres entrées : **Importer une photo** (galerie ou Fichiers) et **Appareil photo iPhone** (l'appareil photo d'origine, image la plus nette).

## Utilisation
1. Ouvrir l'adresse GitHub Pages du dépôt dans **Safari**.
2. **Partager → Sur l'écran d'accueil**.
3. **Scanner le ticket**, autoriser la caméra la première fois, cadrer le ticket : la photo se prend toute seule.
4. Vérifier le N° BC, puis **Enregistrer → Enregistrer dans Fichiers → iCloud Drive › PURCA › TICKETS**.

Après la première ouverture, l'application marche hors ligne. Après une mise à jour, fermer l'application et la rouvrir : seuls les petits fichiers sont téléchargés de nouveau.

## Contenu
- `index.html` : l'application (écrans, lecture du N° BC, enregistrement, historique du jour).
- `camera.js` : caméra en direct, cadre qui suit le ticket et capture automatique.
- `scan.js` + `cv/opencv.js` : détection des bords, redressement, rendu scan, nettoyage des bords et page A4 avec [OpenCV.js](https://opencv.org) (licence Apache 2.0, voir `cv/LICENSE-opencv.txt`).
- `tess/` : moteur de lecture du texte [Tesseract.js](https://github.com/naptha/tesseract.js) (licence Apache 2.0, voir `tess/LICENSE-tesseract.md`) avec les données de langue anglaises.
- `sw.js`, `manifest.webmanifest`, icônes : installation sur l'écran d'accueil et fonctionnement hors ligne.
