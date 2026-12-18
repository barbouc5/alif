# Résolution des menus concurrents

La colonne FIX-02 reprend la matrice de conception, ligne par ligne. La dernière colonne indique les origines exercées par routes.mjs. Le code hub désigne Les ateliers. Une origine à choix unique ouvre directement l’activité. Les autres proposent la grille avant l’activité.

| Niveau | Instance | Titre en activité | En plus d’Alif dans FIX-02 | Après, un seul Alif et retour vers |
|---|---|---|---|---|
| 1P | alphabet | Alif · أ | dock | alphabet |
| 1P | alphabet-order | Tableau Alphabet | Activités + dock | games |
| 1P | calligraphy | Ardoise Magique | Activités + dock | games |
| 1P | draw-animals | Dessiner · Poule | dock | draw |
| 1P | draw-missing-letter | Ardoise des Mots | Activités + dock | games |
| 1P | letter-hunt | Chasse aux Lettres | Activités + dock | games |
| 1P | memory | Mémo Images | Activités + dock | games |
| 1P | numbers | Les chiffres — الأَرْقَام | dock | numbers |
| 1P | treasure-chest | Coffre aux Trésors | Activités + dock | games |
| 1P | vocal | Test Vocal | dock | vocal |
| 1P | word-builder | Mots Mêlés | Activités + dock | games |
| 2P | alphabet | Alif · أ | Activités de ce parcours | theme-2p-forms-syllables |
| 2P | alphabet-order | Familles de lettres & Ordre | Activités de ce parcours | theme-2p-forms-syllables |
| 2P | calligraphy | Geste graphique des 28 lettres | Activités de ce parcours | theme-2p-writing-context |
| 2P | draw-animals | Dessiner · Noir | Activités de ce parcours | theme-2p-thematic-vocab |
| 2P | draw-missing-letter | Écriture en position médiane & finale | Activités de ce parcours | theme-2p-writing-context |
| 2P | letter-hunt | Défi Syllabes & Lettres proches | Activités de ce parcours | theme-2p-forms-syllables |
| 2P | memory | Mémoire lexicale thématique | Activités de ce parcours | theme-2p-everyday-words |
| 2P | numbers | Nombres arabes 0 à 20 — الأعداد من ٠ إلى ٢٠ | — | theme-2p-numbers-20 |
| 2P | treasure-chest | Coffre du vocabulaire 2P | Activités de ce parcours | theme-2p-thematic-vocab |
| 2P | vocal | Prononciation des lettres | — | theme-2p-workshops |
| 2P | word-builder | Atelier des mots du quotidien | Activités de ce parcours | theme-2p-everyday-words |
| 3P | construire | Assembler les mots | — | hub |
| 3P | copier-mots | Copier les mots | — | hub |
| 3P | copier-phrases | Copier les phrases | — | hub |
| 3P | dictee | Écouter et écrire les mots | — | hub |
| 3P | lire | Lire les phrases à voix haute | — | hub |
| 3P | lire-syllabe | Lire une syllabe | — | hub |
| 3P | memoriser | Associer les mots et les images | — | hub |
| 3P | syllabes | Suivre le modèle des syllabes | — | hub |
| 4P | construire | Assembler les mots | Activités de ce parcours | hub, vocabulaire |
| 4P | copier-mots | Copier les mots | Activités de ce parcours | hub, ecriture |
| 4P | copier-phrases | Copier les phrases | Activités de ce parcours | hub, ecriture |
| 4P | dictee | Écouter et écrire les mots | Activités de ce parcours | hub, ecriture |
| 4P | lire | Lire les phrases à voix haute | — | hub, lecture |
| 4P | memoriser | Associer les mots et les images | Activités de ce parcours | hub, vocabulaire |
| 5P | construire | Assembler les mots | Activités de ce parcours | hub, vocabulaire |
| 5P | copier-mots | Copier les mots | Activités de ce parcours | hub, ecriture |
| 5P | copier-phrases | Copier les phrases | Activités de ce parcours | hub, ecriture |
| 5P | dictee | Écouter et écrire les mots | Activités de ce parcours | hub, ecriture |
| 5P | lire | Lire les phrases à voix haute | — | hub, lecture |
| 5P | memoriser | Associer les mots et les images | Activités de ce parcours | hub, vocabulaire |
| 6P | construire | Assembler les mots | — | hub |
| 6P | copier-mots | Copier les mots | — | hub |
| 6P | copier-phrases | Copier les phrases | — | hub |
| 6P | dictee | Écouter et écrire les mots | — | hub |
| 6P | lire | Lire les phrases à voix haute | — | hub |
| 6P | memoriser | Associer les mots et les images | — | hub |
| 7P | construire | Assembler les mots | Activités de ce parcours | hub, vocabulaire |
| 7P | copier-mots | Copier les mots | Activités de ce parcours | hub, ecriture |
| 7P | copier-phrases | Copier les phrases | Activités de ce parcours | hub, ecriture |
| 7P | dictee | Écouter et écrire les mots | Activités de ce parcours | hub, ecriture |
| 7P | lire | Lire les phrases à voix haute | — | hub, lecture |
| 7P | memoriser | Associer les mots et les images | Activités de ce parcours | hub, vocabulaire |
| 8P | construire | Assembler les mots | Activités de ce parcours | hub, vocabulaire |
| 8P | copier-mots | Copier les mots | Activités de ce parcours | hub, ecriture |
| 8P | copier-phrases | Copier les phrases | Activités de ce parcours | hub, ecriture |
| 8P | dictee | Écouter et écrire les mots | Activités de ce parcours | hub, ecriture |
| 8P | lire | Lire les phrases à voix haute | — | hub, lecture |
| 8P | memoriser | Associer les mots et les images | Activités de ce parcours | hub, vocabulaire |

## Contrôle des causes

- 36 sélecteurs locaux concurrents dont sept en 1P, neuf en 2P et cinq en 4P, 5P, 7P et 8P. Le retrait du dock 1P concerne onze écrans, dont sept déjà comptés. Total initial de 40 sur 60. Les 20 autres utilisent le même cadre, dont les quatorze instances 3P et 6P auparavant accessibles par la salle.
- Les 84 ouvertures par thème ou salle ont un titre principal, un menu global et un Retour. Aucun sélecteur local détecté. La vérification croise les identifiants activés du curriculum et ceux effectivement ouverts. [Mesures Web](routes-web.json) et [Fire](routes-fire.json).
- Sur les sept plans annuels, le tiroir global ne déploie plus la hiérarchie des unités, leçons et bilans. Mon programme ouvre le choix d’unité, puis l’unité porte le choix de leçon. Une collection affiche son titre une fois, puis les notions et filtres. Les ateliers garde son titre et le pied commun.
- L’accueil ne se référence plus lui-même. La barre reste l’unique emplacement des commandes globales. Les réglages conservent les fonctions adultes. Le titre de l’atelier 2P est accompagné du numéro de mot et de la difficulté. L’unité indique le programme parent. La leçon conserve un titre d’étape distinct.
- Exceptions pédagogiques maintenues par choix explicite de périmètre. Options, difficulté, chapitre, lettre, filtre, variante du clavier, outils de dessin, lecture locale, étoiles gagnées pendant le jeu et phases agissent dans l’exercice. Modèle et activités donne accès aux outils liés à la leçon. Les conseils ciblés après bilan restent disponibles à la demande. Aucun de ces éléments ne présente une deuxième arborescence générale.
