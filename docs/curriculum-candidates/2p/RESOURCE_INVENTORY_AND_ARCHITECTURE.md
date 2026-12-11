# ALIF-CURRICULUM-10 — Inventaire des ressources statiques, couverture hors ligne et architecture de mutualisation (2P Candidat)

Ce document complète le programme candidat `docs/curriculum-candidates/2p/curriculum.json` et le paquet de données candidates `docs/curriculum-candidates/2p/static-data-pack-2p.candidate.json`.

**Principe strict d'audit** : tous les chiffres existants proviennent d'une inspection réelle du dépôt (`public/audio/manifest.json`, `public/audio/**`, `src/curriculum/resources/**`, `LexicalCatalog`). Aucun média inexistant n'est déclaré disponible. Aucune ressource 1P historique ni aucun code applicatif n'a été modifié.

---

## 1. Distinction des trois catégories de ressources

| Catégorie | Rôle dans Alif | Stockage / Cycle de vie | Exemples pour le 2P candidat |
| --- | --- | --- | --- |
| **A. Statiques spécifiques au programme** | Assurer l'identité pédagogique propre du niveau (thèmes, progression, exercices propres) hors ligne sans copier le 1P. | Paquets déclaratifs par niveau (ou référencés par le programme) + médias mutualisés dans le pool physique unique. | 36 nouveaux mots 2P (famille, couleurs, corps, école étendue, temps), 14 mots d'ardoise médians/finaux complémentaires, 18+ syllabes longues (*madoud*), 12 phrases simples, 10 nombres 21–30, 2 mini-histoires, 8 grilles d'intrus sémantiques. |
| **B. Statiques communes mutualisées** | Socle partagé entre 1P, 2P et futurs 3P–8P sans aucune duplication physique de fichiers MP3 ou SVG. | `src/curriculum/resources/**` + `public/audio/**` + `LexicalCatalog`. | 28 lettres & 4 formes contextuelles, 84 syllabes courtes (fatha/kasra/damma), 21 nombres 0–20, 48 mots du quotidien réutilisés parmi 122 entrées lexicales vérifiées, 42 mots d'ardoise médians/finaux existants, 75 modèles animaux, 44 silhouettes SVG, 20 consignes/encouragements FR. |
| **C. Dynamiques (IA)** | Enrichissement progressif en mode En ligne, variété accrue, anti-répétition et personnalisation guidée par `CurriculumEnrichmentContext`. | Un seul moteur Gemini (`firebaseAiService`), un seul cache persistant (`dynamicCacheService`), un seul catalogue logique (`LexicalCatalog`). | Nouveaux mots concrets adaptés aux thèmes 2P + illustrations SVG générées + audios Kore générés à la volée, réutilisables par tout autre niveau compatible. |

---

## 2. Inventaire des médias communs réutilisables (Catégorie B — vérifiés sur disque)

### 2.1 Banques JSON structurées existantes

| Fichier partagé | Volume vérifié | Réutilisation directe dans le candidat 2P | Limite constatée pour le 2P |
| --- | ---: | --- | --- |
| `src/curriculum/resources/ar/alphabet.json` | **28** lettres | 28/28 lettres (formes isolée/initiale/médiane/finale, groupes non-liants & familles à points) | Ne porte pas encore les métadonnées de voyelles longues (*madoud*), soukoun ou tanwin. |
| `src/curriculum/resources/ar/numbers.json` | **21** nombres (`0..20`) | 21/21 (`0..12` cœur PER 2P + `0..20` et `10..20`) | S'arrête strictement à `20` (manque `21..30` pour la fréquentation PER MSN 12). |
| `src/curriculum/resources/ar/word-slate-bank.json` | **120** mots à trou | **42/120** sélectionnés (25 médians + 17 finaux) pour cibler les formes contextuelles 2P | 78/120 sont en position initiale (profil 1P) ; 8 lettres n'ont aucun mot médian ou final. |
| `src/curriculum/resources/ar/animal-drawing-bank.json` | **75** modèles animaux | 75/75 réutilisables pour le thème « Monde du vivant » | Limité au seul champ lexical des animaux. |
| `src/curriculum/resources/shared/animal-shapes.json` | **44** silhouettes SVG | 44/44 partagées pour `draw-animals` et les illustrations | Pas de silhouettes vectorielles dédiées aux objets scolaires/famille/corps/couleurs. |
| `src/curriculum/resources/ar/word-challenges.json` | **12** défis historiques | Inclus dans le socle `LexicalCatalog` | Très orienté découverte 1P (12 mots seulement). |
| `src/curriculum/resources/ar/treasure-stickers.json` | **8** autocollants | Inclus dans le socle `LexicalCatalog` | 8 autocollants historiques complétés par les 121 mots locaux vérifiés de `alifWordBank`. |
| `src/curriculum/resources/instructions/fr/audio-phrases.json` | **20** phrases FR | 9 consignes + 11 encouragements partagés | Aucune consigne orale en arabe pour la compétence 2P de compréhension orale de consignes. |
| `LexicalCatalog` (unifié) | **122** entrées (`121` mots locaux vérifiés) | **48** mots sélectionnés pour le socle 2P (École 8, Maison 9, Nature/Météo 15, Aliments 13, Corps/Enfant 3) + 40+ animaux | **0** mot statique pour les thèmes *Couleurs* et *Famille* ; seulement **2** mots pour le *Corps humain* (`يَد`, `أُذُن`). |

### 2.2 Audios MP3 vérifiés sur disque

| Emplacement | Fichiers MP3 réels | Entrées `manifest.json` | Réutilisation 2P | Remarque technique |
| --- | ---: | ---: | --- | --- |
| `public/audio/ar/letters/` | 39 | 28 | 28/28 lettres | 100 % mutualisé. |
| `public/audio/ar/vowels/` | 115 | 84 | 84 syllabes courtes (28 × fatha/kasra/damma) | Aucun MP3 pour voyelles longues (*madoud*) ni soukoun/tanwin. |
| `public/audio/ar/words/` | 131 | 122 | 48 mots du socle quotidien 2P + 40+ animaux | 100 % mutualisé, zéro duplication. |
| `public/audio/ar/numbers/` | 21 | 0 *(hors manifest)* | 21/21 (`0..20`) | **Écart d'inventaire** : les 21 MP3 des nombres ne sont pas indexés dans `public/audio/manifest.json` (gérés par chemin direct). |
| `public/audio/fr/instructions/` | 9 | 9 | 9/9 consignes | 100 % mutualisé. |
| `public/audio/fr/encouragements/` | 11 | 11 | 11/11 encouragements | 100 % mutualisé. |
| **Total vérifié** | **326 MP3** | **254 entrées (3,29 Mo)** | Socle suffisant pour les 11 moteurs actuels | Insuffisant hors ligne pour Famille, Couleurs, Corps, 21–30, phrases et histoires. |

---

## 3. Inventaire des nouveaux médias et données à produire (Catégorie A)

Les volumes ci-dessous correspondent exactement au paquet candidat `docs/curriculum-candidates/2p/static-data-pack-2p.candidate.json`. **Aucun de ces médias n'existe aujourd'hui sur disque.**

| Lot | Périmètre pédagogique | Données JSON à ajouter | Nouveaux MP3 à produire | Nouvelles illustrations SVG/visuels | Dépendance moteur |
| --- | --- | --- | ---: | ---: | --- |
| **Lot P1 — Autonomie 2P sur moteurs existants** | Vocabulaire 2P manquant (Famille 8, Couleurs 8, Corps 8, École 6, Quotidien/Temps 6) + 14 mots d'ardoise médians/finaux couvrant les 8 lettres manquantes | 36 entrées lexicales + 14 items `word-slate` *(6 mots d'ardoise réutilisent déjà des MP3/visuels existants)* | **41 MP3** *(36 nouveaux mots + 5 nouveaux mots d'ardoise hors liste lexicale)* | **41 visuels** *(dont 8 pastilles/objets couleur dédiés, les couleurs étant peu adaptées au trait SVG pointillé)* | **Aucune** — immédiatement exploitable par `word-builder`, `memory`, `treasure-chest`, `draw-missing-letter`. |
| **Lot P2 — Extensions mineures des moteurs existants** | Nombres 21–30 (PER MSN 12) + Voyelles longues *madoud* (28 × 3 ou 18 cibles prioritaires) + consignes audio FR associées | 10 entrées `numbers` + 84 entrées syllabes longues (ou 18 pour démarrer) | **10 MP3** (nombres 21–30) + **18 à 84 MP3** (syllabes longues) | **0** *(rendu typographique natif)* | Adaptation mineure de `numbersConfig.ts` (`MAX_VALUE 20→30`) et `letter-hunt` (`focusMode` syllabes longues). |
| **Lot P3 — Nouveaux moteurs 2P** | 12 phrases simples (2–4 mots) + 2 mini-histoires de 4 planches (8 pages) + 8 grilles d'intrus sémantiques + 10 consignes orales arabes | 12 phrases + 2 histoires + 8 grilles sémantiques + 10 consignes AR | **12 MP3** (phrases) + **8 MP3** (narration histoires) + **10 MP3** (consignes AR) = **30 MP3** | **12 scènes** (phrases) + **8 planches** (histoires) = **20 visuels** *(0 visuel requis pour les 8 grilles d'intrus : 100 % réutilisent les médias existants !)* | Nouveaux moteurs requis : lecteur d'histoires, constructeur/lecture de phrases, jeu d'intrus/catégorisation, compréhension de consignes AR. |
| **Total général (Lots P1+P2+P3)** | Couverture complète 2P autonome hors ligne | **~160 nouvelles fiches structurées** | **99 à 165 MP3** | **61 visuels/SVG** | Progressif : Lot P1 sans changement moteur. |

---

## 4. Matrice de couverture hors ligne par activité et compétence

Légende : **OUI** = opérationnel hors ligne dès aujourd'hui avec variété satisfaisante ; **PARTIEL** = opérationnel hors ligne sur le socle commun existant mais ne couvre pas encore tous les thèmes/sous-compétences 2P visés ; **NON** = non opérationnel hors ligne (ne doit PAS être exposé dans les menus enfant).

| Activité / Capacité | Compétences 2P associées | Contenus hors ligne disponibles aujourd'hui | Nouvelles données / médias nécessaires | Variété / risque de répétition hors ligne | Statut hors ligne actuel |
| --- | --- | ---: | --- | --- | --- |
| `alphabet` | 4 formes contextuelles + 28 lettres + 84 syllabes courtes | 28 lettres + 84 syllabes (112 MP3) | 0 pour socle ; +84 MP3 si *madoud* | Élevée (28 fiches × 4 formes × 3 voyelles) | **OUI** |
| `alphabet-order` | 6 non-liantes + familles à points + ordre 1–28 | 28 lettres (4 parcours distincts 2P) | 0 | Élevée (4 modes progressifs, tirage mélangé) | **OUI** |
| `letter-hunt` | Discrimination voyelles courtes & lettres proches | 28 lettres + 84 syllabes + mots associés | +18 à 84 MP3 pour voyelles longues (*madoud*) | Élevée (sessions de 10 questions, distracteurs proches) | **OUI** *(voyelles courtes)* / **NON** *(madoud)* |
| `word-builder` | Décodage & construction de mots 2–5 lettres | **48 mots** vérifiés (École, Maison, Nature, Aliments, Corps partiel) | Lot P1 (+36 mots Famille/Couleurs/Corps/École) pour porter à **84 mots** | Bonne dès aujourd'hui (48 mots × 3 difficultés = 8 sessions uniques de 6 mots sans répétition) ; excellente avec Lot P1 | **OUI** *(4 thèmes)* / **PARTIEL** *(manque Famille/Couleurs/Corps)* |
| `draw-missing-letter` | Écriture d'une lettre manquante en position médiane ou finale | **42 mots** (25 médians + 17 finaux couvrant 20/28 lettres) | Lot P1 (+14 mots couvrant les 8 lettres restantes) → **56 mots** (28/28 lettres) | Bonne (42 mots), mais 8 lettres absentes en position médiane/finale | **PARTIEL** *(opérationnel sur 20/28 lettres, à compléter par Lot P1)* |
| `calligraphy` | Geste graphique des 28 lettres | 28 lettres guidées | 0 pour lettres isolées ; nouveau moteur pour mots liés | Élevée pour lettres isolées | **OUI** *(lettres)* / **NON** *(mots cursifs complets)* |
| `memory` | Association visuelle/audio de mots thématiques | **48 mots** (6 paires/partie → 8 grilles disjointes) | Lot P1 (+36 mots → 14 grilles disjointes) | Bonne hors ligne (48 mots), excellente avec Lot P1 | **OUI** *(4 thèmes)* |
| `treasure-chest` | Compréhension lexicale orale ↔ image ↔ mot | **48 mots** (difficultés 4 / 6 / 8 paires) | Lot P1 (+36 mots Famille/Couleurs/Corps/École) | Bonne hors ligne (48 mots ≥ 6× la plus grande grille de 8) | **OUI** *(4 thèmes)* |
| `draw-animals` | Vocabulaire du monde vivant & graphisme | **75 modèles animaux** + 44 SVG + 75 MP3 | 0 | Très élevée (75 modèles) | **OUI** |
| `vocal` | Prononciation des 28 lettres | **28 lettres** | Adaptation moteur ASR pour syllabes/mots (0 MP3 requis côté cible si réutilisation des 84 syllabes et 122 mots) | Bonne sur lettres ; **0** sur syllabes/mots | **OUI** *(lettres)* / **NON** *(syllabes/mots)* |
| `numbers` | Nombres familiers 0–12 + consolidation 0–20 + dizaine 10–20 | **21 nombres** (`0..20`, 21 MP3) | Lot P2 (+10 MP3 `21..30` + relèvement borne moteur) | Bonne sur `0..20` ; **0** sur `21..30` et comparaison | **OUI** *(0–20)* / **NON** *(21–30 & comparaison)* |
| *Phrases simples* | Lecture / mise en ordre de phrases (2–4 mots) | **0** | Lot P3 (12 phrases + 12 MP3 + 12 scènes + nouveau moteur) | N/A | **NON** *(non exposé)* |
| *Histoires courtes* | Écoute / lecture d'albums illustrés (PER L1 15) | **0** | Lot P3 (2 histoires + 8 MP3 + 8 planches + nouveau moteur) | N/A | **NON** *(non exposé)* |
| *Jeux sémantiques* | Intrus thématique / catégorisation | **0 moteur** *(les 8 grilles réutilisent 100 % des médias existants)* | Lot P3 (nouveau moteur uniquement pour le 1er lot) | N/A | **NON** *(non exposé)* |
| *Consignes orales AR* | Compréhension de consignes scolaires en arabe | **0** | Lot P3 (10 MP3 AR + nouveau moteur) | N/A | **NON** *(non exposé)* |

---

## 5. Proposition minimale d'organisation et de référencement des ressources

Pour permettre aux programmes `1P` à `8P` d'être **pédagogiquement autonomes** tout en **mutualisant 100 % des médias physiques** et en conservant **un seul cache dynamique commun**, l'évolution minimale recommandée repose sur quatre principes simples :

### 5.1 Séparer identité de la ressource et éligibilité pédagogique

1. **Identité stable indépendante du niveau (`resourceId`)** :
   - Un mot, un audio ou une illustration ne porte **jamais** son niveau dans son identifiant canonique (`lex_ktab_6c9a7a89`, `lex_umm_...`, `aud_ar_word_...`, `svg_book_...`).
   - Les médias physiques restent dans un **seul répertoire mutualisé** (`public/audio/ar/...`, `src/curriculum/resources/shared/...`) : **zéro duplication physique** si `1P`, `2P` et `3P` utilisent tous `كِتَاب` (`lex_ktab_6c9a7a89`).
2. **Préservation explicite des variantes pédagogiques** :
   - Si deux entrées diffèrent par la vocalisation, la prononciation ou le sens/illustration (ex. `وَرْد` rose fleur vs `وَرْدِي` couleur rose, ou `بَيْت` sans tanwin en 1P vs `بَيْتٌ` avec tanwin en 3P, ou `عَيْن` œil vs nom de la lettre `ع`), elles reçoivent **deux identifiants distincts** pointant chacun vers son propre audio/visuel. Une normalisation trop agressive ne doit jamais fusionner deux variantes pédagogiquement distinctes.
3. **Éligibilité déclarative par programme / thème / activité** :
   - Le programme `curriculum.json` ne duplique pas les fiches : il référence des **ensembles de ressources** (ex. packs thématiques ou listes d'identifiants) et associe chaque pack à un thème, une compétence ou une activité.
   - Exemple minimal d'arborescence cible sans refactorisation lourde :
     ```text
     src/curriculum/resources/
     ├── ar/
     │   ├── alphabet.json               # Catégorie B (commun)
     │   ├── numbers.json                # Catégorie B (étendu 0..30+)
     │   ├── lexical-catalog.json        # Catégorie B unifié (socle commun + ajouts 2P/3P... avec tags thème/niveau)
     │   ├── word-slate-bank.json        # Catégorie B (enrichi par packs de positions médiane/finale)
     │   ├── sentences.json              # Nouveau catalogue mutualisé (filtrable par niveau/thème)
     │   └── stories.json                # Nouveau catalogue mutualisé (filtrable par niveau)
     ├── shared/
     │   ├── visuals/                    # SVG mutualisés (animaux + objets + couleurs + scènes)
     │   └── animal-shapes.json
     └── instructions/
         ├── fr/audio-phrases.json
         └── ar/audio-phrases.json       # Futur (consignes orales AR)
     ```
4. **Un seul système IA et un seul cache dynamique commun (Catégorie C)** :
   - Le socle statique défini par le programme constitue la **base hors ligne garantie** (jamais une liste fermée).
   - En mode En ligne, les contenus générés par Gemini (mots + SVG + audio Kore) continuent d'être stockés dans le **cache persistant unique** (`dynamicCacheService`) avec une identité stable et des métadonnées légères (`themeTags`, `baseLetterCount`, `diacriticsLevel`).
   - Ainsi, un mot généré lors d'une session 2P (ex. `مَدْرَسَة` ou `أُمّ`) peut être réutilisé automatiquement en 3P s'il satisfait les contraintes (`minWordLetters..maxWordLetters`, thème) du programme actif, sans régénération ni duplication.

---

## 6. Capacités et limites du contrat JSON actuel (`CURRICULUM_JSON_SCHEMA.md` v1)

| Besoin de mutualisation / patrimoine statique | Support dans le contrat v1 actuel | Limite exacte observée | Évolution minimale recommandée (v1.1 / v2) |
| --- | --- | --- | --- |
| Référencer les 9 banques statiques partagées sans duplication | **Oui** (`resourceRefs`) | Liste figée de 9 clés (`KNOWN_RESOURCE_REF_KEY_SET`) ; impossible d'ajouter un catalogue `lexicalPacksRef`, `sentencesRef`, `storiesRef` ou `syllablesRef`. | Ouvrir `resourceRefs` aux nouvelles clés typées lorsque les banques correspondantes sont introduites. |
| Sélectionner un sous-ensemble de mots/ardoises propre au niveau | **Oui** (`allowedLexicalIds`, `allowedSlateIds`, `allowedLetterIds` en CSV) | Les listes CSV plates dans `params` deviennent longues (48 IDs répétés 3 fois dans `word-builder`, `memory`, `treasure-chest`) et ne portent aucun tag thématique. | Introduire un champ déclaratif `resourcePacks` ou `allowedThemes` au niveau du programme (évitant la répétition des CSV entre activités). |
| Distinguer socle statique hors ligne et enrichissement dynamique | **Oui** (`usesDynamicEnrichment`, `consumesDynamicCache`) | Deux booléens uniquement : impossible de piloter dans le JSON les **thèmes cibles Gemini**, les **domaines interdits** ou le **type grammatical** (ex. noms concrets vs couleurs abstraites). | Ajouter un bloc optionnel `enrichmentPolicy` (`targetThemes`, `excludedThemes`, `allowedWordClasses`). |
| Unifier l'inventaire audio hors ligne | **Partiel** (`audioManifestRef`) | Les 21 MP3 de `public/audio/ar/numbers/` ne sont pas indexés dans `public/audio/manifest.json`. | Indexer les MP3 `numbers` dans `manifest.json` pour une vérification pré-build 100 % unifiée. |
| Réutiliser des contenus dynamiques entre niveaux compatibles | **Partiel** (cache unique déjà existant) | Le cache dynamique ne stocke pas encore explicitement de tags thématiques alignés sur les thèmes du programme. | Ajouter des `themeTags` facultatifs sur les entrées du cache dynamique lors de la génération. |
| Documenter l'état d'autonomie hors ligne d'une compétence | **Partiel** (`competencies[].implemented: boolean`) | Ne distingue pas « manque de médias statiques » de « manque de moteur ». | Optionnel : ajouter un champ informatif `readiness: "ready" \| "needs-resources" \| "needs-engine-adaptation" \| "needs-new-engine"`. |
