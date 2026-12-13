# Musika

Musika turns local audio into a moving pixel-art landscape. A night train crosses a lake as the music changes the weather, lighting and speed of travel. The scene evolves over the course of a song, while individual beats shape the light and particles.

![Nebula, Tunnel, Pulse, Waveform, Storm and Aurora over the railway](docs/Musika-scenes.png)

## Listen and explore

Press **Space** to play the included track, *Midnight Drift*, or drop audio files onto the canvas. Open **Effects** to adjust the atmosphere, palette and motion.

| Keys | Action |
| --- | --- |
| Space · ← · → | Play or pause and seek five seconds |
| W · B | Show the world alone or cycle backgrounds |
| 1–6 | Select Nebula, Tunnel, Pulse, Waveform, Storm or Aurora |
| F · H | Toggle fullscreen or hide the interface |
| X · S | Open video export or save a PNG |

Musika analyzes and renders audio in the browser. Songs stay on your device. The app requires no account, backend, API keys or external media services. Audio formats and video encoding options depend on the browser. Try a current desktop Chromium browser for video export.

## Run locally

Install Node.js 24 with npm. From the directory containing `package.json`, run

```sh
npm ci
npm run dev
```

Open the address printed by Vite, usually [localhost:5173/musika/](http://localhost:5173/musika/). For a self-contained copy, run `npm run build:offline` and open the generated `Musika.html`.

## Deploy to GitHub Pages

1. Create an empty public GitHub repository named **musika**. Leave the initial README, licence and gitignore options unchecked.
2. Extract the release archive. Open a terminal inside the extracted `musika` folder. Replace `YOUR-USERNAME` with your GitHub username and push the project to the root of the repository.

   ```sh
   git init -b main
   git add .
   git commit -m "Release Musika"
   git remote add origin https://github.com/YOUR-USERNAME/musika.git
   git push -u origin main
   ```

3. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
4. Open **Actions → Deploy Musika to GitHub Pages**. If the first run failed before Pages was enabled, choose **Run workflow** on `main`.
5. Open `https://YOUR-USERNAME.github.io/musika/` after the deploy job succeeds. Press Space and try a local track.

For a browser upload, include the contents of the extracted folder at the repository root. Verify that [the workflow](.github/workflows/pages.yml) appears at `.github/workflows/pages.yml`. If the upload skips hidden files, use **Add file → Create new file** to recreate the workflow at that path and copy its contents from the ZIP.

Each push to `main` runs tests, builds the app, checks the production site in Chrome and publishes only `dist/`. The workflow uses GitHub's built-in deployment token. The project path is set to `/musika/` in [Vite](vite.config.mjs) and checked by [the browser test](tests/pages.mjs). Keep both paths aligned if you rename the repository.

## Verify a build

```sh
npm test
npm run build
npm run test:pages
npm run preview
```

The browser test requires Google Chrome or a Chromium executable specified by `CHROME_PATH`. It serves the production build locally and checks playback, analysis, shaders, uploads, screenshots, mobile layout and licence files.

- [User and developer guide](docs/guide.md) covers the worlds, rendering pipeline, export settings and optional stability and encoding tests.
- [Development history](PROGRESS.md) records fixes, verification results and known limitations.

## Licence

The [MIT licence](LICENSE) covers Musika and the included original track. See [third-party notices](THIRD-PARTY-NOTICES.txt) for the bundled WebM and MP4 container writers. Imported music remains subject to its own terms.
