# Recette globale Redmi — FIX-02

Mettre à jour l'installation existante avec l'APK standard à l'aide de `adb install -r`; ne pas désinstaller ni effacer les données. La qualification ici documentée est simulée dans Chromium et ne remplace pas cette recette physique.

| ID | Parcours | Étapes | Résultat attendu |
|---|---|---|---|
| HOME-01 | Accueil 1P–8P | Parcourir les huit niveaux | Fennec, rang et niveau sur une ligne; sélecteur présent; bloc compact; actions principales dans la grille sans doublon |
| HOME-02 | Changement de niveau | Depuis l'accueil, choisir successivement 3P puis 6P | Ouverture directe de chaque accueil; acquis et progression propres à chaque niveau conservés |
| HOME-03 | Cartes d'action | Ouvrir les cartes Programme, Ateliers et menus visibles | Même destination et comportement qu'avant; aucun gros bouton parallèle dans le bloc principal |
| PROGRAM-01 | Entrée normale | Depuis le menu Alif, ouvrir Mon programme | Première leçon et première étape, même si une étape précédente était sauvegardée |
| PROGRAM-02 | Reprise | Depuis l'accueil, choisir Continuer mon programme après avoir interrompu une leçon | Réouverture de la leçon et de l'étape enregistrées; sans point valide, ouverture de la première leçon |
| MENU-01 | Menu unique 3P/6P | Ouvrir le bouton Alif pendant Mon programme | Section programme avec diagnostic, unités, séquences, leçons, activités, évaluations et bilan; section globale distincte |
| MENU-02 | Accès directs | Ouvrir plusieurs leçons depuis le menu; tester aussi Ouvrir l'unité | Leçons directement accessibles; sélection d'une leçon depuis une unité toujours possible |
| MENU-03 | Évaluations et bilans | Ouvrir diagnostic, évaluation de leçon, transfert, bilan d'unité et bilan du niveau | Le bon contenu s'ouvre et les résultats existants sont préservés |
| MENU-04 | Navigation globale | Depuis le menu Alif, ouvrir Accueil, menu libre et autre destination | Panneau refermé après sélection; retour au point d'entrée cohérent |
| LEARN-01 | Phases et commandes | Dans une leçon, utiliser les phases horizontales et la barre inférieure | Les phases disponibles, le retour et continuer restent opérationnels; aucune seconde liste locale redondante |
| DATA-01 | Acquis et reprise | Réussir une tâche, quitter le programme, y revenir depuis le menu et depuis l'accueil | Acquis conservés, pas de double comptabilisation |
| UX-01 | Écrans et sens RTL | Répéter sur Redmi en portrait puis Fire 7/Fire HD 8 | Profil lisible, zones tactiles accessibles, grille visible rapidement, aucune superposition ou débordement |
| REG-01 | Niveau 1P | Ouvrir jeux et activités historiques | Comportement historique préservé en dehors des changements transversaux déjà autorisés |

La recette doit être notée sur les appareils physiques. Ne pas interpréter les captures Chromium ou les scénarios simulés comme une validation Redmi.
