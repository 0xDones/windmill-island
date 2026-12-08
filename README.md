# Windmill Island

![The windmill island floating among clouds](docs/screenshot.png)

An animated version of a painting of a windmill on a floating island. The sails
and the small fantail turn, the island floats up and down, and clouds drift past
behind it and, now and then, in front of it. Every cloud is picked at random, so
the sky never repeats.

**Live:** https://0xdones.github.io/windmill-island/

Built with React, TypeScript and Vite. All motion is CSS animation; React only
adds and removes clouds.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the static site to `dist/`.

## How the scene is made

- `source/windmill-island.png` is the original picture.
- `scripts/extract_layers.py` cuts the island out of it, paints out the sails
  and fantail (the app draws and spins its own), and measures the sky colors.
  Output: `src/assets/island.png` and `src/assets/scene.json`.
- `source/clouds/*-sheet*.png` are sheets of separate clouds on a flat blue
  background, generated with an image model in the style of the picture.
  `scripts/extract_clouds.py` cuts each cloud out with a transparent
  background. Output: `src/assets/clouds/` and `src/assets/clouds.json`.

Both scripts need [uv](https://docs.astral.sh/uv/):

```bash
npm run extract          # island and sky
npm run extract:clouds   # cloud sprites
```

To add clouds, put another sheet in `source/clouds/` named after the kind of
cloud it holds (`cumulus-`, `big-`, `wisp-` or `bank-sheet-N.png`) and run
`npm run extract:clouds`.

## Tuning

- Cloud counts, sizes, speeds and the rows of the low cloud layer:
  `src/clouds.ts`
- Sail and fantail speed: `turnS` in `src/Windmill.tsx`
- Island float and sway: `src/styles.css`

## Deploy

Every push to `main` builds the site and publishes it to GitHub Pages
(`.github/workflows/deploy.yml`).
