(() => {
  // ../../src/components/ui/arabicInputEditing.ts
  function editArabicInput(value, selectionStart, selectionEnd, command, limit) {
    var _a, _b;
    const previous = selectionStart - (((_a = Array.from(value.slice(0, selectionStart)).pop()) == null ? void 0 : _a.length) ?? 0);
    const next = selectionEnd + (((_b = Array.from(value.slice(selectionEnd))[0]) == null ? void 0 : _b.length) ?? 0);
    if (command.type === "previous") {
      return { value, caret: selectionStart === selectionEnd ? previous : selectionStart };
    }
    if (command.type === "next") {
      return { value, caret: selectionStart === selectionEnd ? next : selectionEnd };
    }
    const start = command.type === "delete" && selectionStart === selectionEnd ? previous : selectionStart;
    const text = command.type === "insert" ? command.text : "";
    const result2 = value.slice(0, start) + text + value.slice(selectionEnd);
    return result2.length > limit ? { value, caret: selectionEnd } : { value: result2, caret: start + text.length };
  }

  // ../../src/curriculum/toolRegistry.ts
  var KNOWN_TOOL_IDS = [
    "lexical-explorer",
    "qcm-recognition",
    "tile-assembly",
    "pair-matching",
    "sequence-ordering",
    "writing-slate",
    "creative-canvas",
    "number-explorer",
    "pronunciation-studio"
  ];
  var TOOL_REGISTRY = {
    "lexical-explorer": {
      id: "lexical-explorer",
      labelFr: "Explorateur lexical & alphabétique",
      kind: "explorer",
      implemented: true,
      defaultMode: "default",
      modes: [
        {
          id: "default",
          labelFr: "Exploration par lettres",
          descriptionFr: "Découverte des lettres, formes contextuelles, voyelles courtes et mots associés.",
          legacyActivityId: "alphabet"
        }
      ],
      legacyActivityIds: ["alphabet"],
      capabilities: {
        supportsDifficulties: false,
        requiresDifficulties: false,
        supportsLetterFilter: true,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: true,
        supportsCustomSessionCount: false,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "Centré sur les lettres arabes (ARABIC_LETTERS); requiert au moins 1 identifiant de lettre valide.",
      configContractSummary: "params.allowedLetterIds? (CSV), usesDynamicEnrichment?, consumesDynamicCache?"
    },
    "qcm-recognition": {
      id: "qcm-recognition",
      labelFr: "Reconnaissance QCM audio-visuelle",
      kind: "game",
      implemented: true,
      defaultMode: "default",
      modes: [
        {
          id: "default",
          labelFr: "Lettres isolées & chapitres",
          descriptionFr: "Reconnaissance auditive de lettres arabes parmi 2 à 6 choix.",
          legacyActivityId: "letter-hunt"
        },
        {
          id: "syllables-and-forms",
          labelFr: "Syllabes & formes contextuelles",
          descriptionFr: "Discrimination auditive/visuelle de syllabes vocalisées et formes contextuelles."
        }
      ],
      legacyActivityIds: ["letter-hunt"],
      capabilities: {
        supportsDifficulties: false,
        requiresDifficulties: false,
        supportsLetterFilter: true,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: true,
        supportsCustomSessionCount: true,
        supportsCustomChoices: true,
        supportsMultipleInstances: true
      },
      limitations: "2 <= choicesCount <= 6 et choicesCount <= nombre de lettres autorisées; highScoreThreshold dans [1..questionsPerSession].",
      configContractSummary: "questionsPerSession?, rewardStars?, params.{allowedLetterIds?, choicesCount?, focusMode?, preferConfusableDistractors?, supportsChapterFilter?, retryRewardStars?, highScoreThreshold?, highScoreBonusStars?, standardBonusStars?}"
    },
    "tile-assembly": {
      id: "tile-assembly",
      labelFr: "Assemblage de tuiles de mots",
      kind: "game",
      implemented: true,
      defaultMode: "default",
      modes: [
        {
          id: "default",
          labelFr: "Construction de mots vocalisés",
          descriptionFr: "Reconstitution de mots arabes à partir de tuiles de lettres avec distracteurs optionnels.",
          legacyActivityId: "word-builder"
        }
      ],
      legacyActivityIds: ["word-builder"],
      capabilities: {
        supportsDifficulties: true,
        requiresDifficulties: true,
        supportsLetterFilter: true,
        supportsLexicalFilter: true,
        supportsDynamicEnrichment: true,
        supportsCustomSessionCount: true,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "difficulties requis (>= 1); 2 <= minWordLetters <= maxWordLetters <= 10; 0 <= distractorCount <= 6; au moins 1 mot éligible.",
      configContractSummary: "questionsPerSession?, rewardStars?, defaultDifficultyId?, difficulties[].params.{includeDistractors?, distractorCount}, params.{allowedLetterIds?, allowedLexicalIds?, minWordLetters?, maxWordLetters?, completionBonusStars?}"
    },
    "pair-matching": {
      id: "pair-matching",
      labelFr: "Association de paires mot-image",
      kind: "game",
      implemented: true,
      defaultMode: "memory-flip",
      modes: [
        {
          id: "memory-flip",
          labelFr: "Mémo cartes retournées",
          descriptionFr: "Jeu de mémoire par retournement de paires image/mot avec seuil de coups rapides.",
          legacyActivityId: "memory"
        },
        {
          id: "drag-and-drop",
          labelFr: "Coffre glisser-déposer",
          descriptionFr: "Association par glisser-déposer de mots illustrés vers des coffres à récompenses aléatoires bornées.",
          legacyActivityId: "treasure-chest"
        }
      ],
      legacyActivityIds: ["memory", "treasure-chest"],
      capabilities: {
        supportsDifficulties: true,
        requiresDifficulties: false,
        supportsLetterFilter: false,
        supportsLexicalFilter: true,
        supportsDynamicEnrichment: true,
        supportsCustomSessionCount: false,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "memory-flip: 2 <= pairsCount <= 10 et fastMovesThreshold >= pairsCount. drag-and-drop: difficulties (>= 1) requis avec 2 <= pairsCount <= 12 et rewardStarsMin <= rewardStarsMax. Visuels distincts suffisants requis.",
      configContractSummary: "memory-flip: params.{pairsCount?, fastMovesThreshold?, fastRewardStars?, standardRewardStars?, allowedLexicalIds?}. drag-and-drop: defaultDifficultyId?, difficulties[].params.{pairsCount|wordsCount}, params.{rewardStarsMin?, rewardStarsMax?, allowedLexicalIds?}"
    },
    "sequence-ordering": {
      id: "sequence-ordering",
      labelFr: "Mise en ordre séquentiel",
      kind: "game",
      implemented: true,
      defaultMode: "default",
      modes: [
        {
          id: "default",
          labelFr: "Ordre alphabétique par plages ou sous-ensembles",
          descriptionFr: "Reconstitution de séquences ordonnées de lettres arabes (plages startOrder..endOrder ou letterIds explicites).",
          legacyActivityId: "alphabet-order"
        }
      ],
      legacyActivityIds: ["alphabet-order"],
      capabilities: {
        supportsDifficulties: true,
        requiresDifficulties: true,
        supportsLetterFilter: false,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: false,
        supportsCustomSessionCount: false,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "difficulties requis (>= 1); chaque groupe requiert soit letterIds (>= 2 lettres valides) soit 1 <= startOrder < endOrder <= 28.",
      configContractSummary: "defaultDifficultyId?, difficulties[].params.{letterIds? | (startOrder, endOrder), rewardStars?}"
    },
    "writing-slate": {
      id: "writing-slate",
      labelFr: "Ardoise de tracé guidé",
      kind: "exercise",
      implemented: true,
      defaultMode: "isolated-trace",
      modes: [
        {
          id: "isolated-trace",
          labelFr: "Tracé de lettre isolée",
          descriptionFr: "Reproduction guidée du geste graphique d’une lettre arabe isolée sur ardoise.",
          legacyActivityId: "calligraphy"
        },
        {
          id: "word-gap-trace",
          labelFr: "Lettre manquante dans un mot",
          descriptionFr: "Tracé contextuel de la lettre manquante (initiale, médiane ou finale) dans un mot vocalisé.",
          legacyActivityId: "draw-missing-letter"
        },
        { id: "practice", labelFr: "Écriture sur ardoise", descriptionFr: "Tracé, copie, mot à trou ou dictée.", legacyActivityId: "calligraphy" }
      ],
      legacyActivityIds: ["calligraphy", "draw-missing-letter"],
      capabilities: {
        supportsDifficulties: true,
        requiresDifficulties: false,
        supportsLetterFilter: true,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: true,
        supportsCustomSessionCount: true,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "La pratique compte la réalisation sans reconnaissance manuscrite. La dictée exige un modèle audio statique.",
      configContractSummary: "practice : resourceSetId, exerciseType, difficulties, questionsPerSession?, rewardStars?. Modes historiques : allowedLetterIds?, allowedSlateIds? (word-gap-trace)."
    },
    "creative-canvas": {
      id: "creative-canvas",
      labelFr: "Atelier de dessin guidé",
      kind: "creative",
      implemented: true,
      defaultMode: "default",
      modes: [
        {
          id: "default",
          labelFr: "Dessin d’animaux & vocabulaire",
          descriptionFr: "Dessin libre ou guidé associé aux lettres et modèles animaliers.",
          legacyActivityId: "draw-animals"
        }
      ],
      legacyActivityIds: ["draw-animals"],
      capabilities: {
        supportsDifficulties: false,
        requiresDifficulties: false,
        supportsLetterFilter: true,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: true,
        supportsCustomSessionCount: false,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "Requiert >= 1 lettre valide; si allowedAnimalIds est fourni, tous les IDs doivent exister dans animal-drawing-bank.",
      configContractSummary: "rewardStars?, params.{allowedLetterIds?, allowedAnimalIds?}"
    },
    "number-explorer": {
      id: "number-explorer",
      labelFr: "Explorateur & exercices numériques",
      kind: "explorer",
      implemented: true,
      defaultMode: "default",
      modes: [
        {
          id: "default",
          labelFr: "Découverte, QCM et dénombrement [0..100]",
          descriptionFr: "Exploration audio-visuelle des nombres arabes, reconnaissance et comptage par plages configurées.",
          legacyActivityId: "numbers"
        }
      ],
      legacyActivityIds: ["numbers"],
      capabilities: {
        supportsDifficulties: true,
        requiresDifficulties: true,
        supportsLetterFilter: false,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: false,
        supportsCustomSessionCount: false,
        supportsCustomChoices: true,
        supportsMultipleInstances: true
      },
      limitations: "difficulties requis (>= 1); 0 <= min <= max <= 100; 2 <= choicesCount <= 6 et choicesCount <= (max - min + 1).",
      configContractSummary: "rewardStars?, defaultDifficultyId?, params.{continuousCycles?, choicesCount?}, difficulties[].params.{min, max, choicesCount?, rewardStars?, titleFr?, rangeLabelFr?}"
    },
    "pronunciation-studio": {
      id: "pronunciation-studio",
      labelFr: "Studio d’évaluation vocale",
      kind: "oral",
      implemented: true,
      defaultMode: "letter",
      modes: [
        {
          id: "letter",
          labelFr: "Prononciation de lettres",
          descriptionFr: "Évaluation orale de la prononciation des lettres arabes.",
          legacyActivityId: "vocal"
        },
        {
          id: "practice",
          labelFr: "Entraînement oral",
          descriptionFr: "Prononciation ou lecture de ressources choisies dans le programme.",
          legacyActivityId: "vocal"
        }
      ],
      legacyActivityIds: ["vocal"],
      capabilities: {
        supportsDifficulties: true,
        requiresDifficulties: false,
        supportsLetterFilter: true,
        supportsLexicalFilter: false,
        supportsDynamicEnrichment: false,
        supportsCustomSessionCount: true,
        supportsCustomChoices: false,
        supportsMultipleInstances: true
      },
      limitations: "Évaluation orale indicative, réservée au mode Live avec autorisation. Le mode Local permet de pratiquer.",
      configContractSummary: 'practice : resourceSetId, exerciseType, difficulties, params.{instructionFr?, evaluationCriterion?, maxRecordingMs?}. Mode letter : allowedLetterIds?, targetType? ("letter").'
    }
  };
  var TOOL_DEFINITIONS = KNOWN_TOOL_IDS.map(
    (id) => TOOL_REGISTRY[id]
  );
  var IMPLEMENTED_TOOL_IDS = new Set(
    TOOL_DEFINITIONS.filter((tool2) => tool2.implemented).map((tool2) => tool2.id)
  );
  var TOOL_ID_SET = new Set(KNOWN_TOOL_IDS);

  // ../../src/curriculum/resources/ar/alphabet.json
  var alphabet_default = {
    schemaVersion: 1,
    languageId: "ar",
    letters: [
      {
        id: "alif",
        order: 1,
        chapter: 1,
        letter: "أ",
        nameFr: "Alif",
        arabicName: "أَلِف",
        phonetic: "a / â",
        tipFr: "Grande barre droite comme un palmier, surmontée d’une petite hamza.",
        forms: {
          initial: "أ",
          medial: "ـأ",
          final: "ـا"
        },
        vowels: {
          fatha: "أَ",
          kasra: "إِ",
          damma: "أُ"
        },
        exampleWord: "أَسَد",
        exampleTranslit: "Asad",
        exampleFr: "Lion",
        illustrationId: "lion",
        tracePoints: [
          {
            x: 50,
            y: 22
          },
          {
            x: 50,
            y: 38
          },
          {
            x: 50,
            y: 54
          },
          {
            x: 50,
            y: 70
          },
          {
            x: 50,
            y: 84
          }
        ]
      },
      {
        id: "ba",
        order: 2,
        chapter: 2,
        letter: "ب",
        nameFr: "Bâ",
        arabicName: "بَاء",
        phonetic: "b",
        tipFr: "Un petit bateau souriant avec 1 point caché en dessous.",
        forms: {
          initial: "بـ",
          medial: "ـبـ",
          final: "ـب"
        },
        vowels: {
          fatha: "بَ",
          kasra: "بِ",
          damma: "بُ"
        },
        exampleWord: "بَيْت",
        exampleTranslit: "Bayt",
        exampleFr: "Maison",
        illustrationId: "house",
        tracePoints: [
          {
            x: 78,
            y: 48
          },
          {
            x: 76,
            y: 64
          },
          {
            x: 58,
            y: 68
          },
          {
            x: 40,
            y: 68
          },
          {
            x: 24,
            y: 64
          },
          {
            x: 22,
            y: 48
          }
        ],
        traceDots: [
          {
            x: 50,
            y: 82
          }
        ]
      },
      {
        id: "ta",
        order: 3,
        chapter: 3,
        letter: "ت",
        nameFr: "Tâ",
        arabicName: "تَاء",
        phonetic: "t",
        tipFr: "Le même bateau que Bâ, mais avec 2 yeux (points) à l’intérieur.",
        forms: {
          initial: "تـ",
          medial: "ـتـ",
          final: "ـت"
        },
        vowels: {
          fatha: "تَ",
          kasra: "تِ",
          damma: "تُ"
        },
        exampleWord: "تُفَّاح",
        exampleTranslit: "Tuffâh",
        exampleFr: "Pomme",
        illustrationId: "apple",
        tracePoints: [
          {
            x: 78,
            y: 48
          },
          {
            x: 76,
            y: 64
          },
          {
            x: 58,
            y: 68
          },
          {
            x: 40,
            y: 68
          },
          {
            x: 24,
            y: 64
          },
          {
            x: 22,
            y: 48
          }
        ],
        traceDots: [
          {
            x: 42,
            y: 46
          },
          {
            x: 58,
            y: 46
          }
        ]
      },
      {
        id: "tha",
        order: 4,
        chapter: 4,
        letter: "ث",
        nameFr: "Thâ",
        arabicName: "ثَاء",
        phonetic: "th (doux)",
        tipFr: "Bateau à 3 points en triangle, prononcé en plaçant le bout de la langue.",
        forms: {
          initial: "ثـ",
          medial: "ـثـ",
          final: "ـث"
        },
        vowels: {
          fatha: "ثَ",
          kasra: "ثِ",
          damma: "ثُ"
        },
        exampleWord: "ثَعْلَب",
        exampleTranslit: "Tha‘lab",
        exampleFr: "Renard",
        illustrationId: "fox",
        tracePoints: [
          {
            x: 78,
            y: 50
          },
          {
            x: 76,
            y: 66
          },
          {
            x: 58,
            y: 70
          },
          {
            x: 40,
            y: 70
          },
          {
            x: 24,
            y: 66
          },
          {
            x: 22,
            y: 50
          }
        ],
        traceDots: [
          {
            x: 42,
            y: 48
          },
          {
            x: 58,
            y: 48
          },
          {
            x: 50,
            y: 36
          }
        ]
      },
      {
        id: "jim",
        order: 5,
        chapter: 5,
        letter: "ج",
        nameFr: "Jîm",
        arabicName: "جِيم",
        phonetic: "j / dj",
        tipFr: "Une grande vague arrondie avec 1 point précieux dans son ventre.",
        forms: {
          initial: "جـ",
          medial: "ـجـ",
          final: "ـج"
        },
        vowels: {
          fatha: "جَ",
          kasra: "جِ",
          damma: "جُ"
        },
        exampleWord: "جَمَل",
        exampleTranslit: "Jamal",
        exampleFr: "Chameau",
        illustrationId: "camel",
        tracePoints: [
          {
            x: 34,
            y: 34
          },
          {
            x: 54,
            y: 30
          },
          {
            x: 70,
            y: 34
          },
          {
            x: 48,
            y: 50
          },
          {
            x: 34,
            y: 68
          },
          {
            x: 52,
            y: 80
          },
          {
            x: 72,
            y: 76
          }
        ],
        traceDots: [
          {
            x: 54,
            y: 62
          }
        ]
      },
      {
        id: "ha",
        order: 6,
        chapter: 6,
        letter: "ح",
        nameFr: "Hâ",
        arabicName: "حَاء",
        phonetic: "h (soufflé)",
        tipFr: "La sœur du Jîm, toute lisse et sans aucun point.",
        forms: {
          initial: "حـ",
          medial: "ـحـ",
          final: "ـح"
        },
        vowels: {
          fatha: "حَ",
          kasra: "حِ",
          damma: "حُ"
        },
        exampleWord: "حُوت",
        exampleTranslit: "Hût",
        exampleFr: "Baleine / Poisson",
        illustrationId: "fish",
        tracePoints: [
          {
            x: 34,
            y: 34
          },
          {
            x: 54,
            y: 30
          },
          {
            x: 70,
            y: 34
          },
          {
            x: 48,
            y: 50
          },
          {
            x: 34,
            y: 68
          },
          {
            x: 52,
            y: 80
          },
          {
            x: 72,
            y: 76
          }
        ]
      },
      {
        id: "kha",
        order: 7,
        chapter: 7,
        letter: "خ",
        nameFr: "Khâ",
        arabicName: "خَاء",
        phonetic: "kh",
        tipFr: "La même courbe que Hâ, mais avec 1 point posé tout en haut.",
        forms: {
          initial: "خـ",
          medial: "ـخـ",
          final: "ـخ"
        },
        vowels: {
          fatha: "خَ",
          kasra: "خِ",
          damma: "خُ"
        },
        exampleWord: "خُرُوف",
        exampleTranslit: "Kharûf",
        exampleFr: "Mouton",
        illustrationId: "mountain",
        tracePoints: [
          {
            x: 34,
            y: 36
          },
          {
            x: 54,
            y: 32
          },
          {
            x: 70,
            y: 36
          },
          {
            x: 48,
            y: 52
          },
          {
            x: 34,
            y: 70
          },
          {
            x: 52,
            y: 82
          },
          {
            x: 72,
            y: 78
          }
        ],
        traceDots: [
          {
            x: 52,
            y: 20
          }
        ]
      },
      {
        id: "dal",
        order: 8,
        chapter: 8,
        letter: "د",
        nameFr: "Dâl",
        arabicName: "دَال",
        phonetic: "d",
        tipFr: "Un petit coin ouvert vers la gauche, sans point.",
        forms: {
          initial: "د",
          medial: "ـد",
          final: "ـد"
        },
        vowels: {
          fatha: "دَ",
          kasra: "دِ",
          damma: "دُ"
        },
        exampleWord: "دِيك",
        exampleTranslit: "Dîk",
        exampleFr: "Oiseau / Coq",
        illustrationId: "bird",
        tracePoints: [
          {
            x: 44,
            y: 34
          },
          {
            x: 60,
            y: 48
          },
          {
            x: 64,
            y: 66
          },
          {
            x: 44,
            y: 72
          },
          {
            x: 30,
            y: 70
          }
        ]
      },
      {
        id: "dhal",
        order: 9,
        chapter: 9,
        letter: "ذ",
        nameFr: "Dhâl",
        arabicName: "ذَال",
        phonetic: "dh (z doux)",
        tipFr: "Identique au Dâl, avec 1 chapeau-point au-dessus.",
        forms: {
          initial: "ذ",
          medial: "ـذ",
          final: "ـذ"
        },
        vowels: {
          fatha: "ذَ",
          kasra: "ذِ",
          damma: "ذُ"
        },
        exampleWord: "ذَهَب",
        exampleTranslit: "Dhahab",
        exampleFr: "Couronne d’or",
        illustrationId: "crown",
        tracePoints: [
          {
            x: 44,
            y: 38
          },
          {
            x: 60,
            y: 52
          },
          {
            x: 64,
            y: 68
          },
          {
            x: 44,
            y: 74
          },
          {
            x: 30,
            y: 72
          }
        ],
        traceDots: [
          {
            x: 52,
            y: 24
          }
        ]
      },
      {
        id: "ra",
        order: 10,
        chapter: 10,
        letter: "ر",
        nameFr: "Râ",
        arabicName: "رَاء",
        phonetic: "r (roulé)",
        tipFr: "Un toboggan qui glisse doucement vers la gauche.",
        forms: {
          initial: "ر",
          medial: "ـر",
          final: "ـر"
        },
        vowels: {
          fatha: "رَ",
          kasra: "رِ",
          damma: "رُ"
        },
        exampleWord: "رُمَّان",
        exampleTranslit: "Rummân",
        exampleFr: "Fruit rouge",
        illustrationId: "apple",
        tracePoints: [
          {
            x: 60,
            y: 34
          },
          {
            x: 62,
            y: 52
          },
          {
            x: 52,
            y: 68
          },
          {
            x: 34,
            y: 78
          }
        ]
      },
      {
        id: "zay",
        order: 11,
        chapter: 11,
        letter: "ز",
        nameFr: "Zây",
        arabicName: "زَاي",
        phonetic: "z",
        tipFr: "Le toboggan Râ avec 1 petite étoile au sommet.",
        forms: {
          initial: "ز",
          medial: "ـز",
          final: "ـز"
        },
        vowels: {
          fatha: "زَ",
          kasra: "زِ",
          damma: "زُ"
        },
        exampleWord: "زَهْرَة",
        exampleTranslit: "Zahra",
        exampleFr: "Fleur",
        illustrationId: "rose",
        tracePoints: [
          {
            x: 60,
            y: 38
          },
          {
            x: 62,
            y: 54
          },
          {
            x: 52,
            y: 70
          },
          {
            x: 34,
            y: 80
          }
        ],
        traceDots: [
          {
            x: 58,
            y: 24
          }
        ]
      },
      {
        id: "sin",
        order: 12,
        chapter: 12,
        letter: "س",
        nameFr: "Sîn",
        arabicName: "سِين",
        phonetic: "s",
        tipFr: "Trois petites vagues suivies d’un grand bol profond.",
        forms: {
          initial: "سـ",
          medial: "ـسـ",
          final: "ـس"
        },
        vowels: {
          fatha: "سَ",
          kasra: "سِ",
          damma: "سُ"
        },
        exampleWord: "سَمَك",
        exampleTranslit: "Samak",
        exampleFr: "Poisson",
        illustrationId: "fish",
        tracePoints: [
          {
            x: 80,
            y: 44
          },
          {
            x: 74,
            y: 58
          },
          {
            x: 64,
            y: 46
          },
          {
            x: 56,
            y: 58
          },
          {
            x: 46,
            y: 50
          },
          {
            x: 36,
            y: 74
          },
          {
            x: 20,
            y: 64
          }
        ]
      },
      {
        id: "shin",
        order: 13,
        chapter: 13,
        letter: "ش",
        nameFr: "Shîn",
        arabicName: "شِين",
        phonetic: "ch",
        tipFr: "Comme Sîn, mais avec 3 points posés comme un petit nuage.",
        forms: {
          initial: "شـ",
          medial: "ـشـ",
          final: "ـش"
        },
        vowels: {
          fatha: "شَ",
          kasra: "شِ",
          damma: "شُ"
        },
        exampleWord: "شَمْس",
        exampleTranslit: "Shams",
        exampleFr: "Soleil",
        illustrationId: "sun",
        tracePoints: [
          {
            x: 80,
            y: 46
          },
          {
            x: 74,
            y: 60
          },
          {
            x: 64,
            y: 48
          },
          {
            x: 56,
            y: 60
          },
          {
            x: 46,
            y: 52
          },
          {
            x: 36,
            y: 76
          },
          {
            x: 20,
            y: 66
          }
        ],
        traceDots: [
          {
            x: 58,
            y: 34
          },
          {
            x: 72,
            y: 34
          },
          {
            x: 65,
            y: 24
          }
        ]
      },
      {
        id: "sad",
        order: 14,
        chapter: 14,
        letter: "ص",
        nameFr: "Sâd",
        arabicName: "صَاد",
        phonetic: "s (grave)",
        tipFr: "Une grande boucle allongée suivie d’un bol profond.",
        forms: {
          initial: "صـ",
          medial: "ـصـ",
          final: "ـص"
        },
        vowels: {
          fatha: "صَ",
          kasra: "صِ",
          damma: "صُ"
        },
        exampleWord: "صَقْر",
        exampleTranslit: "Saqr",
        exampleFr: "Oiseau du désert",
        illustrationId: "bird",
        tracePoints: [
          {
            x: 48,
            y: 56
          },
          {
            x: 66,
            y: 40
          },
          {
            x: 80,
            y: 52
          },
          {
            x: 56,
            y: 60
          },
          {
            x: 38,
            y: 76
          },
          {
            x: 20,
            y: 64
          }
        ]
      },
      {
        id: "dad",
        order: 15,
        chapter: 15,
        letter: "ض",
        nameFr: "Dâd",
        arabicName: "ضَاد",
        phonetic: "d (grave)",
        tipFr: "La lettre unique de la langue arabe : Sâd avec 1 point au-dessus.",
        forms: {
          initial: "ضـ",
          medial: "ـضـ",
          final: "ـض"
        },
        vowels: {
          fatha: "ضَ",
          kasra: "ضِ",
          damma: "ضُ"
        },
        exampleWord: "ضَوْء",
        exampleTranslit: "Daw’",
        exampleFr: "Lumière",
        illustrationId: "lantern",
        tracePoints: [
          {
            x: 48,
            y: 56
          },
          {
            x: 66,
            y: 40
          },
          {
            x: 80,
            y: 52
          },
          {
            x: 56,
            y: 60
          },
          {
            x: 38,
            y: 76
          },
          {
            x: 20,
            y: 64
          }
        ],
        traceDots: [
          {
            x: 66,
            y: 26
          }
        ]
      },
      {
        id: "ta_emph",
        order: 16,
        chapter: 16,
        letter: "ط",
        nameFr: "Tâ (grave)",
        arabicName: "طَاء",
        phonetic: "t (grave)",
        tipFr: "Une boucle avec un grand mât vertical sur la droite.",
        forms: {
          initial: "طـ",
          medial: "ـطـ",
          final: "ـط"
        },
        vowels: {
          fatha: "طَ",
          kasra: "طِ",
          damma: "طُ"
        },
        exampleWord: "طَيْر",
        exampleTranslit: "Tayr",
        exampleFr: "Oiseau",
        illustrationId: "bird",
        tracePoints: [
          {
            x: 34,
            y: 64
          },
          {
            x: 56,
            y: 50
          },
          {
            x: 74,
            y: 60
          },
          {
            x: 44,
            y: 68
          },
          {
            x: 46,
            y: 26
          }
        ]
      },
      {
        id: "dha_emph",
        order: 17,
        chapter: 17,
        letter: "ظ",
        nameFr: "Dhâ (grave)",
        arabicName: "ظَاء",
        phonetic: "dh (grave)",
        tipFr: "Comme Tâ, avec 1 petit point juste à côté du mât.",
        forms: {
          initial: "ظـ",
          medial: "ـظـ",
          final: "ـظ"
        },
        vowels: {
          fatha: "ظَ",
          kasra: "ظِ",
          damma: "ظُ"
        },
        exampleWord: "ظَرْف",
        exampleTranslit: "Zarf",
        exampleFr: "Carnet",
        illustrationId: "book",
        tracePoints: [
          {
            x: 34,
            y: 64
          },
          {
            x: 56,
            y: 50
          },
          {
            x: 74,
            y: 60
          },
          {
            x: 44,
            y: 68
          },
          {
            x: 46,
            y: 26
          }
        ],
        traceDots: [
          {
            x: 66,
            y: 34
          }
        ]
      },
      {
        id: "ayn",
        order: 18,
        chapter: 18,
        letter: "ع",
        nameFr: "‘Ayn",
        arabicName: "عَيْن",
        phonetic: "‘a (gorge)",
        tipFr: "Une petite demi-lune en haut posée sur une grande demi-lune en bas.",
        forms: {
          initial: "عـ",
          medial: "ـعـ",
          final: "ـع"
        },
        vowels: {
          fatha: "عَ",
          kasra: "عِ",
          damma: "عُ"
        },
        exampleWord: "عَسَل",
        exampleTranslit: "‘Asal",
        exampleFr: "Miel doré",
        illustrationId: "star",
        tracePoints: [
          {
            x: 62,
            y: 28
          },
          {
            x: 42,
            y: 34
          },
          {
            x: 58,
            y: 48
          },
          {
            x: 36,
            y: 62
          },
          {
            x: 42,
            y: 80
          },
          {
            x: 68,
            y: 78
          }
        ]
      },
      {
        id: "ghayn",
        order: 19,
        chapter: 19,
        letter: "غ",
        nameFr: "Ghayn",
        arabicName: "غَيْن",
        phonetic: "gh (r grasseyé)",
        tipFr: "Comme ‘Ayn, avec 1 point tout en haut.",
        forms: {
          initial: "غـ",
          medial: "ـغـ",
          final: "ـغ"
        },
        vowels: {
          fatha: "غَ",
          kasra: "غِ",
          damma: "غُ"
        },
        exampleWord: "غَابَة",
        exampleTranslit: "Ghâba",
        exampleFr: "Forêt",
        illustrationId: "tree",
        tracePoints: [
          {
            x: 62,
            y: 30
          },
          {
            x: 42,
            y: 36
          },
          {
            x: 58,
            y: 50
          },
          {
            x: 36,
            y: 64
          },
          {
            x: 42,
            y: 82
          },
          {
            x: 68,
            y: 80
          }
        ],
        traceDots: [
          {
            x: 52,
            y: 18
          }
        ]
      },
      {
        id: "fa",
        order: 20,
        chapter: 20,
        letter: "ف",
        nameFr: "Fâ",
        arabicName: "فَاء",
        phonetic: "f",
        tipFr: "Une petite tête ronde à droite, suivie d’un bateau à 1 point en haut.",
        forms: {
          initial: "فـ",
          medial: "ـفـ",
          final: "ـف"
        },
        vowels: {
          fatha: "فَ",
          kasra: "فِ",
          damma: "فُ"
        },
        exampleWord: "فَانُوس",
        exampleTranslit: "Fânûs",
        exampleFr: "Lanterne",
        illustrationId: "lantern",
        tracePoints: [
          {
            x: 70,
            y: 44
          },
          {
            x: 78,
            y: 54
          },
          {
            x: 74,
            y: 66
          },
          {
            x: 48,
            y: 68
          },
          {
            x: 24,
            y: 64
          },
          {
            x: 22,
            y: 50
          }
        ],
        traceDots: [
          {
            x: 70,
            y: 28
          }
        ]
      },
      {
        id: "qaf",
        order: 21,
        chapter: 21,
        letter: "ق",
        nameFr: "Qâf",
        arabicName: "قَاف",
        phonetic: "q (profond)",
        tipFr: "Tête ronde avec un bol plus rond et 2 points au-dessus.",
        forms: {
          initial: "قـ",
          medial: "ـقـ",
          final: "ـق"
        },
        vowels: {
          fatha: "قَ",
          kasra: "قِ",
          damma: "قُ"
        },
        exampleWord: "قَمَر",
        exampleTranslit: "Qamar",
        exampleFr: "Lune",
        illustrationId: "moon",
        tracePoints: [
          {
            x: 68,
            y: 40
          },
          {
            x: 74,
            y: 52
          },
          {
            x: 66,
            y: 74
          },
          {
            x: 40,
            y: 78
          },
          {
            x: 26,
            y: 62
          }
        ],
        traceDots: [
          {
            x: 62,
            y: 24
          },
          {
            x: 76,
            y: 24
          }
        ]
      },
      {
        id: "kaf",
        order: 22,
        chapter: 22,
        letter: "ك",
        nameFr: "Kâf",
        arabicName: "كَاف",
        phonetic: "k",
        tipFr: "Un grand L tourné vers la gauche, avec une mini-vague à l’intérieur.",
        forms: {
          initial: "كـ",
          medial: "ـكـ",
          final: "ـك"
        },
        vowels: {
          fatha: "كَ",
          kasra: "كِ",
          damma: "كُ"
        },
        exampleWord: "كِتَاب",
        exampleTranslit: "Kitâb",
        exampleFr: "Livre",
        illustrationId: "book",
        tracePoints: [
          {
            x: 72,
            y: 26
          },
          {
            x: 72,
            y: 48
          },
          {
            x: 72,
            y: 68
          },
          {
            x: 48,
            y: 72
          },
          {
            x: 26,
            y: 68
          }
        ]
      },
      {
        id: "lam",
        order: 23,
        chapter: 23,
        letter: "ل",
        nameFr: "Lâm",
        arabicName: "لَام",
        phonetic: "l",
        tipFr: "Un grand hameçon élégant qui plonge en courbe.",
        forms: {
          initial: "لـ",
          medial: "ـلـ",
          final: "ـل"
        },
        vowels: {
          fatha: "لَ",
          kasra: "لِ",
          damma: "لُ"
        },
        exampleWord: "لَيْمُون",
        exampleTranslit: "Laymûn",
        exampleFr: "Citron / Fruit",
        illustrationId: "tree",
        tracePoints: [
          {
            x: 66,
            y: 22
          },
          {
            x: 66,
            y: 46
          },
          {
            x: 64,
            y: 70
          },
          {
            x: 46,
            y: 80
          },
          {
            x: 30,
            y: 68
          }
        ]
      },
      {
        id: "mim",
        order: 24,
        chapter: 24,
        letter: "م",
        nameFr: "Mîm",
        arabicName: "مِيم",
        phonetic: "m",
        tipFr: "Une petite boucle qui descend tout droit comme une queue de cerf-volant.",
        forms: {
          initial: "مـ",
          medial: "ـمـ",
          final: "ـم"
        },
        vowels: {
          fatha: "مَ",
          kasra: "مِ",
          damma: "مُ"
        },
        exampleWord: "مَلِك",
        exampleTranslit: "Malik",
        exampleFr: "Roi (couronne)",
        illustrationId: "crown",
        tracePoints: [
          {
            x: 58,
            y: 38
          },
          {
            x: 68,
            y: 48
          },
          {
            x: 52,
            y: 54
          },
          {
            x: 40,
            y: 64
          },
          {
            x: 40,
            y: 84
          }
        ]
      },
      {
        id: "nun",
        order: 25,
        chapter: 25,
        letter: "ن",
        nameFr: "Nûn",
        arabicName: "نُون",
        phonetic: "n",
        tipFr: "Un bol bien rond rempli d’une seule perle au milieu.",
        forms: {
          initial: "نـ",
          medial: "ـنـ",
          final: "ـن"
        },
        vowels: {
          fatha: "نَ",
          kasra: "نِ",
          damma: "نُ"
        },
        exampleWord: "نَجْم",
        exampleTranslit: "Najm",
        exampleFr: "Étoile",
        illustrationId: "star",
        tracePoints: [
          {
            x: 74,
            y: 42
          },
          {
            x: 72,
            y: 66
          },
          {
            x: 50,
            y: 76
          },
          {
            x: 28,
            y: 66
          },
          {
            x: 26,
            y: 44
          }
        ],
        traceDots: [
          {
            x: 50,
            y: 46
          }
        ]
      },
      {
        id: "ha_round",
        order: 26,
        chapter: 26,
        letter: "ه",
        nameFr: "Hâ (doux)",
        arabicName: "هَاء",
        phonetic: "h (doux)",
        tipFr: "Un joli ruban en goutte d’eau sans point.",
        forms: {
          initial: "هـ",
          medial: "ـهـ",
          final: "ـه"
        },
        vowels: {
          fatha: "هَ",
          kasra: "هِ",
          damma: "هُ"
        },
        exampleWord: "هِلَال",
        exampleTranslit: "Hilâl",
        exampleFr: "Croissant de lune",
        illustrationId: "moon",
        tracePoints: [
          {
            x: 46,
            y: 32
          },
          {
            x: 66,
            y: 46
          },
          {
            x: 64,
            y: 68
          },
          {
            x: 42,
            y: 68
          },
          {
            x: 42,
            y: 48
          }
        ]
      },
      {
        id: "waw",
        order: 27,
        chapter: 27,
        letter: "و",
        nameFr: "Wâw",
        arabicName: "وَاو",
        phonetic: "w / ou",
        tipFr: "Une tête ronde posée sur un toboggan incliné.",
        forms: {
          initial: "و",
          medial: "ـو",
          final: "ـو"
        },
        vowels: {
          fatha: "وَ",
          kasra: "وِ",
          damma: "وُ"
        },
        exampleWord: "وَرْد",
        exampleTranslit: "Ward",
        exampleFr: "Rose",
        illustrationId: "rose",
        tracePoints: [
          {
            x: 56,
            y: 34
          },
          {
            x: 66,
            y: 44
          },
          {
            x: 56,
            y: 56
          },
          {
            x: 48,
            y: 70
          },
          {
            x: 30,
            y: 80
          }
        ]
      },
      {
        id: "ya",
        order: 28,
        chapter: 28,
        letter: "ي",
        nameFr: "Yâ",
        arabicName: "يَاء",
        phonetic: "y / î",
        tipFr: "Un canard qui nage avec 2 petits points sous le ventre.",
        forms: {
          initial: "يـ",
          medial: "ـيـ",
          final: "ـي"
        },
        vowels: {
          fatha: "يَ",
          kasra: "يِ",
          damma: "يُ"
        },
        exampleWord: "يَاسَمِين",
        exampleTranslit: "Yâsamîn",
        exampleFr: "Jasmin",
        illustrationId: "rose",
        tracePoints: [
          {
            x: 66,
            y: 36
          },
          {
            x: 48,
            y: 44
          },
          {
            x: 68,
            y: 58
          },
          {
            x: 54,
            y: 74
          },
          {
            x: 26,
            y: 72
          },
          {
            x: 24,
            y: 54
          }
        ],
        traceDots: [
          {
            x: 42,
            y: 86
          },
          {
            x: 58,
            y: 86
          }
        ]
      }
    ]
  };

  // ../../src/curriculum/resources/ar/word-challenges.json
  var word_challenges_default = {
    schemaVersion: 1,
    languageId: "ar",
    items: [
      {
        id: "w_asad",
        arabicWord: "أَسَد",
        letters: [
          "أ",
          "س",
          "د"
        ],
        translit: "Asad",
        french: "Lion",
        category: "Animaux",
        illustrationId: "lion",
        difficulty: 1
      },
      {
        id: "w_qamar",
        arabicWord: "قَمَر",
        letters: [
          "ق",
          "م",
          "ر"
        ],
        translit: "Qamar",
        french: "Lune",
        category: "Nature",
        illustrationId: "moon",
        difficulty: 1
      },
      {
        id: "w_shams",
        arabicWord: "شَمْس",
        letters: [
          "ش",
          "م",
          "س"
        ],
        translit: "Shams",
        french: "Soleil",
        category: "Nature",
        illustrationId: "sun",
        difficulty: 1
      },
      {
        id: "w_bayt",
        arabicWord: "بَيْت",
        letters: [
          "ب",
          "ي",
          "ت"
        ],
        translit: "Bayt",
        french: "Maison",
        category: "Objets",
        illustrationId: "house",
        difficulty: 1
      },
      {
        id: "w_samak",
        arabicWord: "سَمَك",
        letters: [
          "س",
          "م",
          "ك"
        ],
        translit: "Samak",
        french: "Poisson",
        category: "Animaux",
        illustrationId: "fish",
        difficulty: 1
      },
      {
        id: "w_jamal",
        arabicWord: "جَمَل",
        letters: [
          "ج",
          "م",
          "ل"
        ],
        translit: "Jamal",
        french: "Chameau",
        category: "Animaux",
        illustrationId: "camel",
        difficulty: 1
      },
      {
        id: "w_ward",
        arabicWord: "وَرْد",
        letters: [
          "و",
          "ر",
          "د"
        ],
        translit: "Ward",
        french: "Rose",
        category: "Nature",
        illustrationId: "rose",
        difficulty: 1
      },
      {
        id: "w_najm",
        arabicWord: "نَجْم",
        letters: [
          "ن",
          "ج",
          "م"
        ],
        translit: "Najm",
        french: "Étoile",
        category: "Nature",
        illustrationId: "star",
        difficulty: 1
      },
      {
        id: "w_jabal",
        arabicWord: "جَبَل",
        letters: [
          "ج",
          "ب",
          "ل"
        ],
        translit: "Jabal",
        french: "Montagne",
        category: "Nature",
        illustrationId: "mountain",
        difficulty: 2
      },
      {
        id: "w_kitab",
        arabicWord: "كِتَاب",
        letters: [
          "ك",
          "ت",
          "ا",
          "ب"
        ],
        translit: "Kitâb",
        french: "Livre",
        category: "Objets",
        illustrationId: "book",
        difficulty: 2
      },
      {
        id: "w_tayr",
        arabicWord: "طَيْر",
        letters: [
          "ط",
          "ي",
          "ر"
        ],
        translit: "Tayr",
        french: "Oiseau",
        category: "Animaux",
        illustrationId: "bird",
        difficulty: 2
      },
      {
        id: "w_malik",
        arabicWord: "مَلِك",
        letters: [
          "م",
          "ل",
          "ك"
        ],
        translit: "Malik",
        french: "Roi",
        category: "Objets",
        illustrationId: "crown",
        difficulty: 2
      }
    ]
  };

  // ../../src/curriculum/resources/ar/treasure-stickers.json
  var treasure_stickers_default = {
    schemaVersion: 1,
    languageId: "ar",
    items: [
      {
        id: "stk_fennec",
        title: "Fennec Éclaireur",
        arabicTitle: "ثَعْلَب",
        description: "Ton fidèle compagnon pour découvrir les premières lettres.",
        costStars: 0,
        category: "Compagnon",
        illustrationId: "fox"
      },
      {
        id: "stk_star",
        title: "Étoile d’Alif",
        arabicTitle: "نَجْمَة",
        description: "Brille pour les explorateurs qui maîtrisent leurs premiers sons.",
        costStars: 5,
        category: "Nature",
        illustrationId: "star"
      },
      {
        id: "stk_moon",
        title: "Croissant de Qamar",
        arabicTitle: "قَمَر",
        description: "Une douce lune qui éclaire les mots du soir.",
        costStars: 8,
        category: "Nature",
        illustrationId: "moon"
      },
      {
        id: "stk_lion",
        title: "Lionceau Courageux",
        arabicTitle: "أَسَد",
        description: "Symbole de bravoure dans la chasse aux lettres.",
        costStars: 12,
        category: "Compagnon",
        illustrationId: "lion"
      },
      {
        id: "stk_lantern",
        title: "Lanterne Magique",
        arabicTitle: "فَانُوس",
        description: "Illumine ton ardoise lors des tracés de calligraphie.",
        costStars: 15,
        category: "Sagesse",
        illustrationId: "lantern"
      },
      {
        id: "stk_camel",
        title: "Caravane des Sables",
        arabicTitle: "جَمَل",
        description: "Traverse les dunes avec régularité et patience.",
        costStars: 18,
        category: "Compagnon",
        illustrationId: "camel"
      },
      {
        id: "stk_book",
        title: "Grimoire des Voyelles",
        arabicTitle: "كِتَاب",
        description: "Célèbre la lecture fluide des mots complets.",
        costStars: 22,
        category: "Sagesse",
        illustrationId: "book"
      },
      {
        id: "stk_crown",
        title: "Couronne de Calligraphe",
        arabicTitle: "تَاج",
        description: "La plus haute récompense des maîtres de l’alphabet !",
        costStars: 30,
        category: "Sagesse",
        illustrationId: "crown"
      }
    ]
  };

  // ../../src/curriculum/resourceValidator.ts
  var PEDAGOGICAL_RESOURCE_SCHEMA_VERSION = 1;
  var ALLOWED_ILLUSTRATION_IDS = [
    "lion",
    "house",
    "apple",
    "fox",
    "camel",
    "moon",
    "sun",
    "fish",
    "star",
    "book",
    "rose",
    "bird",
    "mountain",
    "tree",
    "crown",
    "lantern"
  ];
  var ALLOWED_WORD_CHALLENGE_CATEGORIES = ["Animaux", "Nature", "Fruits", "Objets"];
  var ALLOWED_STICKER_CATEGORIES = ["Compagnon", "Nature", "Sagesse"];
  var ALLOWED_AUDIO_PHRASE_CATEGORIES = ["instruction", "encouragement"];
  var ILLUSTRATION_ID_SET = new Set(ALLOWED_ILLUSTRATION_IDS);
  var WORD_CHALLENGE_CATEGORY_SET = new Set(ALLOWED_WORD_CHALLENGE_CATEGORIES);
  var STICKER_CATEGORY_SET = new Set(ALLOWED_STICKER_CATEGORIES);
  var AUDIO_PHRASE_CATEGORY_SET = new Set(ALLOWED_AUDIO_PHRASE_CATEGORIES);
  var SAFE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
  var isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
  var isNonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;
  var isFiniteNumber = (v) => typeof v === "number" && Number.isFinite(v);
  var isSafeId = (v) => typeof v === "string" && SAFE_ID_PATTERN.test(v);
  function pushIssue(issues, resource, path, code, message) {
    issues.push({ resource, path, code, message });
  }
  function validateEnvelope(resource, raw, issues, requireLanguageId, expectedLanguageId) {
    if (!isRecord(raw)) {
      pushIssue(issues, resource, "$", "INVALID_ROOT", "La ressource JSON doit être un objet.");
      return null;
    }
    if (raw.schemaVersion !== PEDAGOGICAL_RESOURCE_SCHEMA_VERSION) {
      pushIssue(
        issues,
        resource,
        "$.schemaVersion",
        "INVALID_SCHEMA_VERSION",
        `schemaVersion attendu = ${PEDAGOGICAL_RESOURCE_SCHEMA_VERSION}, reçu = ${String(raw.schemaVersion)}.`
      );
    }
    if (requireLanguageId) {
      if (!isNonEmptyString(raw.languageId)) {
        pushIssue(issues, resource, "$.languageId", "MISSING_LANGUAGE_ID", "languageId doit être une chaîne non vide.");
      } else if (expectedLanguageId && raw.languageId !== expectedLanguageId) {
        pushIssue(
          issues,
          resource,
          "$.languageId",
          "UNEXPECTED_LANGUAGE_ID",
          `languageId attendu = "${expectedLanguageId}", reçu = "${raw.languageId}".`
        );
      }
    }
    return raw;
  }
  function checkUniqueSafeId(issues, resource, path, value, seen, invalidCode = "INVALID_ID", dupCode = "DUPLICATE_ID") {
    if (!isSafeId(value)) {
      pushIssue(issues, resource, path, invalidCode, `Identifiant invalide : "${String(value)}".`);
    } else if (seen.has(value)) {
      pushIssue(issues, resource, path, dupCode, `Identifiant dupliqué : "${value}".`);
    } else {
      seen.add(value);
    }
  }
  function checkRequiredStrings(issues, resource, basePath, entry, fields) {
    for (const field of fields) {
      if (!isNonEmptyString(entry[field])) {
        pushIssue(issues, resource, `${basePath}.${field}`, "MISSING_STRING", `Le champ "${field}" doit être une chaîne non vide.`);
      }
    }
  }
  function checkIllustrationId(issues, resource, path, value) {
    if (typeof value !== "string" || !ILLUSTRATION_ID_SET.has(value)) {
      pushIssue(issues, resource, path, "UNKNOWN_ILLUSTRATION_ID", `illustrationId inconnu : "${String(value)}".`);
    }
  }
  function checkLetterReference(issues, resource, path, value, validLetterIds) {
    if (!isSafeId(value)) {
      pushIssue(issues, resource, path, "INVALID_LETTER_ID", `letterId invalide : "${String(value)}".`);
    } else if (validLetterIds && !validLetterIds.has(value)) {
      pushIssue(issues, resource, path, "UNKNOWN_LETTER_ID", `letterId inconnu dans l'alphabet : "${value}".`);
    }
  }
  function validateTracePoints(resource, rawPoints, basePath, requireNonEmpty, issues) {
    if (!Array.isArray(rawPoints)) {
      pushIssue(issues, resource, basePath, "INVALID_TRACE_POINTS", `${basePath} doit être un tableau de points { x, y }.`);
      return [];
    }
    if (requireNonEmpty && rawPoints.length === 0) {
      pushIssue(issues, resource, basePath, "EMPTY_TRACE_POINTS", `${basePath} ne peut pas être vide.`);
      return [];
    }
    const points = [];
    rawPoints.forEach((pt, idx) => {
      const ptPath = `${basePath}[${idx}]`;
      if (!isRecord(pt) || !isFiniteNumber(pt.x) || !isFiniteNumber(pt.y)) {
        pushIssue(issues, resource, ptPath, "INVALID_TRACE_POINT", "Chaque point de tracé doit contenir des nombres finis x et y.");
      } else if (pt.x < 0 || pt.x > 100 || pt.y < 0 || pt.y > 100) {
        pushIssue(issues, resource, ptPath, "TRACE_POINT_OUT_OF_RANGE", `Point (${pt.x}, ${pt.y}) hors plage normalisée 0..100.`);
      } else {
        points.push({ x: pt.x, y: pt.y });
      }
    });
    return points;
  }
  function validateAlphabetResource(raw, options) {
    const resource = "alphabet";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, true, options == null ? void 0 : options.expectedLanguageId);
    if (!root) return { valid: false, issues };
    if (!Array.isArray(root.letters) || root.letters.length === 0) {
      pushIssue(issues, resource, "$.letters", "EMPTY_OR_INVALID_LETTERS", "letters doit être un tableau non vide.");
      return { valid: false, issues };
    }
    const seenIds = /* @__PURE__ */ new Set();
    const seenOrders = /* @__PURE__ */ new Set();
    const letters2 = [];
    root.letters.forEach((entry, idx) => {
      const p = `$.letters[${idx}]`;
      if (!isRecord(entry)) {
        pushIssue(issues, resource, p, "INVALID_ENTRY", "Chaque entrée de lettre doit être un objet.");
        return;
      }
      checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
      if (!Number.isInteger(entry.order) || entry.order < 1) {
        pushIssue(issues, resource, `${p}.order`, "INVALID_ORDER", "order doit être un entier strictement positif.");
      } else if (seenOrders.has(entry.order)) {
        pushIssue(issues, resource, `${p}.order`, "DUPLICATE_ORDER", `Rang order dupliqué : ${entry.order}.`);
      } else {
        seenOrders.add(entry.order);
      }
      if (!Number.isInteger(entry.chapter) || entry.chapter < 1) {
        pushIssue(issues, resource, `${p}.chapter`, "INVALID_CHAPTER", "chapter doit être un entier strictement positif.");
      }
      checkRequiredStrings(issues, resource, p, entry, [
        "letter",
        "nameFr",
        "arabicName",
        "phonetic",
        "tipFr",
        "exampleWord",
        "exampleTranslit",
        "exampleFr"
      ]);
      if (!isRecord(entry.forms) || !isNonEmptyString(entry.forms.initial) || !isNonEmptyString(entry.forms.medial) || !isNonEmptyString(entry.forms.final)) {
        pushIssue(issues, resource, `${p}.forms`, "INVALID_FORMS", "forms doit définir initial, medial et final.");
      }
      if (!isRecord(entry.vowels) || !isNonEmptyString(entry.vowels.fatha) || !isNonEmptyString(entry.vowels.kasra) || !isNonEmptyString(entry.vowels.damma)) {
        pushIssue(issues, resource, `${p}.vowels`, "INVALID_VOWELS", "vowels doit définir fatha, kasra et damma.");
      }
      checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);
      const tracePoints = validateTracePoints(resource, entry.tracePoints, `${p}.tracePoints`, true, issues);
      const traceDots = entry.traceDots !== void 0 ? validateTracePoints(resource, entry.traceDots, `${p}.traceDots`, false, issues) : void 0;
      if (issues.length === 0) {
        const forms = entry.forms;
        const vowels = entry.vowels;
        const item = {
          id: entry.id,
          order: entry.order,
          chapter: entry.chapter,
          letter: entry.letter,
          nameFr: entry.nameFr,
          arabicName: entry.arabicName,
          phonetic: entry.phonetic,
          tipFr: entry.tipFr,
          forms: { initial: forms.initial, medial: forms.medial, final: forms.final },
          vowels: { fatha: vowels.fatha, kasra: vowels.kasra, damma: vowels.damma },
          exampleWord: entry.exampleWord,
          exampleTranslit: entry.exampleTranslit,
          exampleFr: entry.exampleFr,
          illustrationId: entry.illustrationId,
          tracePoints
        };
        if (traceDots !== void 0) item.traceDots = traceDots;
        letters2.push(item);
      }
    });
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId, letters: letters2 },
      issues: []
    };
  }
  function validateWordChallengesResource(raw, options) {
    const resource = "word-challenges";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, true, options == null ? void 0 : options.expectedLanguageId);
    if (!root) return { valid: false, issues };
    if (!Array.isArray(root.items) || root.items.length === 0) {
      pushIssue(issues, resource, "$.items", "EMPTY_OR_INVALID_ITEMS", "items doit être un tableau non vide.");
      return { valid: false, issues };
    }
    const seenIds = /* @__PURE__ */ new Set();
    const items = [];
    root.items.forEach((entry, idx) => {
      const p = `$.items[${idx}]`;
      if (!isRecord(entry)) {
        pushIssue(issues, resource, p, "INVALID_ENTRY", "Chaque défi mot doit être un objet.");
        return;
      }
      checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
      checkRequiredStrings(issues, resource, p, entry, ["arabicWord", "translit", "french"]);
      if (!Array.isArray(entry.letters) || entry.letters.length === 0 || !entry.letters.every(isNonEmptyString)) {
        pushIssue(issues, resource, `${p}.letters`, "INVALID_LETTERS", "letters doit être un tableau non vide de lettres.");
      }
      if (typeof entry.category !== "string" || !WORD_CHALLENGE_CATEGORY_SET.has(entry.category)) {
        pushIssue(issues, resource, `${p}.category`, "INVALID_CATEGORY", `Catégorie inconnue : "${String(entry.category)}".`);
      }
      checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);
      if (entry.difficulty !== 1 && entry.difficulty !== 2) {
        pushIssue(issues, resource, `${p}.difficulty`, "INVALID_DIFFICULTY", `difficulty doit valoir 1 ou 2, reçu : ${String(entry.difficulty)}.`);
      }
      if (issues.length === 0) {
        items.push({
          id: entry.id,
          arabicWord: entry.arabicWord,
          letters: [...entry.letters],
          translit: entry.translit,
          french: entry.french,
          category: entry.category,
          illustrationId: entry.illustrationId,
          difficulty: entry.difficulty
        });
      }
    });
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId, items },
      issues: []
    };
  }
  function validateTreasureStickersResource(raw, options) {
    const resource = "treasure-stickers";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, true, options == null ? void 0 : options.expectedLanguageId);
    if (!root) return { valid: false, issues };
    if (!Array.isArray(root.items) || root.items.length === 0) {
      pushIssue(issues, resource, "$.items", "EMPTY_OR_INVALID_ITEMS", "items doit être un tableau non vide.");
      return { valid: false, issues };
    }
    const seenIds = /* @__PURE__ */ new Set();
    const items = [];
    root.items.forEach((entry, idx) => {
      const p = `$.items[${idx}]`;
      if (!isRecord(entry)) {
        pushIssue(issues, resource, p, "INVALID_ENTRY", "Chaque autocollant doit être un objet.");
        return;
      }
      checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
      checkRequiredStrings(issues, resource, p, entry, ["title", "arabicTitle", "description"]);
      if (!Number.isInteger(entry.costStars) || entry.costStars < 0) {
        pushIssue(issues, resource, `${p}.costStars`, "INVALID_COST_STARS", "costStars doit être un entier positif ou nul.");
      }
      if (typeof entry.category !== "string" || !STICKER_CATEGORY_SET.has(entry.category)) {
        pushIssue(issues, resource, `${p}.category`, "INVALID_CATEGORY", `Catégorie inconnue : "${String(entry.category)}".`);
      }
      checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);
      if (issues.length === 0) {
        items.push({
          id: entry.id,
          title: entry.title,
          arabicTitle: entry.arabicTitle,
          description: entry.description,
          costStars: entry.costStars,
          category: entry.category,
          illustrationId: entry.illustrationId
        });
      }
    });
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId, items },
      issues: []
    };
  }
  function validateAnimalShapesResource(raw) {
    const resource = "animal-shapes";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, false);
    if (!root) return { valid: false, issues };
    if (!isNonEmptyString(root.viewBox)) {
      pushIssue(issues, resource, "$.viewBox", "MISSING_VIEWBOX", "viewBox doit être une chaîne non vide.");
    }
    if (!isRecord(root.shapes) || Object.keys(root.shapes).length === 0) {
      pushIssue(issues, resource, "$.shapes", "EMPTY_OR_INVALID_SHAPES", "shapes doit être un objet non vide.");
      return { valid: false, issues };
    }
    const shapes = {};
    for (const [shapeKey, rawGeom] of Object.entries(root.shapes)) {
      const p = `$.shapes.${shapeKey}`;
      if (!isSafeId(shapeKey)) {
        pushIssue(issues, resource, p, "INVALID_SHAPE_KEY", `Clé de forme invalide : "${shapeKey}".`);
        continue;
      }
      if (!isRecord(rawGeom)) {
        pushIssue(issues, resource, p, "INVALID_SHAPE_GEOMETRY", "Chaque géométrie de forme doit être un objet.");
        continue;
      }
      if (!Array.isArray(rawGeom.paths) || rawGeom.paths.length === 0 || !rawGeom.paths.every(isNonEmptyString)) {
        pushIssue(issues, resource, `${p}.paths`, "INVALID_PATHS", "paths doit être un tableau non vide de tracés SVG.");
      }
      let circles;
      if (rawGeom.circles !== void 0) {
        if (!Array.isArray(rawGeom.circles)) {
          pushIssue(issues, resource, `${p}.circles`, "INVALID_CIRCLES", "circles doit être un tableau.");
        } else {
          circles = [];
          rawGeom.circles.forEach((c2, idx) => {
            if (!isRecord(c2) || !isFiniteNumber(c2.cx) || !isFiniteNumber(c2.cy) || !isFiniteNumber(c2.r) || c2.r <= 0) {
              pushIssue(issues, resource, `${p}.circles[${idx}]`, "INVALID_CIRCLE", "Chaque cercle doit définir cx, cy et r > 0.");
            } else {
              circles.push({ cx: c2.cx, cy: c2.cy, r: c2.r });
            }
          });
        }
      }
      let ellipses;
      if (rawGeom.ellipses !== void 0) {
        if (!Array.isArray(rawGeom.ellipses)) {
          pushIssue(issues, resource, `${p}.ellipses`, "INVALID_ELLIPSES", "ellipses doit être un tableau.");
        } else {
          ellipses = [];
          rawGeom.ellipses.forEach((e, idx) => {
            if (!isRecord(e) || !isFiniteNumber(e.cx) || !isFiniteNumber(e.cy) || !isFiniteNumber(e.rx) || !isFiniteNumber(e.ry) || e.rx <= 0 || e.ry <= 0) {
              pushIssue(issues, resource, `${p}.ellipses[${idx}]`, "INVALID_ELLIPSE", "Chaque ellipse doit définir cx, cy, rx > 0 et ry > 0.");
            } else {
              ellipses.push({ cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry });
            }
          });
        }
      }
      if (issues.length === 0) {
        const geom = { paths: [...rawGeom.paths] };
        if (circles !== void 0) geom.circles = circles;
        if (ellipses !== void 0) geom.ellipses = ellipses;
        shapes[shapeKey] = geom;
      }
    }
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, viewBox: root.viewBox, shapes },
      issues: []
    };
  }
  function validateAnimalDrawingBankResource(raw, options) {
    const resource = "animal-drawing-bank";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, true, options == null ? void 0 : options.expectedLanguageId);
    if (!root) return { valid: false, issues };
    if (!Array.isArray(root.items) || root.items.length === 0) {
      pushIssue(issues, resource, "$.items", "EMPTY_OR_INVALID_ITEMS", "items doit être un tableau non vide.");
      return { valid: false, issues };
    }
    const seenIds = /* @__PURE__ */ new Set();
    const items = [];
    root.items.forEach((entry, idx) => {
      const p = `$.items[${idx}]`;
      if (!isRecord(entry)) {
        pushIssue(issues, resource, p, "INVALID_ENTRY", "Chaque modèle animal doit être un objet.");
        return;
      }
      checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
      checkLetterReference(issues, resource, `${p}.letterId`, entry.letterId, options == null ? void 0 : options.validLetterIds);
      checkRequiredStrings(issues, resource, p, entry, ["targetChar", "arabicWord", "translit", "french"]);
      if (typeof entry.startsWithLetter !== "boolean") {
        pushIssue(issues, resource, `${p}.startsWithLetter`, "INVALID_BOOLEAN", "startsWithLetter doit être un booléen.");
      }
      if (!isSafeId(entry.shape)) {
        pushIssue(issues, resource, `${p}.shape`, "INVALID_SHAPE_KEY", `shape invalide : "${String(entry.shape)}".`);
      } else if ((options == null ? void 0 : options.validShapeKeys) && !options.validShapeKeys.has(entry.shape)) {
        pushIssue(issues, resource, `${p}.shape`, "UNKNOWN_SHAPE_KEY", `shape inconnu dans animal-shapes.json : "${entry.shape}".`);
      }
      if (issues.length === 0) {
        items.push({
          id: entry.id,
          letterId: entry.letterId,
          targetChar: entry.targetChar,
          startsWithLetter: entry.startsWithLetter,
          arabicWord: entry.arabicWord,
          translit: entry.translit,
          french: entry.french,
          shape: entry.shape
        });
      }
    });
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId, items },
      issues: []
    };
  }
  function validateWordSlateBankResource(raw, options) {
    const resource = "word-slate-bank";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, true, options == null ? void 0 : options.expectedLanguageId);
    if (!root) return { valid: false, issues };
    if (!Array.isArray(root.items) || root.items.length === 0) {
      pushIssue(issues, resource, "$.items", "EMPTY_OR_INVALID_ITEMS", "items doit être un tableau non vide.");
      return { valid: false, issues };
    }
    const seenIds = /* @__PURE__ */ new Set();
    const items = [];
    root.items.forEach((entry, idx) => {
      const p = `$.items[${idx}]`;
      if (!isRecord(entry)) {
        pushIssue(issues, resource, p, "INVALID_ENTRY", "Chaque mot d’ardoise doit être un objet.");
        return;
      }
      checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
      checkLetterReference(issues, resource, `${p}.letterId`, entry.letterId, options == null ? void 0 : options.validLetterIds);
      checkRequiredStrings(issues, resource, p, entry, ["arabicWord", "translit", "french"]);
      if (typeof entry.beforeGap !== "string") {
        pushIssue(issues, resource, `${p}.beforeGap`, "INVALID_STRING", "beforeGap doit être une chaîne de caractères.");
      }
      if (typeof entry.afterGap !== "string") {
        pushIssue(issues, resource, `${p}.afterGap`, "INVALID_STRING", "afterGap doit être une chaîne de caractères.");
      }
      checkIllustrationId(issues, resource, `${p}.illustrationId`, entry.illustrationId);
      if (issues.length === 0) {
        items.push({
          id: entry.id,
          letterId: entry.letterId,
          arabicWord: entry.arabicWord,
          beforeGap: entry.beforeGap,
          afterGap: entry.afterGap,
          translit: entry.translit,
          french: entry.french,
          illustrationId: entry.illustrationId
        });
      }
    });
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId, items },
      issues: []
    };
  }
  function validateAudioPhrasesResource(raw, options) {
    const resource = "audio-phrases";
    const issues = [];
    const root = validateEnvelope(resource, raw, issues, true, options == null ? void 0 : options.expectedLanguageId);
    if (!root) return { valid: false, issues };
    if (!Array.isArray(root.phrases) || root.phrases.length === 0) {
      pushIssue(issues, resource, "$.phrases", "EMPTY_OR_INVALID_PHRASES", "phrases doit être un tableau non vide.");
      return { valid: false, issues };
    }
    const seenIds = /* @__PURE__ */ new Set();
    const phrases = [];
    const languageId = typeof root.languageId === "string" ? root.languageId : "";
    root.phrases.forEach((entry, idx) => {
      const p = `$.phrases[${idx}]`;
      if (!isRecord(entry)) {
        pushIssue(issues, resource, p, "INVALID_ENTRY", "Chaque phrase audio doit être un objet.");
        return;
      }
      checkUniqueSafeId(issues, resource, `${p}.id`, entry.id, seenIds);
      if (typeof entry.category !== "string" || !AUDIO_PHRASE_CATEGORY_SET.has(entry.category)) {
        pushIssue(issues, resource, `${p}.category`, "INVALID_CATEGORY", `Catégorie de phrase inconnue : "${String(entry.category)}".`);
      }
      if (!isNonEmptyString(entry.text)) {
        pushIssue(issues, resource, `${p}.text`, "MISSING_STRING", "text doit être une chaîne non vide.");
      }
      if ((options == null ? void 0 : options.hasManifestKey) && typeof entry.id === "string" && languageId.length > 0 && !options.hasManifestKey(`${languageId}:${entry.id}`)) {
        pushIssue(issues, resource, `${p}.id`, "MISSING_AUDIO_MANIFEST_ENTRY", `Clé audio absente du manifest : "${languageId}:${entry.id}".`);
      }
      if (issues.length === 0) {
        phrases.push({
          id: entry.id,
          category: entry.category,
          text: entry.text
        });
      }
    });
    if (issues.length > 0) return { valid: false, issues };
    return {
      valid: true,
      data: { schemaVersion: PEDAGOGICAL_RESOURCE_SCHEMA_VERSION, languageId: root.languageId, phrases },
      issues: []
    };
  }
  function assertValidResource(result2, resourceLabel) {
    if (result2.valid) return result2.data;
    const summary = result2.issues.slice(0, 5).map((issue) => `${issue.path} [${issue.code}] ${issue.message}`).join(" ; ");
    throw new Error(
      `[AlifResources] Ressource pédagogique invalide (${resourceLabel}, ${result2.issues.length} erreur(s)) : ${summary}`
    );
  }

  // ../../src/data/arabicCurriculum.ts
  var VALIDATED_ALPHABET = assertValidResource(
    validateAlphabetResource(alphabet_default, { expectedLanguageId: "ar" }),
    "src/curriculum/resources/ar/alphabet.json"
  );
  var VALIDATED_WORD_CHALLENGES = assertValidResource(
    validateWordChallengesResource(word_challenges_default, { expectedLanguageId: "ar" }),
    "src/curriculum/resources/ar/word-challenges.json"
  );
  var VALIDATED_TREASURE_STICKERS = assertValidResource(
    validateTreasureStickersResource(treasure_stickers_default, { expectedLanguageId: "ar" }),
    "src/curriculum/resources/ar/treasure-stickers.json"
  );
  var ARABIC_LETTERS = VALIDATED_ALPHABET.letters;
  var CHAPTERS = ARABIC_LETTERS.map((item) => ({
    id: item.order,
    letterId: item.id,
    letter: item.letter,
    nameFr: item.nameFr,
    title: `Chapitre ${item.order} : ${item.nameFr} (${item.letter})`,
    range: `${item.nameFr} · [${item.phonetic}]`
  }));
  var WORD_CHALLENGES = VALIDATED_WORD_CHALLENGES.items;
  var TREASURE_STICKERS = VALIDATED_TREASURE_STICKERS.items;

  // ../../src/curriculum/resources/shared/animal-shapes.json
  var animal_shapes_default = {
    schemaVersion: 1,
    viewBox: "0 0 210 297",
    shapes: {
      lion: {
        paths: [
          "M 105 32 C 122 20, 145 26, 152 44 C 170 46, 182 66, 174 84 C 186 100, 180 124, 162 132 C 160 150, 142 162, 124 156 C 114 168, 96 168, 86 156 C 68 162, 50 150, 48 132 C 30 124, 24 100, 36 84 C 28 66, 40 46, 58 44 C 65 26, 88 20, 105 32 Z",
          "M 97 104 L 113 104 L 105 113 Z",
          "M 105 113 L 105 122",
          "M 90 122 Q 105 133 120 122",
          "M 64 154 C 52 185, 50 225, 58 256 L 84 256 L 86 218 L 124 218 L 126 256 L 152 256 C 160 225, 158 185, 146 154",
          "M 155 218 C 184 212, 192 175, 178 158"
        ],
        circles: [
          {
            cx: 105,
            cy: 96,
            r: 44
          },
          {
            cx: 70,
            cy: 56,
            r: 11
          },
          {
            cx: 140,
            cy: 56,
            r: 11
          },
          {
            cx: 88,
            cy: 86,
            r: 6
          },
          {
            cx: 122,
            cy: 86,
            r: 6
          },
          {
            cx: 176,
            cy: 150,
            r: 11
          }
        ]
      },
      rabbit: {
        paths: [
          "M 82 92 C 62 28, 88 20, 96 86",
          "M 114 86 C 122 20, 148 28, 128 92",
          "M 72 96 C 54 114, 58 148, 86 156",
          "M 138 96 C 156 114, 152 148, 124 156",
          "M 82 92 Q 105 84 128 92",
          "M 99 130 L 111 130 L 105 136 Z",
          "M 94 142 Q 105 150 116 142",
          "M 52 126 L 74 130 M 52 138 L 74 136",
          "M 158 126 L 136 130 M 158 138 L 136 136",
          "M 76 156 C 54 184, 52 230, 68 256 L 142 256 C 158 230, 156 184, 134 156",
          "M 76 256 C 64 268, 92 270, 96 256",
          "M 114 256 C 118 270, 146 268, 134 256"
        ],
        circles: [
          {
            cx: 90,
            cy: 116,
            r: 6
          },
          {
            cx: 120,
            cy: 116,
            r: 6
          },
          {
            cx: 156,
            cy: 230,
            r: 14
          }
        ],
        ellipses: [
          {
            cx: 105,
            cy: 206,
            rx: 24,
            ry: 32
          }
        ]
      },
      octopus: {
        paths: [
          "M 50 138 C 40 62, 72 30, 105 30 C 138 30, 170 62, 160 138",
          "M 88 120 Q 105 135 122 120",
          "M 50 138 C 28 164, 24 218, 42 246 C 52 260, 64 240, 62 218 C 60 194, 68 176, 74 164",
          "M 74 164 C 66 202, 66 246, 80 264 C 90 272, 96 252, 92 222 C 90 198, 92 178, 96 168",
          "M 96 168 C 96 202, 100 246, 105 266 C 112 266, 114 202, 114 168",
          "M 114 168 C 118 178, 120 198, 118 222 C 114 252, 120 272, 130 264 C 144 246, 144 202, 136 164",
          "M 136 164 C 142 176, 150 194, 148 218 C 146 240, 158 260, 168 246 C 186 218, 182 164, 160 138"
        ],
        circles: [
          {
            cx: 84,
            cy: 96,
            r: 9
          },
          {
            cx: 126,
            cy: 96,
            r: 9
          },
          {
            cx: 42,
            cy: 230,
            r: 5
          },
          {
            cx: 168,
            cy: 230,
            r: 5
          }
        ]
      },
      cow: {
        paths: [
          "M 68 58 C 52 38, 66 26, 78 48",
          "M 142 58 C 158 38, 144 26, 132 48",
          "M 56 70 C 30 64, 28 84, 52 90",
          "M 154 70 C 180 64, 182 84, 158 90",
          "M 64 56 Q 105 42 146 56 L 154 106 Q 105 148 56 106 Z",
          "M 62 104 Q 105 94 148 104",
          "M 90 124 Q 105 134 120 124",
          "M 58 142 C 34 156, 34 214, 50 228 L 54 266 L 78 266 L 80 230 L 130 230 L 132 266 L 156 266 L 160 228 C 176 214, 176 156, 152 142",
          "M 168 184 C 188 190, 190 224, 182 242"
        ],
        circles: [
          {
            cx: 84,
            cy: 82,
            r: 6
          },
          {
            cx: 126,
            cy: 82,
            r: 6
          },
          {
            cx: 88,
            cy: 114,
            r: 4
          },
          {
            cx: 122,
            cy: 114,
            r: 4
          }
        ],
        ellipses: [
          {
            cx: 84,
            cy: 184,
            rx: 18,
            ry: 14
          },
          {
            cx: 132,
            cy: 174,
            rx: 14,
            ry: 18
          }
        ]
      },
      duck: {
        paths: [
          "M 124 62 C 136 32, 82 26, 68 58 C 60 76, 70 96, 82 110",
          "M 124 66 L 164 72 C 170 78, 164 88, 126 88",
          "M 82 110 C 44 128, 34 176, 52 212 C 74 246, 148 244, 176 196 C 186 176, 184 154, 166 154 C 154 154, 146 164, 134 154 C 120 140, 118 110, 124 88",
          "M 78 164 C 102 150, 144 158, 146 184 C 146 206, 102 212, 78 190 Z",
          "M 94 234 L 94 264 L 74 268 M 94 264 L 106 268",
          "M 128 234 L 128 264 L 112 268 M 128 264 L 142 268"
        ],
        circles: [
          {
            cx: 104,
            cy: 58,
            r: 6
          }
        ]
      },
      owl: {
        paths: [
          "M 54 52 L 44 28 L 76 44 Q 105 34 134 44 L 166 28 L 156 52",
          "M 54 52 C 30 98, 34 196, 64 236 C 84 260, 126 260, 146 236 C 176 196, 180 98, 156 52",
          "M 97 104 L 113 104 L 105 122 Z",
          "M 60 156 C 42 184, 48 214, 68 224",
          "M 150 156 C 168 184, 162 214, 142 224",
          "M 74 160 Q 105 144 136 160 C 142 204, 128 238, 105 238 C 82 238, 68 204, 74 160",
          "M 82 252 L 82 268 M 72 268 L 92 268",
          "M 128 252 L 128 268 M 118 268 L 138 268",
          "M 32 268 L 178 268"
        ],
        circles: [
          {
            cx: 80,
            cy: 88,
            r: 22
          },
          {
            cx: 130,
            cy: 88,
            r: 22
          },
          {
            cx: 80,
            cy: 88,
            r: 8
          },
          {
            cx: 130,
            cy: 88,
            r: 8
          }
        ]
      },
      crocodile: {
        paths: [
          "M 26 118 C 24 98, 46 92, 84 96 C 92 78, 114 78, 120 96 C 154 96, 178 122, 178 158 C 178 204, 150 236, 104 246 C 60 256, 32 232, 34 206 C 36 184, 72 198, 104 204",
          "M 26 118 L 88 120 L 98 112",
          "M 36 118 L 42 128 L 48 119 L 56 128 L 62 119 L 70 128 L 76 119",
          "M 134 98 L 146 86 L 154 106 L 170 100 L 170 120 L 186 124 L 178 140",
          "M 72 142 L 54 164 L 78 168",
          "M 142 198 L 166 218 L 142 226"
        ],
        circles: [
          {
            cx: 102,
            cy: 92,
            r: 7
          },
          {
            cx: 40,
            cy: 106,
            r: 3
          }
        ]
      },
      whale: {
        paths: [
          "M 30 166 C 28 96, 86 68, 146 86 C 180 96, 188 134, 178 168 C 170 194, 146 214, 122 220 C 118 242, 138 258, 162 256 C 142 272, 112 268, 102 246 C 92 268, 62 272, 42 256 C 66 258, 86 242, 82 220 C 48 214, 32 192, 30 166 Z",
          "M 34 176 Q 90 198 158 178",
          "M 58 190 L 58 214 M 80 195 L 80 218 M 102 197 L 102 220",
          "M 34 156 Q 58 166 76 150",
          "M 105 70 C 102 44, 82 32, 68 42",
          "M 105 70 C 108 44, 128 32, 142 42"
        ],
        circles: [
          {
            cx: 64,
            cy: 126,
            r: 7
          }
        ]
      },
      fox: {
        paths: [
          "M 56 76 L 44 30 L 84 54",
          "M 154 76 L 166 30 L 126 54",
          "M 84 54 Q 105 46 126 54",
          "M 56 76 C 42 100, 62 128, 105 142 C 148 128, 168 100, 154 76",
          "M 54 102 Q 80 108 105 140 Q 130 108 156 102",
          "M 78 136 C 58 168, 56 220, 68 258 L 94 258 L 96 210 L 114 210 L 116 258 L 142 258 C 152 220, 150 168, 132 136",
          "M 142 232 C 186 226, 196 164, 168 142 C 154 160, 148 194, 146 218"
        ],
        circles: [
          {
            cx: 84,
            cy: 90,
            r: 6
          },
          {
            cx: 126,
            cy: 90,
            r: 6
          },
          {
            cx: 105,
            cy: 138,
            r: 6
          }
        ]
      },
      snake: {
        paths: [
          "M 105 42 C 138 42, 148 76, 118 88 C 72 104, 48 134, 86 158 C 134 186, 168 194, 142 228 C 118 258, 58 262, 40 242",
          "M 105 42 C 74 42, 68 72, 92 84 C 46 102, 26 144, 68 174 C 114 206, 136 206, 118 228 C 102 246, 56 244, 40 242",
          "M 136 62 L 154 62 M 154 62 L 162 56 M 154 62 L 162 68"
        ],
        circles: [
          {
            cx: 114,
            cy: 56,
            r: 6
          },
          {
            cx: 92,
            cy: 62,
            r: 5
          }
        ]
      },
      camel: {
        paths: [
          "M 34 86 C 24 88, 24 106, 42 106 L 56 106 C 58 142, 54 180, 68 198",
          "M 34 86 C 36 68, 54 64, 64 74 C 72 64, 82 70, 76 86 C 72 118, 72 150, 88 156",
          "M 88 156 C 100 100, 142 100, 154 156 C 172 162, 178 182, 172 204",
          "M 172 184 L 186 218",
          "M 68 198 L 68 264 L 84 264 L 84 206",
          "M 92 206 L 92 264 L 108 264 L 108 208",
          "M 126 208 L 126 264 L 142 264 L 142 206",
          "M 150 204 L 150 264 L 166 264 L 166 198"
        ],
        circles: [
          {
            cx: 52,
            cy: 82,
            r: 5
          }
        ]
      },
      chicken: {
        paths: [
          "M 78 60 C 78 40, 94 40, 94 56 C 98 38, 114 42, 112 58",
          "M 78 60 C 62 66, 62 96, 74 114 C 46 138, 46 198, 86 214 L 138 214 C 174 200, 178 142, 158 114 C 150 132, 134 136, 122 126 C 118 102, 120 74, 112 58",
          "M 64 82 L 44 88 L 64 96",
          "M 86 144 C 112 134, 142 150, 136 178 C 128 196, 90 194, 82 168 Z",
          "M 94 214 L 94 260 M 80 264 L 106 264",
          "M 128 214 L 128 260 M 114 264 L 140 264"
        ],
        circles: [
          {
            cx: 82,
            cy: 78,
            r: 5
          }
        ]
      },
      horse: {
        paths: [
          "M 62 56 L 60 32 L 78 50 L 94 34 L 94 58",
          "M 62 56 L 34 94 C 30 108, 44 120, 60 112 L 80 96",
          "M 94 58 C 114 78, 116 110, 108 134 L 154 134 C 174 134, 180 160, 174 190",
          "M 80 96 L 74 148 C 66 164, 68 186, 78 196 L 158 196",
          "M 78 196 L 74 264 L 90 264 L 94 196",
          "M 102 196 L 102 264 L 116 264 L 116 196",
          "M 136 196 L 136 264 L 150 264 L 150 196",
          "M 158 194 L 160 264 L 174 264 L 174 190",
          "M 174 146 C 194 156, 196 198, 184 224"
        ],
        circles: [
          {
            cx: 66,
            cy: 72,
            r: 5
          }
        ]
      },
      sheep: {
        paths: [
          "M 72 68 C 72 44, 104 38, 120 56 C 144 46, 172 68, 162 96 C 186 114, 182 152, 160 166 C 166 196, 138 220, 108 212 C 80 226, 46 206, 50 176 C 28 158, 30 118, 52 102 C 44 82, 58 64, 72 68 Z",
          "M 68 112 C 46 106, 42 122, 62 128",
          "M 116 112 C 138 106, 142 122, 122 128",
          "M 82 146 Q 92 154 102 146",
          "M 68 210 L 68 264 L 82 264 L 82 214",
          "M 94 214 L 94 264 L 108 264 L 108 212",
          "M 124 212 L 124 264 L 138 264 L 138 208",
          "M 148 202 L 148 264 L 160 264 L 160 194"
        ],
        circles: [
          {
            cx: 82,
            cy: 124,
            r: 5
          },
          {
            cx: 102,
            cy: 124,
            r: 5
          }
        ],
        ellipses: [
          {
            cx: 92,
            cy: 130,
            rx: 24,
            ry: 30
          }
        ]
      },
      ladybug: {
        paths: [
          "M 88 64 C 78 36, 62 34, 58 46",
          "M 122 64 C 132 36, 148 34, 152 46",
          "M 68 92 C 74 60, 136 60, 142 92",
          "M 105 92 L 105 248",
          "M 52 126 L 26 114",
          "M 42 168 L 18 168",
          "M 50 212 L 26 226",
          "M 158 126 L 184 114",
          "M 168 168 L 192 168",
          "M 160 212 L 184 226"
        ],
        circles: [
          {
            cx: 105,
            cy: 170,
            r: 78
          },
          {
            cx: 74,
            cy: 138,
            r: 13
          },
          {
            cx: 136,
            cy: 138,
            r: 13
          },
          {
            cx: 68,
            cy: 184,
            r: 14
          },
          {
            cx: 142,
            cy: 184,
            r: 14
          },
          {
            cx: 82,
            cy: 222,
            r: 10
          },
          {
            cx: 128,
            cy: 222,
            r: 10
          },
          {
            cx: 90,
            cy: 78,
            r: 4
          },
          {
            cx: 120,
            cy: 78,
            r: 4
          }
        ]
      },
      bear: {
        paths: [
          "M 56 62 C 36 42, 62 22, 82 44",
          "M 154 62 C 174 42, 148 22, 128 44",
          "M 98 98 L 112 98 L 105 106 Z",
          "M 94 112 Q 105 120 116 112",
          "M 64 134 C 34 150, 32 196, 56 206",
          "M 146 134 C 176 150, 178 196, 154 206",
          "M 58 156 C 46 196, 52 246, 80 258 L 130 258 C 158 246, 164 196, 152 156"
        ],
        circles: [
          {
            cx: 105,
            cy: 90,
            r: 46
          },
          {
            cx: 86,
            cy: 80,
            r: 5
          },
          {
            cx: 124,
            cy: 80,
            r: 5
          },
          {
            cx: 68,
            cy: 252,
            r: 18
          },
          {
            cx: 142,
            cy: 252,
            r: 18
          }
        ],
        ellipses: [
          {
            cx: 105,
            cy: 106,
            rx: 18,
            ry: 14
          },
          {
            cx: 105,
            cy: 194,
            rx: 30,
            ry: 38
          }
        ]
      },
      rooster: {
        paths: [
          "M 64 56 C 58 30, 76 28, 78 48 C 84 26, 104 28, 102 52 C 110 34, 124 42, 114 60",
          "M 54 76 L 34 82 L 54 90",
          "M 58 92 C 52 108, 66 112, 68 96",
          "M 64 56 C 48 68, 52 94, 68 112 C 46 140, 50 198, 90 212 L 134 212 C 156 200, 164 172, 152 146 C 176 112, 190 78, 174 56 C 164 78, 150 96, 138 118 C 154 88, 160 58, 146 44 C 138 70, 128 96, 120 120",
          "M 94 212 L 94 262 M 80 264 L 108 264",
          "M 126 212 L 126 262 M 112 264 L 140 264"
        ],
        circles: [
          {
            cx: 72,
            cy: 74,
            r: 5
          }
        ]
      },
      dolphin: {
        paths: [
          "M 34 198 C 40 112, 92 64, 144 96 C 170 112, 184 146, 188 158 L 166 156 C 152 178, 128 148, 92 162 C 70 170, 58 196, 56 226 C 72 238, 80 254, 64 264 C 50 254, 42 246, 36 254 C 24 242, 26 220, 34 198 Z",
          "M 96 86 C 102 52, 126 48, 124 88",
          "M 114 152 C 106 184, 122 196, 132 164"
        ],
        circles: [
          {
            cx: 158,
            cy: 130,
            r: 5
          }
        ]
      },
      wolf: {
        paths: [
          "M 56 74 L 46 28 L 84 54 L 126 54 L 164 28 L 154 74",
          "M 56 74 C 42 100, 62 128, 105 142 C 148 128, 168 100, 154 74",
          "M 78 136 C 58 170, 58 220, 70 258 L 94 258 L 96 206 L 114 206 L 116 258 L 140 258 C 152 220, 152 170, 132 136",
          "M 142 224 C 178 214, 192 170, 174 134 C 156 154, 148 184, 146 212",
          "M 92 122 Q 105 130 118 122"
        ],
        circles: [
          {
            cx: 84,
            cy: 88,
            r: 5
          },
          {
            cx: 126,
            cy: 88,
            r: 5
          },
          {
            cx: 105,
            cy: 112,
            r: 6
          }
        ]
      },
      hedgehog: {
        paths: [
          "M 38 196 C 28 164, 34 134, 48 118 L 44 98 L 66 96 L 74 74 L 96 82 L 112 64 L 130 82 L 154 76 L 158 100 L 180 106 L 172 132 L 186 156 L 166 196 Z",
          "M 122 146 C 146 136, 186 156, 188 182 C 188 196, 156 198, 126 196",
          "M 64 196 L 64 226 L 82 226 L 82 196",
          "M 128 196 L 128 226 L 146 226 L 146 196"
        ],
        circles: [
          {
            cx: 150,
            cy: 164,
            r: 5
          },
          {
            cx: 186,
            cy: 180,
            r: 6
          }
        ]
      },
      reindeer: {
        paths: [
          "M 84 68 C 74 38, 52 24, 42 26 M 66 44 L 58 22 M 74 52 L 84 32",
          "M 126 68 C 136 38, 158 24, 168 26 M 144 44 L 152 22 M 136 52 L 126 32",
          "M 72 78 L 48 70 L 66 92",
          "M 138 78 L 162 70 L 144 92",
          "M 72 78 Q 105 64 138 78 C 146 112, 130 142, 105 144 C 80 142, 64 112, 72 78 Z",
          "M 78 140 C 60 172, 62 214, 72 262 L 90 262 L 92 212 L 118 212 L 120 262 L 138 262 C 148 214, 150 172, 132 140"
        ],
        circles: [
          {
            cx: 88,
            cy: 100,
            r: 5
          },
          {
            cx: 122,
            cy: 100,
            r: 5
          },
          {
            cx: 105,
            cy: 126,
            r: 10
          }
        ]
      },
      mouse: {
        paths: [
          "M 42 152 C 62 118, 128 110, 154 148 C 172 174, 162 222, 124 226 L 60 226 C 36 224, 28 176, 42 152 Z",
          "M 162 198 C 194 198, 198 148, 174 138",
          "M 22 158 L 44 162 M 22 174 L 44 170"
        ],
        circles: [
          {
            cx: 68,
            cy: 102,
            r: 28
          },
          {
            cx: 112,
            cy: 96,
            r: 28
          },
          {
            cx: 56,
            cy: 150,
            r: 5
          },
          {
            cx: 34,
            cy: 164,
            r: 6
          }
        ]
      },
      giraffe: {
        paths: [
          "M 86 42 L 82 22 M 114 42 L 118 22",
          "M 76 52 L 54 46 L 68 64",
          "M 124 52 L 146 46 L 132 64",
          "M 76 52 Q 100 38 124 52 L 126 84 Q 100 98 74 84 Z",
          "M 84 88 L 76 174 C 58 180, 56 210, 68 224",
          "M 114 88 L 124 168 C 154 168, 166 196, 158 224",
          "M 68 224 L 68 272 L 82 272 L 84 224",
          "M 94 224 L 94 272 L 108 272 L 108 224",
          "M 124 224 L 124 272 L 138 272 L 138 224",
          "M 146 224 L 146 272 L 158 272 L 158 224",
          "M 162 192 L 180 232"
        ],
        circles: [
          {
            cx: 82,
            cy: 20,
            r: 4
          },
          {
            cx: 118,
            cy: 20,
            r: 4
          },
          {
            cx: 88,
            cy: 64,
            r: 5
          },
          {
            cx: 112,
            cy: 64,
            r: 5
          },
          {
            cx: 96,
            cy: 122,
            r: 7
          },
          {
            cx: 104,
            cy: 152,
            r: 8
          },
          {
            cx: 114,
            cy: 196,
            r: 10
          },
          {
            cx: 140,
            cy: 196,
            r: 8
          }
        ]
      },
      turtle: {
        paths: [
          "M 42 182 C 42 104, 156 104, 156 182 Z",
          "M 36 182 L 162 182",
          "M 74 134 L 124 134 L 136 160 L 116 182 L 82 182 L 62 160 Z",
          "M 74 134 L 60 118 M 124 134 L 138 118",
          "M 156 154 C 186 138, 198 164, 184 182 C 174 192, 156 186, 156 182",
          "M 168 172 Q 178 178 186 170",
          "M 42 174 L 22 184 L 44 186",
          "M 58 182 L 54 226 L 82 226 L 84 182",
          "M 118 182 L 118 226 L 146 226 L 142 182"
        ],
        circles: [
          {
            cx: 174,
            cy: 156,
            r: 4
          }
        ]
      },
      fish: {
        paths: [
          "M 32 148 C 56 84, 134 84, 160 148 C 134 212, 56 212, 32 148 Z",
          "M 156 148 L 190 104 L 182 148 L 190 192 L 156 148",
          "M 78 96 C 88 64, 122 64, 128 102",
          "M 86 198 C 94 226, 118 226, 122 198",
          "M 34 152 Q 48 160 58 150",
          "M 74 114 Q 84 148 74 182"
        ],
        circles: [
          {
            cx: 56,
            cy: 132,
            r: 6
          },
          {
            cx: 24,
            cy: 108,
            r: 6
          },
          {
            cx: 34,
            cy: 84,
            r: 8
          },
          {
            cx: 26,
            cy: 60,
            r: 5
          }
        ]
      },
      squirrel: {
        paths: [
          "M 122 232 C 174 236, 196 168, 178 106 C 164 60, 124 72, 132 118 C 138 148, 138 180, 122 198",
          "M 64 78 L 62 48 L 80 68",
          "M 84 68 L 96 46 L 102 72",
          "M 64 78 C 44 92, 46 126, 72 136 C 54 166, 56 218, 72 246 L 122 246 C 132 212, 128 164, 108 134 C 118 112, 116 86, 102 72",
          "M 64 168 L 42 162 L 42 178 L 64 182"
        ],
        circles: [
          {
            cx: 70,
            cy: 96,
            r: 5
          },
          {
            cx: 40,
            cy: 170,
            r: 10
          }
        ]
      },
      butterfly: {
        paths: [
          "M 98 92 L 112 92 L 114 236 C 114 252, 96 252, 96 236 Z",
          "M 98 72 C 86 42, 68 38, 62 48",
          "M 112 72 C 124 42, 142 38, 148 48",
          "M 98 114 C 36 52, 16 106, 36 154 C 48 176, 82 170, 96 156",
          "M 112 114 C 174 52, 194 106, 174 154 C 162 176, 128 170, 114 156",
          "M 96 164 C 44 176, 34 246, 68 258 C 86 264, 96 234, 96 210",
          "M 114 164 C 166 176, 176 246, 142 258 C 124 264, 114 234, 114 210"
        ],
        circles: [
          {
            cx: 105,
            cy: 82,
            r: 14
          },
          {
            cx: 58,
            cy: 122,
            r: 16
          },
          {
            cx: 152,
            cy: 122,
            r: 16
          },
          {
            cx: 68,
            cy: 214,
            r: 12
          },
          {
            cx: 142,
            cy: 214,
            r: 12
          }
        ]
      },
      shark: {
        paths: [
          "M 26 158 C 46 106, 118 102, 164 148 L 190 106 L 178 154 L 190 202 L 162 162 C 120 202, 46 196, 26 158 Z",
          "M 86 112 L 106 60 L 122 112",
          "M 84 182 L 96 226 L 114 184",
          "M 32 164 Q 56 174 72 160",
          "M 84 136 L 84 160 M 94 136 L 94 160 M 104 136 L 104 160"
        ],
        circles: [
          {
            cx: 54,
            cy: 138,
            r: 6
          }
        ]
      },
      falcon: {
        paths: [
          "M 86 48 C 68 48, 66 78, 76 96 C 58 128, 66 196, 94 216 L 132 216 C 154 186, 152 120, 126 92 C 122 64, 108 48, 86 48 Z",
          "M 70 66 L 48 74 L 68 82",
          "M 98 112 C 134 114, 152 166, 140 212",
          "M 122 216 L 136 266 L 116 266 L 108 216",
          "M 34 236 L 176 236",
          "M 94 216 L 94 236 M 114 216 L 114 236"
        ],
        circles: [
          {
            cx: 84,
            cy: 66,
            r: 5
          }
        ]
      },
      sparrow: {
        paths: [
          "M 54 116 C 52 74, 108 66, 124 106 C 154 120, 162 172, 134 198 C 106 218, 56 206, 52 164 C 50 144, 54 128, 54 116 Z",
          "M 54 106 L 32 114 L 54 122",
          "M 148 150 L 184 124 L 180 156 L 150 172",
          "M 84 132 C 110 124, 134 144, 128 172 C 116 184, 84 174, 80 150 Z",
          "M 88 206 L 88 248 M 76 250 L 100 250",
          "M 114 206 L 114 248 M 102 250 L 126 250"
        ],
        circles: [
          {
            cx: 74,
            cy: 96,
            r: 5
          }
        ]
      },
      frog: {
        paths: [
          "M 46 112 C 44 86, 166 86, 164 112 C 176 138, 166 168, 105 170 C 44 168, 34 138, 46 112 Z",
          "M 64 134 Q 105 156 146 134",
          "M 54 162 C 36 196, 48 244, 105 246 C 162 244, 174 196, 156 162",
          "M 50 202 C 24 202, 22 242, 46 254 L 74 254",
          "M 160 202 C 186 202, 188 242, 164 254 L 136 254",
          "M 84 190 L 84 254 M 126 190 L 126 254"
        ],
        circles: [
          {
            cx: 70,
            cy: 76,
            r: 22
          },
          {
            cx: 140,
            cy: 76,
            r: 22
          },
          {
            cx: 70,
            cy: 76,
            r: 7
          },
          {
            cx: 140,
            cy: 76,
            r: 7
          }
        ]
      },
      peacock: {
        paths: [
          "M 34 176 C 14 94, 58 34, 105 34 C 152 34, 196 94, 176 176",
          "M 105 92 C 92 92, 86 112, 92 134 L 84 178 C 72 208, 86 238, 105 238 C 124 238, 138 208, 126 178 L 118 134 C 124 112, 118 92, 105 92 Z",
          "M 94 106 L 78 112 L 94 118",
          "M 105 92 L 96 72 M 105 92 L 105 70 M 105 92 L 114 72",
          "M 94 236 L 94 268 M 82 270 L 104 270",
          "M 116 236 L 116 268 M 106 270 L 128 270"
        ],
        circles: [
          {
            cx: 52,
            cy: 108,
            r: 10
          },
          {
            cx: 68,
            cy: 68,
            r: 10
          },
          {
            cx: 105,
            cy: 52,
            r: 10
          },
          {
            cx: 142,
            cy: 68,
            r: 10
          },
          {
            cx: 158,
            cy: 108,
            r: 10
          },
          {
            cx: 102,
            cy: 106,
            r: 4
          }
        ]
      },
      gazelle: {
        paths: [
          "M 80 56 C 68 24, 88 18, 96 34",
          "M 102 56 C 110 22, 128 22, 124 44",
          "M 72 68 L 46 82 C 44 94, 58 98, 72 88 L 84 148",
          "M 72 68 C 76 52, 96 50, 106 62 L 104 142 L 154 142 C 174 146, 178 176, 168 196",
          "M 84 148 C 74 166, 74 192, 84 198 L 160 198",
          "M 84 198 L 80 270 L 92 270 L 96 198",
          "M 104 198 L 104 270 L 114 270 L 114 198",
          "M 140 198 L 140 270 L 150 270 L 150 198",
          "M 158 196 L 162 270 L 172 270 L 170 194"
        ],
        circles: [
          {
            cx: 74,
            cy: 70,
            r: 5
          }
        ]
      },
      spider: {
        paths: [
          "M 105 24 L 105 92",
          "M 76 150 L 34 114 L 22 146",
          "M 72 164 L 26 156 L 18 192",
          "M 74 180 L 30 198 L 28 234",
          "M 80 194 L 46 232 L 54 264",
          "M 134 150 L 176 114 L 188 146",
          "M 138 164 L 184 156 L 192 192",
          "M 136 180 L 180 198 L 182 234",
          "M 130 194 L 164 232 L 156 264",
          "M 92 198 Q 105 208 118 198"
        ],
        circles: [
          {
            cx: 105,
            cy: 130,
            r: 36
          },
          {
            cx: 105,
            cy: 186,
            r: 28
          },
          {
            cx: 94,
            cy: 180,
            r: 5
          },
          {
            cx: 116,
            cy: 180,
            r: 5
          }
        ]
      },
      elephant: {
        paths: [
          "M 70 68 C 24 44, 18 128, 62 142",
          "M 140 68 C 186 44, 192 128, 148 142",
          "M 94 128 C 94 176, 126 198, 152 178 C 166 168, 156 146, 140 156",
          "M 64 146 C 46 172, 48 214, 58 262 L 88 262 L 90 220 L 120 220 L 122 262 L 152 262 C 162 214, 164 172, 146 146"
        ],
        circles: [
          {
            cx: 105,
            cy: 96,
            r: 44
          },
          {
            cx: 88,
            cy: 86,
            r: 6
          },
          {
            cx: 122,
            cy: 86,
            r: 6
          }
        ]
      },
      cat: {
        paths: [
          "M 62 72 L 56 32 L 90 56",
          "M 148 72 L 154 32 L 120 56",
          "M 98 102 L 112 102 L 105 110 Z",
          "M 94 116 Q 105 124 116 116",
          "M 40 96 L 68 100 M 38 110 L 68 108",
          "M 170 96 L 142 100 M 172 110 L 142 108",
          "M 74 136 C 54 168, 54 222, 68 256 L 142 256 C 156 222, 156 168, 136 136",
          "M 146 244 C 186 242, 194 192, 174 174 C 162 164, 154 182, 166 192"
        ],
        circles: [
          {
            cx: 105,
            cy: 92,
            r: 44
          },
          {
            cx: 88,
            cy: 84,
            r: 6
          },
          {
            cx: 122,
            cy: 84,
            r: 6
          }
        ]
      },
      monkey: {
        paths: [
          "M 78 104 Q 105 126 132 104",
          "M 72 138 C 46 154, 40 198, 54 218",
          "M 138 138 C 164 154, 170 198, 156 218",
          "M 68 164 C 58 198, 64 242, 82 258 L 100 258 L 105 224 L 110 258 L 128 258 C 146 242, 152 198, 142 164",
          "M 146 232 C 188 228, 194 166, 174 152 C 160 144, 154 166, 168 172"
        ],
        circles: [
          {
            cx: 105,
            cy: 88,
            r: 44
          },
          {
            cx: 52,
            cy: 88,
            r: 16
          },
          {
            cx: 158,
            cy: 88,
            r: 16
          },
          {
            cx: 90,
            cy: 80,
            r: 5
          },
          {
            cx: 120,
            cy: 80,
            r: 5
          }
        ]
      },
      dog: {
        paths: [
          "M 62 72 C 36 86, 36 134, 58 138 C 68 138, 70 112, 68 92",
          "M 148 72 C 174 86, 174 134, 152 138 C 142 138, 140 112, 142 92",
          "M 72 138 L 138 138",
          "M 72 144 C 54 176, 56 226, 70 258 L 94 258 L 96 218 L 114 218 L 116 258 L 140 258 C 154 226, 156 176, 138 144",
          "M 146 224 C 176 214, 186 184, 176 168",
          "M 90 118 Q 105 128 120 118"
        ],
        circles: [
          {
            cx: 105,
            cy: 92,
            r: 44
          },
          {
            cx: 88,
            cy: 82,
            r: 6
          },
          {
            cx: 122,
            cy: 82,
            r: 6
          },
          {
            cx: 105,
            cy: 106,
            r: 8
          }
        ]
      },
      stork: {
        paths: [
          "M 92 54 C 92 34, 126 34, 128 56 C 128 74, 114 82, 114 114",
          "M 92 52 L 32 60 L 92 68",
          "M 98 70 L 96 122 C 62 128, 56 174, 88 188 L 148 188 C 174 174, 174 134, 138 122 L 114 114",
          "M 96 144 C 124 134, 154 148, 148 172",
          "M 104 188 L 104 270 M 88 272 L 118 272",
          "M 132 188 L 132 232 L 154 242"
        ],
        circles: [
          {
            cx: 108,
            cy: 52,
            r: 4
          }
        ]
      },
      goat: {
        paths: [
          "M 86 54 C 76 28, 58 26, 54 44",
          "M 120 54 C 130 28, 148 26, 152 44",
          "M 68 72 L 46 78 L 64 88",
          "M 138 72 L 160 78 L 142 88",
          "M 72 64 Q 103 48 134 64 L 128 118 Q 103 142 78 118 Z",
          "M 96 132 L 103 152 L 110 132",
          "M 74 138 C 52 162, 54 214, 68 260 L 86 260 L 88 214 L 118 214 L 120 260 L 138 260 C 152 214, 154 162, 132 138"
        ],
        circles: [
          {
            cx: 88,
            cy: 84,
            r: 5
          },
          {
            cx: 118,
            cy: 84,
            r: 5
          }
        ]
      },
      tiger: {
        paths: [
          "M 62 66 C 46 42, 74 28, 86 50",
          "M 148 66 C 164 42, 136 28, 124 50",
          "M 105 52 L 105 68 M 94 56 L 96 70 M 116 56 L 114 70",
          "M 64 96 L 80 96 M 66 108 L 80 106",
          "M 146 96 L 130 96 M 144 108 L 130 106",
          "M 92 120 Q 105 130 118 120",
          "M 72 138 C 54 170, 56 222, 68 258 L 94 258 L 96 212 L 114 212 L 116 258 L 142 258 C 154 222, 156 170, 138 138",
          "M 64 180 L 84 180 M 62 198 L 84 198",
          "M 146 180 L 126 180 M 148 198 L 126 198",
          "M 148 232 C 186 226, 192 174, 174 156"
        ],
        circles: [
          {
            cx: 105,
            cy: 94,
            r: 44
          },
          {
            cx: 88,
            cy: 86,
            r: 5
          },
          {
            cx: 122,
            cy: 86,
            r: 5
          },
          {
            cx: 105,
            cy: 108,
            r: 7
          }
        ]
      },
      bee: {
        paths: [
          "M 94 64 C 82 36, 68 36, 64 48",
          "M 116 64 C 128 36, 142 36, 146 48",
          "M 78 128 C 24 88, 16 154, 68 172",
          "M 132 128 C 186 88, 194 154, 142 172",
          "M 64 166 L 146 166",
          "M 62 192 L 148 192",
          "M 70 218 L 140 218",
          "M 98 242 L 105 262 L 112 242"
        ],
        circles: [
          {
            cx: 105,
            cy: 90,
            r: 30
          },
          {
            cx: 92,
            cy: 86,
            r: 5
          },
          {
            cx: 118,
            cy: 86,
            r: 5
          }
        ],
        ellipses: [
          {
            cx: 105,
            cy: 182,
            rx: 46,
            ry: 60
          }
        ]
      },
      goose: {
        paths: [
          "M 102 68 C 102 36, 66 36, 66 64 C 66 78, 76 86, 82 104 C 88 128, 86 156, 64 166",
          "M 66 58 L 36 64 L 66 72",
          "M 64 166 C 44 182, 48 224, 96 228 L 154 228 C 178 214, 186 178, 168 162 C 154 150, 128 162, 108 158 C 100 132, 102 96, 102 68",
          "M 86 184 C 114 170, 148 178, 144 202",
          "M 102 228 L 102 266 M 88 268 L 114 268",
          "M 132 228 L 132 266 M 118 268 L 144 268"
        ],
        circles: [
          {
            cx: 82,
            cy: 56,
            r: 4
          }
        ]
      },
      dragonfly: {
        paths: [
          "M 98 86 L 112 86 L 109 266 C 107 274, 103 274, 101 266 Z",
          "M 98 108 C 28 72, 18 118, 96 130",
          "M 112 108 C 182 72, 192 118, 114 130",
          "M 98 136 C 32 138, 28 178, 96 160",
          "M 112 136 C 178 138, 182 178, 114 160",
          "M 99 184 L 111 184 M 100 208 L 110 208 M 101 232 L 109 232"
        ],
        circles: [
          {
            cx: 105,
            cy: 68,
            r: 20
          },
          {
            cx: 92,
            cy: 62,
            r: 8
          },
          {
            cx: 118,
            cy: 62,
            r: 8
          }
        ]
      }
    }
  };

  // ../../src/curriculum/resources/ar/animal-drawing-bank.json
  var animal_drawing_bank_default = {
    schemaVersion: 1,
    languageId: "ar",
    items: [
      {
        id: "an_alif_1",
        letterId: "alif",
        targetChar: "أ",
        startsWithLetter: true,
        arabicWord: "أَسَد",
        translit: "Asad",
        french: "Lion",
        shape: "lion"
      },
      {
        id: "an_alif_2",
        letterId: "alif",
        targetChar: "أ",
        startsWithLetter: true,
        arabicWord: "أَرْنَب",
        translit: "Arnab",
        french: "Lapin",
        shape: "rabbit"
      },
      {
        id: "an_alif_3",
        letterId: "alif",
        targetChar: "أ",
        startsWithLetter: true,
        arabicWord: "أَخْطَبُوط",
        translit: "Akhtabût",
        french: "Pieuvre",
        shape: "octopus"
      },
      {
        id: "an_ba_1",
        letterId: "ba",
        targetChar: "ب",
        startsWithLetter: true,
        arabicWord: "بَقَرَة",
        translit: "Baqara",
        french: "Vache",
        shape: "cow"
      },
      {
        id: "an_ba_2",
        letterId: "ba",
        targetChar: "ب",
        startsWithLetter: true,
        arabicWord: "بَطَّة",
        translit: "Batta",
        french: "Canard",
        shape: "duck"
      },
      {
        id: "an_ba_3",
        letterId: "ba",
        targetChar: "ب",
        startsWithLetter: true,
        arabicWord: "بُومَة",
        translit: "Bûma",
        french: "Hibou",
        shape: "owl"
      },
      {
        id: "an_ta_1",
        letterId: "ta",
        targetChar: "ت",
        startsWithLetter: true,
        arabicWord: "تِمْسَاح",
        translit: "Timsâh",
        french: "Crocodile",
        shape: "crocodile"
      },
      {
        id: "an_ta_2",
        letterId: "ta",
        targetChar: "ت",
        startsWithLetter: false,
        arabicWord: "حُوت",
        translit: "Hût",
        french: "Baleine",
        shape: "whale"
      },
      {
        id: "an_ta_3",
        letterId: "ta",
        targetChar: "ت",
        startsWithLetter: false,
        arabicWord: "عَنْكَبُوت",
        translit: "‘Ankabût",
        french: "Araignée",
        shape: "spider"
      },
      {
        id: "an_tha_1",
        letterId: "tha",
        targetChar: "ث",
        startsWithLetter: true,
        arabicWord: "ثَعْلَب",
        translit: "Tha‘lab",
        french: "Renard",
        shape: "fox"
      },
      {
        id: "an_tha_2",
        letterId: "tha",
        targetChar: "ث",
        startsWithLetter: true,
        arabicWord: "ثُعْبَان",
        translit: "Thu‘bân",
        french: "Serpent",
        shape: "snake"
      },
      {
        id: "an_jim_1",
        letterId: "jim",
        targetChar: "ج",
        startsWithLetter: true,
        arabicWord: "جَمَل",
        translit: "Jamal",
        french: "Chameau",
        shape: "camel"
      },
      {
        id: "an_jim_2",
        letterId: "jim",
        targetChar: "ج",
        startsWithLetter: false,
        arabicWord: "دَجَاجَة",
        translit: "Dajâja",
        french: "Poule",
        shape: "chicken"
      },
      {
        id: "an_ha_1",
        letterId: "ha",
        targetChar: "ح",
        startsWithLetter: true,
        arabicWord: "حِصَان",
        translit: "Hisân",
        french: "Cheval",
        shape: "horse"
      },
      {
        id: "an_ha_2",
        letterId: "ha",
        targetChar: "ح",
        startsWithLetter: true,
        arabicWord: "حُوت",
        translit: "Hût",
        french: "Baleine",
        shape: "whale"
      },
      {
        id: "an_ha_3",
        letterId: "ha",
        targetChar: "ح",
        startsWithLetter: true,
        arabicWord: "حَمَامَة",
        translit: "Hamâma",
        french: "Colombe",
        shape: "sparrow"
      },
      {
        id: "an_kha_1",
        letterId: "kha",
        targetChar: "خ",
        startsWithLetter: true,
        arabicWord: "خَرُوف",
        translit: "Kharûf",
        french: "Mouton",
        shape: "sheep"
      },
      {
        id: "an_kha_2",
        letterId: "kha",
        targetChar: "خ",
        startsWithLetter: true,
        arabicWord: "خُنْفُسَاء",
        translit: "Khunfusâ’",
        french: "Coccinelle",
        shape: "ladybug"
      },
      {
        id: "an_dal_1",
        letterId: "dal",
        targetChar: "د",
        startsWithLetter: true,
        arabicWord: "دُبّ",
        translit: "Dubb",
        french: "Ours",
        shape: "bear"
      },
      {
        id: "an_dal_2",
        letterId: "dal",
        targetChar: "د",
        startsWithLetter: true,
        arabicWord: "دِيك",
        translit: "Dîk",
        french: "Coq",
        shape: "rooster"
      },
      {
        id: "an_dal_3",
        letterId: "dal",
        targetChar: "د",
        startsWithLetter: true,
        arabicWord: "دُلْفِين",
        translit: "Dulfîn",
        french: "Dauphin",
        shape: "dolphin"
      },
      {
        id: "an_dhal_1",
        letterId: "dhal",
        targetChar: "ذ",
        startsWithLetter: true,
        arabicWord: "ذِئْب",
        translit: "Dhi’b",
        french: "Loup",
        shape: "wolf"
      },
      {
        id: "an_dhal_2",
        letterId: "dhal",
        targetChar: "ذ",
        startsWithLetter: false,
        arabicWord: "قُنْفُذ",
        translit: "Qunfudh",
        french: "Hérisson",
        shape: "hedgehog"
      },
      {
        id: "an_ra_1",
        letterId: "ra",
        targetChar: "ر",
        startsWithLetter: true,
        arabicWord: "رَنَّة",
        translit: "Ranna",
        french: "Renne",
        shape: "reindeer"
      },
      {
        id: "an_ra_2",
        letterId: "ra",
        targetChar: "ر",
        startsWithLetter: false,
        arabicWord: "فَأْر",
        translit: "Fa’r",
        french: "Souris",
        shape: "mouse"
      },
      {
        id: "an_ra_3",
        letterId: "ra",
        targetChar: "ر",
        startsWithLetter: false,
        arabicWord: "نَمِر",
        translit: "Namir",
        french: "Tigre",
        shape: "tiger"
      },
      {
        id: "an_zay_1",
        letterId: "zay",
        targetChar: "ز",
        startsWithLetter: true,
        arabicWord: "زَرَافَة",
        translit: "Zarâfa",
        french: "Girafe",
        shape: "giraffe"
      },
      {
        id: "an_zay_2",
        letterId: "zay",
        targetChar: "ز",
        startsWithLetter: false,
        arabicWord: "غَزَال",
        translit: "Ghazâl",
        french: "Gazelle",
        shape: "gazelle"
      },
      {
        id: "an_zay_3",
        letterId: "zay",
        targetChar: "ز",
        startsWithLetter: false,
        arabicWord: "وَزَّة",
        translit: "Wazza",
        french: "Oie",
        shape: "goose"
      },
      {
        id: "an_sin_1",
        letterId: "sin",
        targetChar: "س",
        startsWithLetter: true,
        arabicWord: "سَمَكَة",
        translit: "Samaka",
        french: "Poisson",
        shape: "fish"
      },
      {
        id: "an_sin_2",
        letterId: "sin",
        targetChar: "س",
        startsWithLetter: true,
        arabicWord: "سُلَحْفَاة",
        translit: "Sulhafâh",
        french: "Tortue",
        shape: "turtle"
      },
      {
        id: "an_sin_3",
        letterId: "sin",
        targetChar: "س",
        startsWithLetter: true,
        arabicWord: "سِنْجَاب",
        translit: "Sinjâb",
        french: "Écureuil",
        shape: "squirrel"
      },
      {
        id: "an_shin_1",
        letterId: "shin",
        targetChar: "ش",
        startsWithLetter: true,
        arabicWord: "شِبْل",
        translit: "Shibl",
        french: "Lionceau",
        shape: "lion"
      },
      {
        id: "an_shin_2",
        letterId: "shin",
        targetChar: "ش",
        startsWithLetter: false,
        arabicWord: "فَرَاشَة",
        translit: "Farâsha",
        french: "Papillon",
        shape: "butterfly"
      },
      {
        id: "an_shin_3",
        letterId: "shin",
        targetChar: "ش",
        startsWithLetter: false,
        arabicWord: "قِرْش",
        translit: "Qirsh",
        french: "Requin",
        shape: "shark"
      },
      {
        id: "an_sad_1",
        letterId: "sad",
        targetChar: "ص",
        startsWithLetter: true,
        arabicWord: "صَقْر",
        translit: "Saqr",
        french: "Faucon",
        shape: "falcon"
      },
      {
        id: "an_sad_2",
        letterId: "sad",
        targetChar: "ص",
        startsWithLetter: false,
        arabicWord: "عُصْفُور",
        translit: "‘Usfûr",
        french: "Moineau",
        shape: "sparrow"
      },
      {
        id: "an_sad_3",
        letterId: "sad",
        targetChar: "ص",
        startsWithLetter: false,
        arabicWord: "حِصَان",
        translit: "Hisân",
        french: "Cheval",
        shape: "horse"
      },
      {
        id: "an_dad_1",
        letterId: "dad",
        targetChar: "ض",
        startsWithLetter: true,
        arabicWord: "ضِفْدَع",
        translit: "Difda‘",
        french: "Grenouille",
        shape: "frog"
      },
      {
        id: "an_dad_2",
        letterId: "dad",
        targetChar: "ض",
        startsWithLetter: true,
        arabicWord: "ضَبْع",
        translit: "Dab‘",
        french: "Hyène",
        shape: "wolf"
      },
      {
        id: "an_ta_e_1",
        letterId: "ta_emph",
        targetChar: "ط",
        startsWithLetter: true,
        arabicWord: "طَاوُوس",
        translit: "Tâwûs",
        french: "Paon",
        shape: "peacock"
      },
      {
        id: "an_ta_e_2",
        letterId: "ta_emph",
        targetChar: "ط",
        startsWithLetter: true,
        arabicWord: "طَائِر",
        translit: "Tâ’ir",
        french: "Oiseau",
        shape: "sparrow"
      },
      {
        id: "an_ta_e_3",
        letterId: "ta_emph",
        targetChar: "ط",
        startsWithLetter: false,
        arabicWord: "بَطَّة",
        translit: "Batta",
        french: "Canard",
        shape: "duck"
      },
      {
        id: "an_dha_e_1",
        letterId: "dha_emph",
        targetChar: "ظ",
        startsWithLetter: true,
        arabicWord: "ظَبْي",
        translit: "Zaby",
        french: "Gazelle",
        shape: "gazelle"
      },
      {
        id: "an_dha_e_2",
        letterId: "dha_emph",
        targetChar: "ظ",
        startsWithLetter: false,
        arabicWord: "عَظَايَة",
        translit: "‘Azâya",
        french: "Lézard",
        shape: "crocodile"
      },
      {
        id: "an_ayn_1",
        letterId: "ayn",
        targetChar: "ع",
        startsWithLetter: true,
        arabicWord: "عُصْفُور",
        translit: "‘Usfûr",
        french: "Moineau",
        shape: "sparrow"
      },
      {
        id: "an_ayn_2",
        letterId: "ayn",
        targetChar: "ع",
        startsWithLetter: true,
        arabicWord: "عَنْكَبُوت",
        translit: "‘Ankabût",
        french: "Araignée",
        shape: "spider"
      },
      {
        id: "an_ayn_3",
        letterId: "ayn",
        targetChar: "ع",
        startsWithLetter: false,
        arabicWord: "ثَعْلَب",
        translit: "Tha‘lab",
        french: "Renard",
        shape: "fox"
      },
      {
        id: "an_ghayn_1",
        letterId: "ghayn",
        targetChar: "غ",
        startsWithLetter: true,
        arabicWord: "غَزَال",
        translit: "Ghazâl",
        french: "Gazelle",
        shape: "gazelle"
      },
      {
        id: "an_ghayn_2",
        letterId: "ghayn",
        targetChar: "غ",
        startsWithLetter: true,
        arabicWord: "غُرَاب",
        translit: "Ghurâb",
        french: "Corbeau",
        shape: "falcon"
      },
      {
        id: "an_fa_1",
        letterId: "fa",
        targetChar: "ف",
        startsWithLetter: true,
        arabicWord: "فِيل",
        translit: "Fîl",
        french: "Éléphant",
        shape: "elephant"
      },
      {
        id: "an_fa_2",
        letterId: "fa",
        targetChar: "ف",
        startsWithLetter: true,
        arabicWord: "فَرَاشَة",
        translit: "Farâsha",
        french: "Papillon",
        shape: "butterfly"
      },
      {
        id: "an_fa_3",
        letterId: "fa",
        targetChar: "ف",
        startsWithLetter: true,
        arabicWord: "فَأْر",
        translit: "Fa’r",
        french: "Souris",
        shape: "mouse"
      },
      {
        id: "an_qaf_1",
        letterId: "qaf",
        targetChar: "ق",
        startsWithLetter: true,
        arabicWord: "قِطّ",
        translit: "Qitt",
        french: "Chat",
        shape: "cat"
      },
      {
        id: "an_qaf_2",
        letterId: "qaf",
        targetChar: "ق",
        startsWithLetter: true,
        arabicWord: "قِرْد",
        translit: "Qird",
        french: "Singe",
        shape: "monkey"
      },
      {
        id: "an_qaf_3",
        letterId: "qaf",
        targetChar: "ق",
        startsWithLetter: true,
        arabicWord: "قُنْفُذ",
        translit: "Qunfudh",
        french: "Hérisson",
        shape: "hedgehog"
      },
      {
        id: "an_kaf_1",
        letterId: "kaf",
        targetChar: "ك",
        startsWithLetter: true,
        arabicWord: "كَلْب",
        translit: "Kalb",
        french: "Chien",
        shape: "dog"
      },
      {
        id: "an_kaf_2",
        letterId: "kaf",
        targetChar: "ك",
        startsWithLetter: false,
        arabicWord: "سَمَكَة",
        translit: "Samaka",
        french: "Poisson",
        shape: "fish"
      },
      {
        id: "an_kaf_3",
        letterId: "kaf",
        targetChar: "ك",
        startsWithLetter: false,
        arabicWord: "دِيك",
        translit: "Dîk",
        french: "Coq",
        shape: "rooster"
      },
      {
        id: "an_lam_1",
        letterId: "lam",
        targetChar: "ل",
        startsWithLetter: true,
        arabicWord: "لَقْلَق",
        translit: "Laqlaq",
        french: "Cigogne",
        shape: "stork"
      },
      {
        id: "an_lam_2",
        letterId: "lam",
        targetChar: "ل",
        startsWithLetter: false,
        arabicWord: "جَمَل",
        translit: "Jamal",
        french: "Chameau",
        shape: "camel"
      },
      {
        id: "an_lam_3",
        letterId: "lam",
        targetChar: "ل",
        startsWithLetter: false,
        arabicWord: "فِيل",
        translit: "Fîl",
        french: "Éléphant",
        shape: "elephant"
      },
      {
        id: "an_mim_1",
        letterId: "mim",
        targetChar: "م",
        startsWithLetter: true,
        arabicWord: "مَاعِز",
        translit: "Mâ‘iz",
        french: "Chèvre",
        shape: "goat"
      },
      {
        id: "an_mim_2",
        letterId: "mim",
        targetChar: "م",
        startsWithLetter: false,
        arabicWord: "نَمِر",
        translit: "Namir",
        french: "Tigre",
        shape: "tiger"
      },
      {
        id: "an_mim_3",
        letterId: "mim",
        targetChar: "م",
        startsWithLetter: false,
        arabicWord: "جَمَل",
        translit: "Jamal",
        french: "Chameau",
        shape: "camel"
      },
      {
        id: "an_nun_1",
        letterId: "nun",
        targetChar: "ن",
        startsWithLetter: true,
        arabicWord: "نَمِر",
        translit: "Namir",
        french: "Tigre",
        shape: "tiger"
      },
      {
        id: "an_nun_2",
        letterId: "nun",
        targetChar: "ن",
        startsWithLetter: true,
        arabicWord: "نَحْلَة",
        translit: "Nahla",
        french: "Abeille",
        shape: "bee"
      },
      {
        id: "an_ha_r_1",
        letterId: "ha_round",
        targetChar: "ه",
        startsWithLetter: true,
        arabicWord: "هِرَّة",
        translit: "Hirra",
        french: "Chatte",
        shape: "cat"
      },
      {
        id: "an_ha_r_2",
        letterId: "ha_round",
        targetChar: "ه",
        startsWithLetter: true,
        arabicWord: "هُدْهُد",
        translit: "Hudhud",
        french: "Huppe",
        shape: "sparrow"
      },
      {
        id: "an_waw_1",
        letterId: "waw",
        targetChar: "و",
        startsWithLetter: true,
        arabicWord: "وَزَّة",
        translit: "Wazza",
        french: "Oie",
        shape: "goose"
      },
      {
        id: "an_waw_2",
        letterId: "waw",
        targetChar: "و",
        startsWithLetter: false,
        arabicWord: "طَاوُوس",
        translit: "Tâwûs",
        french: "Paon",
        shape: "peacock"
      },
      {
        id: "an_waw_3",
        letterId: "waw",
        targetChar: "و",
        startsWithLetter: false,
        arabicWord: "خَرُوف",
        translit: "Kharûf",
        french: "Mouton",
        shape: "sheep"
      },
      {
        id: "an_ya_1",
        letterId: "ya",
        targetChar: "ي",
        startsWithLetter: true,
        arabicWord: "يَمَامَة",
        translit: "Yamâma",
        french: "Tourterelle",
        shape: "sparrow"
      },
      {
        id: "an_ya_2",
        letterId: "ya",
        targetChar: "ي",
        startsWithLetter: true,
        arabicWord: "يَعْسُوب",
        translit: "Ya‘sûb",
        french: "Libellule",
        shape: "dragonfly"
      },
      {
        id: "an_ya_3",
        letterId: "ya",
        targetChar: "ي",
        startsWithLetter: false,
        arabicWord: "فِيل",
        translit: "Fîl",
        french: "Éléphant",
        shape: "elephant"
      }
    ]
  };

  // ../../src/data/animalDrawingBank.ts
  var VALIDATED_ANIMAL_SHAPES = assertValidResource(
    validateAnimalShapesResource(animal_shapes_default),
    "src/curriculum/resources/shared/animal-shapes.json"
  );
  var VALID_LETTER_IDS = new Set(ARABIC_LETTERS.map((letter) => letter.id));
  var VALID_SHAPE_KEYS = new Set(Object.keys(VALIDATED_ANIMAL_SHAPES.shapes));
  var VALIDATED_ANIMAL_DRAWING_BANK = assertValidResource(
    validateAnimalDrawingBankResource(animal_drawing_bank_default, {
      expectedLanguageId: "ar",
      validLetterIds: VALID_LETTER_IDS,
      validShapeKeys: VALID_SHAPE_KEYS
    }),
    "src/curriculum/resources/ar/animal-drawing-bank.json"
  );
  var ANIMAL_SHAPES = VALIDATED_ANIMAL_SHAPES.shapes;
  var ANIMAL_DRAWING_BANK = VALIDATED_ANIMAL_DRAWING_BANK.items;

  // ../../src/curriculum/resources/ar/word-slate-bank.json
  var word_slate_bank_default = {
    schemaVersion: 1,
    languageId: "ar",
    items: [
      {
        id: "sw_alif_1",
        letterId: "alif",
        arabicWord: "أَسَد",
        beforeGap: "",
        afterGap: "سَد",
        translit: "Asad",
        french: "Lion",
        illustrationId: "lion"
      },
      {
        id: "sw_alif_2",
        letterId: "alif",
        arabicWord: "أَمِير",
        beforeGap: "",
        afterGap: "مِير",
        translit: "Amîr",
        french: "Prince",
        illustrationId: "crown"
      },
      {
        id: "sw_alif_3",
        letterId: "alif",
        arabicWord: "أَرْنَب",
        beforeGap: "",
        afterGap: "رْنَب",
        translit: "Arnab",
        french: "Lapin",
        illustrationId: "fox"
      },
      {
        id: "sw_alif_4",
        letterId: "alif",
        arabicWord: "أَنَانَاس",
        beforeGap: "",
        afterGap: "نَانَاس",
        translit: "Anânâs",
        french: "Ananas",
        illustrationId: "apple"
      },
      {
        id: "sw_ba_1",
        letterId: "ba",
        arabicWord: "بَيْت",
        beforeGap: "",
        afterGap: "ـيْت",
        translit: "Bayt",
        french: "Maison",
        illustrationId: "house"
      },
      {
        id: "sw_ba_2",
        letterId: "ba",
        arabicWord: "جَبَل",
        beforeGap: "جَـ",
        afterGap: "ـل",
        translit: "Jabal",
        french: "Montagne",
        illustrationId: "mountain"
      },
      {
        id: "sw_ba_3",
        letterId: "ba",
        arabicWord: "كِتَاب",
        beforeGap: "كِتَا",
        afterGap: "",
        translit: "Kitâb",
        french: "Livre",
        illustrationId: "book"
      },
      {
        id: "sw_ba_4",
        letterId: "ba",
        arabicWord: "بَاب",
        beforeGap: "",
        afterGap: "ـاب",
        translit: "Bâb",
        french: "Porte",
        illustrationId: "house"
      },
      {
        id: "sw_ba_5",
        letterId: "ba",
        arabicWord: "بَحْر",
        beforeGap: "",
        afterGap: "ـحْر",
        translit: "Bahr",
        french: "Mer",
        illustrationId: "fish"
      },
      {
        id: "sw_ta_1",
        letterId: "ta",
        arabicWord: "تُفَّاح",
        beforeGap: "",
        afterGap: "ـفَّاح",
        translit: "Tuffâh",
        french: "Pomme",
        illustrationId: "apple"
      },
      {
        id: "sw_ta_2",
        letterId: "ta",
        arabicWord: "كِتَاب",
        beforeGap: "كِـ",
        afterGap: "ـاب",
        translit: "Kitâb",
        french: "Livre",
        illustrationId: "book"
      },
      {
        id: "sw_ta_3",
        letterId: "ta",
        arabicWord: "بَيْت",
        beforeGap: "بَيْـ",
        afterGap: "",
        translit: "Bayt",
        french: "Maison",
        illustrationId: "house"
      },
      {
        id: "sw_ta_4",
        letterId: "ta",
        arabicWord: "تَاج",
        beforeGap: "",
        afterGap: "ـاج",
        translit: "Tâj",
        french: "Couronne",
        illustrationId: "crown"
      },
      {
        id: "sw_ta_5",
        letterId: "ta",
        arabicWord: "تَمْر",
        beforeGap: "",
        afterGap: "ـمْر",
        translit: "Tamr",
        french: "Datte",
        illustrationId: "tree"
      },
      {
        id: "sw_tha_1",
        letterId: "tha",
        arabicWord: "ثَعْلَب",
        beforeGap: "",
        afterGap: "ـعْلَب",
        translit: "Tha‘lab",
        french: "Renard",
        illustrationId: "fox"
      },
      {
        id: "sw_tha_2",
        letterId: "tha",
        arabicWord: "ثَمَر",
        beforeGap: "",
        afterGap: "ـمَر",
        translit: "Thamar",
        french: "Fruit",
        illustrationId: "apple"
      },
      {
        id: "sw_tha_3",
        letterId: "tha",
        arabicWord: "ثَلْج",
        beforeGap: "",
        afterGap: "ـلْج",
        translit: "Thalj",
        french: "Neige",
        illustrationId: "mountain"
      },
      {
        id: "sw_tha_4",
        letterId: "tha",
        arabicWord: "ثَوْب",
        beforeGap: "",
        afterGap: "ـوْب",
        translit: "Thawb",
        french: "Tunique",
        illustrationId: "crown"
      },
      {
        id: "sw_jim_1",
        letterId: "jim",
        arabicWord: "جَمَل",
        beforeGap: "",
        afterGap: "ـمَل",
        translit: "Jamal",
        french: "Chameau",
        illustrationId: "camel"
      },
      {
        id: "sw_jim_2",
        letterId: "jim",
        arabicWord: "نَجْم",
        beforeGap: "نَـ",
        afterGap: "ـم",
        translit: "Najm",
        french: "Étoile",
        illustrationId: "star"
      },
      {
        id: "sw_jim_3",
        letterId: "jim",
        arabicWord: "تَاج",
        beforeGap: "تَا",
        afterGap: "",
        translit: "Tâj",
        french: "Couronne",
        illustrationId: "crown"
      },
      {
        id: "sw_jim_4",
        letterId: "jim",
        arabicWord: "جَبَل",
        beforeGap: "",
        afterGap: "ـبَل",
        translit: "Jabal",
        french: "Montagne",
        illustrationId: "mountain"
      },
      {
        id: "sw_jim_5",
        letterId: "jim",
        arabicWord: "جَزَر",
        beforeGap: "",
        afterGap: "ـزَر",
        translit: "Jazar",
        french: "Carotte",
        illustrationId: "tree"
      },
      {
        id: "sw_ha_1",
        letterId: "ha",
        arabicWord: "حُوت",
        beforeGap: "",
        afterGap: "ـوت",
        translit: "Hût",
        french: "Baleine",
        illustrationId: "fish"
      },
      {
        id: "sw_ha_2",
        letterId: "ha",
        arabicWord: "تُفَّاح",
        beforeGap: "تُفَّا",
        afterGap: "",
        translit: "Tuffâh",
        french: "Pomme",
        illustrationId: "apple"
      },
      {
        id: "sw_ha_3",
        letterId: "ha",
        arabicWord: "بَحْر",
        beforeGap: "بَـ",
        afterGap: "ـر",
        translit: "Bahr",
        french: "Mer",
        illustrationId: "fish"
      },
      {
        id: "sw_ha_4",
        letterId: "ha",
        arabicWord: "حِصَان",
        beforeGap: "",
        afterGap: "ـصَان",
        translit: "Hisân",
        french: "Cheval",
        illustrationId: "camel"
      },
      {
        id: "sw_ha_5",
        letterId: "ha",
        arabicWord: "حَلِيب",
        beforeGap: "",
        afterGap: "ـلِيب",
        translit: "Halîb",
        french: "Lait",
        illustrationId: "star"
      },
      {
        id: "sw_kha_1",
        letterId: "kha",
        arabicWord: "خُرُوف",
        beforeGap: "",
        afterGap: "ـرُوف",
        translit: "Kharûf",
        french: "Mouton",
        illustrationId: "mountain"
      },
      {
        id: "sw_kha_2",
        letterId: "kha",
        arabicWord: "نَخْلَة",
        beforeGap: "نَـ",
        afterGap: "ـلَة",
        translit: "Nakhla",
        french: "Palmier",
        illustrationId: "tree"
      },
      {
        id: "sw_kha_3",
        letterId: "kha",
        arabicWord: "خُبْز",
        beforeGap: "",
        afterGap: "ـبْز",
        translit: "Khubz",
        french: "Pain",
        illustrationId: "house"
      },
      {
        id: "sw_kha_4",
        letterId: "kha",
        arabicWord: "خَيْمَة",
        beforeGap: "",
        afterGap: "ـيْمَة",
        translit: "Khayma",
        french: "Tente",
        illustrationId: "camel"
      },
      {
        id: "sw_dal_1",
        letterId: "dal",
        arabicWord: "دِيك",
        beforeGap: "",
        afterGap: "يك",
        translit: "Dîk",
        french: "Oiseau",
        illustrationId: "bird"
      },
      {
        id: "sw_dal_2",
        letterId: "dal",
        arabicWord: "أَسَد",
        beforeGap: "أَسَـ",
        afterGap: "",
        translit: "Asad",
        french: "Lion",
        illustrationId: "lion"
      },
      {
        id: "sw_dal_3",
        letterId: "dal",
        arabicWord: "وَرْد",
        beforeGap: "وَرْ",
        afterGap: "",
        translit: "Ward",
        french: "Rose",
        illustrationId: "rose"
      },
      {
        id: "sw_dal_4",
        letterId: "dal",
        arabicWord: "دَفْتَر",
        beforeGap: "",
        afterGap: "فْتَر",
        translit: "Daftar",
        french: "Cahier",
        illustrationId: "book"
      },
      {
        id: "sw_dal_5",
        letterId: "dal",
        arabicWord: "دُبّ",
        beforeGap: "",
        afterGap: "بّ",
        translit: "Dubb",
        french: "Ours",
        illustrationId: "lion"
      },
      {
        id: "sw_dhal_1",
        letterId: "dhal",
        arabicWord: "ذَهَب",
        beforeGap: "",
        afterGap: "هَب",
        translit: "Dhahab",
        french: "Or",
        illustrationId: "crown"
      },
      {
        id: "sw_dhal_2",
        letterId: "dhal",
        arabicWord: "ذِئْب",
        beforeGap: "",
        afterGap: "ئْب",
        translit: "Dhi’b",
        french: "Loup",
        illustrationId: "fox"
      },
      {
        id: "sw_dhal_3",
        letterId: "dhal",
        arabicWord: "ذُرَة",
        beforeGap: "",
        afterGap: "رَة",
        translit: "Dhura",
        french: "Maïs",
        illustrationId: "sun"
      },
      {
        id: "sw_dhal_4",
        letterId: "dhal",
        arabicWord: "أُذُن",
        beforeGap: "أُ",
        afterGap: "ن",
        translit: "Udhun",
        french: "Oreille",
        illustrationId: "fox"
      },
      {
        id: "sw_ra_1",
        letterId: "ra",
        arabicWord: "رُمَّان",
        beforeGap: "",
        afterGap: "مَّان",
        translit: "Rummân",
        french: "Grenade",
        illustrationId: "apple"
      },
      {
        id: "sw_ra_2",
        letterId: "ra",
        arabicWord: "قَمَر",
        beforeGap: "قَمَـ",
        afterGap: "",
        translit: "Qamar",
        french: "Lune",
        illustrationId: "moon"
      },
      {
        id: "sw_ra_3",
        letterId: "ra",
        arabicWord: "طَيْر",
        beforeGap: "طَيْـ",
        afterGap: "",
        translit: "Tayr",
        french: "Oiseau",
        illustrationId: "bird"
      },
      {
        id: "sw_ra_4",
        letterId: "ra",
        arabicWord: "رِيشَة",
        beforeGap: "",
        afterGap: "يشَة",
        translit: "Rîsha",
        french: "Plume",
        illustrationId: "bird"
      },
      {
        id: "sw_ra_5",
        letterId: "ra",
        arabicWord: "وَرْد",
        beforeGap: "وَ",
        afterGap: "د",
        translit: "Ward",
        french: "Rose",
        illustrationId: "rose"
      },
      {
        id: "sw_zay_1",
        letterId: "zay",
        arabicWord: "زَهْرَة",
        beforeGap: "",
        afterGap: "هْرَة",
        translit: "Zahra",
        french: "Fleur",
        illustrationId: "rose"
      },
      {
        id: "sw_zay_2",
        letterId: "zay",
        arabicWord: "كَنْز",
        beforeGap: "كَنْـ",
        afterGap: "",
        translit: "Kanz",
        french: "Trésor",
        illustrationId: "crown"
      },
      {
        id: "sw_zay_3",
        letterId: "zay",
        arabicWord: "زَرَافَة",
        beforeGap: "",
        afterGap: "رَافَة",
        translit: "Zarâfa",
        french: "Girafe",
        illustrationId: "camel"
      },
      {
        id: "sw_zay_4",
        letterId: "zay",
        arabicWord: "زَيْتُون",
        beforeGap: "",
        afterGap: "يْتُون",
        translit: "Zaytûn",
        french: "Olive",
        illustrationId: "tree"
      },
      {
        id: "sw_sin_1",
        letterId: "sin",
        arabicWord: "سَمَك",
        beforeGap: "",
        afterGap: "ـمَك",
        translit: "Samak",
        french: "Poisson",
        illustrationId: "fish"
      },
      {
        id: "sw_sin_2",
        letterId: "sin",
        arabicWord: "أَسَد",
        beforeGap: "أَ",
        afterGap: "ـد",
        translit: "Asad",
        french: "Lion",
        illustrationId: "lion"
      },
      {
        id: "sw_sin_3",
        letterId: "sin",
        arabicWord: "شَمْس",
        beforeGap: "شَمْـ",
        afterGap: "",
        translit: "Shams",
        french: "Soleil",
        illustrationId: "sun"
      },
      {
        id: "sw_sin_4",
        letterId: "sin",
        arabicWord: "سَحَاب",
        beforeGap: "",
        afterGap: "ـحَاب",
        translit: "Sahâb",
        french: "Nuage",
        illustrationId: "sun"
      },
      {
        id: "sw_sin_5",
        letterId: "sin",
        arabicWord: "سَاعَة",
        beforeGap: "",
        afterGap: "ـاعَة",
        translit: "Sâ‘a",
        french: "Horloge",
        illustrationId: "lantern"
      },
      {
        id: "sw_shin_1",
        letterId: "shin",
        arabicWord: "شَمْس",
        beforeGap: "",
        afterGap: "ـمْس",
        translit: "Shams",
        french: "Soleil",
        illustrationId: "sun"
      },
      {
        id: "sw_shin_2",
        letterId: "shin",
        arabicWord: "شَجَرَة",
        beforeGap: "",
        afterGap: "ـجَرَة",
        translit: "Shajara",
        french: "Arbre",
        illustrationId: "tree"
      },
      {
        id: "sw_shin_3",
        letterId: "shin",
        arabicWord: "رِيشَة",
        beforeGap: "رِيـ",
        afterGap: "ـة",
        translit: "Rîsha",
        french: "Plume",
        illustrationId: "bird"
      },
      {
        id: "sw_shin_4",
        letterId: "shin",
        arabicWord: "فَرَاشَة",
        beforeGap: "فَرَا",
        afterGap: "ـة",
        translit: "Farâsha",
        french: "Papillon",
        illustrationId: "rose"
      },
      {
        id: "sw_sad_1",
        letterId: "sad",
        arabicWord: "صَقْر",
        beforeGap: "",
        afterGap: "ـقْر",
        translit: "Saqr",
        french: "Faucon",
        illustrationId: "bird"
      },
      {
        id: "sw_sad_2",
        letterId: "sad",
        arabicWord: "قَصْر",
        beforeGap: "قَـ",
        afterGap: "ـر",
        translit: "Qasr",
        french: "Palais",
        illustrationId: "house"
      },
      {
        id: "sw_sad_3",
        letterId: "sad",
        arabicWord: "صَابُون",
        beforeGap: "",
        afterGap: "ـابُون",
        translit: "Sâbûn",
        french: "Savon",
        illustrationId: "star"
      },
      {
        id: "sw_sad_4",
        letterId: "sad",
        arabicWord: "صُنْدُوق",
        beforeGap: "",
        afterGap: "ـنْدُوق",
        translit: "Sundûq",
        french: "Coffre",
        illustrationId: "crown"
      },
      {
        id: "sw_dad_1",
        letterId: "dad",
        arabicWord: "ضَوْء",
        beforeGap: "",
        afterGap: "ـوْء",
        translit: "Daw’",
        french: "Lumière",
        illustrationId: "lantern"
      },
      {
        id: "sw_dad_2",
        letterId: "dad",
        arabicWord: "أَرْض",
        beforeGap: "أَرْ",
        afterGap: "",
        translit: "Ard",
        french: "Terre",
        illustrationId: "mountain"
      },
      {
        id: "sw_dad_3",
        letterId: "dad",
        arabicWord: "ضِفْدَع",
        beforeGap: "",
        afterGap: "ـفْدَع",
        translit: "Difda‘",
        french: "Grenouille",
        illustrationId: "tree"
      },
      {
        id: "sw_dad_4",
        letterId: "dad",
        arabicWord: "بَيْض",
        beforeGap: "بَيْـ",
        afterGap: "",
        translit: "Bayd",
        french: "Œuf",
        illustrationId: "bird"
      },
      {
        id: "sw_ta_e_1",
        letterId: "ta_emph",
        arabicWord: "طَيْر",
        beforeGap: "",
        afterGap: "ـيْر",
        translit: "Tayr",
        french: "Oiseau",
        illustrationId: "bird"
      },
      {
        id: "sw_ta_e_2",
        letterId: "ta_emph",
        arabicWord: "مَطَر",
        beforeGap: "مَـ",
        afterGap: "ـر",
        translit: "Matar",
        french: "Pluie",
        illustrationId: "tree"
      },
      {
        id: "sw_ta_e_3",
        letterId: "ta_emph",
        arabicWord: "طَمَاطِم",
        beforeGap: "",
        afterGap: "ـمَاطِم",
        translit: "Tamâtim",
        french: "Tomate",
        illustrationId: "apple"
      },
      {
        id: "sw_ta_e_4",
        letterId: "ta_emph",
        arabicWord: "طَبْل",
        beforeGap: "",
        afterGap: "ـبْل",
        translit: "Tabl",
        french: "Tambour",
        illustrationId: "star"
      },
      {
        id: "sw_dha_e_1",
        letterId: "dha_emph",
        arabicWord: "ظَرْف",
        beforeGap: "",
        afterGap: "ـرْف",
        translit: "Zarf",
        french: "Carnet",
        illustrationId: "book"
      },
      {
        id: "sw_dha_e_2",
        letterId: "dha_emph",
        arabicWord: "ظِلّ",
        beforeGap: "",
        afterGap: "ـلّ",
        translit: "Zill",
        french: "Ombre",
        illustrationId: "tree"
      },
      {
        id: "sw_dha_e_3",
        letterId: "dha_emph",
        arabicWord: "ظَبْي",
        beforeGap: "",
        afterGap: "ـبْي",
        translit: "Zaby",
        french: "Gazelle",
        illustrationId: "camel"
      },
      {
        id: "sw_dha_e_4",
        letterId: "dha_emph",
        arabicWord: "نَظَّارَة",
        beforeGap: "نَـ",
        afterGap: "ـارَة",
        translit: "Nazzâra",
        french: "Lunettes",
        illustrationId: "lantern"
      },
      {
        id: "sw_ayn_1",
        letterId: "ayn",
        arabicWord: "عَسَل",
        beforeGap: "",
        afterGap: "ـسَل",
        translit: "‘Asal",
        french: "Miel doré",
        illustrationId: "star"
      },
      {
        id: "sw_ayn_2",
        letterId: "ayn",
        arabicWord: "ثَعْلَب",
        beforeGap: "ثَـ",
        afterGap: "ـلَب",
        translit: "Tha‘lab",
        french: "Renard",
        illustrationId: "fox"
      },
      {
        id: "sw_ayn_3",
        letterId: "ayn",
        arabicWord: "عِنَب",
        beforeGap: "",
        afterGap: "ـنَب",
        translit: "‘Inab",
        french: "Raisin",
        illustrationId: "apple"
      },
      {
        id: "sw_ayn_4",
        letterId: "ayn",
        arabicWord: "عُصْفُور",
        beforeGap: "",
        afterGap: "ـصْفُور",
        translit: "‘Usfûr",
        french: "Moineau",
        illustrationId: "bird"
      },
      {
        id: "sw_ghayn_1",
        letterId: "ghayn",
        arabicWord: "غَابَة",
        beforeGap: "",
        afterGap: "ـابَة",
        translit: "Ghâba",
        french: "Forêt",
        illustrationId: "tree"
      },
      {
        id: "sw_ghayn_2",
        letterId: "ghayn",
        arabicWord: "غَزَال",
        beforeGap: "",
        afterGap: "ـزَال",
        translit: "Ghazâl",
        french: "Gazelle",
        illustrationId: "camel"
      },
      {
        id: "sw_ghayn_3",
        letterId: "ghayn",
        arabicWord: "غَيْمَة",
        beforeGap: "",
        afterGap: "ـيْمَة",
        translit: "Ghayma",
        french: "Nuage",
        illustrationId: "moon"
      },
      {
        id: "sw_ghayn_4",
        letterId: "ghayn",
        arabicWord: "غُصْن",
        beforeGap: "",
        afterGap: "ـصْن",
        translit: "Ghusn",
        french: "Branche",
        illustrationId: "tree"
      },
      {
        id: "sw_fa_1",
        letterId: "fa",
        arabicWord: "فَانُوس",
        beforeGap: "",
        afterGap: "ـانُوس",
        translit: "Fânûs",
        french: "Lanterne",
        illustrationId: "lantern"
      },
      {
        id: "sw_fa_2",
        letterId: "fa",
        arabicWord: "تُفَّاح",
        beforeGap: "تُـ",
        afterGap: "ـاح",
        translit: "Tuffâh",
        french: "Pomme",
        illustrationId: "apple"
      },
      {
        id: "sw_fa_3",
        letterId: "fa",
        arabicWord: "فِيل",
        beforeGap: "",
        afterGap: "ـيل",
        translit: "Fîl",
        french: "Éléphant",
        illustrationId: "camel"
      },
      {
        id: "sw_fa_4",
        letterId: "fa",
        arabicWord: "فَرَاشَة",
        beforeGap: "",
        afterGap: "ـرَاشَة",
        translit: "Farâsha",
        french: "Papillon",
        illustrationId: "rose"
      },
      {
        id: "sw_qaf_1",
        letterId: "qaf",
        arabicWord: "قَمَر",
        beforeGap: "",
        afterGap: "ـمَر",
        translit: "Qamar",
        french: "Lune",
        illustrationId: "moon"
      },
      {
        id: "sw_qaf_2",
        letterId: "qaf",
        arabicWord: "صَقْر",
        beforeGap: "صَـ",
        afterGap: "ـر",
        translit: "Saqr",
        french: "Faucon",
        illustrationId: "bird"
      },
      {
        id: "sw_qaf_3",
        letterId: "qaf",
        arabicWord: "قَلَم",
        beforeGap: "",
        afterGap: "ـلَم",
        translit: "Qalam",
        french: "Crayon",
        illustrationId: "book"
      },
      {
        id: "sw_qaf_4",
        letterId: "qaf",
        arabicWord: "قِطّ",
        beforeGap: "",
        afterGap: "ـطّ",
        translit: "Qitt",
        french: "Chaton",
        illustrationId: "fox"
      },
      {
        id: "sw_kaf_1",
        letterId: "kaf",
        arabicWord: "كِتَاب",
        beforeGap: "",
        afterGap: "ـتَاب",
        translit: "Kitâb",
        french: "Livre",
        illustrationId: "book"
      },
      {
        id: "sw_kaf_2",
        letterId: "kaf",
        arabicWord: "مَلِك",
        beforeGap: "مَلِـ",
        afterGap: "",
        translit: "Malik",
        french: "Roi",
        illustrationId: "crown"
      },
      {
        id: "sw_kaf_3",
        letterId: "kaf",
        arabicWord: "سَمَك",
        beforeGap: "سَمَـ",
        afterGap: "",
        translit: "Samak",
        french: "Poisson",
        illustrationId: "fish"
      },
      {
        id: "sw_kaf_4",
        letterId: "kaf",
        arabicWord: "كُرْسِي",
        beforeGap: "",
        afterGap: "ـرْسِي",
        translit: "Kursî",
        french: "Chaise",
        illustrationId: "house"
      },
      {
        id: "sw_lam_1",
        letterId: "lam",
        arabicWord: "لَيْمُون",
        beforeGap: "",
        afterGap: "ـيْمُون",
        translit: "Laymûn",
        french: "Citron",
        illustrationId: "tree"
      },
      {
        id: "sw_lam_2",
        letterId: "lam",
        arabicWord: "جَمَل",
        beforeGap: "جَمَـ",
        afterGap: "",
        translit: "Jamal",
        french: "Chameau",
        illustrationId: "camel"
      },
      {
        id: "sw_lam_3",
        letterId: "lam",
        arabicWord: "عَسَل",
        beforeGap: "عَسَـ",
        afterGap: "",
        translit: "‘Asal",
        french: "Miel doré",
        illustrationId: "star"
      },
      {
        id: "sw_lam_4",
        letterId: "lam",
        arabicWord: "لُعْبَة",
        beforeGap: "",
        afterGap: "ـعْبَة",
        translit: "Lu‘ba",
        french: "Jouet",
        illustrationId: "star"
      },
      {
        id: "sw_mim_1",
        letterId: "mim",
        arabicWord: "مَلِك",
        beforeGap: "",
        afterGap: "ـلِك",
        translit: "Malik",
        french: "Roi",
        illustrationId: "crown"
      },
      {
        id: "sw_mim_2",
        letterId: "mim",
        arabicWord: "قَمَر",
        beforeGap: "قَـ",
        afterGap: "ـر",
        translit: "Qamar",
        french: "Lune",
        illustrationId: "moon"
      },
      {
        id: "sw_mim_3",
        letterId: "mim",
        arabicWord: "سَمَك",
        beforeGap: "سَـ",
        afterGap: "ـك",
        translit: "Samak",
        french: "Poisson",
        illustrationId: "fish"
      },
      {
        id: "sw_mim_4",
        letterId: "mim",
        arabicWord: "مَوْز",
        beforeGap: "",
        afterGap: "ـوْز",
        translit: "Mawz",
        french: "Banane",
        illustrationId: "apple"
      },
      {
        id: "sw_nun_1",
        letterId: "nun",
        arabicWord: "نَجْم",
        beforeGap: "",
        afterGap: "ـجْم",
        translit: "Najm",
        french: "Étoile",
        illustrationId: "star"
      },
      {
        id: "sw_nun_2",
        letterId: "nun",
        arabicWord: "فَانُوس",
        beforeGap: "فَا",
        afterGap: "ـوس",
        translit: "Fânûs",
        french: "Lanterne",
        illustrationId: "lantern"
      },
      {
        id: "sw_nun_3",
        letterId: "nun",
        arabicWord: "رُمَّان",
        beforeGap: "رُمَّا",
        afterGap: "",
        translit: "Rummân",
        french: "Grenade",
        illustrationId: "apple"
      },
      {
        id: "sw_nun_4",
        letterId: "nun",
        arabicWord: "نَحْلَة",
        beforeGap: "",
        afterGap: "ـحْلَة",
        translit: "Nahla",
        french: "Abeille",
        illustrationId: "rose"
      },
      {
        id: "sw_ha_r_1",
        letterId: "ha_round",
        arabicWord: "هِلَال",
        beforeGap: "",
        afterGap: "ـلَال",
        translit: "Hilâl",
        french: "Croissant",
        illustrationId: "moon"
      },
      {
        id: "sw_ha_r_2",
        letterId: "ha_round",
        arabicWord: "زَهْرَة",
        beforeGap: "زَ",
        afterGap: "ـرَة",
        translit: "Zahra",
        french: "Fleur",
        illustrationId: "rose"
      },
      {
        id: "sw_ha_r_3",
        letterId: "ha_round",
        arabicWord: "ذَهَب",
        beforeGap: "ذَ",
        afterGap: "ـب",
        translit: "Dhahab",
        french: "Or",
        illustrationId: "crown"
      },
      {
        id: "sw_ha_r_4",
        letterId: "ha_round",
        arabicWord: "هَدِيَّة",
        beforeGap: "",
        afterGap: "ـدِيَّة",
        translit: "Hadiyya",
        french: "Cadeau",
        illustrationId: "crown"
      },
      {
        id: "sw_ha_r_5",
        letterId: "ha_round",
        arabicWord: "هَرَم",
        beforeGap: "",
        afterGap: "ـرَم",
        translit: "Haram",
        french: "Pyramide",
        illustrationId: "mountain"
      },
      {
        id: "sw_waw_1",
        letterId: "waw",
        arabicWord: "وَرْد",
        beforeGap: "",
        afterGap: "رْد",
        translit: "Ward",
        french: "Rose",
        illustrationId: "rose"
      },
      {
        id: "sw_waw_2",
        letterId: "waw",
        arabicWord: "فَانُوس",
        beforeGap: "فَانُـ",
        afterGap: "س",
        translit: "Fânûs",
        french: "Lanterne",
        illustrationId: "lantern"
      },
      {
        id: "sw_waw_3",
        letterId: "waw",
        arabicWord: "حُوت",
        beforeGap: "حُـ",
        afterGap: "ت",
        translit: "Hût",
        french: "Baleine",
        illustrationId: "fish"
      },
      {
        id: "sw_waw_4",
        letterId: "waw",
        arabicWord: "وَلَد",
        beforeGap: "",
        afterGap: "لَد",
        translit: "Walad",
        french: "Enfant",
        illustrationId: "house"
      },
      {
        id: "sw_ya_1",
        letterId: "ya",
        arabicWord: "يَاسَمِين",
        beforeGap: "",
        afterGap: "ـاسَمِين",
        translit: "Yâsamîn",
        french: "Jasmin",
        illustrationId: "rose"
      },
      {
        id: "sw_ya_2",
        letterId: "ya",
        arabicWord: "بَيْت",
        beforeGap: "بَـ",
        afterGap: "ـت",
        translit: "Bayt",
        french: "Maison",
        illustrationId: "house"
      },
      {
        id: "sw_ya_3",
        letterId: "ya",
        arabicWord: "طَيْر",
        beforeGap: "طَـ",
        afterGap: "ـر",
        translit: "Tayr",
        french: "Oiseau",
        illustrationId: "bird"
      },
      {
        id: "sw_ya_4",
        letterId: "ya",
        arabicWord: "يَد",
        beforeGap: "",
        afterGap: "ـد",
        translit: "Yad",
        french: "Main",
        illustrationId: "star"
      }
    ]
  };

  // ../../src/data/wordSlateBank.ts
  var VALID_LETTER_IDS2 = new Set(ARABIC_LETTERS.map((letter) => letter.id));
  var VALIDATED_WORD_SLATE_BANK = assertValidResource(
    validateWordSlateBankResource(word_slate_bank_default, {
      expectedLanguageId: "ar",
      validLetterIds: VALID_LETTER_IDS2
    }),
    "src/curriculum/resources/ar/word-slate-bank.json"
  );
  var SLATE_WORDS_BANK = VALIDATED_WORD_SLATE_BANK.items;

  // ../../src/curriculum/resources/instructions/fr/audio-phrases.json
  var audio_phrases_default = {
    schemaVersion: 1,
    languageId: "fr",
    phrases: [
      {
        id: "inst_letter_hunt",
        category: "instruction",
        text: "Écoute bien et touche la bonne lettre arabe."
      },
      {
        id: "inst_word_builder",
        category: "instruction",
        text: "Écoute le mot et touche les lettres de droite à gauche."
      },
      {
        id: "inst_calligraphy",
        category: "instruction",
        text: "Pars du point doré et suis les repères avec ton doigt."
      },
      {
        id: "inst_memory",
        category: "instruction",
        text: "Retourne deux cartes pour trouver les paires qui vont ensemble."
      },
      {
        id: "inst_alphabet_order",
        category: "instruction",
        text: "Mélange les lettres puis remets l’alphabet dans le bon ordre."
      },
      {
        id: "inst_draw_word",
        category: "instruction",
        text: "Écoute le mot et dessine la lettre manquante sur l’ardoise."
      },
      {
        id: "inst_draw_animals",
        category: "instruction",
        text: "Colorie et dessine l’animal avec les couleurs de ton choix."
      },
      {
        id: "inst_alphabet_explorer",
        category: "instruction",
        text: "Touche une lettre, une voyelle ou un mot pour l’écouter."
      },
      {
        id: "inst_vocal_test",
        category: "instruction",
        text: "Écoute d’abord la lettre, puis appuie sur le micro pour la prononcer."
      },
      {
        id: "enc_bravo_1",
        category: "encouragement",
        text: "Bravo ! C’est exactement ça."
      },
      {
        id: "enc_bravo_2",
        category: "encouragement",
        text: "Super travail ! Continue comme ça."
      },
      {
        id: "enc_bravo_3",
        category: "encouragement",
        text: "Excellent ! Tu fais de beaux progrès."
      },
      {
        id: "enc_game_complete",
        category: "encouragement",
        text: "Félicitations ! Tu as terminé le jeu et gagné des étoiles."
      },
      {
        id: "enc_vocal_success",
        category: "encouragement",
        text: "Bravo ! Tu as très bien prononcé la lettre."
      },
      {
        id: "enc_draw_success",
        category: "encouragement",
        text: "Superbe dessin ! Tu gagnes des étoiles."
      },
      {
        id: "retry_1",
        category: "encouragement",
        text: "Essaie encore ! Tu vas y arriver."
      },
      {
        id: "retry_2",
        category: "encouragement",
        text: "Presque ! Écoute bien et réessaie."
      },
      {
        id: "retry_rtl",
        category: "encouragement",
        text: "N’oublie pas : en arabe, on commence toujours par la droite."
      },
      {
        id: "retry_draw_first",
        category: "encouragement",
        text: "Dessine d’abord la lettre sur l’ardoise avant de valider."
      },
      {
        id: "retry_vocal_uncertain",
        category: "encouragement",
        text: "On n’a pas bien entendu. Rapproche-toi du micro et réessaie."
      }
    ]
  };

  // ../../src/data/frenchAudioPhrases.ts
  var VALIDATED_FRENCH_PHRASES = assertValidResource(
    validateAudioPhrasesResource(audio_phrases_default, { expectedLanguageId: "fr" }),
    "src/curriculum/resources/instructions/fr/audio-phrases.json"
  );
  var FRENCH_AUDIO_PHRASES = VALIDATED_FRENCH_PHRASES.phrases;
  var FRENCH_PHRASE_MAP = Object.fromEntries(
    FRENCH_AUDIO_PHRASES.map((p) => [p.id, p])
  );

  // ../../src/utils/audioInventory.ts
  function normalizeAudioText(text) {
    return text.normalize("NFC").replace(/\s+/g, " ").trim();
  }
  var ISOLATED_TO_NAME_MAP = new Map(
    ARABIC_LETTERS.map((l) => [normalizeAudioText(l.letter), normalizeAudioText(l.arabicName)])
  );

  // ../../src/utils/alifWordBank.ts
  var ALLOWED_STORY_IDS = [
    "lion",
    "house",
    "apple",
    "fox",
    "camel",
    "moon",
    "sun",
    "fish",
    "star",
    "book",
    "rose",
    "bird",
    "mountain",
    "tree",
    "crown",
    "lantern"
  ];
  var ALLOWED_ANIMAL_SHAPES = [
    "lion",
    "rabbit",
    "octopus",
    "cow",
    "duck",
    "owl",
    "crocodile",
    "whale",
    "fox",
    "snake",
    "camel",
    "chicken",
    "horse",
    "sheep",
    "ladybug",
    "bear",
    "rooster",
    "dolphin",
    "wolf",
    "hedgehog",
    "reindeer",
    "mouse",
    "giraffe",
    "turtle",
    "fish",
    "squirrel",
    "butterfly",
    "shark",
    "falcon",
    "sparrow",
    "frog",
    "peacock",
    "gazelle",
    "spider",
    "elephant",
    "cat",
    "monkey",
    "dog",
    "stork",
    "goat",
    "tiger",
    "bee",
    "goose",
    "dragonfly"
  ];
  var ALLOWED_PICTOGRAM_IDS = [
    "door",
    "sea",
    "milk",
    "bread",
    "water",
    "key",
    "boat",
    "ball",
    "clock",
    "pen",
    "cloud",
    "drum",
    "gift",
    "glasses",
    "egg",
    "chair",
    "honey",
    "banana",
    "carrot",
    "grape",
    "snow",
    "tent",
    "soap",
    "toy",
    "hand",
    "corn",
    "pyramid",
    "boy",
    "rain"
  ];

  // ../../src/curriculum/annualPlan.ts
  function normalizeAnnualAnswer(value, diacritics) {
    const normalized = value.normalize("NFC");
    const letters2 = diacritics === "ignore" ? normalized.replace(/[\u064B-\u0652\u0670]/gu, "") : normalized;
    return letters2.trim().replace(/\s+/gu, " ");
  }
  function matchesAnnualAnswer(value, task) {
    const normalized = normalizeAnnualAnswer(value, task.diacritics);
    return Boolean(normalized) && task.answersAr.some(
      (answer) => normalizeAnnualAnswer(answer, task.diacritics) === normalized
    );
  }
  var knownVisualTokens = /* @__PURE__ */ new Set([
    ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
    ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
    ...ALLOWED_STORY_IDS.map((id) => `story:${id}`)
  ]);

  // prototype/app.ts
  var { data, glyphs, profile, artwork, audio, letters, numbers } = window.alif;
  var $ = (selector) => document.querySelector(selector);
  var main = $("main");
  var panel = $("dialog");
  var status = $("[role=status]");
  var esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  var icon = (s) => artwork[s] || glyphs[s] || ((s == null ? void 0 : s.startsWith("media/")) || (s == null ? void 0 : s.startsWith("data:image/")) ? '<img alt="" src="' + esc(s) + '">' : glyphs.Sparkles);
  var initial = new URLSearchParams(location.search).get("niveau");
  var storageKey = "alif.maquette.navigation.01";
  var state = { level: "3P", recent: {}, work: {}, passed: {}, seen: {}, mute: false, animated: true };
  try {
    Object.assign(state, JSON.parse(localStorage.getItem(storageKey) || "{}"));
  } catch {
  }
  var level = initial && data[initial] ? initial : state.level;
  if (!data[level]) level = "3P";
  var c = data[level];
  var live = false;
  var timer = 0;
  var player;
  var help = "";
  var currentTask;
  var work = {};
  var keyGroup = 0;
  var wordTiles = [];
  var requiredAudio = false;
  var visit = (route) => ({ route, filter: "", scroll: 0, index: 0, frame: 0, answers: [], free: false });
  var stack = [visit("home")];
  var topPage = () => stack[stack.length - 1];
  var unitFor = (id) => c.units.find((u) => u.lessons.some((l) => l.id === id));
  var findLesson = (id) => {
    var _a;
    return (_a = unitFor(id)) == null ? void 0 : _a.lessons.find((l) => l.id === id);
  };
  var originRoute = () => {
    var _a;
    return ((_a = stack[stack.length - 2]) == null ? void 0 : _a.route) || "home";
  };
  var key = (id) => level + "/" + id;
  var passed = (l) => !!state.passed[key(l.check)];
  function save() {
    state.level = level;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      toast("La sauvegarde reste ouverte dans cet onglet.");
    }
  }
  function toast(msg, mood = "idle") {
    clearTimeout(timer);
    status.textContent = msg;
    const f = $(".alif-supervisor");
    if (f) f.dataset.state = mood;
    timer = window.setTimeout(() => {
      status.textContent = "";
      if (f) f.dataset.state = "idle";
    }, 3e3);
  }
  function steps(l) {
    if (l.steps.length) return l.steps;
    return [
      { id: "fiche", title: "Le modèle", bodyFr: l.body, textAr: l.model, phase: "understand" },
      ...l.practice.map((id) => ({ id, title: "À toi de jouer", phase: "practice", taskId: id }))
    ];
  }
  function resume() {
    var _a, _b;
    for (const r of state.recent[level] || []) {
      const l = findLesson(r.id);
      if (!l) continue;
      const list = steps(l), index = list.findIndex((s) => s.id === r.step);
      if (index >= 0) return { l, index, frame: Math.min(r.frame || 0, Math.max(0, (((_a = list[index].frames) == null ? void 0 : _a.length) || 1) - 1)) };
    }
    return { l: (_b = c.units[0]) == null ? void 0 : _b.lessons[0], index: 0, frame: 0 };
  }
  function remember(l, s) {
    const v = topPage();
    state.seen[key(l.id)] = true;
    if (!v.free && !v.review && !passed(l)) {
      const rest = (state.recent[level] || []).filter((r) => r.id !== l.id);
      state.recent[level] = [{ id: l.id, step: s.id, frame: v.frame }, ...rest];
    }
    save();
  }
  var pictures = {
    "book-open": "BookOpen",
    "numbers-blocks": "Blocks",
    palette: "Paintbrush",
    mic: "Mic",
    sparkles: "Sparkles",
    puzzle: "Puzzle",
    "pen-tool": "PencilLine",
    gem: "Gem",
    gamepad: "Gamepad2",
    alphabet: "BookOpen",
    numbers: "Blocks",
    draw: "animal:horse",
    vocal: "Mic",
    "letter-hunt": "Search",
    "word-builder": "Puzzle",
    calligraphy: "pictogram:pen",
    memory: "LayoutGrid",
    "alphabet-order": "Blocks",
    "treasure-chest": "pictogram:gift",
    "draw-word": "NotebookPen"
  };
  var unitsArt = {
    bonjour: "story:sun",
    classe: "pictogram:chair",
    jouets: "pictogram:ball",
    animaux: "story:lion",
    vetements: "media/vis_p1_haqiba.svg",
    "notre-bibliotheque": "story:book",
    maison: "story:house",
    marche: "story:apple",
    quartier: "story:tree",
    corps: "pictogram:hand",
    meteo: "pictogram:rain",
    trajet: "pictogram:boat",
    loisirs: "pictogram:ball",
    jardin: "story:rose",
    repas: "pictogram:bread",
    amis: "HeartHandshake",
    journee: "pictogram:clock",
    sante: "HeartHandshake",
    bibliotheque: "story:book",
    metiers: "School",
    "projet-coin-lecture": "story:book",
    sport: "pictogram:ball",
    nature: "animal:bee",
    ville: "MapPin",
    journal: "Newspaper",
    entraide: "Users",
    eau: "pictogram:water",
    recit: "story:lantern",
    sources: "Newspaper",
    "jardin-projet": "story:tree",
    revision: "pictogram:pen",
    "atelier-lecture": "story:book",
    media: "Newspaper",
    "atelier-langue": "pictogram:pen",
    rencontre: "MessageCircle",
    "revision-ecrite": "Search",
    "projet-final": "story:star"
  };
  function art(s) {
    var _a;
    const rules = [[/écri|révis|transfor|copie|dessin/i, "pictogram:pen"], [/écout|voyelle|son |entend/i, "Headphones"], [/étiquette|objet/i, "pictogram:gift"], [/biblioth|livre|lecture|li[rs] /i, "story:book"], [/jardin|nature/i, "story:tree"], [/classe|école/i, "School"], [/trajet|chemin/i, "MapPin"], [/repas|marché/i, "ShoppingBasket"], [/eau/i, "pictogram:water"], [/jeu/i, "pictogram:ball"], [/journa|publ/i, "Newspaper"], [/ami|famille|entraide/i, "Users"], [/parl|demande|oral|dialogue/i, "MessageCircle"], [/temps|ciel/i, "pictogram:clock"], [/indice|vérifi|trouv/i, "Search"], [/phrase|mot/i, "BookOpen"]];
    return ((_a = rules.find(([r]) => r.test(s))) == null ? void 0 : _a[1]) || "BookMarked";
  }
  function toolCard(id) {
    const t = c.tools.find((a) => a.id === id);
    return ["tool/" + id, t.title, t.exercise === "dictation" ? "Headphones" : id === "copier-phrases" ? "NotebookPen" : pictures[t.route]];
  }
  function roots() {
    var _a;
    const a = [];
    if (c.units.length) a.push(["program", "Mon programme", "story:book", c.units.length + " unités"]);
    if (c.hub) a.push(["hub", "Les ateliers", "Puzzle", c.tools.length + " activités"]);
    for (const t of c.themes) {
      const size = ((_a = t.notions) == null ? void 0 : _a.length) || t.ids.length;
      const glyph = { "games": "Gamepad2", "3p-syllabes": "BookOpen", "3p-mots": "Headphones", "6p-transformer": "Blocks", "6p-reviser": "NotebookPen", "theme-2p-everyday-words": "story:house", "theme-2p-thematic-vocab": "story:apple" }[t.id] || pictures[t.icon];
      a.push([
        size === 1 && t.ids.length ? "tool/" + t.ids[0] : "group/" + t.id,
        t.title,
        glyph,
        size > 1 ? size + (t.notions ? " idées" : " activités") : "Commencer"
      ]);
    }
    return a;
  }
  function btn(action, label, glyph = "", cls = "", compact = false) {
    return `<button class="${cls}" data-go="${esc(action)}" aria-label="${esc(label)}" title="${esc(label)}">${glyph ? icon(glyph) : ""}${compact ? "" : esc(label)}</button>`;
  }
  function cards(list) {
    return '<div class="cards">' + list.map(([route, label, glyph, hint, ratio, badge], i) => `<button data-go="${esc(route)}" class="card tone${i % 6}">${badge ? "<b>" + esc(badge) + "</b>" : ""}<span class="symbol">${icon(glyph)}</span>
  <span>${esc(label)}</span>${hint ? "<small>" + esc(hint) + "</small>" : ""}
  ${ratio === void 0 ? "" : '<span class="progress"><span><i style="width:' + ratio + '%"></i></span>' + ratio + "%</span>"}</button>`).join("") + "</div>";
  }
  function fox() {
    return `<button class="alif-supervisor" data-go="help" data-state="idle" data-animated="${state.animated}" aria-label="Aide du Fennec">${icon("fox")}</button>`;
  }
  var heading = (context, title, sub = "") => `<div class="heading"><div><small>${esc(context)}</small><h1 tabindex="-1">${esc(title)}</h1>${sub ? "<p>" + esc(sub) + "</p>" : ""}</div>${fox()}</div>`;
  var wrap = (s) => '<section class="scroll"><div class="wrap">' + s + "</div></section>";
  function levels() {
    return '<select aria-label="Niveau scolaire">' + Object.keys(data).map((k) => "<option " + (level === k ? "selected" : "") + ">" + k + "</option>").join("") + "</select>";
  }
  function home() {
    const r = resume(), l = r.l;
    const start = l ? `<button class="resume" data-go="resume">${icon("Play")}<span>Continuer mon programme<small>${esc(l.title)}</small></span>${icon("ChevronRight")}</button>` : '<div class="note">1P · Proposition de navigation à valider</div><button class="resume" data-go="tool/letter-hunt">' + icon("Play") + "Jouer maintenant" + icon("ChevronRight") + "</button>";
    return wrap(`<div class="hero">${fox()}<div><div class="rank">${esc(profile.rank)} ${levels()}</div><h1 tabindex="-1">Bonjour !</h1><p>Qu’as-tu envie d’apprendre ?</p></div></div>` + start + cards(roots()));
  }
  function program() {
    const units = c.units.map((u, i) => {
      const count = u.lessons.filter(passed).length;
      return ["unit/" + u.id, u.title, unitsArt[u.id] || art(u.title), u.lessons.length + " leçons", Math.round(count * 100 / u.lessons.length)];
    });
    return wrap(heading(level, "Mon programme", "Choisis ton aventure !") + cards(units) + "<h2>Mes repères</h2>" + cards([["check/" + c.diag, "Évaluation de départ", "Flag"], ["check/" + c.final, "Bilan du niveau", "Trophy"]]));
  }
  function unit(id) {
    const u = c.units.find((x) => x.id === id);
    return wrap(heading(level + " · Mon programme", u.title, "Choisis ta leçon !") + cards([
      ...u.lessons.map((l, i) => ["lesson/" + l.id, l.title, art(l.title), passed(l) ? "Bilan réussi" : state.seen[key(l.id)] ? "Déjà ouverte" : "À découvrir", void 0, "Leçon " + (i + 1)]),
      ["check/" + u.check, "Bilan de l’unité", "Trophy"]
    ]));
  }
  function group(id) {
    var _a;
    if (!id) return wrap(heading(level, "Les ateliers", "Choisis ton activité !") + cards(c.tools.map((a) => toolCard(a.id))));
    const t = c.themes.find((x) => x.id === id), f = topPage().filter;
    const contexts = t.filter ? (_a = c.contexts) == null ? void 0 : _a.filter((x) => {
      var _a2;
      return (_a2 = t.notions) == null ? void 0 : _a2.some((n) => {
        var _a3;
        return (_a3 = n.contextIds) == null ? void 0 : _a3.includes(x.id);
      });
    }) : [];
    const filters = contexts && contexts.length > 1 ? '<div class="filters" role="group" aria-label="Thématiques">' + [{ id: "", labelFr: "Tous" }, ...contexts].map((x) => `<button data-go="filter/${x.id}" aria-pressed="${x.id === f}">${esc(x.labelFr)}</button>`).join("") + "</div>" : "";
    const list = t.notions ? t.notions.filter((n) => {
      var _a2;
      return !f || ((_a2 = n.contextIds) == null ? void 0 : _a2.includes(f));
    }).map((n) => ["lesson/" + n.lessonId + "/" + (n.stepId || ""), n.titleFr, art(n.titleFr), unitFor(n.lessonId).title + (passed(findLesson(n.lessonId)) ? " · Bilan réussi" : "")]) : t.ids.map(toolCard);
    return wrap(heading(level, t.title, t.notions ? "Choisis une idée !" : "Choisis une activité !") + filters + cards(list));
  }
  var ar = (s, cls = "") => s ? '<div lang="ar" dir="rtl" class="arabic ' + cls + '">' + esc(s) + "</div>" : "";
  var picture = (s, label = "") => s ? '<div class="picture" role="img" aria-label="' + esc(label) + '">' + icon(s) + "</div>" : "";
  var listen = (sound, label = "Écouter") => sound && audio[sound] ? btn("sound/" + sound, label, "Volume2") : "";
  var supportFor = (ref) => {
    var _a;
    return (_a = c.supports) == null ? void 0 : _a.find((x) => x.id === ref);
  };
  function support(s, focus) {
    var _a;
    if (!s) return "";
    const present = (x) => {
      var _a2;
      return picture(x.image, x.labelFr || x.titleFr || x.textAr) + (focus && ((_a2 = x.textAr) == null ? void 0 : _a2.includes(focus)) ? ar(x.textAr, "passage").replace(esc(focus), "<mark>" + esc(focus) + "</mark>") : ar(x.textAr, x.textAr && x.textAr.length > 28 ? "passage" : "")) + (x.labelFr || x.titleFr ? "<strong>" + esc(x.labelFr || x.titleFr) + "</strong>" : "") + listen(x.sound);
    };
    const group2 = s.cards || s.words;
    return present(s) + (group2 ? '<div class="examples">' + group2.map((x) => "<section>" + present(x) + "</section>").join("") + "</div>" : "") + (focus && !((_a = s.textAr) == null ? void 0 : _a.includes(focus)) && !(group2 == null ? void 0 : group2.some((x) => {
      var _a2;
      return (_a2 = x.textAr) == null ? void 0 : _a2.includes(focus);
    })) ? ar(focus, "passage") : "");
  }
  function slate(model = "") {
    return '<div class="slate"><canvas width="960" height="500" aria-label="Ardoise pour le doigt ou le stylet"></canvas></div><div class="row">' + btn("undo", "Annuler", "Undo2") + btn("clear", "Effacer", "Eraser") + (model ? btn("compare", "Comparer", "Eye") : "") + "</div>" + (model && work.compare ? ar(model) : "");
  }
  var signs = ["Fatha", "Damma", "Kasra", "Soukoun", "Chadda", "Tanwin fatha", "Tanwin damma", "Tanwin kasra", "Alif suscrit"];
  var groups = ["ابتثجحخدذرزسشصضطظعغفقكلمنهوي", "أإآءؤئةىٱ", "ًٌٍَُِّْٰ", "،؛؟.!«»…:ـ"];
  function keys() {
    return '<div class="keysets">' + ["Lettres", "Variantes", "Signes", "Ponct."].map((s, i) => '<button data-go="keys/' + i + '" aria-pressed="' + (keyGroup === i) + '">' + s + "</button>").join("") + '</div><div dir="rtl" lang="ar" class="keys">' + Array.from(groups[keyGroup]).map((k, i) => keyGroup === 2 ? '<button data-go="type/' + i + '" aria-label="' + signs[i] + '">◌' + k + "</button>" : btn("type/" + i, k)).join("") + '</div><div class="row">' + btn("right", "Vers la droite", "ChevronRight", "", true) + btn("space", "Espace") + btn("left", "Vers la gauche", "ChevronLeft", "", true) + btn("delete", "Effacer un signe", "Delete", "", true) + "</div>";
  }
  function keyboard(long = false) {
    return '<section class="keyboard">' + (work.first ? "<small>Premier jet</small>" + ar(work.first, "passage") : "") + "<label>" + (work.first ? "Ma révision" : long ? "Mon brouillon" : "Ma réponse") + '<textarea lang="ar" dir="rtl" inputmode="none" rows="' + (long ? 3 : 1) + '" maxlength="' + (long ? 1800 : 180) + '">' + esc(work.text) + '</textarea></label><div class="pad">' + keys() + "</div></section>";
  }
  function assembly(tokens, join = false) {
    wordTiles = tokens;
    const picked = work.pick || [];
    return ar(picked.map((i) => tokens[i]).join(join ? "" : " ") || "…", "assembled") + '<div class="row tokens" dir="rtl">' + tokens.map((s, i) => '<button dir="auto" lang="ar" data-go="tile/' + i + '" ' + (picked.includes(i) ? "disabled" : "") + ">" + esc(s) + "</button>").reverse().join("") + "</div>" + btn("remove", "Enlever", "Undo2");
  }
  function choices(list) {
    return '<div class="answers">' + list.map((s, i) => {
      var _a;
      return '<button data-go="pick/' + i + '" aria-pressed="' + (i === ((_a = work.pick) == null ? void 0 : _a[0])) + '"><span ' + (/^[\u0600-\u06ff]/.test(s) ? 'dir="rtl" lang="ar"' : 'dir="auto"') + ">" + esc(s) + "</span></button>";
    }).join("") + "</div>";
  }
  function useWork(id) {
    var _a, _b;
    work = (_a = state.work)[_b = key(id)] ?? (_a[_b] = {});
  }
  function taskBody(t, ref, writing = false) {
    var _a, _b;
    currentTask = t;
    useWork(t.id);
    help = t.hintFr || help || t.promptFr;
    const media = supportFor(t.supportRef || ref);
    const hearing = t.listening || t.listenToSupport;
    const sound = ((_a = t.listening) == null ? void 0 : _a.audioId) || (media == null ? void 0 : media.sound);
    requiredAudio = !!hearing;
    let out = '<p class="prompt">' + esc(t.promptFr) + "</p>" + ar(t.promptAr, "passage") + ar(t.textAr);
    if (hearing) {
      out += listen(sound);
      if (!sound || !audio[sound] || state.mute) {
        const script = ((_b = t.listening) == null ? void 0 : _b.scriptAr) || (media == null ? void 0 : media.textAr) || (media == null ? void 0 : media.adultFr);
        if (script) out += "<details><summary>Pour l’adulte · lire à voix haute</summary>" + ar(script, "passage") + btn("heard", "Lecture faite") + "</details>";
        else out += "<p>Un adulte peut lire la consigne avec toi.</p>" + btn("heard", "Lecture faite");
      }
    } else out += support(media);
    if (t.kind === "choice") out += choices(t.options);
    if (t.kind === "ordering") out += assembly([...t.tokens], t.joinTokens);
    if (t.kind === "short-answer") out += keyboard() + (t.allowHandwriting ? "<details><summary>Essayer sur l’ardoise</summary>" + slate(t.answersAr[0]) + "</details>" : "");
    if (t.kind === "revision" || t.kind === "observation") {
      if (t.kind === "revision") out += keyboard(true) + (!work.first ? btn("revise", "Passer à la relecture", "PencilLine") : "");
      else if (t.manuscript) out += slate();
      else if (writing || /écris|rédige|brouillon|rédaction/i.test(t.promptFr)) out += keyboard(true);
      out += '<details class="criteria"><summary>Observation par un adulte</summary>' + t.criteriaFr.map((s, i) => {
        var _a2;
        return '<label><input type="checkbox" data-criterion="' + i + '" ' + (((_a2 = work.observed) == null ? void 0 : _a2.includes(i)) ? "checked" : "") + ">" + esc(s) + "</label>";
      }).join("") + btn("verify", "Confirmer l’observation", "Check", "primary") + "</details>" + btn("practice", "Terminer sans évaluation");
    } else out += btn("verify", "Vérifier", "Check", "primary");
    if (t.hintFr) out += btn("hint", "Un indice", "Lightbulb");
    return out;
  }
  var phaseLabels = { discover: "Découvre", understand: "Comprends", practice: "Entraîne-toi", review: "Bilan" };
  var phaseIcons = { discover: "Eye", understand: "Lightbulb", practice: "PencilLine", review: "Trophy" };
  function lesson(id) {
    var _a;
    const l = findLesson(id), u = unitFor(id), v = topPage(), i = v.index;
    const t = c.themes.find((t2) => "group/" + t2.id === originRoute());
    const list = steps(l), s = list[i], media = supportFor(s.supportRef);
    remember(l, s);
    help = l.remedy;
    const phases = [.../* @__PURE__ */ new Set([...list.map((s2) => s2.phase), "review"])];
    const tabs = phases.map((ph) => `<button data-go="${ph === "review" ? "result/" + id : "step/" + list.findIndex((s2) => s2.phase === ph)}" aria-current="${ph === s.phase ? "step" : "false"}">${icon(phaseIcons[ph])}${phaseLabels[ph]}</button>`).join("");
    let content = "<h2>" + esc(s.title) + "</h2>";
    if (s.taskId) content += (s.bodyFr ? "<p>" + esc(s.bodyFr) + "</p>" : "") + ar(s.textAr) + taskBody(c.tasks[s.taskId], s.supportRef, l.domains.includes("writing") && level !== "3P");
    else {
      content += support(media, s.focusAr) + ar(s.textAr, s.textAr && s.textAr.length > 28 ? "passage" : "") + (s.bodyFr ? "<p>" + esc(s.bodyFr) + "</p>" : "");
      if (s.frames) {
        const [part, ...rest] = s.frames[v.frame].split(" · ");
        content += '<div class="example"><small>Exemple ' + (v.frame + 1) + " / " + s.frames.length + "</small>" + (/^[\u0600-\u06ff]/.test(part) ? ar(part, "passage") : "<p>" + esc(part) + "</p>") + "<p>" + esc(rest.join(" · ")) + "</p></div>";
      }
    }
    if (l.acts.length) content += '<div class="tools">' + l.acts.map((a) => btn("tool/" + a, toolCard(a)[1], toolCard(a)[2])).join("") + "</div>";
    const more = i + 1 < list.length || v.frame + 1 < (((_a = s.frames) == null ? void 0 : _a.length) || 0);
    const context = level + " · " + ((t == null ? void 0 : t.title) || u.title) + " · " + (u.lessons.indexOf(l) + 1) + "/" + u.lessons.length;
    return wrap(heading(context, l.title) + '<nav class="tabs" aria-label="Phases">' + tabs + "</nav><article>" + content + '</article><div class="stepbar">' + (i || v.frame ? btn("prev", "Précédent", "ChevronLeft") : "<button disabled>Précédent</button>") + "<small>Étape " + (i + 1) + "/" + list.length + "</small>" + btn("next", more ? "Suivant" : "Bilan", "ChevronRight", "primary") + "</div>");
  }
  function result(id) {
    const l = findLesson(id);
    help = l.remedy;
    const actions = [["check/" + l.check, "Évaluation", "ClipboardCheck", passed(l) ? "Réussie" : "À toi de jouer"]];
    if (l.transfer) actions.push(["check/" + l.transfer, "Nouvel exemple", "Sparkles"]);
    const count = l.practice.filter((a) => {
      var _a;
      return ((_a = state.work[key(a)]) == null ? void 0 : _a.done) === "ok";
    }).length;
    const done = l.practice.filter((a) => {
      var _a;
      return (_a = state.work[key(a)]) == null ? void 0 : _a.done;
    }).length;
    return wrap(heading(level + " · " + l.title, "Mon bilan") + "<article>" + picture("story:star", "Bilan") + "<h2>" + count + " réussite" + (count === 1 ? "" : "s") + "</h2><p>" + done + " sur " + l.practice.length + " exercices essayés</p>" + btn("back", "Revoir", "RotateCcw") + btn("choice", topPage().free ? "Retour aux idées" : "Voir les leçons", "LayoutGrid") + '</article><h2 class="test-title">Pour me tester</h2>' + cards(actions));
  }
  function check(id) {
    const v = topPage(), u = c.units.find((u2) => u2.check === id), l = c.units.flatMap((u2) => u2.lessons).find((l2) => [l2.check, l2.transfer].includes(id));
    const a = c.checks.find((x) => x.id === id), task = c.tasks[a.tasks[v.index]];
    const head = heading((u == null ? void 0 : u.title) || (l == null ? void 0 : l.title) || level, id === c.diag ? "Évaluation de départ" : id === c.final ? "Bilan du niveau" : u ? "Bilan de l’unité" : (l == null ? void 0 : l.transfer) === id ? "Nouvel exemple" : "Évaluation");
    if (!task) {
      const n = v.answers.filter((x) => x === "ok").length, other = v.answers.filter((x) => x === "practice").length;
      const ok = n >= a.minCorrect && !other;
      if (ok && id !== c.diag) {
        state.passed[key(id)] = true;
        if (l && id === l.check) {
          state.recent[level] = (state.recent[level] || []).filter((x) => x.id !== l.id);
          for (const item of stack) if (item.route.split("/")[1] === l.id) item.review = true;
        }
        save();
      }
      return wrap(head + "<article>" + picture(ok ? "story:crown" : "story:star", "Résultat") + "<h2>" + (other ? "Essai sans note" : ok ? "Bravo !" : "Encore un effort !") + "</h2><p>" + n + " sur " + a.tasks.length + " réussis · Objectif " + a.minCorrect + "</p>" + btn("retry", "Réessayer", "RotateCcw") + btn("back", "Terminer", "Check", "primary") + "</article>");
    }
    help = (l == null ? void 0 : l.remedy) || task.hintFr || task.promptFr;
    return wrap(head + "<article><small>Question " + (v.index + 1) + " sur " + a.tasks.length + "</small>" + taskBody(task, void 0, !!(l == null ? void 0 : l.domains.includes("writing"))) + (work.done ? btn("advance", v.index + 1 === a.tasks.length ? "Voir mon résultat" : "Question suivante", "ChevronRight", "primary") : "") + "</article>");
  }
  function tool(id) {
    const a = c.tools.find((t) => t.id === id), v = topPage(), route = a.route, i = v.index;
    const origin = c.themes.find((t) => "group/" + t.id === originRoute());
    useWork("tool/" + id + "/" + i);
    const w = a.items[i % a.items.length], l = letters[i % letters.length], num = numbers[i % numbers.length];
    const instructions = { alphabet: "alphabet_explorer", "word-builder": "word_builder", "letter-hunt": "letter_hunt", "draw-word": "draw_word", calligraphy: "calligraphy", memory: "memory", draw: "draw_animals", vocal: "vocal_test", "alphabet-order": "alphabet_order" };
    const fr = instructions[route];
    let body = "", count = a.items.length;
    help = "Touche une carte pour essayer. Tu peux recommencer autant de fois que tu veux.";
    if (route === "alphabet" || route === "vocal") {
      const model = a.exercise ? w.ar : l.letter;
      count = a.exercise ? count : letters.length;
      body = "<h2>" + (a.exercise ? "À voix haute" : esc(l.nameFr)) + "</h2>" + ar(model, model.length > 20 ? "passage" : "") + listen(a.exercise ? w.sound : l.sound);
      if (route === "alphabet") body += "<p>" + esc(l.tipFr) + "</p>" + ar(Object.values(l.vowels).join("   ")) + ar(l.exampleWord) + listen(l.wordSound, l.exampleFr);
      else body += "<p>Lis à voix haute avec un adulte.</p>" + btn("speak", "Micro", "Mic");
    } else if (route === "numbers") {
      count = 21;
      body = picture("story:star", "Nombre") + "<h2>" + num.value + "</h2>" + ar(num.arabicName) + listen(num.sound);
    } else if (route === "calligraphy" || route === "draw-word" || route === "draw") {
      const gap = a.gap, model = (gap == null ? void 0 : gap.arabicWord) || (a.exercise ? w.ar : l.letter);
      count = gap || route === "draw" ? 1 : a.exercise ? count : letters.length;
      body = (route === "draw" ? picture("animal:horse", "Cheval") + "<p>Dessine le cheval.</p>" : gap ? ar(gap.beforeGap + "□" + gap.afterGap) + listen(gap.sound, "Écouter · " + gap.french) : (a.exercise === "dictation" ? "<p>Écoute et écris le mot.</p>" : ar(model, model.length > 12 ? "passage" : "")) + listen(a.exercise ? w.sound : l.sound)) + slate(route === "draw" ? "" : model);
      help = route === "draw" ? "Regarde les oreilles et les pattes." : gap ? "Retrouve la lettre qui manque." : a.exercise ? "Écris de droite à gauche, puis compare avec le modèle." : l.tipFr;
    } else if (route === "letter-hunt") {
      count = letters.length;
      const syllable = level === "2P", target = syllable ? l.vowels.fatha : l.letter;
      body = "<h2>Trouve « " + esc(l.nameFr) + (syllable ? " avec fatha" : "") + " »</h2>" + listen(l.sound) + choices([4, 0, 7, 9].map((d) => {
        const x = letters[(i + d) % letters.length];
        return syllable ? x.vowels.fatha : x.letter;
      })) + btn("hunt", "Vérifier", "Check", "primary");
      help = l.tipFr;
    } else if (route === "memory") {
      count = 1;
      body = '<h2>Retrouve les paires</h2><div class="pairs">' + [0, 1, 2, 1, 0, 2].map((n, j) => {
        var _a, _b, _c;
        const show = ((_a = work.matched) == null ? void 0 : _a.includes(j)) || ((_b = work.pick) == null ? void 0 : _b.includes(j));
        return '<button data-go="pair/' + j + '" aria-label="' + (show ? esc(a.items[n].fr) : "Carte " + (j + 1)) + '" ' + (((_c = work.matched) == null ? void 0 : _c.includes(j)) ? "disabled" : "") + ">" + (show ? j < 3 ? icon(a.items[n].image) : ar(a.items[n].ar) : "?") + "</button>";
      }).join("") + "</div>" + btn("repeat", "Rejouer", "RotateCcw");
      help = "Associe chaque image à son mot arabe.";
    } else if (route === "treasure-chest") {
      body = picture(w.image, w.fr) + listen(w.sound) + choices([2, 1, 0].map((d) => a.items[(i + d) % count].ar)) + btn("treasure", "Vérifier", "Check", "primary");
      help = w.fr || help;
    } else {
      count = route === "alphabet-order" ? 1 : count;
      body = (route === "alphabet-order" ? "<h2>Les premières lettres</h2>" : picture(w.image, w.fr) + "<h2>" + esc(w.fr) + "</h2>" + listen(w.sound)) + "<p>Touche les lettres dans l’ordre.</p>" + assembly(route === "alphabet-order" ? letters.slice(0, 5).map((x) => x.letter) : Array.from(w.ar.replace(/[\u064b-\u0652\u0670]/g, "")), true) + btn("assemble", "Vérifier", "Check", "primary");
      help = route === "alphabet-order" ? "Commence par Alif." : "Commence à droite. La première lettre est " + wordTiles[0] + ".";
    }
    const section = (origin == null ? void 0 : origin.title) || "Atelier";
    const context = a.title.toLocaleLowerCase("fr").includes(section.toLocaleLowerCase("fr")) ? level : level + " · " + section;
    return wrap(heading(context, a.title) + "<article>" + body + (fr && !a.exercise ? "<div>" + listen("fr_inst_" + fr, "Consigne") + "</div>" : "") + "</article>" + (count > 1 ? '<div class="stepbar">' + btn("item/" + (i + count - 1) % count, "Précédent", "ChevronLeft") + "<small>" + (i + 1) + " / " + count + "</small>" + btn("item/" + (i + 1) % count, "Suivant", "ChevronRight", "primary") + "</div>" : ""));
  }
  function mountSlate() {
    const el = document.querySelector("canvas");
    if (!el) return;
    const g = el.getContext("2d");
    const lines = work.ink ?? (work.ink = []);
    function repaint() {
      g.clearRect(0, 0, el.width, el.height);
      g.strokeStyle = "#194f88";
      g.lineWidth = 10;
      g.lineCap = "round";
      g.lineJoin = "round";
      for (const line of lines) {
        g.beginPath();
        line.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
        if (line.length === 1) g.lineTo(line[0][0] + 1, line[0][1]);
        g.stroke();
      }
    }
    let down;
    function draw(e) {
      if (e.pointerId !== down) return;
      const r = el.getBoundingClientRect();
      lines[lines.length - 1].push([Math.round((e.clientX - r.left) * 960 / r.width), Math.round((e.clientY - r.top) * 500 / r.height)]);
      work.done = void 0;
      repaint();
    }
    el.onpointerdown = (e) => {
      if (down !== void 0) return;
      el.setPointerCapture(e.pointerId);
      down = e.pointerId;
      lines.push([]);
      draw(e);
    };
    el.onpointermove = draw;
    el.onlostpointercapture = () => {
      down = void 0;
      save();
    };
    repaint();
  }
  function feedback(ok) {
    save();
    toast(ok ? "Bravo ! Bonne réponse." : "Essaie encore. Le Fennec peut t’aider.", ok ? "success" : "encouragement");
    play(ok ? "fr_enc_bravo_1" : "fr_retry_1", false);
  }
  function play(id, record = true) {
    if (state.mute) {
      if (record) toast("Active le son dans la barre.");
      return;
    }
    player == null ? void 0 : player.pause();
    const sound = player = new Audio(audio[id]);
    const f = $(".alif-supervisor");
    const source = work;
    sound.onended = () => {
      if (f) f.dataset.state = "idle";
      if (record && requiredAudio) {
        source.listened = true;
        save();
      }
    };
    sound.onplaying = () => {
      if (f && record) f.dataset.state = "speaking";
    };
    sound.play().catch(() => {
      if (player === sound) toast("Son indisponible. Demande de l’aide.");
    });
  }
  function verify(practice = false) {
    var _a, _b, _c;
    const t = currentTask;
    if (!practice && requiredAudio && !work.listened) return toast("Écoute d’abord toute la consigne.");
    let ok = false;
    if (t.kind === "choice") ok = t.correctIndex === ((_a = work.pick) == null ? void 0 : _a[0]);
    if (t.kind === "ordering") ok = assembled();
    if (t.kind === "short-answer") ok = matchesAnnualAnswer(work.text || "", t);
    if (t.kind === "observation" || t.kind === "revision") {
      if (!practice && t.kind === "revision" && (!work.first || work.first.trim() === ((_b = work.text) == null ? void 0 : _b.trim()))) return toast("Relis et modifie ta première version.");
      ok = t.criteriaFr.length === ((_c = work.observed) == null ? void 0 : _c.length);
    }
    work.done = practice ? "practice" : ok ? "ok" : "review";
    save();
    refresh();
    if (practice) toast("Essai enregistré sans note.");
    else feedback(ok);
  }
  var assembled = () => {
    var _a;
    return wordTiles.length === ((_a = work.pick) == null ? void 0 : _a.length) && work.pick.every((j, i) => wordTiles[j] === wordTiles[i]);
  };
  function edit(action, id) {
    var _a;
    const el = $("textarea");
    const cmd = action === "delete" ? "delete" : action === "left" ? "next" : action === "right" ? "previous" : "insert";
    const change = editArabicInput(el.value, el.selectionStart, el.selectionEnd, cmd === "insert" ? { type: cmd, text: action === "space" ? " " : groups[keyGroup][Number(id)] } : { type: cmd }, el.maxLength);
    el.value = work.text = change.value;
    el.setSelectionRange(change.caret, change.caret);
    el.focus({ preventScroll: true });
    work.done = void 0;
    (_a = $("[data-go=advance]")) == null ? void 0 : _a.remove();
    save();
  }
  function refresh() {
    const v = topPage();
    v.scroll = $(".scroll").scrollTop;
    const a = document.activeElement;
    v.focus = a == null ? void 0 : a.dataset.go;
    const opened = [...main.querySelectorAll("details")].map((x) => x.open);
    render();
    main.querySelectorAll("details").forEach((x, i) => x.open = opened[i] || false);
    $(".scroll").scrollTop = v.scroll;
  }
  function menu(kind) {
    let body = "", title = "Alif · " + level;
    if (kind === "menu") body = [["home", "Accueil", "House"], ...roots(), ["progress", "Ma progression", "Star"]].map(([a, l, g]) => btn(a, l, g, "link")).join("");
    if (kind === "help") {
      title = "Aide du Fennec";
      body = "<p>" + esc(help || "Choisis une carte. Retour retrouve la page précédente. Accueil te ramène au niveau " + level + ".") + "</p>";
      if (work.done && currentTask && "feedbackFr" in currentTask) body += "<p>" + esc(currentTask.feedbackFr) + "</p>";
    }
    if (kind === "settings") {
      title = "Réglages";
      body = "<label>Niveau scolaire " + levels() + "</label>" + btn("animate", state.animated ? "Désactiver les animations" : "Activer les animations", "Sparkles", "link") + btn("about", "À propos d’Alif", "BookOpen", "link");
    }
    if (kind === "mode") {
      title = "Mode audio";
      body = "<p>Maquette hors ligne. Aucun service distant ni microphone.</p>" + btn("local", "Local", "Volume2", "link") + btn("live", "En ligne · Gemini Live simulé", "Mic", "link");
    }
    if (kind === "about") {
      title = "À propos d’Alif";
      body = "<p>Maquette de navigation · " + esc(c.title) + "</p><p>Les brouillons et les résultats restent dans ce navigateur. Aucun acquis scolaire ne change.</p>";
    }
    if (kind === "quit") {
      title = "Quitter Alif ?";
      body = "<p>Les essais restent dans ce navigateur.</p>" + btn("close", "Rester") + btn("exit", "Quitter", "Power", "primary");
    }
    panel.innerHTML = '<div class="row"><h2 id="shortcuts">' + title + "</h2>" + btn("close", "Fermer", "X", "", true) + "</div>" + body;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    guard();
  }
  function bar(start) {
    $("header").innerHTML = (start ? '<button class="logo" data-go="about"><img alt="Alif" src="media/alif-logo.png"></button>' : btn("menu", "Alif", "Menu", "brand")) + '<button class="stars" data-go="progress" aria-label="Progression · ' + profile.stars + ' étoiles">' + icon("Star") + profile.stars + "</button>" + btn("audio", state.mute ? "Activer le son" : "Couper le son", state.mute ? "VolumeX" : "Volume2", "", true) + btn("mode", live ? "En ligne" : "Local", "", "mode") + btn("settings", "Réglages", "SlidersHorizontal", "", true) + btn("quit", "Quitter", "Power", "", true);
  }
  function progress() {
    const units = c.units.flatMap((x) => x.lessons);
    const points = Object.entries(state.work).filter(([id, w]) => id.startsWith(level + "/") && w.done === "ok").length;
    return wrap(heading(level, "Ma progression") + "<article>" + picture("story:crown", profile.rank) + "<h2>" + profile.rank + "</h2><p>" + profile.stars + " étoiles · " + points + " point" + (points === 1 ? "" : "s") + " d’exercice</p>" + (units.length ? "<p>" + units.filter(passed).length + " / " + units.length + " bilans de leçon réussis</p>" : "") + "<p>Un point par réponse réussie dans cette maquette. Les étoiles de départ et les acquis d’Alif ne changent pas.</p></article>");
  }
  function render() {
    status.textContent = "";
    player == null ? void 0 : player.pause();
    player = void 0;
    currentTask = void 0;
    help = "";
    work = {};
    requiredAudio = false;
    keyGroup = 0;
    const v = topPage(), [kind, id] = v.route.split("/"), start = kind === "home";
    bar(start);
    const screens = { home, program, group, hub: group, unit, lesson, check, result, tool, progress };
    main.className = kind;
    main.innerHTML = screens[kind](id);
    $("footer").innerHTML = start ? "" : btn("back", "Retour", "ArrowLeft") + btn("home", "Accueil", "House");
    mountSlate();
    const opener = [...main.querySelectorAll("button")].find((b) => b.dataset.go === v.focus);
    (opener || $("h1")).focus({ preventScroll: true });
    $(".scroll").scrollTop = v.scroll;
    document.title = "Alif · " + level + " · " + $("h1").textContent;
    guard();
  }
  function go(action) {
    var _a, _b, _c, _d, _e, _f;
    const v = topPage(), [kind, id, stepId] = action.split("/"), [page, source] = v.route.split("/");
    if (panel.open) {
      panel.close();
      if (["back", "close"].includes(kind)) return;
    }
    if (["menu", "settings", "mode", "about", "quit", "help"].includes(kind)) return menu(kind);
    if (kind === "exit") return toast("Sortie simulée. La maquette reste ouverte.");
    if (kind === "animate") {
      state.animated = !state.animated;
      save();
      refresh();
      return;
    }
    if (["local", "live", "audio"].includes(kind)) {
      if (kind === "audio") {
        player == null ? void 0 : player.pause();
        state.mute = !state.mute;
        save();
      } else live = kind === "live";
      refresh();
      toast(kind === "audio" ? state.mute ? "Son coupé" : "Son activé" : live ? "Gemini Live simulé" : "Mode Local");
      return;
    }
    if (kind === "sound") return play(id);
    if (kind === "hint") return toast((currentTask == null ? void 0 : currentTask.hintFr) || "Regarde le modèle avec le Fennec.");
    if (kind === "heard") {
      work.listened = true;
      save();
      toast("Lecture confirmée.");
      return;
    }
    if (kind === "speak") return toast("Micro simulé. Aucun enregistrement.");
    if (kind === "verify" || kind === "practice") return verify(kind === "practice");
    if (kind === "keys") {
      keyGroup = +id;
      $(".pad").innerHTML = keys();
      $('[data-go="keys/' + id + '"]').focus({ preventScroll: true });
      return;
    }
    if (["space", "type", "left", "right", "delete"].includes(kind)) return edit(kind, id);
    if (kind === "revise") {
      if (!((_a = work.text) == null ? void 0 : _a.trim())) return toast("Écris ton premier brouillon.");
      work.first = work.text;
      save();
      refresh();
      return;
    }
    if (["pick", "tile", "remove", "repeat", "pair", "clear", "undo", "compare"].includes(kind)) {
      let match;
      work.done = void 0;
      if (kind === "pick") work.pick = [+id];
      if (kind === "tile") (work.pick ?? (work.pick = [])).push(+id);
      if (kind === "remove") (_b = work.pick) == null ? void 0 : _b.pop();
      if (kind === "repeat") {
        work.matched = [];
        work.pick = [];
      }
      if (kind === "pair") {
        const pair = work.pick ?? (work.pick = []);
        if (pair.includes(+id)) return;
        if (pair.length === 2) pair.length = 0;
        pair.push(+id);
        if (pair.length === 2) {
          const ids = [0, 1, 2, 1, 0, 2];
          match = ids[pair[0]] === ids[pair[1]];
          if (match) {
            (work.matched ?? (work.matched = [])).push(...pair);
            work.pick = [];
          }
        }
      }
      if (kind === "undo") (_c = work.ink) == null ? void 0 : _c.pop();
      if (kind === "clear") work.ink = [];
      if (kind === "compare") work.compare = !work.compare;
      save();
      refresh();
      if (match !== void 0) feedback(match);
      return;
    }
    if (["assemble", "hunt", "treasure"].includes(kind)) return feedback(kind === "assemble" ? assembled() : ((_d = work.pick) == null ? void 0 : _d[0]) === (kind === "hunt" ? 1 : 2));
    if (kind === "home") stack = [visit("home")];
    else if (kind === "back") {
      if (stack.length > 1) stack.pop();
      else return;
    } else if (kind === "choice") {
      const lv = [...stack].reverse().find((x) => x.route.startsWith("lesson/"));
      stack.length = stack.indexOf(lv);
      if (topPage().route === "home") stack.push(visit("program"), visit("unit/" + unitFor(lv.route.split("/")[1]).id));
    } else if (kind === "filter") {
      v.filter = id;
      v.focus = action;
      v.scroll = 0;
    } else if (["step", "item", "retry", "advance", "next", "prev"].includes(kind)) {
      if (kind === "advance") {
        v.answers.push(work.done);
        v.index++;
      }
      if (kind === "retry") {
        v.answers = [];
        v.index = 0;
        for (const a of c.checks.find((a2) => a2.id === source).tasks) {
          const w = state.work[key(a)];
          if (w) {
            w.done = void 0;
            w.pick = [];
            w.listened = false;
            w.observed = [];
          }
        }
        save();
      }
      if (kind === "step" || kind === "item") {
        v.index = Number(id);
        v.frame = 0;
      }
      if (kind === "prev" || kind === "next") {
        const list = steps(findLesson(source));
        if (kind === "next") {
          if (v.frame + 1 < (((_e = list[v.index].frames) == null ? void 0 : _e.length) || 0)) v.frame++;
          else if (v.index + 1 < list.length) {
            v.index++;
            v.frame = 0;
          } else return go("result/" + source);
        } else if (v.frame) v.frame--;
        else if (v.index) {
          v.index--;
          v.frame = Math.max(0, (((_f = list[v.index].frames) == null ? void 0 : _f.length) || 1) - 1);
        }
      }
      v.scroll = 0;
      v.focus = void 0;
    } else {
      v.scroll = $(".scroll").scrollTop;
      const origin = document.activeElement;
      if (main.contains(origin)) v.focus = origin.dataset.go;
      const r = resume();
      const dest = visit(action === "resume" ? "lesson/" + r.l.id : action);
      dest.free = kind === "lesson" ? page === "group" : v.free && ["result", "check"].includes(kind);
      if (kind === "lesson" && stepId) dest.index = Math.max(0, steps(findLesson(id)).findIndex((s) => s.id === stepId));
      if (kind === "result") dest.index = v.index;
      if (action === "resume") {
        dest.index = r.index;
        dest.frame = r.frame;
      }
      if (dest.route === v.route) return;
      stack.push(dest);
    }
    render();
  }
  function guard() {
    var _a;
    if ((panel.open || stack.length > 1) && !((_a = history.state) == null ? void 0 : _a.prototype)) {
      try {
        history.pushState({ prototype: true }, "");
      } catch {
      }
    }
  }
  window.addEventListener("popstate", () => {
    go("back");
    guard();
  });
  document.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if ((button == null ? void 0 : button.dataset.go) && !button.disabled) go(button.dataset.go);
  });
  document.addEventListener("input", (e) => {
    var _a;
    if (e.target instanceof HTMLTextAreaElement) {
      work.text = e.target.value;
      work.done = void 0;
      (_a = $("[data-go=advance]")) == null ? void 0 : _a.remove();
      save();
    }
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement && el.dataset.criterion) {
      const i = Number(el.dataset.criterion);
      work.observed = (work.observed || []).filter((j) => j !== i);
      if (el.checked) work.observed.push(i);
      work.done = void 0;
      save();
    }
    if (!(el instanceof HTMLSelectElement)) return;
    level = el.value;
    c = data[level];
    try {
      history.replaceState(history.state, "", location.pathname);
    } catch {
    }
    save();
    go("home");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.open) go("back");
  });
  if (initial) {
    save();
    try {
      history.replaceState(history.state, "", location.pathname);
    } catch {
    }
  }
  render();
})();
