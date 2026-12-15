# Non-régression du niveau 1

L’entrée du niveau 1 conserve son shell historique. Les captures utilisent le même environnement Chromium, le même format 390 × 844, le stock PWA de FIX-01 et un profil vierge pour chaque exécution. La comparaison pixel à pixel des captures finales de 329 160 pixels chacune relève 28 pixels différents sur l’accueil et 47 sur le tracé. Les variations se limitent aux bords d’éléments, avec un écart maximal de deux niveaux RVB sur 255 pour l’accueil et d’un niveau pour le tracé. Aucun déplacement d’élément n’est observé.

| Écran | Avant | Après |
|---|---|---|
| Accueil | [FIX-01](D:/dev/IA/alif-curriculum-work/ux-architecture-01/captures/before/redmi-1P-accueil.png) | [UX-01](D:/dev/IA/alif-curriculum-work/ux-architecture-01/captures/after/redmi-1P-accueil.png) |
| Tracé guidé | [FIX-01](D:/dev/IA/alif-curriculum-work/ux-architecture-01/captures/before/redmi-1P-trace.png) | [UX-01](D:/dev/IA/alif-curriculum-work/ux-architecture-01/captures/after/redmi-1P-trace.png) |

Les tests rejouent aussi l’ouverture de l’abécédaire, les tracés partiels et complets, les pointillés en plusieurs gestes et le redimensionnement entre deux gestes. Ils vérifient l’attribution exacte des récompenses et la reprise du parcours après un changement de niveau. Les ressources et le JSON du 1P sont identiques à la référence Git. Le contrôle sur le Redmi reste inclus dans la recette.
