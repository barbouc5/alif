# ALIF-FENNEC-AUDIO-AUDIT-01

**18 décembre 2026 · Diagnostic de la version ALIF-UX-NAVIGATION-IMPL-01-FIX-02, 1P à 8P.** Le pilote a validé physiquement la synchronisation entre la voix, l’animation et les notifications. Elle reste la référence. L’audit a examiné les raisons pour lesquelles une voix ne se déclenche pas ou cède la place à un autre son.

## Décision proposée

**Corriger d’abord les appels qui perdent une voix déjà disponible.** Pour les phrases sans correspondance exacte, soumettre séparément au pilote douze textes prioritaires et deux facultatifs. Aucune régénération générale, aucune modification de l’application ou de ses médias, aucun APK produit.

| Observation | Origine établie | Suite proposée |
| --- | --- | --- |
| 467 MP3 sur 467 identiques et décodables dans chacun des deux APK | Aucun fichier du projet perdu au conditionnement | Conserver l’ensemble des médias |
| 150 « Bravo ! », 61 invitations à réessayer et 176 passages, par parcours annuel | Les trois retours communs ne correspondent à aucune légende audio. Le superviseur ne synthétise pas les textes libres. | Décider des trois pistes communes |
| Huit indices de 3P et 6P affichés sans voix | La publication a lieu, le catalogue ne contient pas leurs phrases | Valider les huit textes, notamment la prononciation des passages arabes |
| 60 indices et 59 consignes lus sur 60 activités, par cible | Dans 3P/lire-syllabe, le texte configuré est absent et la piste la plus proche dit autre chose | Décider de la consigne exacte |
| Félicitation différée de deux jeux de tracé | L’événement sans légende ni texte n’arrive pas au lecteur. Le témoin avec la même clé et une légende est lu. | Réutiliser l’existant et garantir une seule prise de parole |
| 1P, réponses correctes des deux jeux de nombres | Dans huit essais, la relecture du nombre a pris la main après 283 à 299 ms de voix française. Le texte était encore visible. | Enchaîner les demandes à la source, contrôler aussi le 2P |
| Consignes longues, explications, corrections et bilans | Rendu direct, souvent sans publication au superviseur | Privilégier la lecture sur demande et laisser les corrections accessibles |

Les 78 références françaises et 78 anglaises correspondent à 73 MP3 par langue. Elles passent les 624 essais contrôlés de lecture dans les deux lots et les deux préférences de mode. Ce test isole la disponibilité des pistes. Les parcours réels de l’interface révèlent les problèmes d’association et de déclenchement. Le nombre de messages vus dépend des décisions du scénario.

## Portée de la preuve

- Base Git ddca2439dd3fe04ff809c85436d22d3a8a18b79b, code applicatif 4f7619a. Branche d’audit work/alif-fennec-audio-audit-01 issue de work/alif-ux-navigation-impl-01-fix-02. Références des fichiers de livraison dans [la preuve FIX-02](preuves/packages-FIX-02.json). Les deux empreintes ont été recalculées.
- Comparaison exhaustive des fichiers empaquetés, analyse des producteurs et du lecteur, collecte des huit programmes puis exécution sous Chrome des deux lots Web extraits. Les tests automatiques portent sur des profils temporaires indépendants. Les événements de média ont été observés, sans écoute linguistique intégrale.
- Aucune nouvelle installation, recette physique ou session Gemini distante. Le réseau était bloqué lors des essais avec préférence En ligne. Les modalités d’enrichissement et le cache n’ont pas été modifiés. Aucun diagnostic sur l’état personnel du téléphone ou sur la disponibilité actuelle du service.
- Les valeurs de score, le déroulement d’un jeu et les réponses générées à l’exécution ne forment pas un ensemble fini de phrases observables. Le CSV conserve les gabarits et les conditions. Les champs antérieurs à la traduction et les formules de score sont repérables par leur clé ou leur gabarit. Les contrôles de déclenchement non exécutés individuellement sont identifiés comme analyses de code. Aucun lien n’est déduit entre l’absence d’une voix et la durée d’une notification.

## Dossier de décision

1. [Inventaire des messages, associations et appels](FENNEC-MESSAGES-INVENTORY.csv) — 3427 lignes, UTF-8 avec séparateur point-virgule. Les champs source_texte et contexte situent l’usage. La colonne preuve indique le type de vérification. Une ligne n’est pas nécessairement une phrase unique.
2. [Mesures par niveau, classe, catégorie, langue et mode](FENNEC-AUDIO-COVERAGE.md) et [empreintes individuelles des MP3](preuves/MP3.csv).
3. [Textes proposés sans doublons](FENNEC-MISSING-AUDIO-INVENTORY.md) et [registre élargi des textes sans piste](preuves/textes-sans-mp3.csv).
4. [Diagnostic détaillé A à J et localisation des appels](FENNEC-AUDIO-MAPPING-ISSUES.md).
5. [Politique de voix proposée](FENNEC-NOTIFICATION-VOICE-POLICY.md).
6. [Plan consolidé et critères de recette](FENNEC-AUDIO-CORRECTION-PLAN.md).

**Point d’arrêt atteint.** La mission se limite à l’audit et aux preuves. Attente de la validation explicite du pilote avant toute intervention.
