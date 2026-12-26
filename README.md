# Ticket PURCA

Application web pour iPhone : scanner un ticket de bascule, lire le N° BC directement sur le téléphone (sans internet, aucune photo envoyée), puis enregistrer le scan sous le nom `N°BC.jpg` dans le dossier `TICKETS` du classeur.

## Le scanner
- **Caméra en direct** : un cadre vert suit le ticket. Dès que tout le ticket est visible, immobile et net, la photo se prend toute seule. Le bouton **Auto / Manuel** permet de prendre la photo soi-même avec le bouton rond. La lampe s'affiche quand le téléphone la propose. Si la caméra peut donner une image plus grande que celle reçue, l'application la lui demande.
- **Recadrage automatique** : les bords du ticket sont trouvés même sur un fond clair ou coloré. Le ticket est redressé avec ses vraies proportions. En cas de doute, la photo n'est pas recadrée (rien n'est coupé par erreur).
- **Le ticket seul, comme une appli de scan** : le fichier enregistré est le ticket seul, droit, à ses vraies proportions, qui remplit toute l'image (plus de page A4). Un ticket photographié couché est remis droit.
- **Filtres** (petites images sous le ticket) : **Auto** (papier blanc, texte foncé et net, couleurs gardées : le tampon reste rouge et bleu), **Gris**, **Noir et blanc**, **Original** (la photo redressée, sans retouche). Le filtre choisi est gardé pour les scans suivants.
- **Rogner** : déplacer les 4 coins à la main ; une loupe montre le coin grossi sous le doigt pour le poser au pixel près. **Pivoter** : tourne le ticket d'un quart de tour (ce choix reste, même pendant la lecture du N° BC).
- **Propreté sans toucher aux informations** : le fond resté collé aux bords et les trous d'entraînement du papier en continu deviennent blancs. Le texte, les chiffres, le tampon et la signature ne sont jamais effacés ni modifiés.
- **Lecture du N° BC** : recherche sur tout le ticket, puis lecture ciblée de la zone du N° BC, puis lecture précise avec vote. Une lecture incertaine propose les numéros possibles. La lecture se fait toujours sur le même rendu, quel que soit le filtre choisi.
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
- `scan.js` + `cv/opencv.js` : détection des bords, redressement, filtres de scan et nettoyage des bords avec [OpenCV.js](https://opencv.org) (licence Apache 2.0, voir `cv/LICENSE-opencv.txt`).
- `tess/` : moteur de lecture du texte [Tesseract.js](https://github.com/naptha/tesseract.js) (licence Apache 2.0, voir `tess/LICENSE-tesseract.md`) avec les données de langue anglaises.
- `sw.js`, `manifest.webmanifest`, icônes : installation sur l'écran d'accueil et fonctionnement hors ligne.
