# Eden — histoires audio, tags NFC et réalité augmentée

Eden est un lecteur d’histoires. Un tag NFC ouvre une histoire ; ses objets en 3D apparaissent dans la pièce, en taille réelle, pendant l’écoute.

**Ouvrir l’appli :** https://tom-rougeaud.github.io/eden/

- Bibliothèque avec images de couverture, lecteur audio intégré (reprise là où l’on s’est arrêté).
- Réalité augmentée dans la page : pose automatique au sol, déplacement, rotation, approche, taille réelle, plusieurs modèles.
- Création d’histoires sur l’appareil (MP3, image, modèles `.glb`), écriture du tag NFC, export et import.
- Aucun compte, aucun traceur : les fichiers ajoutés restent sur l’appareil.

La réalité augmentée demande Chrome sur Android (compatible ARCore).

## Modifier l’appli
Le code lisible est dans `src/`. `npm install` puis `npm run build` fabrique `index.html`. Penser à changer le nom du cache dans `sw.js`.

## Crédits
Auteur : Tom Rougeaud. Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic). Licence : CC BY-NC 4.0.

Modèles 3D (Sketchfab), textures allégées sauf Nemesis :
- « Lee Enfield MKIII » par Giuliano.Sgroi (CC BY 4.0)
- « Sniper Rifle » par Martin Trafas (CC BY 4.0)
- « Sniper » par tnnv (CC BY 4.0)
- « HK G28 Sniper Rifle » par trolosqlfod (CC BY 4.0)
- « KSR 29 Sniper » par 3DHaupt (CC BY-NC 4.0)
- « Nemesis Sniper Rifle » par CaptainToggle (CC BY 4.0)

three.js (MIT). Polices Fraunces et Nunito (OFL).
