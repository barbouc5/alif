# Recette physique Amazon Fire

Le pilote renseigne une fiche par appareil avec modèle, génération, version exacte de Fire OS, moteur WebView, mémoire disponible, orientation, APK installé et SHA-256. Couvrir Fire 7 et HD 8, Fire OS 5 et 7 selon les appareils disponibles. Noter les combinaisons absentes. Les essais de Chrome et de l’AVD Android récent ne valident pas Silk ni une ancienne WebView.

## Installation conservatrice

- Sur chaque tablette déjà équipée de FIX-02, identifier le package avant de choisir le fichier. Pour com.alif.compagnie.fireos5 utiliser exclusivement la [variante Fire OS 5](APK-DELIVERY.md). Si une Fire OS 7 utilise com.alif.compagnie, la mise à jour de ce package exige la variante standard et une API compatible. Tester la variante Fire comme application distincte seulement sur un profil prévu à cet effet.
- Relever date de première installation, niveau, mode, acquis 1P, points, brouillon, révision, réglages et reprise 6P. Comparer les certificats et SHA-256. Installer par numéro de série avec -r. Si la signature est refusée, conserver l’état et signaler le blocage.
- Redémarrer en mode avion et vérifier les mêmes données avant toute nouvelle réponse. Relancer après arrêt forcé et après redémarrage du système.

## Matrice à exécuter en portrait et paysage

| Situation | Critère |
|---|---|
| Barre Android visible, Fire 7 proche de 600 × 1024 et HD 8 proche de 800 × 1280 | Les cinq commandes, le logo, le Fennec, le niveau et le pied restent lisibles. Aucun panneau fermé ne traverse l’écran en rotation. |
| 1P à 8P, chaque accueil et chaque famille | Les cartes accessibles correspondent au programme. Aucun dock et aucune liste locale supplémentaire. Vérifier les [60 destinations](DUPLICATE-MENUS-RESOLUTION-REPORT.md) et cocher chaque instance. |
| 3P bibliothèque, phases et atelier lié à une leçon | Lecture locale, exemplification et Retour matériel vers la leçon, outil et défilement restaurés. Retour suivant vers l’unité. |
| 6P lecture, filtre, menu global, retour système | Fermer d’abord le panneau. Retrouver la sélection. À l’accueil la sortie demande confirmation. Sur Fire OS 5 vérifier spécifiquement l’ancien bouton système. |
| 1P ardoise et jeux, 2P écriture guidée, 3P dictée | Tracer lentement, ajouter des points, tourner puis reprendre. Vérifier alignement et latence, absence de validation involontaire et de perte du tracé pendant rotation. |
| 4P ordre RTL, 5P bilan, 6P rédaction, 7P exercice, 8P proposition | Diacritiques entiers, clavier interne, correction persistante et défilement vertical possible. Après succès comparer score, points et acquis. |
| Interruption et pression mémoire | Alterner application et veille, revenir sur un autre niveau, relancer. La dernière étape scolaire et les brouillons doivent être conservés. Vérifier la réactivité après dix changements d’orientation. |
| Local puis En ligne | En avion vérifier audio statique, consignes et absence de dépendance réseau. Avec autorisation tester micro, réponse du Fennec, interruption de Gemini Live, reconnexion et cache. Consigner toute indisponibilité du service. |

Reporter pour chaque ligne résultat, version, orientation, temps d’attente observé et capture anonymisée. Un blocage, une perte de données, une commande hors champ, une régression de tracé ou une double récompense suspend la validation. Ne jamais effacer les données pour reprendre la recette.
