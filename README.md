# Log Eat Log by Buildiful®

A free browser game of quick comparisons. Grow your log by eating smaller ones and dodging larger ones.

Play using the up/down buttons, arrow keys, or tap above or below your log.

## Run locally

Run `python3 -m http.server 8000` from this directory and open `http://localhost:8000/`.

For GitHub Pages, publish the contents of this directory at the repository root, including `.nojekyll`.

Run `node tests/game-engine.test.js` to check the game model.

The game has no build step or runtime gameplay dependencies. Its arithmetic uses native BigInt, and sound is generated with Web Audio. Theme, sound and the best completed score are stored locally when browser storage is available.

## Analytics and licensing

The supplied Buildiful Analytics v2.1.0 module is integrated; see [ANALYTICS.md](ANALYTICS.md) and [Privacy](privacy.html).

Application source is licensed under the [MIT License](LICENSE). Official branding is excluded; see [TRADEMARKS.md](TRADEMARKS.md).
