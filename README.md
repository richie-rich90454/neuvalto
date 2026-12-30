# neuvalto — The Atlas of Possible Worlds

[![Deploy](https://github.com/richie-rich90454/neuvalto/actions/workflows/deploy.yml/badge.svg)](https://github.com/richie-rich90454/neuvalto/actions/workflows/deploy.yml)
[![CI](https://github.com/richie-rich90454/neuvalto/actions/workflows/ci.yml/badge.svg)](https://github.com/richie-rich90454/neuvalto/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/richie-rich90454/neuvalto?style=social)](https://github.com/richie-rich90454/neuvalto)

[![neuvalto, the Atlas of Possible Worlds](public/og.png)](https://richie-rich90454.github.io/neuvalto/)

*A world is inherited. Its future is not.*

A browser-only computational exhibition. Generate a fictional planet, develop a civilization and compare two futures from the same historical snapshot.

**[Open the live demo](https://richie-rich90454.github.io/neuvalto/)** — no install, no account.

## Run locally

Use Node.js 22.12+ or 24 and pnpm (pinned via `packageManager` and Corepack). From the extracted project directory, run the following.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL Vite prints. To test the model, type-check, build and serve the production version, use these commands.

```sh
pnpm test
pnpm build
pnpm preview
```

## Static hosting

Upload the **contents** of `dist/` or the extracted production archive to a static host. Keep the asset names and directory structure intact. Serve `index.html` over HTTP or HTTPS with standard JavaScript and font MIME types. Relative asset paths support a subdirectory. To serve the production archive locally, run `python3 -m http.server 8080` in the directory containing `index.html`, then open http://localhost:8080. Opening the HTML directly from disk can block JavaScript modules and workers. No backend, runtime CDN, account, API keys or build-time environment variables are required.

## Five-minute tour

1. Drag the globe, scroll or pinch to zoom, and select a point to inspect it. With the globe focused, use arrow keys, plus, minus, Enter and Home. Use the rotation button to resume motion after dragging.
2. Open **Genesis**, choose a preset, edit the seed or climate and select **Generate world**. Inspect the map layers and calculated geography. **Establish civilization** also applies pending changes.
3. In **Civilization**, play, step through years or adjust a sector. The other allocations rebalance automatically. Scrub to a historical year to inspect it without overwriting later work.
4. Choose **Branch from Year**. Use A and B to edit policies independently and switch the displayed planet. Advance both, change the chart metric, and inspect the difference table. The original history remains available under Civilization.
5. For the guided experiment, select **Explore the demonstration** on the opening screen, **Compare two futures**, **Advance both 100 years**, then **View results**. The starting 30 years and the comparison are simulated on demand. Use the folder menu to reset the demonstration, save or export.

## Architecture and assumptions

- `geography.ts` samples seeded spherical noise on a 512 × 256 grid. Area-weighted terrain, climate, vegetation and deposits determine habitability and potential capacity.
- `model.ts` runs deterministic annual steps without a graphics dependency. Food balances, logistic population change, capital, labor, technology, stocks and environmental recovery interact. Snapshots carry policy inputs. Branches share an immutable starting snapshot. Threshold crossings produce the event archive.
- `maps.ts`, `surface.worker.ts`, `renderer.ts` and `Instrument.tsx` project terrain, thematic fields and settlements using Three.js, GLSL and Canvas. A worker refines the visual surface to 2048 × 1024. Cloud and relief details do not change the model. A software globe is available without WebGL 2.
- `main.tsx` and `Panels.tsx` provide the Solid interface, synchronized SVG charts, allocation controls, navigation and methodology. `persistence.ts` validates version 1 JSON and reconstructs the histories by replaying their policy sequences. CSV includes the original and both futures. Populations are in millions, indices in 0–1, output in model units per year and budgets in percent. Year zero uses the founding allocation.
- Each world supports 500 years, one comparison, two independently adjustable futures and one local save slot per browser origin. Navigation state and camera position are transient. Export JSON before clearing browser data or moving hosts. The model is an educational abstraction with illustrative coefficients, unsuitable for forecasting real societies. See Methodology in the app for equations and limits.

Bundled asset and library notices are in `public/ThirdPartyNotices.txt`.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

[MIT](LICENSE) © 2026 richie-rich90454
