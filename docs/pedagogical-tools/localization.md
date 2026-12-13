# Localiser Alif

Alif distingue la langue enseignée, définie par `targetLanguageId`, de la langue d’interface. Le réglage global `uiLocaleId` est conservé avec les préférences de progression V2. Sans préférence enregistrée, l’application utilise `uiLanguageId` dans `src/config/application.json`. Choisir une langue n’a aucun effet sur l’identité d’un programme, d’une activité, d’une difficulté ou d’une ressource arabe.

## Ajouter une langue

1. Créer `src/curriculum/locales/<id>/locale.json`. Donner au catalogue un `id` égal au nom du dossier, le nom de langue tel qu’il doit apparaître dans les réglages, la direction `ltr` ou `rtl` et le code régional `formatLocale`.
2. Renseigner `messages` à partir des clés du catalogue français. Garder les paramètres `{count}`, `{letter}` ou `{p0}` présents dans le texte de référence. Les suffixes `.one` et `.other` couvrent les pluriels français et anglais. Une autre langue peut déclarer les catégories supplémentaires reconnues par `Intl.PluralRules`.
3. Renseigner seulement les textes hérités utiles dans `heritage` et les traductions lexicales disponibles dans `vocabulary`. La clé lexicale est l’identifiant `buildLexicalId(textAr)` de la forme arabe exacte. Les MP3 et illustrations arabes restent communs.
4. Déclarer les MP3 effectivement fournis dans `audio`. Chaque entrée est une référence locale `audio/<langue>/…mp3` sous `public`, avec le texte correspondant dans `messages` sous `audio.<id>`. En l’absence du MP3, le texte reste disponible et la lecture est silencieuse.
5. Exécuter `npm run verify:localization` puis le build. Vite embarque automatiquement les catalogues. Le sélecteur affiche le nom propre issu des métadonnées. Aucun enregistrement supplémentaire de la langue n’est requis.

## Créer un curriculum multilingue

Créer un seul curriculum par niveau. Conserver les textes historiques en français comme références de compatibilité pour les champs existants, par exemple `labelFr`, `titleFr` ou `descriptionFr`. L’identité de l’activité, les récompenses et le contenu arabe restent dans le curriculum commun.

Attribuer les nouveaux textes communs à des clés de rôle stables dans `messages`. Dans les positions héritées, enregistrer les textes propres au niveau sous une clé de la forme `curricula.<niveau>.<section>.<id>.<champ>`. Par exemple, `curricula.1P.activities.alphabet.labelFr` est une traduction de présentation. Le latin visible est résolu au rendu. Aucun curriculum ni objet de cache n’est modifié pour changer la langue.

L’interface existante résout certains champs normalisés au moyen de la compatibilité `legacy`. Pour les nouvelles vues, préférer `t(cle, paramètres)` pour les libellés communs, `heritage(cle, texteDeRéférence)` pour une présentation spécifique au programme et `word(texteArabe, traductionFrançaise)` pour un mot du catalogue. Les données dynamiques historiques affichent leur traduction française si la forme arabe n’a pas d’entrée localisée.

Le contrat de message du superviseur accepte `messageKey` et `values`, avec le texte de référence pour les activités historiques. L’identifiant d’audio ne dépend pas de la langue. La traduction et l’audio sont résolus au rendu et les ressources sans MP3 restent silencieuses.

Le vérificateur de livraison exige la parité anglais/français pour le périmètre indexé, contrôle les paramètres et vérifie l’existence des MP3 déclarés. Une langue supplémentaire peut être incomplète. Les traductions manquantes utilisent la référence française.
