# Menus cibles 2P–8P

Les menus organisent une intention d’apprentissage et proposent plusieurs actions. **Mon programme** et **Mes acquis** sont des points d’entrée communs, en dehors du nombre de menus pédagogiques. Les libellés arabes sont des propositions originales à relire. Les icônes sont des repères secondaires. Les IDs désignent des espaces cibles, avec une table de correspondance à préparer si un libellé ou une activité historique est conservé. Le niveau 1 conserve son organisation historique. [Maquettes](MENU-UX-WIREFRAMES-2P-8P.md).

## Menus observés à be1eadc

| Niveau | Libellés, icônes, ateliers et interaction | Preuves et compétences peu visibles |
|---|---|---|
| 2P | Formes & Syllabes (étincelles), Mots du quotidien (puzzle), Écriture en contexte (plume), Vocabulaire thématique (gemme), Nombres 0 à 20 (chiffres), Test Vocal (micro). Onze ateliers, dont explorateur, QCM, ordre alphabétique, ardoises, mémoire, dessin, nombres et vocal. | Le nombre, la reconnaissance et le tracé ont des retours propres. La gemme et « Test Vocal » disent peu ce que l’enfant apprendra. L’usage des premiers mots en interaction demande une séquence. |
| 3P | Les mots (livre), Écriture (plume), Lecture orale (micro). Assemblage et mémoire, copie, dictée, tracé de syllabes et lecture de phrase. | Le tracé travaille la forme. La fusion et la lecture autonome du mot nouveau ont peu de visibilité. |
| 4P | Les mêmes trois espaces, six instances. Assemblage/mémoire, trois modes d’ardoise, lecture de phrase. | Reconstituer ou comprendre un récit relève du programme annuel. Aucune vraie entrée de construction de phrase dans le dock. |
| 5P | Trois espaces communs, six instances, lots adaptés au niveau. | Invitation, négation et réponse au partenaire rentrent mal dans copie, mémo et phrase lue. |
| 6P | Trois espaces communs, six instances, lecture de phrase avec fenêtre jusqu’à 12 s. | Le repérage d’indices et la transformation sont surtout des tâches annuelles. La production et sa révision restent accompagnées. |
| 7P | Trois espaces communs. Aucun des douze liens de leçons ouvre un atelier directement. | Justification, rédaction et résumé dans des choix et observations annuels. |
| 8P | Trois espaces communs. Aucun des douze liens de leçons ouvre un atelier directement. | Comparaison, synthèse et débat ont des objectifs annuels. Le moteur oral traite une cible lue connue. |

Accueil et dock consomment les mêmes thèmes résolus. La catégorie lance une activité par défaut. Le sous-menu liste ses autres membres. Les jeux réalisent leurs corrections propres. L’ardoise de pratique comptabilise la réalisation, le vocal Local la présence et le vocal Live peut donner un indice. Cela n’établit ni exactitude d’une dictée ni compréhension. Local emploie les ressources embarquées pour les parcours déclarés autonomes. Live garde les mêmes routes et rend disponibles les fonctions vocales et l’enrichissement sur les moteurs autorisés. [Moteurs constatés](../ACTIVITY-ENGINES-GAP-ANALYSIS.md) · [Règles de navigation](../THREE-MENUS-ROOT-CAUSE-ANALYSIS.md).

## Composition cible

| ID et niveau | Libellés FR / AR | Icône | Objectif et contenus | Compétences et sources | Faisabilité dominante |
|---|---|---|---|---|---|
| `2p-sons` · 2P | Sons et lettres / الأَصْوَاتُ وَالحُرُوفُ | `sparkles` | Court/long, lettres et points. Écouter, montrer, associer. | C01 C02 C18 · MA21 p. 80–81 | Configuration |
| `2p-tracer` · 2P | Je trace / أَتَتَبَّعُ الحُرُوفَ | `pen-tool` | Forme isolée puis liée. Tracer puis placer les points. | C01 C06 C18 · MA21 p. 80–83, JO1 p. 21 | Configuration |
| `2p-parler` · 2P | Mes premiers mots / كَلِمَاتِي الأُولَى | `mic` | Images, objets et quantités. Écouter puis répondre en situation. | C08 C09 C17 C18 · MA21 p. 77, JO2 p. 11 | Partiel + adulte |
| `3p-syllabes` · 3P | Lire les syllabes / أَقْرَأُ المَقَاطِعَ | `book-open` | Voyelles brèves et longues. Discriminer, ordonner, fusionner. | C02 C03 C05 C18 · MA21 p. 80–83, JO1 p. 21 | Partiel + adulte |
| `3p-mots` · 3P | Fabriquer des mots / أُرَكِّبُ الكَلِمَاتِ | `puzzle` | Maison et animaux. Assembler, lire, vérifier les liaisons. | C03 C04 C05 C18 · MA21 p. 81–83, JO2 p. 22 | Configuration + adulte |
| `3p-dictee` · 3P | Écouter et écrire / أَسْتَمِعُ وَأَكْتُبُ | `pen-tool` | Mot vocalisé entendu, transcription puis comparaison. | C06 C07 C18 · MAF p. 5–6, JO2 p. 22 | Partiel + adulte |
| `4p-lire` · 4P | Lire une histoire / أَقْرَأُ قِصَّةً | `book-open` | Micro-récit, acteur, lieu et action. Ordonner et repérer. | C05 C10 C11 C18 · MA21 p. 85–86, JO3 p. 9 | Partiel + support commun |
| `4p-phrases` · 4P | Construire des phrases / أُرَكِّبُ جُمَلًا | `puzzle` | Agent/action, question, ponctuation. Assembler puis transformer. | C12 C13 C18 · MA21 p. 120, 130, JO3 unités 7, 10 | Partiel + contrat |
| `4p-ecrire` · 4P | Écrire une légende / أَكْتُبُ وَصْفًا | `pen-tool` | Légende et mot à transcrire. Copie ciblée puis production. | C06 C07 C14 C18 · MA21 p. 120, 127, JO2 p. 22 | Partiel + adulte |
| `5p-echanger` · 5P | Comprendre et répondre / أَفْهَمُ وَأُجِيبُ | `mic` | Invitation et échange court, demander et préciser. | C08 C09 C10 C17 C18 · MA21 p. 119, JO3 unité 10 | Partiel + adulte |
| `5p-transformer` · 5P | Changer et écrire / أُغَيِّرُ وَأَكْتُبُ | `pen-tool` | Question et négation, date et lieu. Écrire pour un destinataire. | C07 C12 C13 C14 C15 C18 · MA21 p. 120, 125, 127, PER L1 22 | Partiel + contrat |
| `6p-lire` · 6P | Lire et vérifier / أَقْرَأُ وَأَتَحَقَّقُ | `book-open` | Passage documentaire. Hypothèse, idée, indice et justification. | C05 C10 C11 C19 C18 · MA21 p. 85–86, JO4 p. 8–22, JO5 p. 11 | Partiel + support commun |
| `6p-transformer` · 6P | Transformer une phrase / أُحَوِّلُ جُمْلَةً | `puzzle` | Sujet, accord et temps dans un contexte. Modifier et justifier. | C12 C13 C14 C18 · MA21 p. 120, 125, 136, JO4 p. 8–22 | Partiel + réponse courte |
| `6p-reviser` · 6P | Rédiger et relire / أَكْتُبُ وَأُرَاجِعُ | `pen-tool` | Notice ou court paragraphe. Plan, première version, retouche. | C07 C13 C15 C16 C18 · MA21 p. 127, JO5 p. 11, PER L1 22 | Accompagné + extension |
| `7p-enqueter` · 7P | Trouver des preuves / أَبْحَثُ عَنِ الأَدِلَّةِ | `book-open` | Deux documents courts, fait/avis, causes. Associer indice et conclusion. | C10 C11 C19 C18 · MA21 p. 85–86, JO6 S2 p. 15–16 | Partiel + contrat |
| `7p-reviser` · 7P | Expliquer et réviser / أُفَسِّرُ وَأُرَاجِعُ | `pen-tool` | Explication, liens et accords. Rédiger, recevoir un retour et réviser. | C13 C14 C15 C16 C17 C18 · MA21 p. 119, 127, JO6 S2 p. 23–25 | Accompagné + extension |
| `8p-comparer` · 8P | Comparer et résumer / أُقَارِنُ وَأُلَخِّصُ | `book-open` | Dossier de deux sources. Hiérarchiser, reformuler, synthétiser. | C10 C11 C15 C19 C18 · MA21 p. 85–86, JO6 S1, PER L1 22 | Partiel + contrat |
| `8p-argumenter` · 8P | Défendre une idée / أُدَافِعُ عَنْ رَأْيِي | `mic` | Avis contradictoires. Défendre, écouter, ajuster et réviser. | C14 C15 C16 C17 C18 · MA21 p. 119, 127, PER L1 24 | Accompagné + extension |

En 2P, le geste mérite un espace identifiable, distinct du son et de la communication. En 3P, la fusion, le mot construit et l’écoute sans modèle conduisent à des actions et corrections différentes. En 4P, les phrases et la légende se travaillent séparément de la compréhension du récit. En 5P, deux espaces suffisent pour regrouper les usages communicatifs et la transformation. En 6P, la recherche dans un texte, l’exercice de langue ciblé et la révision d’un écrit ont des rythmes et des preuves différents. En 7P–8P, deux projets d’apprentissage par niveau rassemblent les activités autour de supports plus complexes. Les menus apparentés partagent moteurs et données selon le niveau. [Contenus, progression interne et remédiation](MENU-CONTENT-AND-LEARNING-PATHS.md) · [Médias et alternatives](MENU-LOCAL-LIVE-MEDIA-MATRIX.md).
