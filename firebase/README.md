# Firebase ranking

Shared leaderboard for the GitHub Pages site, using Firebase Anonymous Auth + Cloud Firestore.

- `firestore.rules` – security rules (paste into Firebase console → Firestore → Rules)
- `ranking-src.js` – source of `lib/firebase-ranking.js`
- `firebase.json` – for local emulator testing

Data: collection `leaderboard`, one document per player (id = anonymous auth uid):
`{ nickname, xp, phase, playerKey, updatedAt }`. Rules allow a player to write only
their own document, xp can only go up, and fields are type/size checked.
Note: the game runs in the browser, so a determined player can still submit a fake score.

Rebuild the bundle after editing ranking-src.js:
```
npm i firebase esbuild
npx esbuild firebase/ranking-src.js --bundle --minify --format=iife --target=es2019 --outfile=lib/firebase-ranking.js
```
