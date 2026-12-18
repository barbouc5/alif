# Phrases sans piste exacte et décision de production

**Aucun son à produire sans validation.** Si le pilote conserve les textes actuels et souhaite les entendre, le premier lot requiert douze enregistrements distincts. Deux phrases complémentaires sont proposées séparément. Aucun fichier du catalogue actif ne reproduit ces textes à l’identique. Une piste proche ne doit pas être substituée à une consigne différente.

| Lot | Niveaux | Langue | Texte exact | Identifiant |
| --- | --- | --- | --- | --- |
| 1 | 2P,3P,4P,5P,6P,7P,8P | fr | Bravo ! | annual.correct.fr |
| 1 | 2P,3P,4P,5P,6P,7P,8P | fr | Tu peux t’entraîner encore. | annual.review.fr |
| 1 | 2P,3P,4P,5P,6P,7P,8P | fr | Tu pourras y revenir. | annual.skipped.fr |
| 1 | 3P | fr | Lis la syllabe et respecte la durée de la voyelle. | config.3P.lire-syllabe.fr |
| 1 | 3P | fr | On attend deux lettres et le signe qui marque la consonne doublée. | 3P/units/4/sequences/1/lessons/0/practiceFollowUps/0/hintFr |
| 1 | 3P | fr+ar | Cherche le bloc qui contient ا. | 3P/units/1/sequences/0/lessons/0/practice/hintFr |
| 1 | 3P | fr+ar | Commence à droite par قَ. | 3P/units/1/sequences/0/lessons/1/practice/hintFr |
| 1 | 3P | fr+ar | بَا donne la première partie. | 3P/units/2/sequences/0/lessons/0/practiceFollowUps/0/hintFr |
| 1 | 6P | fr+ar | La forme commence par ي. | 6P/units/0/sequences/1/lessons/0/practiceFollowUps/0/hintFr |
| 1 | 6P | fr+ar | Le modèle joint وَ et اشترى. | 6P/units/4/sequences/1/lessons/0/practiceFollowUps/0/hintFr |
| 1 | 6P | fr+ar | Relis la phrase qui commence par فِي البِدَايَةِ. | 6P/units/3/sequences/0/lessons/0/practice/hintFr |
| 1 | 6P | fr+ar | تَ est au début du verbe. | 6P/units/0/sequences/1/lessons/0/practiceFollowUps/2/hintFr |
| 2 | 1P,2P | fr | Nouvelle lettre maîtrisée ! | reward.fr.legacy.progressContext.message.2 |
| 2 | 3P,4P,5P,6P,7P,8P | fr | Compare avec le modèle. | essential.compare.fr |

Le lot 1 associe trois retours communs de 2P à 8P, huit indices de 3P et 6P et la consigne manquante du panneau de lecture de syllabe. Le lot 2 est facultatif. L’un des messages signale une nouvelle lettre acquise. L’autre serait une aide à la demande lors de la comparaison sur ardoise, actuellement affichée en ligne. Enregistrer ce dernier sans prévoir de déclencheur serait inutile.

Sept textes mêlent français et arabe. Vérifier avec un arabophone les noms des lettres isolées, la syllabe longue et la lecture des signes vocaliques. Toute piste future doit respecter la langue de la phrase, le texte exact et le choix de voix approuvé. Les fichiers Kore de modèles arabes ne doivent pas être concaténés automatiquement à du français. Aucun texte anglais inventé pour les phrases restées en français. Faire valider séparément les traductions manquantes ou ambiguës.

## Autres besoins, hors proposition

Le [registre dédoublonné](preuves/textes-sans-mp3.csv) contient 1134 textes fixes classés B, F ou H sans association pour leur usage, dont les 14 ci-dessus. Filtrer par décision. La clé de regroupement conserve la langue, la casse, les diacritiques et la ponctuation, avec normalisation NFC et des espaces. Les occurrences originales restent dans [l’inventaire](FENNEC-MESSAGES-INVENTORY.csv). Le registre ne recommande aucune production en masse.

- Les corrections détaillées, les explications, les exemples et les remédiations des programmes ne sont pas des notifications. Une éventuelle lecture à la demande doit tenir compte du moment pédagogique et de la langue. Certaines réponses seraient dévoilées par une voix prématurée.
- Aucun enregistrement par score, prénom de lettre, mot, tirage ou nombre de coups. Les [variantes calculées](preuves/variantes.csv) illustrent 308 substitutions de valeurs de ressources et de configuration, aucune avec piste exacte. Elles ne garantissent pas l’accessibilité de chaque tirage. Le gabarit du CSV reste la référence pour les valeurs ouvertes.
- Les notifications techniques, les simples confirmations et les fragments d’interface sont exclus. Les formulations à traduction incertaine sont suspendues. Pas de commande pour « Year ended » ou « New controlled letter! ».

## Modèles arabes à distinguer des interventions

La collecte du corpus de pratique identifie 24 phrases et deux syllabes sans fichier statique. Le collecteur élargit les sélections en levant le filtre requireAudio. Ces possibilités ne sont donc pas 26 notifications perdues. Les valeurs de voix prévues par l’outil pour un fichier absent n’attestent aucune génération.

| Texte exact | Niveaux |
| --- | --- |
| أَكَلَتْ مَرْيَمُ تُفَّاحَةً حَمْرَاءَ. | 5P |
| إِذَا هَبَّتِ الرِّيحُ، نَخْتَارُ مَكَانًا مَحْمِيًّا لِنَنْصِبَ الْخَيْمَةَ. | 8P |
| الْقِطُّ عِنْدَ الْبَابِ. | 3P |
| الْقَلَمُ فَوْقَ الْكِتَابِ. | 4P |
| تُحَلِّقُ النَّحْلَةُ مِنْ زَهْرَةٍ إِلَى أُخْرَى لِتَجْمَعَ الرَّحِيقَ. | 7P |
| جَنَاحَا الْفَرَاشَةِ أَعْرَضُ مِنْ جَنَاحَيِ النَّحْلَةِ. | 7P |
| رَأَيْنَا ضِفْدَعًا بَيْنَ النَّبَاتَاتِ قُرْبَ الْمَاءِ. | 7P |
| شَرِبَ سَامِي الْحَلِيبَ بَعْدَ أَنْ أَكَلَ الْخُبْزَ. | 5P |
| ظَهَرَ الْقَمَرُ بَعْدَ أَنْ غَابَتِ الشَّمْسُ. | 6P |
| عَلَى الرَّغْمِ مِنْ كَثْرَةِ السَّحَابِ، رَأَيْنَا نَجْمًا فَوْقَ الْبَحْرِ. | 8P |
| عِنْدَ السَّاعَةِ الثَّامِنَةِ تَبْدَأُ الدُّرُوسُ. | 4P |
| عِنْدَمَا اقْتَرَبْنَا، طَارَ الْعُصْفُورُ مِنَ الْغُصْنِ. | 7P |
| غَطَّى الثَّلْجُ قِمَّةَ الْجَبَلِ، فَبَدَتْ بَيْضَاءَ. | 6P |
| فَتَحَتْ لَيْلَى دَفْتَرَهَا. | 4P |
| فِي السَّلَّةِ مَوْزٌ وَعِنَبٌ. | 5P |
| قَبْلَ أَنْ نَصْعَدَ الْجَبَلَ، رَسَمْنَا مَسَارَنَا فِي الدَّفْتَرِ. | 8P |
| كَتَبْتُ فِي الدَّفْتَرِ مَا رَأَيْتُهُ حَتَّى أَتَذَكَّرَهُ عِنْدَ عَوْدَتِي. | 8P |
| لِأَنَّ الْأَرْضَ مُبْتَلَّةٌ، نَمْشِي بِبُطْءٍ. | 6P |
| لَمَّا تَوَقَّفَ الْمَطَرُ، خَرَجَتْ لَيْلَى لِتَرَى الشَّجَرَةَ. | 6P |
| هَذَا أَرْنَبٌ صَغِيرٌ. | 3P |
| هَذَا بَيْتٌ. | 3P |
| وَضَعَ سَامِي الْكِتَابَ فِي الصُّنْدُوقِ. | 4P |
| يَرَى الْأَرْنَبُ الثَّعْلَبَ. | 3P |
| يَضَعُ الطَّاهِي الطَّمَاطِمَ فِي الطَّبَقِ. | 5P |
| بَا | 3P |
| بِي | 3P |

Les programmes comportent aussi 26 occurrences de scriptAr avec dynamicNeedFr sans identifiant audio. Le champ déclare un besoin. La page propose une lecture adulte et ne demande pas à Gemini de synthétiser ces consignes. Les onze autres scripts sans identifiant sont des lectures adultes sans ce champ. Les textes avec besoin déclaré figurent ci-dessous, regroupés par texte. Les autres lectures adultes sont répertoriées en I dans l’inventaire.

| Texte exact | Niveaux |
| --- | --- |
| طُيُور | 2P |
| اِرْفَعْ يَدَكَ. | 4P |
| لَامِسْ رَأْسَكَ. | 4P |
| لَامِسْ رَأْسَكَ، ثُمَّ ارْفَعْ يَدَكَ. | 4P |
| لَيْلَى: أُحِبُّ الرَّسْمَ. سَامِرٌ: أُفَضِّلُ الْقِرَاءَةَ. | 4P |
| نُورٌ: أُرِيدُ أَنْ أَلْعَبَ. سَامِرٌ: أُرِيدُ أَنْ أَرْسُمَ. | 4P |
| رَامِي: أُرِيدُ أَنْ أَرْسُمَ. لَيْلَى: أُرِيدُ أَنْ أَقْرَأَ. | 4P |
| أُرِيدُ خُبْزًا وَحَلِيبًا، مِنْ فَضْلِكَ. | 5P |
| أُرِيدُ مَاءً وَخُبْزًا، مِنْ فَضْلِكِ. | 5P |
| رَامِي: رَأْسِي يُؤْلِمُنِي. الطَّبِيبَةُ: تَفَضَّلْ، اجْلِسْ هُنَا. | 5P |
| نُورٌ: يَدِي تُؤْلِمُنِي. الطَّبِيبَةُ: أَرِينِي يَدَكِ. | 5P |
| ذَهَبَ رَامِي إِلَى الْمَرْكَزِ الصِّحِّيِّ. هُوَ يَنْتَظِرُ الطَّبِيبَةَ. | 5P |
| أُرِيدُ مَاءً، مِنْ فَضْلِكَ. | 5P |
| قِفْ خَلْفَ الْخَطِّ. | 6P |
| مَرِّرِ الْكُرَةَ إِلَى زَمِيلِكَ بَعْدَ الإِشَارَةِ. | 6P |
| قِفْ خَلْفَ الْخَطِّ. بَعْدَ الإِشَارَةِ مَرِّرِ الْكُرَةَ. | 6P |
| قِفْ أَمَامَ الْخَطِّ. | 6P |
| أنا قلق لأنني سأقرأ أمام الصف. | 7P |
| أضعتُ بطاقتي ولا أعرف أين تركتُها. | 7P |
| لا أجد بطاقتي. | 7P |
| أحتاج إلى المساعدة في قراءة هذه الرسالة. | 7P |
| رامي: أفضل القراءة في الساحة لأن الهواء منعش. سلمى: أفضّل القراءة في المكتبة لأن المكان هادئ. | 8P |
| نور: أفضّل الورشة صباحًا لأن الحافلات متوفرة. سامي: أفضّلها بعد الظهر حتى نستطيع دعوة العائلات. | 8P |
| نور: أفضل الاجتماع صباحًا. رامي: أفضّل أن نلتقي مساءً. | 8P |

Ces deux ensembles sont hors complétion statique du Fennec. Pour toute extension ultérieure, conserver le fonctionnement Local sur le socle et réserver les enrichissements dynamiques au service et au cache persistant autorisés.
