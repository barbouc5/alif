# Recette physique · Fennec FIX-01

**PASS · 19 décembre 2026.** Le pilote valide FIX-01 après recette fonctionnelle. La disparition du Fennec est résolue et le comportement observé est satisfaisant.

Le plan initial est conservé ci-dessous. Les cases restent vierges faute de relevé détaillé par appareil. Les contrôles audio et physiques non confirmés restent ouverts dans la mission principale. Les captures de COMPARAISON.html proviennent de Chrome sur ordinateur.

Avant la mise à jour, relever sur un profil de test le niveau, les étoiles, les activités terminées et les préférences. Vérifier la variante et l’empreinte dans SHA256SUMS.txt. Après accord du pilote, tester la mise à jour sur place, sans désinstaller ni effacer les données. Les variantes conservent leur nom de paquet, leur certificat de test et leur numéro de version. En cas de refus de mise à jour, consigner le message et préserver l’installation existante.

Activer le compagnon et les animations. Observer le cadre avant, pendant et après chaque geste, idéalement avec un enregistrement d’écran. Un seul vide, même bref, un déplacement hors du cadre visible, un doublon, un blocage de commande ou une bouche animée au repos constitue un écart à signaler.

| Essai et résultat attendu | Redmi | Fire |
|---|---|---|
| Relancer en Local, réseau coupé. Vérifier niveau, préférences et progression. Fennec visible et accessible au repos. | ☐ | ☐ |
| 3P → Ateliers → Copier les mots. Maintenir le doigt sur l’ardoise, tracer lentement, sortir du canevas et relâcher. Le visage reste en place. Le panneau ne s’ouvre pas pendant le geste. | ☐ | ☐ |
| Enchaîner dessin, annulation, gomme, effacement, comparaison, écoute du conseil et mot suivant. Vérifier le nouveau canevas, le mouvement de bouche et le retour au repos. Répéter en 4P à 8P. | ☐ | ☐ |
| 2P → Vocabulaire thématique → Coffre. Faire défiler la zone des cartes. Sélectionner un mot, se tromper puis réussir. Observer le hochement, la joie, les points et le retour au repos. | ☐ | ☐ |
| Passer de 4 à 8, 6 puis 4 trésors, recommencer rapidement, lancer une nouvelle partie et la terminer. Surveiller le cadre après chaque changement et la récompense finale. | ☐ | ☐ |
| Ouvrir le panneau, écouter consigne puis indice. Lire un résultat long puis fermer son texte pendant la voix. La bouche suit la lecture jusqu’au bout. Vérifier la fermeture automatique environ une seconde après la fin lors du passage suivant. | ☐ | ☐ |
| Couper le son en pleine phrase. Attendre le repos, réussir sans voix puis réactiver le son. Vérifier la réaction silencieuse, sans reprise tardive ni doublon. Enchaîner deux passages rapides. | ☐ | ☐ |
| Lire un mot arabe puis terminer l’exercice. Écouter l’intégralité du mot et le retour français, sans chevauchement. Contrôler l’intelligibilité et l’accord avec la légende. | ☐ | ☐ |
| Naviguer rapidement entre accueil, programme, leçon et atelier. Défiler en haut puis en bas, pivoter si possible. Si le titre sort du cadre, vérifier le repli dans la barre et l’accès aux étoiles, au menu et au son. | ☐ | ☐ |
| Mettre en arrière-plan pendant une intervention puis revenir. Vérifier présence, absence de voix périmée et accès au panneau. Fermer et relancer hors ligne. Contrôler les acquis et les gains attendus. | ☐ | ☐ |

En complément, vérifier les préférences d’animation réduite et la prise de parole au microphone si disponible. Le défaut de piste a été simulé en navigateur. Ne retirer aucun fichier des appareils.

Pour chaque écart, relever appareil, version système et WebView si disponible, empreinte APK, niveau, orientation, mode, action, état sonore, durée et geste qui rétablit l’image. Joindre une capture ou une vidéo sans données personnelles. Consigner séparément les essais non exécutés. La validation de FIX-01 n’autorise aucune fusion.
