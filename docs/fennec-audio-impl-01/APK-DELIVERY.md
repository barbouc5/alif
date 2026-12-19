# Livraison APK du 19 décembre 2026

Les deux builds Debug proviennent du commit applicatif `7fd9f74c631625975e979c01dc706baa5fba7557` sur `work/alif-fennec-audio-impl-01`. Les changements suivants concernent uniquement les preuves, les tests et la documentation. Les APK sont destinés à la recette du pilote.

## Redmi

- Fichier `Alif-FENNEC-AUDIO-IMPL-01-Redmi.apk`
- Chemin `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01\deliverables\Alif-FENNEC-AUDIO-IMPL-01-Redmi.apk`
- Taille exacte de 29122579 octets
- SHA-256 `59b0adea60c7437b6a268d5013d6d215bdcc0b5bb3a92b6766c3278d33a7927f`
- Commit `7fd9f74c631625975e979c01dc706baa5fba7557`
- Build réussi le 2026-12-19T09:45:05+01:00 via `npm run android:apk`
- Minimum Android 7.0, API 24, variante Redmi. SDK cible et compilation 36. Paquet `com.alif.compagnie`, version 1.0, code 1.
- Signature v2 valide y compris à l’API minimale. Alignement vérifié. 565 fichiers Web comparés octet par octet, 481 MP3 identiques au projet.

## FireOS5

- Fichier `Alif-FENNEC-AUDIO-IMPL-01-FireOS5.apk`
- Chemin `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01\deliverables\Alif-FENNEC-AUDIO-IMPL-01-FireOS5.apk`
- Taille exacte de 25373007 octets
- SHA-256 `6f52c5644e5c234d8e4f871bd06eb80dcf22c6f3377ad67f2b1b99a5bbd2230b`
- Commit `7fd9f74c631625975e979c01dc706baa5fba7557`
- Build réussi le 2026-12-19T09:45:34+01:00 via `npm run android:apk:fireos5`
- Minimum Android 5.1, API 22, variante Amazon Fire OS 5. SDK cible et compilation 36. Paquet `com.alif.compagnie.fireos5`, version 1.0, code 1.
- Signature v1 et v2 valide y compris à l’API minimale. Alignement vérifié. 561 fichiers Web comparés octet par octet, 481 MP3 identiques au projet.

## Compatibilité de mise à jour

Certificat Android Debug commun à FIX-02 et aux deux nouveaux paquets, SHA-256 `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968`. Les noms de paquets et codes de version sont conservés. Les deux fichiers Cordova ajoutés lors du conditionnement Redmi sont attendus. Aucun fichier supplémentaire dans le répertoire Web Fire.

Les contrôles de signature, d’archive, de ressources et de SDK ne démontrent pas le fonctionnement du WebView ni la conservation des données lors d’une mise à jour sur appareil. Aucune installation effectuée. Comparer les empreintes avec SHA256SUMS.txt avant la recette.
