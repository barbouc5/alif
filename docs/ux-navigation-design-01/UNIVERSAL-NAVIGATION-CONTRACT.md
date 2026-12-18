# Contrat universel de navigation proposé

Spécification de conception uniquement. Aucun champ ajouté aux JSON de Curriculum Studio, aucun nouveau contrat Android et aucune migration exécutée.

## Résolution déclarative

1. Partir du curriculum **validé** de l’élève. Utiliser les entrées de `resolveCurriculumNavEntries`, les cibles de `resolveActivityLaunchTarget`, les collections, le plan, les ressources et les conditions de visibilité existantes. L’action doit être typée indépendamment de sa traduction.
2. Distinguer l’identifiant de destination, la ressource pédagogique et l’origine d’une visite. Une rubrique ne possède jamais sa propre copie d’une tâche, d’un média ou d’un acquis.
3. Dédupliquer par destination résolue complète dans une même liste. Distinguer les variantes qui changent réellement la tâche, par exemple le chapitre, l’instance ou l’étape. Garder l’ordre déclaré. Écarter l’auto-lien Accueil sur A.
4. Pour zéro enfant valide, masquer la destination facultative et signaler l’incohérence en diagnostic. Pour un, ouvrir directement si la page n’apporte pas d’autre choix. Pour plusieurs, B ou C. Écarter les cycles et les identifiants inconnus sans effacer les avancées.
5. Résoudre une notion vers sa leçon et son étape réelles. Lancer une instance avec les paramètres validés. L’indisponibilité réseau d’un média facultatif ne supprime pas la leçon.

### Exemple de projection en mémoire

```json
{
  "levelId": "6P",
  "origin": {
    "categoryId": "6p-lire",
    "contextId": "contexte-coin-lecture",
    "focus": "coin-indice/indice",
    "scrollTop": 148
  },
  "target": {
    "unitId": "projet-coin-lecture",
    "lessonId": "coin-indice",
    "stepId": "indice"
  },
  "intent": "free"
}
```

Le défilement est illustratif. Cette projection est propre à la vue. Son intention guide la reprise, jamais l’identité des preuves.

## Invariants d’état

| Donnée | Durée et propriétaire | Comportement |
|---|---|---|
| Niveau, préférences, étoiles, total gagné, compagnon, récompenses | Stockage V2 existant | Seule la commande explicite appropriée écrit chaque valeur. Un changement de niveau recrée l’accueil et sépare les progressions. |
| Leçon, tâche, compétence, diagnostic, transfert | Modèle annuel et service de progression | Les événements utilisent les clés existantes et leur dédoublonnage. L’affichage d’une page ne valide rien. |
| Brouillon, révision, participation, jugement adulte | Écriture annuelle ou moteur concerné | Préserver les deux versions, la preuve d’aide et le statut. Navigation, rotation et lecture audio ne sont pas des soumissions. |
| Visite | Pile temporaire d’un niveau | Page, identifiants parents, origine, filtre, sélection, ancre stable, décalage vertical, focus, exemple et état local référencé. Pas de texte d’élève dans l’URL. |
| Reprise annuelle | Niveau et position admissible | Garder l’étape réellement atteinte, exclure l’exploration libre, la simple lecture d’une carte, les relectures de bilan et les essais de démonstration. |
| Panneau ou clavier | Couche transitoire | Fermer en priorité et restituer le déclencheur. Aucune entrée de page fictive. |

## Table de transitions

| Événement | Effet attendu | Cas limite |
|---|---|---|
| Ouvrir une carte | Capturer l’origine puis empiler la destination résolue | Deux appuis rapides sur la même cible donnent une visite. |
| Mon programme | Ouvrir B depuis partout | N’écrit ni étape ni maîtrise. Pas d’ouverture automatique. |
| Continuer | Rechercher par récence une position inachevée et valide pour le niveau, puis ouvrir D | Filtrer les entrées invalides avant le choix. Sans position, ouvrir la première leçon réelle. En 1P, conserver Jouer maintenant. |
| Sélectionner une phase, un exemple ou Précédent | Modifier la position de D sans empiler une page | Respecter les prérequis et l’accès conditionnel du lecteur. Aucune validation implicite. |
| Ouvrir un atelier depuis une leçon | Conserver le repère de la leçon, ouvrir l’instance | Même avec une catégorie par défaut, Retour restitue la leçon. |
| Vérifier, comparer, terminer, réviser | Déléguer au moteur, présenter le résultat, garder la possibilité de revoir | Une tâche passée ou pratiquée ne devient pas une réussite autonome. |
| Retour logiciel ou système | Clavier système si présent, puis couche active, puis dépiler une visite. Refermer l’aide avant de quitter la tâche. | À la racine, respecter le flux de sortie protégé à définir avec l’hôte. Ne jamais écrire un autre niveau. |
| Accueil | Arrêter écoute et capture, préserver le travail, réduire la pile à A du niveau actif | Aucun effacement de données, remise de points ou démarrage de leçon. |
| Changer de niveau | Sauvegarder le niveau sortant, appliquer le niveau disponible, recréer A | Interdire le passage à un niveau indisponible. Signaler un échec de sauvegarde avant une action destructive. |
| Rotation ou retour de veille | Recalculer le défilement après mise en page, préférer la carte d’origine au pixel | Si l’élément a disparu, choisir le groupe valide le plus proche puis son titre. |
| Quitter | Confirmer et retenter la sauvegarde via le service existant | Conserver les états d’échec et le repli navigateur. |

### Récence et compatibilité

Aujourd’hui, `applySaveAnnualLearning` retire et réinsère une position modifiée, ignore une position identique ou déjà terminée et conserve au plus 64 entrées. `LevelProgress.annualLearning` stocke `stepId` et éventuellement `finished`. L’ordre des propriétés ne prouve pas la dernière visite. Une fiche sans `learningSteps` ne doit pas recevoir un faux identifiant d’étape.

Pour une future intégration, privilégier un repère de navigation local séparé par niveau et version de programme, contenant les identifiants stables déjà disponibles. Utiliser une tâche réelle pour les parcours sans étapes. Justification de cette proposition additive à arbitrer, le modèle actuel ne garantit pas la récence, la reprise d’un exemple ou la tâche de fiche. En l’absence de ce repère, examiner les positions V2 encore valides et les tâches restantes sans réécrire V2. Si les deux sources sont inutilisables, appliquer le repli documenté. Ne jamais rendre ce repère obligatoire pour importer un curriculum.

### Ce qui est simulé

La maquette utilise uniquement `alif.maquette.navigation.01` dans son propre navigateur. Ses projections de fiche et ses index de démonstration restent privés. Les bilans de leçon réussis retirent le repère de démonstration. Le lecteur réel conserve ses règles de fin, de maîtrise et d’accès aux phases. La pile navigateur de démonstration reproduit Retour via Échap et l’historique, sans prétendre intercepter les touches matérielles d’Android.
