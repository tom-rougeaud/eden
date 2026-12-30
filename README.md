# Le QG d’Eden — histoires audio, jeux, tags NFC et réalité augmentée

Le QG d’Eden réunit des histoires et des jeux. Un tag NFC ouvre une histoire ou un jeu ; ses objets en 3D apparaissent dans la pièce, en taille réelle, pendant l’écoute.

**Ouvrir l’appli :** https://tom-rougeaud.github.io/eden/

- Bibliothèque avec images de couverture, lecteur audio intégré (reprise là où l’on s’est arrêté).
- Réalité augmentée dans la page, pilotée au doigt : tourner, pincer pour zoomer, deux doigts pour déplacer, taille réelle.
- Carrousel de miniatures pour changer d’objet pendant l’écoute.
- Fiche de chaque objet : photo, histoire et sources.
- Les objets suivent le récit : l’arme affichée change avec l’histoire.
- Vidéo facultative en plein écran : les modèles 3D s’affichent par-dessus, au bon moment, et se tournent au doigt.
- **Eden’s War**, jeu de tir en réalité augmentée : murs marqués par la personne (deux coins au sol suffisent, le mur est toujours plat), cibles en bois qui se cassent, distances mesurées, 32 armes, combo, chrono et record. Les murs marqués se couvrent d’un quadrillage. Il se joue aussi dehors, sans mur.
- **Taupe Gun**, jeu de réflexes au doigt : des soldats jaillissent de trous d’obus, un boss arrive en fin de partie. Dix armes, dont quatre avec des mains animées. Trois niveaux de difficulté, soldats lointains, gilets pare-balles. Galerie 3D des sept personnages, avec leur histoire (époque, nation, réel ou fictif).
- **Le grand quiz** : dix-sept catégories sur les guerres mondiales et Call of Duty, sept sortes de questions, une synthèse avec mots-clés après chaque réponse. Une personne adulte peut ajouter ses propres images : elles restent sur l’appareil.
- Fiche de chaque arme, lue à voix haute par l’appareil.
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

Histoire « Les armes allemandes » (Sketchfab), modèles allégés :
- « P08 Luger Stsndard » par ARIA (CC BY 4.0)
- « Walther P38 » par Kasra Homayoni Afshar (CC BY 4.0)
- « Walther PPK » par Foxx Assets (CC BY 4.0)
- « Mauser C96 » par gauvain_boiche (CC BY 4.0)
- « Mauser karabıner 98K » par Ekbercg (CC BY 4.0)
- « Gewehr 43 » par Losss (CC BY-SA 4.0)
- « STG - 44 | Sturmgewehr » par ELIZION (CC BY 4.0)
- « MP-18 Submachine Gun » par Szymon Kardaczynski (CC BY 4.0)
- « MP-28 » par BrendanStakenburg (CC BY 4.0)
- « MP 40 » par Pepego (CC BY 4.0)
- « MP 3008 SubD » par oxxxxxygen (CC BY 4.0)
- « Gerät Neumünster MP-3008 (low poly) » par Götz von Berlichingen (CC BY 4.0)
- « MG34 » par Losss (CC BY-SA 4.0)
- « MG42 » par ToLoss (CC BY-SA 4.0)
- « Panzerschreck » par Tactical_Beard (CC BY 4.0)
- « WW2 German Panzerfaust » par Tactical_Beard (CC BY 4.0)
- « Stielhandgranate WW2 german grenade » par den4ik4irik (CC BY 4.0)
- « Escape Germany - Eihandgranate » par GRIP420 (CC BY 4.0)
- MG 08 et MG 81 : modèles simplifiés dessinés pour l’appli (CC BY-NC 4.0)

Photos des fiches : Armémuseum (domaine public), Ricce (domaine public), Ken Bell / Bibliothèque et Archives Canada PA-140408 (domaine public au Canada), Rüdiger Müller (CC BY-SA 4.0, réduite) ; via Wikimedia Commons. Pour les armes allemandes, le crédit de chaque photo est écrit dans sa fiche.

Armes et soldats des jeux (Sketchfab, CC BY 4.0), allégés et modifiés : la liste complète et les liens sont dans « À propos ». Logo et boss de Taupe Gun : dessinés pour l’appli.

Sons et musique des jeux (OpenGameArt, CC0) : The Free Firearm Sound Library (Ben Jaszczak et son équipe), Some Militaristic Tune (Spring Spring), Horde War Drums (William Hector), 35 wooden cracks, bruits de rechargement.

three.js (MIT). Polices Fraunces, Nunito et Black Ops One (OFL). Logo et couverture d’Eden’s War : `outils/logo-edens-war.py`.

Photos du quiz : auteur(trice), licence et lien de chaque image dans `histoires/quiz/photos/credits.json` et en bas du quiz. Cartes : Natural Earth (domaine public).
