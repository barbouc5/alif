# Audit des écrans Alif, 1P à 8P

## Méthode et portée

Le point de départ est la branche `work/alif-ux-architecture-01` et son commit documentaire `f831a76`, immédiatement après `715c8f3`. Analyse des huit JSON validés, des résolveurs de navigation et d’activités, des sources React, du stockage, des hôtes Android et des documents FIX-02. Les chemins de code ci-dessous sont relatifs au dépôt.

Deux séries de mesures complètent la lecture. [Observations initiales](observations.json) sur les accueils, les thèmes et les outils puis [relevé complémentaire](preuves/inventaire.json) dans Chrome 158 sur le bundle Web `dist` déjà présent, avec profil temporaire, requêtes extérieures bloquées et service workers neutralisés. Les 83 liens de leçon trouvés dans les sept panneaux annuels correspondent dans l’ordre aux JSON. L’identité binaire du bundle local avec un APK n’est pas établie. Aucun appareil connecté, aucune donnée d’élève ni requête Gemini n’ont été nécessaires.

La [carte](CURRENT-NAVIGATION-MAP.md) et ses deux annexes donnent l’instance, le niveau, l’entrée et les destinations précises pour chaque ligne ci-dessous. Les contrôles en situation d’échec, les branches conditionnelles et les opérations sensibles ont été analysés dans le code. On n’a déclenché ni effacement, ni sortie native, ni autorisation micro.

## G · Barre et navigation partagées

- `src/App.tsx` (69–206, 375–513, 579–792) possède la section, l’instance, le jeu, la difficulté, le chapitre, la lettre, les modales et les sessions annuelles. `resetNavigation` arrête la voix et abandonne la sélection transitoire. Le remontage par niveau se fait sous les fournisseurs de progression et de curriculum.
- À gauche, `AlifAbout` garde le logo à l’accueil et en 1P, le mot Alif hors accueil en 2P–8P. Hors accueil, le bouton `GlobalNavigation` voisin ouvre un panneau avec Accueil, programme si disponible, rubriques, acquis et aide selon niveau et préférences. L’arbre supplémentaire est inséré si `annualPage` vaut vrai, y compris dans les collections. Fermer seul restaure le focus. Une destination ferme le tiroir puis lance la commande.
- À droite, étoiles, bascule sonore, mode et état d’enrichissement, réglages et sortie, puis indicateur hors ligne. Le compteur d’étoiles global et le gain de partie ont des périmètres distincts. Le badge de mode ouvre la configuration. Il ne garantit pas une connexion active.
- **Accueil** dans les lignes suivantes signifie en règle générale Alif → Accueil, ou le dock en 1P. Il faut fermer un panneau modal avant d’accéder à la barre sous-jacente. **Retour outil** signifie `handleBackFromActivity` (342–347) qui se fonde sur l’appartenance à une catégorie, sur le parcours actif et sur l’identifiant annuel. Le titre vient d’`ActivityStage`, qui masque un contexte strictement égal au titre. Cette convention s’applique aux 60 lignes d’instances de l’annexe.

## Écrans et transitions

| Écran et responsabilité | Entrée, menu et sous-choix | Action pédagogique, destination et retour | Difficulté constatée |
|---|---|---|---|
| A · HomeView, BottomPedagogicalNav en cartes | Démarrage, changement de niveau ou Accueil. Profil, compagnon, rang, niveau, statistiques, image, grille | Choisir un niveau persiste et revient à son accueil. Les cibles exactes sont dans la matrice. Pas de Retour pédagogique à la racine. | La grande image repousse les cartes. Sur [360 px](captures/portrait-avant-accueil.png) le profil et Continuer sont tronqués. Auto-lien en 1P. |
| A · Sélecteur | Profil ou espace parents, niveaux actifs | Change de curriculum, ferme les écrans annuels et les préférences, conserve les données séparées | Les deux entrées doivent utiliser la même commande et annoncer le changement. |
| P · Ouverture guidée, AppShell 218–266 | Accueil, réglages, Alif ou liaison annuelle | Entrée normale sur la première leçon. Continuer cherche avec `lessons.find` une position non finie valide. Repli sur la première. Retour via l’unité. | La sémantique de l’accueil dépend du libellé français testé par `/^continuer/`. La première position du programme peut différer de la plus récente. |
| P · Index annuel | Retour depuis l’unité, évaluation au niveau du plan | Prochain apprentissage si disponible, repères, départ, unités, bilan final, informations adulte. Retour ferme l’annuel. | Accessible après remontée, responsabilités répétées dans le panneau. [Index](preuves/index.png). |
| P · Unité | Index ou « Ouvrir l’unité » dans l’arbre | Objectif, arabe, titres de séquences, boutons de leçon, bilan. Retour à l’index. | [Nom répété](preuves/unite.png) et choix disponibles dans deux endroits. |
| P · Fiche | Unité ou leçon sans position | Titre arabe, consigne, modèle pour leçons sans étapes, entraînement, reprise, évaluation, transfert éventuel, révision, activités liées | La fiche et l’ouverture directe par étape diffèrent. Retour vers l’unité, fermeture si entrée directe désignée. |
| P · Leçon guidée | Première étape, reprise, notion ou choix direct dans l’arbre | `LearningPage` porte contexte, titre, phases, position, Fennec et actions. `AnnualLearningPresentation` traite découverte, texte, cartes et exemples. Précédent remonte dans l’exemple puis les étapes. Continuer avance. | Retour est structurel, distinct de Précédent. Numéros de leçon, phase et exemple peuvent être confondus. [Exemple 3P](captures/portrait-avant-lecon.png). |
| C · Collection et notion | Rubriques 3P et 6P, depuis Accueil ou Alif | Filtres si configurés, états d’essai et maîtrise, liens vers leçon et étape. Retour de la notion vers les idées. Fermeture vers l’origine mémorisée si nécessaire. | Contexte répété, [collection](preuves/collection.png). `menuSession` retient un filtre et une origine, pas une pile générale de positions. L’arbre complet reste accessible depuis [la notion](preuves/global-notion.png). |
| P · Tâche guidée ou autonome | Étape, fiche, reprise ou évaluation | `AnnualTaskPanel` choisit observation, ordre, réponse courte, révision ou choix. Aide, modèle, essai, feedback et suite. Retour sort de l’exercice ou suit la branche de la leçon. | Le bouton de suite peut être déporté dans la zone inférieure. Éviter la concurrence entre explication, retour au modèle et changement de page. |
| P · Diagnostic, évaluation, transfert, bilan unité ou niveau | Index, unité, fiche, phase Bilan, panneau | Série de tâches, seuil, résultat, aide ou révision, suite. Le diagnostic ne valide pas le parcours. Ignorer une tâche ou pratiquer sans note bloque la validation de l’évaluation. | Le panneau peut ouvrir une évaluation sans passer par sa page parente. Quitter l’exercice ne restitue pas le tiroir initial. |
| P · Résultat et relecture | Dernière étape, exercice terminé, récapitulatif | Réussites, éléments à revoir, exemple, nouvelle tentative, leçon suivante ou retour. `returnToBilan` sait rétablir le bilan. | Le récapitulatif et une évaluation notée ont des sens différents. Préserver le résultat pendant une relecture. |
| H · MiniGamesHub | Les ateliers en 3P–8P ou retour sans catégorie | Grille de 6 ou 8 instances, action Parcours thématiques, Alif pour Accueil. Le hub ne passe pas de `onBack` à ActivityStage. | [Salle de jeux](preuves/ateliers-3.png) au lieu du titre annoncé. Le retour depuis un outil peut sauter la salle en 4P, 5P, 7P, 8P. |
| T · Coque d’outil | Rubrique, salle, raccourci, leçon ou jeu | 1P utilise Stage, dock, et PedagogicalSubnav si plusieurs instances. En 2P–8P, LearningInteractionHost injecte la liste dans LearningPage si options multiples. Retour outil et Accueil selon G. | La catégorie recalculée n’est pas la provenance. [Inventaire des conflits](DUPLICATE-MENUS-INVENTORY.md). |

## T · Catalogue des outils et de leurs sous-écrans

Les intitulés et difficultés de chaque niveau sont conservés dans [l’annexe par instance](NAVIGATION-MAP-1P-8P.md). Chaque sélecteur interne ci-dessous garde l’activité en cours, sauf lancement d’une autre instance. Fermer sélection, aide ou options restitue l’outil. Le retour de page et Accueil suivent G. Une fin de partie peut aussi offrir rejouer, poursuivre ou revenir. Les actions concernées varient selon le mode et la configuration.

| Écran, entrée et niveaux | Sous-choix et actions de contenu | Navigation ou risque propre |
|---|---|---|
| AlphabetExplorer, 1P et 2P | Chapitres, lettre précédente ou suivante, forme, voyelles, mot illustré, écoute, renouvellement | Tracé et quiz si reliés, lettre ou chapitre transmis. Le retour outil ne mémorise pas systématiquement la lettre d’origine. Titre dynamique Alif · أ. |
| NumbersView, 1P et 2P | Difficultés et grille, apprendre, reconnaître, écouter, compter, précédent, aléatoire, suivant, vérifier, nouvelle question | La plage appartient au niveau. Conserver la quantité et la question en sortant du sélecteur. |
| DrawAnimalsView, 1P et 2P | Outils, animal, lettres, couleurs, largeur, gomme, annuler, nouveau modèle, écoute, terminer | Le titre varie avec la suggestion. Éviter la perte de toile au changement de panneau. |
| TestVocalView, 1P et 2P | Tiroir de lettres, écoute, essai micro, arrêt, consentement, reprise, score, changement de mode | Disponibilité et autorisations modifient l’action. Fermer doit interrompre l’enregistrement. |
| PronunciationStudio, 3P–8P | Ressource orale, difficulté, modèle, lecture, consentement Live, arrêt, annulation, repli Local, suite | Même famille d’entrée vocale, jeu de ressources différent. La permission n’est pas une réussite. |
| LetterHuntGame, 1P et 2P | Chapitre, manche, écoute, choix, renouvellement, score, rejouer, chapitre suivant | Départ immédiat par Mini-jeux 1P ou Formes & Syllabes 2P. Le sélecteur de chapitre reste utile. |
| WordBuilderGame, 1P–8P | Options de difficulté, série, mot, réécoute, tuiles RTL, retrait, indice, suivant, résultat | La liste de destinations s’ajoute aux options en 1P, 2P, 4P, 5P, 7P et 8P. |
| CalligraphyTraceGame, 1P et 2P | Lettres, guide, encre, trajectoire, imitation, effacement et validation | Séparer le choix de lettre et le changement d’activité. |
| DrawMissingLetterGame, 1P et 2P | Mot à trou, choix de lettre, écoute, guide, tracé, exemple, effacer et vérifier | Conserver la position dans le mot et le dessin. |
| WritingSlateGame via PracticeActivity, 3P–8P | Difficulté, modèle, copie, syllabe ou dictée selon instance, écouter, tracer, comparer, suite, fin | La route calligraphy couvre plusieurs usages. L’identifiant d’instance est indispensable. |
| MemoryPairsGame, 1P–8P | Aide, recommencer, retourner, associer, résultat | Éviter de réinitialiser la partie à la fermeture d’une aide. |
| AlphabetOrderGame, 1P et 2P | Mélanger, indice, options, groupe de lettres, noms, réinitialisation, mise en ordre | La plage de lettres diffère entre les deux niveaux. |
| TreasureChestView, 1P et 2P | Difficulté, aide, tirage, emplacement sonore, carte tactile ou glissée, récompense | Conserver le mode de manipulation et la disponibilité des trésors. |
| SlateCanvas, DrawingSurface et options de dessin | Dans l’outil ou une tâche manuscrite, geste, guide, effacement, comparaison et observation | Retour d’un contrôle local vers le dessin. Aucun changement d’acquis par simple fermeture. |
| ArabicInput | Réponse courte ou versions d’un écrit. Lettres, variantes, signes, ponctuation, espace, suppression, curseur, clavier système | Conserver sélection et sens RTL. Respecter 180 caractères pour le court et 1 800 pour l’écrit. |
| Observation, révision et écoute | Critères adultes, indication d’aide, brouillon puis révision, modèle sonore ou lecture déléguée si permise, passage de tâche | Ne pas confondre participation, réponse autonome et observation validée. Les versions relèvent d’`annualWriting`. |

## U · Utilitaires et cycle de vie

| Écran | Entrée, commandes et sortie | Enjeu |
|---|---|---|
| [À propos](preuves/apropos.png) | Logo ou mot Alif, version, crédits audio et interface, sources et conditions. Fermer revient au déclencheur. | Laisser cette information accessible sans créer un deuxième menu de destinations. |
| [Réglages](preuves/reglages.png) | Barre → langue FR/EN, superviseur, statistiques, suivi, parcours selon disponibilité, niveau, son, pack, installation PWA, réinitialisation confirmée, sortie. | Les raccourcis ouvrent un autre écran. Distinguer préférences et déplacement. Aucun reset effectué. |
| Superviseur, assistance, récompense | Profil, Fennec ou aide dans Alif. Texte, audio, animation, félicitations, encouragements, consignes, indices, mode réduit. Notification LearningNotification ou bulle historique. | Une consigne essentielle doit rester consultable. Priorité à l’écoute de la tâche. |
| Suivi et compétences | Mes acquis dans Alif ou réglages. Vue globale, compétences, parcours, progression et données du niveau disponibles. Fermer restitue le contexte. | Ne pas créer une progression par chemin d’entrée. |
| Pack hors ligne | Réglages → tests arabe/français, accès à Configuration audio | Le panneau audio est aussi monté par le contrôle du pack. Tester la fermeture en cascade et le focus. |
| [Mode et cache](preuves/audio.png) | Barre ou pack → préférence mp3 ou gemini-live, état effectif, capacité 50, 100, 250, 500 Mo ou 1 Go, statistiques mots/images/sons, confirmation de purge, diagnostics de service | L’état actif, indisponible ou suspendu est distinct de la préférence. Les liens pédagogiques doivent survivre hors réseau. |
| [Quitter](preuves/sortie.png) | Barre ou espace parents → annuler ou continuer, nouvelle tentative de sauvegarde, avertissement en cas d’échec, sortie native ou écran fermé réouvrable | Ne jamais assimiler un retour de leçon à Quitter. |
| LearningPathsModal et bandeau | Branche de compatibilité sans plan et avec chemins historiques déclarés. Lancement d’étape avec contexte de chemin, retour au parcours, étape suivante | Branche dormante dans les JSON examinés. Préserver le résolveur. |
| Android standard et Fire | `android/app/src/main/java/com/alif/compagnie/MainActivity.java` utilise BridgeActivity et AlifExitPlugin. `android-fireos5/src/main/java/com/alif/compagnie/fireos5/MainActivity.java` gère WebView locale, cycle de vie et demande de sortie. | Aucun raccord explicite du Retour système à la hiérarchie React repéré dans les hôtes applicatifs et la coque. L’effet réel du système, du clavier ou du pont reste à mesurer, sans extrapoler depuis Échap. |

### Conséquence pour la conception

En 3P sur 360 × 640, la région d’apprentissage mesurée en production Web fait 449 px, contre 171 px à 640 × 360. Les menus superposés ne résolvent pas ce manque de place. Le choix des destinations peut quitter la leçon tout en gardant le modèle, les options de la tâche, la reprise et les aides dans le cadre existant. [Proposition](TARGET-NAVIGATION-ARCHITECTURE.md).
