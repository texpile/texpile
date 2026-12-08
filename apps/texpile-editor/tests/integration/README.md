# App tests

These tests drive the real app. Each spec file opens an Electron window on the Vite dev server with its own copy of
`fixture/` and a fresh profile, then types, clicks and hovers like a user would. A test fails when the app shows
something wrong, writes the wrong bytes to disk, or logs a page or console error.

## Run them

From `apps/texpile-editor`:

```sh
pnpm test:integration                                   # every spec
pnpm test:integration tests/integration/source/rename.spec.ts  # one spec
pnpm test:integration -g "argument hint"                # tests whose name matches
```

On Linux without a display, put `xvfb-run -a` in front. `savePackageFile.spec.ts` drafts a package file with TeX: it uses
the `lualatex` on PATH, or the folder in `TEXPILE_TEST_TEX_BIN`, and skips its tests when neither has one. The run builds `electron/dist` first and starts Vite on port 5191,
so a `pnpm electron:dev` on 5173 can stay open. A failed test leaves a screenshot of the window in `report/`
(`npx playwright show-report tests/integration/report`).

A canvas spec listed in `HARNESS_SPECS` (`playwright.config.ts`) also runs without Electron: `pnpm test:integration --project=canvas-web`
opens `harness/index.html` (one visual editor over an in-memory copy of the folder) in plain Chromium and needs no display.
The projects `canvas-web-firefox` and `canvas-web-webkit` run the specs in `HARNESS_GUEST_SPECS` the same way in Firefox
and WebKit. A spec that needs the app (`texpile().app`, a save shortcut, the window's toolbar, panes, menus, launch
options other than `files`) stays out of the lists, or skips that one test in the `canvas-web` projects.
`useTexpile` picks the window by project. Undo steps the editor's own history there, and nothing that needs the workspace,
the disk or a compile runs. `TEXPILE_CHROMIUM` names a Chromium executable when Playwright's own is not installed.

CI runs the suite on every push, one job per area folder (`.github/workflows/test.yml`, jobs `app`), and `release.yml` waits for it.

## Write one

```ts
import { expect, test } from '@playwright/test';
import { useTexpile } from './driver/useTexpile';

const texpile = useTexpile({ files: { 'extra.tex': '\\documentclass{article}\n' } });

test('booktabs commands complete', async () => {
	const { source } = texpile();
	await source.open('main.tex');
	const rows = await source.completeAfter('\\label{sec:intro}\n', '\\topr');
	expect(rows.map((r) => r.label)).toContain('\\toprule');
});
```

- `useTexpile` opens one window for the spec file. Tests in a file run in order and share it, so a test puts back the
  text it changed (`source.restore`, or `completeAfter`, which does it itself).
- Place the caret with `source.caretAfter(anchor)`, then type with the keyboard. Read what the user sees: the completion
  list, the hover card, the argument hint, the lint ranges, the file on disk.
- Extra files go through `useTexpile({ files })`. `fixture/` stays as it is.
