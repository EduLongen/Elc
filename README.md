# eduardolongen.vercel.app

My portfolio, in English and Portuguese. The name on the front page is a wall of blocks, and there is a catapult.

Plain HTML, CSS and JavaScript modules. No framework, and nothing to install.

## Run it

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## Change it

All texts are in `src/content/en.json` and `src/content/pt.json`, and the markup is in `src/*.html`. After editing either, make the pages again (needs Node 20.11 or newer):

```bash
npm run render
```

Commit the pages it writes: they are the site.

## Test it

```bash
npm test
```

## Where things are

| Path | What it is |
|---|---|
| `build.mjs` | Fills the templates with each language. The site's address is set here. |
| `assets/js/scene.js` | The front page in 3D, with the catapult and slingshot beside it |
| `assets/js/demos/` | The project demos: what a player can see, a calendar, a binary tree |
| `assets/js/logic/` | The rules behind all of it, with no drawing. This is what the tests cover. |

The demos are written for this site. They contain no code from Map Master or Cali, which are private. The walls in `assets/js/demos/cottage.js` are what Map Master found in that drawing, and its two screenshots show an invented adventure. The Cali screenshot shows invented events.

The old site, blog included, is under the tag `site-2024`.

## Licences

See `LICENSE.txt`. [three.js](https://threejs.org) is under the MIT licence and [Archivo](https://github.com/Omnibus-Type/Archivo) under the SIL Open Font License; both licences are next to their files.
