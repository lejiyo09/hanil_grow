# Evolve · Living World (local copy)

A copy of https://evolve-living-world.wavypika.chatgpt.site/

## GitHub Pages
Settings → Pages → Source: "Deploy from a branch", Branch: `main`, folder `/ (root)`.
The site will be at https://lejiyo09.github.io/hanil_grow/

Pages has no server, so `static-api.js` answers the ranking API itself:
- with Firebase when `firebase-config.js` has a config (shared ranking, see firebase/README.md)
- otherwise from localStorage (each browser only sees its own record)

## Run locally
```
node server.js        # http://localhost:8080  (PORT=xxxx to change)
```
With server.js the ranking is shared by everyone using that server (stored in leaderboard.json).
Opening index.html directly as a file does not work: the game loads strings with XHR and starts a Web Worker.

## Structure
- `index.html` – shell page (the Cloudflare beacon script was removed)
- `evolve/main.js` – the whole game in one bundle (2.3 MB): the open-source Evolve game plus the "Living World" layer (`lw-*` UI, canvas world, quests, pet, levels, ranking)
- `evolve/evolve.js` – Web Worker timer that drives the game loop
- `evolve/evolve.css`, `living.css` – original Evolve styles + the Living World skin
- `strings/strings.json`, `strings/strings.ko-KR.json` – game text
- `assets/ocean.png`, `island.png`, `sprites.png` – canvas backgrounds and sprites
- `lib/` – jQuery, Vue 2, Buefy, Popper, Sortable, Chart.js, lz-string
- `static-api.js` – localStorage stand-in for `/api/leaderboard` (static hosting)
- `server.js` – static server + shared `/api/leaderboard`

## Notes
- Saves: localStorage key `evolved` (LZString compressed). Living World data is under `livingWorld`.
- Level curve: XP to reach level L = `60*(L-1) + 15*(L-1)*(L-2)`, max 100.
- Ranking: the original used "Sign in with ChatGPT". Here every visitor is treated as signed in (cookie `lw_uid`), and records go to `leaderboard.json`.
- The base game is Evolve by pmotschmann (https://github.com/pmotschmann/Evolve), MPL-2.0. Keep that notice if you redistribute.
