# Livraison Android · Fennec FIX-01

19 décembre 2026 · Branche `work/alif-fennec-audio-impl-01` · **PASS** pour la correction de l’avatar acceptée par le pilote. Les APK et leurs empreintes restent inchangés.

Les deux builds Gradle Debug ont réussi. Contrôles réussis par aapt, apksigner, zipalign et lecture complète de l’archive. Les signatures ont aussi été vérifiées au niveau Android minimal déclaré. Même certificat Android Debug que FIX-02, empreinte SHA-256 `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968`. Les deux paquets gardent versionName 1.0 et versionCode 1. Identifier la livraison par son empreinte.

## Alif-FENNEC-AUDIO-IMPL-01-FIX-01-Redmi.apk

- Chemin absolu `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01-fix-01\deliverables\Alif-FENNEC-AUDIO-IMPL-01-FIX-01-Redmi.apk`
- Taille exacte de 29122759 octets
- SHA-256 `9344844a6c95815f8ef41988beceec5d03642292cb0f638e4290e205e27ef3b4`
- Commit applicatif `91353817b597d33888fff0dc053854bbe449ee86`
- Paquet `com.alif.compagnie` pour Redmi, Android 7.0, API 24, signature v2, cible API 36
- Build réussi. Les 565 fichiers de la sortie Web sont identiques octet par octet à ceux de l’APK sous `assets/public/`.

## Alif-FENNEC-AUDIO-IMPL-01-FIX-01-FireOS5.apk

- Chemin absolu `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01-fix-01\deliverables\Alif-FENNEC-AUDIO-IMPL-01-FIX-01-FireOS5.apk`
- Taille exacte de 25331253 octets
- SHA-256 `f07909d047d1c72f8c0045915aa0c4bc5fa0412e5b26867a53b06bedf5fe1852`
- Commit applicatif `91353817b597d33888fff0dc053854bbe449ee86`
- Paquet `com.alif.compagnie.fireos5` pour Amazon Fire OS 5, Android 5.1, API 22, signatures v1 et v2, cible API 36
- Build réussi. Les 561 fichiers de la sortie Web sont identiques octet par octet à ceux de l’APK sous `assets/alif/`.

Redmi contient aussi les deux fichiers d’intégration Cordova attendus. Les preuves techniques figurent dans `proofs/packages.json`, `proofs/Redmi.txt` et `proofs/FireOS5.txt`. La compatibilité déclarée et le contrôle des signatures ne préjugent pas du rendu réel de chaque WebView. Aucun appareil n’a été modifié.
