# ZamanGames — self-check results

The Windows app sends a small JSON to our own receiver after every run: version, the verdict of its five self-checks, the core build description, the GPU and the Windows build, and whether the last launch worked. No user name, no paths, no game names, no IP.

`build.js` reads those rows from our Cloudflare D1 and writes `index.html`, which GitHub Pages serves.

Page: https://zamangame.github.io/zamangames-status/
