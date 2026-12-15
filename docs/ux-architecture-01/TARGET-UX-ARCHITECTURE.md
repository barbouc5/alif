# Architecture cible en usage

La branche 2P–8P choisit un en-tête et un panneau global communs dans `App`. `LearningPage` possède la zone de contexte, son panneau local, la ligne de phases, la surface centrale et la barre d’actions. Le contrôleur annuel choisit les cibles, les ateliers et les éléments de résultat à afficher. Les anciens ateliers sont hébergés dans ce cadre et gardent leurs événements, leurs contrôles propres et leur moteur.

```mermaid
flowchart TD
  A[Entrée Alif] --> B[En-tête et menu 2P–8P]
  A --> I[Niveau 1 historique]
  B --> C[Accueil ou menu]
  C --> D[Contexte et liste locale]
  D --> E[Phases disponibles]
  E --> F[Support ou atelier canonique]
  F --> G[Actions et bilan]
  F --> H[Notification superposée]
```

Le niveau 1 continue d’utiliser le même en-tête, ses menus, les ateliers et le superviseur historique. Les classes de la nouvelle interface sont portées par ses composants. Le diff de configuration pédagogique reste vide.

[Cadre des leçons](../../src/components/learning/LearningPage.tsx) · [Navigation globale](../../src/components/learning/GlobalNavigation.tsx) · [Contrôleur annuel](../../src/components/AnnualProgramPage.tsx)
