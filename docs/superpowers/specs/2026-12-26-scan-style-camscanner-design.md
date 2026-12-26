# Scan « style CamScanner » — design court

## Intention
La photo du ticket enregistrée à côté de chaque livraison du classeur doit ressembler à un vrai scan
professionnel (comme CamScanner) quand on l'ouvre. La page A4 blanche de la version précédente
a été jugée laide : ticket petit au milieu du blanc, texte bleu pâle.

## Objectifs
- Image enregistrée = **le ticket seul**, droit, qui remplit toute l'image (plus de page A4). Choix de l'utilisateur.
- Filtre par défaut **Auto** (proche du « Magic Color » de CamScanner) : papier blanc pur, encre plus foncée
  et plus nette, couleurs du tampon gardées et plus vives.
- Sous l'aperçu, **4 vignettes de filtres** : Auto, Gris, Noir et blanc, Original. Un toucher change le rendu.
- **Rogner** : déplacer les coins, avec une **loupe** qui grossit sous le doigt. **Pivoter** : tourner de 90°.
- Caméra : demander au téléphone la plus haute résolution qu'il propose.
- Le nettoyage existant reste : fond collé aux bords et trous du papier → blanc.

## Hors sujet
Application native, export PDF, documents de plusieurs pages, changement du classeur.

## À ne jamais faire (anti-objectifs)
- Changer une information imprimée (texte, chiffres, tampon, signature).
- Faire baisser la lecture du N° BC sur les tickets de test.
- Changer le nom ou le dossier du fichier (N°BC.jpg dans TICKETS) : le lien 📷 du classeur doit marcher.

## Contraintes
iPhone Safari (mémoire, toile ≤ 16,7 Mpx), hors ligne (service worker, nouvelle version de cache),
OpenCV.js 4.10 déjà embarqué, aucun envoi réseau.

## Approches
- **Retenue — courbe de clarté en Lab + couleurs renforcées + netteté sur la clarté** : papier → blanc,
  encre pâle → foncée, chroma ×≈1,9 (atténuée près du blanc pour ne pas colorer le papier).
  Maquette validée sur le ticket « droit ». Rapide, marche hors ligne avec OpenCV.js.
- Seuillage adaptatif (noir et blanc dur) comme rendu par défaut : perd les couleurs du tampon, trop dur.
  Gardé seulement pour l'esprit du filtre « Noir et blanc ».
- Garder la courbe RVB actuelle en la poussant : peu de contrôle sur la couleur, encre toujours délavée.
- Cadrage : ticket seul (**choisi**) ou ticket sur page A4 (rejeté : ticket petit).

## Décidé avec l'utilisateur
Ticket seul ; rendu comme la maquette envoyée ; vignettes Auto / Gris / Noir et blanc / Original ;
Rogner avec loupe ; Pivoter ; caméra à la meilleure résolution ; lecture du N° BC inchangée.

## Laissé au constructeur
Réglages exacts des filtres ; image utilisée pour la lecture du N° BC (au choix, celle qui garde
les résultats actuels) ; style des vignettes et des boutons ; reprise du réglage de filtre déjà
enregistré sur le téléphone (« couleur » → « Auto »).
