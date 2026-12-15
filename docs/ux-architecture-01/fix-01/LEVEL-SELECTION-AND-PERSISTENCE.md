# Sélection et persistance du niveau

La liste native propose 1P à 8P à côté du rang du profil. HomeView obtient les valeurs du même registre que Réglages. Les niveaux indisponibles sont désactivés. Un changement accepté par setSchoolLevelId ouvre directement l’accueil correspondant et met à jour schoolLevelId dans alif_compagnie_progress_v2, avec les données existantes de la session. La valeur par défaut et le repli lorsqu’un niveau est absent passent par resolveActiveSchoolLevel. La navigation transitoire est réinitialisée lors d’un changement de niveau. Les acquis, les brouillons et les points de reprise par niveau restent dans le stockage existant.

La recette sur émulateur a reproduit un délai d’écriture de localStorage quand le processus Android est tué juste après le changement. Sur WebView native, la session confirme désormais une transaction IndexedDB limitée au niveau choisi et à l’identifiant de réinitialisation du profil, avant d’ouvrir l’accueil. Au démarrage, cette trace de reprise peut corriger uniquement la préférence dans le document v2 existant. Elle est ignorée si le programme est indisponible, si la progression est illisible ou si le profil a été réinitialisé. Le cache dynamique et le format des données historiques sont indépendants de cette correction.

Quitter attend aussi la sauvegarde de la session. Le Web conserve son mécanisme historique par verrou. Si Web Locks est indisponible sur Fire OS 5, le build natif peut sauvegarder dans sa WebView isolée, avec le même document v2. Si IndexedDB est refusé, l’enregistrement utilise le chemin historique. Ce dernier cas ne garantit pas une relance immédiate après l’arrêt forcé de la WebView.

[Qualification](TECHNICAL-QUALIFICATION.md) · [Plan Redmi](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN.md)
