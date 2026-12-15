# Qualification des contrats Curriculum Studio

La qualification locale porte sur les mécanismes présents dans le dépôt. Le test sérialise le résultat validé, le réimporte et compare l’ensemble du document. Les entrées d’accueil et de dock relient ensuite le même objet leçon et l’identifiant d’étape. Les nouveaux programmes contiennent les deux unités témoins.

| Élément | Contrôle |
|---|---|
| 1P historique | Validation v1 et ouverture de l’accueil historique. |
| FIX-02 | Contrat sans nouvelles étapes qualifié par le lecteur et données FIX-02 vérifiées par mise à jour Android. Le test v1 des cibles historiques conserve aussi sa couverture après réexport. |
| 3P et 6P enrichis | Validation, aller-retour JSON, résolution ordonnée des menus, supports et tâches locales. |
| Références invalides | Étape manquante, tâche hors leçon, support inconnu, identifiant dupliqué et remédiation circulaire rejetés. |
| Édition visuelle et prévisualisation | À qualifier sur une instance Studio indépendante. Le dépôt contient le schéma logique et le runtime Alif, aucune session de cet éditeur n’a été utilisée. |

En qualification externe, ouvrir les deux programmes témoins, éditer une explication et réordonner une carte, prévisualiser une leçon enfant, remplacer une référence par une référence valide puis tester chaque rejet attendu. Réexporter, comparer les identifiants des étapes, tâches, ressources, compétences, transferts et références de collection. Revalider et rejouer les parcours sur le même niveau. Vérifier également qu’une ancienne leçon sans étapes se réexporte sans changement comportemental.

[Contrat](LEARNING-STEPS-CONTRACT.md) · [Tests d’aller-retour](../../scripts/test-annual-learning-steps.ts) · [Validation des programmes](../../scripts/verify-curriculum.ts)
