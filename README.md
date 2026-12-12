# SharpCheck — Test de Lucidité Quotidien

Application web autonome (PWA) responsive **PC + Mobile** qui mesure ta lucidité mentale en ~10 minutes avant une session d'échecs ou de travail intellectuel.

## Ce que mesure la batterie

1. **Check-in express (15 s)** : heures de sommeil, caféine, ressenti subjectif (1 à 5).
2. **PVT — Vigilance pure (2 min)** : temps de réaction et micro-absences (`> 500 ms`).
3. **Go / No-Go (1 min 45)** : vitesse de réponse vs inhibition de l'impulsivité (erreurs de commission).
4. **Spatial 2-Back (2 min)** : mémoire de travail visuo-spatiale sur grille 3×3.
5. **Stroop (1 min 45)** : contrôle exécutif et résistance à l'effet tunnel.
6. **Calcul rapide (2 min)** : fluidité mentale sous pression.

## Règles clés

- **1 test officiel par jour** (verrouillé jusqu'au lendemain en heure locale) pour préserver la fiabilité de la courbe.
- **Mode entraînement libre** (format express ~45 s ou complet 2 min, batterie entière ou module unique), non comptabilisé dans la baseline.
- **Calibration PC vs Mobile** : compensation automatique de `+45 ms` sur mobile et calcul de baseline prioritaire sur le même appareil dès 3 sessions officielles.
- **100 % local & portable** : stockage `localStorage`, export/import JSON avec fusion sans doublons et export CSV.

## Lancer en local

```bash
npm install
npm run dev
```

Tests unitaires et build de production :

```bash
npm test
npm run build
npm run preview
```

## Déployer gratuitement (pour l'utiliser aussi sur téléphone)

- **Vercel / Netlify** : connecte le dossier (ou lance `npx vercel --prod`), commande de build `npm run build`, dossier de sortie `dist`.
- **GitHub Pages** : `vite.config.ts` utilise déjà `base: './'`. Publie simplement le contenu du dossier `dist/`.
- Une fois ouverte sur mobile, ajoute la page à l'écran d'accueil pour l'utiliser comme une application hors-ligne.
