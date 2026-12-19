# Fennec · Diagnostic et correction de la disparition de l’avatar

19 décembre 2026 · **PASS** · Correction visuelle et interactive du Fennec validée par le pilote.

Le pilote confirme la réussite de la recette fonctionnelle. L’avatar ne disparaît plus et son comportement observé est satisfaisant. Cette décision clôt FIX-01 sur ce périmètre. La mission principale ALIF-FENNEC-AUDIO-IMPL-01 reste **PARTIAL** pour l’écoute et les contrôles physiques non explicitement validés.

Branche `work/alif-fennec-audio-impl-01` dans `D:\dev\IA\alif-codex-fireos5`. Départ propre sur `f0caaf8` (application `7fd9f74`). Correctif applicatif `91353817b597d33888fff0dc053854bbe449ee86`. Les livraisons antérieures restent disponibles. Aucune installation, aucune fusion.

## Ce que la comparaison permet de conclure

Le vide signalé par le pilote a été reproduit sur les ressources Web des deux générations précédentes. Le même enchaînement le provoque déjà dans FIX-02. La comparaison ne permet donc pas d’attribuer son apparition aux changements vocaux ni de dater sa première occurrence physique.

Avant modification, comparaison du code de FIX-02 (`4f7619a`) et d’IMPL-01, puis essais des deux paires d’APK. Les références et empreintes figurent dans `proofs/baseline.json`. Ouvrir `COMPARAISON.html` dans la livraison pour parcourir les captures et les traces.

| Scénario observé dans Chrome | FIX-02 | IMPL-01 | FIX-01 |
|---|---|---|---|
| Ardoise, trait maintenu, deux formats | Cadre vide | Cadre vide | 195 pixels orange dans le cadre |
| 2P à 393 × 873, mauvaise association après prise de focus | Masqué | Masqué | Hochement visible |
| Même séquence, bonne association et repos | Déplacé en bas | Déplacé en bas | Réaction puis repos dans le cadre |
| Passage à 8 puis 6 trésors à cette largeur | Cadre vide | Cadre vide | Centré |
| Coffre à 600 × 1024 sur le parcours courant | Visible | Visible | Visible |
| Cadres vides parmi les 14 points communs, portrait Redmi / Fire | 6 / 1 | 6 / 1 | 0 / 0 |

### Deux causes distinctes

1. **Geste ou saisie.** Le superviseur traitait ensemble le blocage des interruptions et le masquage du bouton. À l’appui sur le canevas, `working` annulait la voix, désactivait le placement et masquait le bouton. Le cadre reste dans le flux de la page. Le visage revenait à la fin du geste, selon le focus et la nouvelle mesure. Le même couplage concernait les champs en édition.
2. **Fausse collision au rafraîchissement.** Le placement soumettait la cellule réservée au filtre utilisé pour les coins flottants. Après focus ou défilement dans le Coffre, le rectangle brut d’une carte allait de (201, 38) à (361, 196). Il croisait la cellule (319, 83) à (379, 143), bien que le contenu soit rogné. La pile des éléments peints au centre montrait le cadre, sans carte. Le filtre rejetait la cellule et déplaçait le bouton ou le masquait faute de coin libre. Ce résultat pouvait durer jusqu’à la mesure suivante. Dans le même état et avec les mêmes rectangles, FIX-01 place le bouton de (327, 91) à (371, 135). Les traces de géométrie reproduisent ce cas sur les deux variantes à 393 × 873.

### Cycle de vie, voix et animations

Le dessin SVG intégré, les animations CSS, le portail du superviseur et l’algorithme de placement d’origine sont communs aux deux versions antérieures. Le cadre et le bouton appartiennent à des couches différentes. Les traces suivent l’identité du SVG au fil des rendus. Aucune recréation du dessin n’explique le défaut. Les changements audio d’IMPL-01 concernent notamment les légendes des résultats, les suites de lecture et l’invalidation des retours différés. Une réaction pouvait être active sur un bouton masqué ou déplacé.

Le correctif conserve le contrôleur d’annulation et les notifications de lecture. Seule une lecture active anime la bouche. La fin, l’interruption et l’erreur libèrent cet état. Les rappels d’un ancien lecteur restent filtrés. L’échéance du texte reste gérée par FIX-02. La fermeture du texte peut précéder la fin de la voix. Une réaction brève peut se terminer avant le retour au repos. La durée de réaction existante de 900 ms reste inchangée.

| Interaction existante | Comportement conservé ou rendu visible |
|---|---|
| Réussite, félicitation, récompense | Mouvement de joie, y compris pour la félicitation silencieuse |
| Erreur, encouragement | Hochement de tête |
| Consigne, indice et assistance | Ouverture du panneau, lecture sur demande, retour à l’activité |
| Voix | Animation de la bouche pendant la lecture, arrêt à la fin ou à l’annulation |
| Repos | État compact dans l’activité, repos sur l’accueil selon la préférence, clignement existant |
| Microphone et réduction des animations | Priorités et préférences existantes conservées. Microphone réel à vérifier sur appareil |

## Modifications

- `src/components/ui/PedagogicalSupervisor.tsx` dissocie la présence des restrictions de voix, de texte et de clic. Les gestes, la saisie et les dialogues gardent leur priorité.
- `src/components/ui/useSupervisorPlacement.ts` centre le bouton dans la cellule visible, puis utilise l’espace mesuré de la barre fixe quand l’en-tête défile hors champ. Les coins libres restent le dernier recours. Mesure au changement de page et observation des mutations, tailles et défilements, sans nouveau délai.
- `src/components/learning/LearningNotification.tsx` tient compte de la place du Fennec pour séparer le bouton de fermeture et l’avatar.
- `src/components/learning/navigation.css` permet au nombre d’étoiles de passer sous l’icône jusqu’à 345 px de largeur, pour conserver l’espace du bouton de 44 px. Essai à cinq chiffres effectué sur le texte affiché uniquement.
- Les scénarios et preuves se trouvent sous `docs/fennec-audio-impl-01-fix-01`. Les contrôles existants `panels.mjs`, `offline.mjs` et `verify.py` du répertoire IMPL-01 ont été étendus. Voir `FICHIERS-MODIFIES.txt` pour le détail depuis `f0caaf8`.

La désactivation explicite du compagnon reste prioritaire. Les fenêtres modales gardent leur superposition et le clavier son focus. Les formats sans aucun emplacement sûr ne sont pas couverts par une garantie de visibilité. Aucun cas de ce type n’a été relevé sur les formats finaux testés. Aucune animation ajoutée, aucun changement de moteur audio, de cours, de curriculum ou de stockage de la progression.
