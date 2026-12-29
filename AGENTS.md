# AGENTS.md

Instructions for AI coding agents working in this repository. Humans should read
[CONTRIBUTING.md](./CONTRIBUTING.md) and [code_style.md](./code_style.md) instead — this file summarises those and
adds the things that are easy to get wrong here.

## This is a fork

This fork of [element-hq/element-web](https://github.com/element-hq/element-web) adds a mobile layout
(`apps/web/src/mobile`) and the integration into the ABC-Zug portal (`apps/web/src/portal`). Read the README in the
folder you work on first. The rest of this file comes from upstream. Where it differs from this section, this section
applies.

### Keep it easy to rebase

Our commits are regularly rebased onto new upstream versions, so every changed upstream line is a possible conflict.

- Put new code into `src/mobile` or `src/portal`. In upstream files, only add small hooks, marked with a `MOBILE-FORK` or
  `PORTAL-FORK` comment, and list them in the table of the folder's README.
- Don't reformat, rename or refactor upstream code, and don't fix unrelated upstream bugs here.
- `mobile` only contains the layout, `portal` is on top of it. The layout must not depend on the portal.
- The copyright holder of new files is the fork's author, as in the existing files of these folders. `oxlint --fix`
  inserts Element's name.
- The rules about feature requests in element-meta only apply to contributions to upstream. `origin` is the fork.
- To update to a new upstream version, follow the [README](./README.md#staying-up-to-date-with-the-main-repository). Never
  force-push without being asked to.

### Mobile layout

- `MOBILE_LAYOUT_QUERY` in `mobileMode.ts` and the media queries in `mobile.pcss` must be the same. "Small screen" and
  "touch device" are different conditions: tablets are only the latter.
- `mobile.pcss` is outside of the cascade layers and is imported first. Its header explains how to override Element's
  styles. `!important` is hardly ever needed.
- The room list is the page `#/home`. Don't add navigation state of your own, or links and the back button break.
- The room must not be mounted behind the room list, otherwise its messages get marked as read.
- Check dialogs, settings and the login too, in portrait and landscape: content must scroll, and nothing may be wider
  than the screen. Popups anchored to an element can open outside of small screens.

### Portal

The portal is a separate app (repository `abc-zug-x`) and shows this one in a frame from another origin of the same site.

- `portalChannel.ts` and `src/chat/bridge.rs` in the portal describe the same messages. Change both, and deploy them
  together. Always check origin **and** window of a message, and never send to `*`.
- Never log tokens or put them into a URL. The portal hands them over once, and doesn't keep them.
- The app needs its own host name, not a path of the portal: a logout clears the whole `localStorage` of the origin.
- The login pages (MAS, Keycloak) can't be shown in a frame. Only the portal can log in.
- A frame can't show notifications or receive pushes, that's what `PortalPlatform` and `portalPusher.ts` are for.
  Notifications never contain the text of a message.
- The user's notification settings are only known after the first sync. Changing the pusher earlier can delete it.
- The browser doesn't tell a frame that the portal shows another page. Depend on the `visible` message, otherwise
  messages are marked as read unseen, or the hidden chat takes the focus.
- The frame shares the browser history with the portal, so `history.back()` may leave the page of the portal.
- The on-screen keyboard is handled by the portal, as a frame can't see it.
- After logging in on a new device, old messages need the recovery key. Before a logout that could lose keys, the user
  must be asked.

### Testing

- `cd apps/web && pnpm test:playwright playwright/e2e/mobile --project=Chrome --ignore-snapshots` covers the layout. The
  login, logout and notifications in the portal are only covered by the end-to-end tests in `abc-zug-x/e2e`, which need a
  build of this app.
- Unit tests simulate the screen with `mockScreen` from `src/mobile/screen-mock.ts`.
- `mobileSelectors.test.ts` fails if upstream has renamed a class used in `mobile.pcss`. Adapt the styles, don't add it to
  the ignored names.
- Emulated phones don't show the on-screen keyboard or the limits of installed apps on iPhones. Say so when a change needs
  a test on a real device.
- If logins fail in tests with local servers after the computer has slept, check the clock of the Podman machine.
- On macOS, Playwright's WebKit can hang when it stores a `CryptoKey`, because the system asks for the keychain.

### Builds for deployment

- The settings are in `apps/web/config.portal.json`. It is public, so it must not contain secrets.
- Follow the README of `abc-zug-apphost`: build a commit in a neutral directory, because the path of the build ends up in
  the public files, and set a different `VERSION` for every build, because open pages compare it to notice updates.
- The server must not send `X-Frame-Options`. `index.html`, `config.json`, `sw.js` and `version` must not be cached.
- Everybody who uses the app must be able to get the source code of that version (AGPL).

## Repository layout

A pnpm + nx monorepo (`element-web-monorepo`). Workspaces are `apps/*`, `packages/*`, `modules` and `modules/*`.

| Path                                                                                                  | Contents                                                                                                      |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `apps/web`                                                                                            | The Element Web app. Also hosts view models (`src/viewmodels/`) and the Playwright e2e suite (`playwright/`). |
| `apps/desktop`                                                                                        | Element Desktop.                                                                                              |
| `packages/shared-components`                                                                          | Published UI component library, `@element-hq/web-shared-components`. New views go here.                       |
| `packages/module-api`, `packages/shared-utils`, `packages/shared-types`, `packages/playwright-common` | Published support packages.                                                                                   |
| `modules/*`                                                                                           | Optional runtime modules (banner, widget toggles, …).                                                         |
| `docs/`                                                                                               | VitePress docs site.                                                                                          |

There is **no** top-level `playwright/` directory; `docs/playwright.md` uses paths relative to `apps/web`.

## Commands

Run from the repo root unless stated otherwise.

| Task                                                   | Command                                           |
| ------------------------------------------------------ | ------------------------------------------------- |
| Full lint (types, format, js, styles, workflows, knip) | `pnpm lint`                                       |
| Format                                                 | `pnpm lint:fmt:fix`                               |
| Lint JS/TS                                             | `pnpm lint:js:fix`                                |
| Typecheck                                              | `pnpm -r --workspace-concurrency=1 lint:types`    |
| All unit tests                                         | `pnpm test:unit`                                  |
| Regenerate i18n strings                                | `pnpm i18n`                                       |
| Start the app                                          | `cd apps/web && pnpm start`                       |
| Storybook                                              | `cd packages/shared-components && pnpm storybook` |

Formatting is **oxfmt** and linting is **oxlint**. This repo does not use prettier or eslint — running prettier here
reformats files against the project style and reports failures that do not exist.

Run `pnpm i18n` after adding or changing any translated string.

## Running unit tests

All unit tests run on vitest. **The file path decides the vitest project.**

| Test file                                      | Runner           | Command                                                     |
| ---------------------------------------------- | ---------------- | ----------------------------------------------------------- |
| `apps/web/src/**/*.test.{ts,tsx}`              | vitest           | `pnpm vitest run <path>`                                    |
| `apps/web/src/**/*.test.browser.{ts,tsx}`      | vitest (browser) | `pnpm vitest run --project 'element-web (browser)' <path>`  |
| `packages/shared-components/src/**/*.test.tsx` | vitest           | `cd packages/shared-components && pnpm test:unit -- <path>` |

Notes:

- Write new tests as co-located vitest `*.test.ts(x)` next to the source file.
- Vitest runs with `globals: false`, so import `describe`, `it`, `expect` and friends explicitly.
- `packages/shared-components` is also a project in the root vitest config, but a root run of a path there includes its
  storybook project as well; use its own `test:unit` to run just the unit tests.
- "No test files found" means you picked the wrong project or path. It is not a pass.
- Prefer extending an existing test over adding a new file when covering a close variant of existing behaviour.

## Running e2e tests

Specs live in `apps/web/playwright/e2e`. See [docs/playwright.md](./docs/playwright.md) for the full guide.

```sh
cd apps/web && pnpm test:playwright playwright/e2e/<spec>.spec.ts --project=Chrome
```

- Requires a container runtime (Docker/Podman/Colima) for the homeserver testcontainers.
- On macOS, add `--ignore-snapshots`. Screenshot baselines are only committed for Linux, so comparisons fail locally.
- Update screenshot baselines with `pnpm test:playwright:screenshots <spec>` (again, no `--`). It runs the browser in the
  playwright-server Docker image, which CI matches, and writes the `-linux` baselines. Never pass `--update-snapshots`
  to plain `pnpm test:playwright` — that renders on the host and writes platform-suffixed baselines CI never uses.
- The config uses `reuseExistingServer: true`. Check `lsof -ti:8080` first; a stale dev server silently serves the
  tests. Port-bind errors are an infrastructure problem, not a test failure.
- Locate elements by role, label and accessible name, not CSS classes.
- Tag any test using `toMatchScreenshot` with `@screenshot`.

### Reviewing updated screenshots

Updated baselines are part of the diff and must be reviewed, not accepted blindly. Before committing any changed
`.png` under `apps/web/playwright/snapshots/` or `packages/shared-components/__vis__/`:

- Look at the image. Confirm every visible difference is one your change was meant to produce.
- Treat anything else as a regression until proven otherwise: shifted or clipped layout, changed spacing or font,
  missing or duplicated elements, a wrong theme, an untranslated or placeholder string, a loading or error state
  captured instead of the real content.
- Unrelated files changing baselines is a signal in itself — if a screenshot moved for a component you did not
  touch, find out why rather than committing it.
- Never regenerate baselines to make a failing test pass. A diff you cannot explain is a bug in the change.

## Writing UI code: MVVM

New UI follows MVVM. Full details in [docs/MVVM.md](./docs/MVVM.md); the shape for a feature `Foo`:

**View** — `packages/shared-components/src/<domain>/FooView/` containing `FooView.tsx`, `FooView.module.css`,
`FooView.test.tsx`, `FooView.stories.tsx` and `index.ts`. The view declares the contract:

```tsx
export interface FooViewSnapshot { title: string }
interface FooViewActions { setTitle: (title: string) => void }
export type FooViewModel = ViewModel<FooViewSnapshot, FooViewActions>;

export function FooView({ vm }: { vm: FooViewModel }): JSX.Element {
    const { title } = useViewModel(vm);
    ...
}
```

Views are dumb: they read the snapshot and call actions, nothing else. Develop them in Storybook.

**ViewModel** — `apps/web/src/viewmodels/<domain>/FooViewModel.ts`, a class extending `BaseViewModel` that implements
the interface from the view. `apps/web/src/components/viewmodels/` is the deprecated v1 location; do not add there.

Rules that are easy to miss:

- Define actions as arrow-function class properties (`public doThing = (): void => {}`) so `this` survives being
  passed as a callback.
- Use `this.snapshot.merge({ field })` for partial updates. `merge` already skips emitting when nothing changed, so
  do not add equality guards around it, and do not recompute the whole snapshot for one field.
- Track listeners and sub-view-models with `this.disposables.trackListener(...)` / `this.disposables.track(...)`.
- A non-MVVM function component owning a view model should create it with `useCreateAutoDisposedViewModel`; a class
  component creates it in `componentDidMount` and disposes it in `componentWillUnmount`.

Reference implementation: `packages/shared-components/src/room-list/RoomListSearchView/` with
`apps/web/src/viewmodels/room-list/RoomListSearchViewModel.ts`.

## Code style

Read [code_style.md](./code_style.md). The points most often missed:

- **Every new file needs a copyright header**, enforced by oxlint (`element-call/copyright-header`). Lint fails
  without it. Substitute the actual current year — check it rather than copying a year from another file — and leave
  headers on existing files alone:

    ```
    /*
    Copyright <current year> <copyright holder>

    SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
    Please see LICENSE in the repository root for full details.
    */
    ```

    The holder is `Element Creations Ltd.` **only for contributions made as part of Element**. An external
    contributor puts their own name or their company's there instead. Note that `oxlint --fix` inserts the Element
    line unconditionally, so external contributors should write the header by hand and check what the autofix added.

- TypeScript only, named exports only — avoid `export default`.
- 4-space indent, 120-column limit, double quotes, semicolons.
- Declare member visibility (`public`/`private`/`protected`) on class members.
- Avoid `any`; if unavoidable, comment why.
- Roughly one interface, class or enum per file, named after the file.
- Never mix cosmetic and functional changes.
- **Styles:** `apps/web` uses PostCSS (`res/css/**/_Component.pcss`, `mx_`-prefixed classes).
  `packages/shared-components` uses CSS modules (`Component.module.css`, semantic camelCase class names, no `mx_`
  prefix) imported as `styles`. Use Compound design tokens (`var(--cpd-color-…)`, `var(--cpd-space-…)`) for all values.
- Prefer Compound typography components over raw text elements, and `Flex`/`Box` from shared-components over raw
  flexbox markup.

## Comments

Keep comments short and relevant.

- Add TSDoc to exported types, functions, classes and components. Document a component's props.
- Inside a function, explain _why_, not line by line. Add a short overview before a non-obvious block.
- Use plain language matching the identifiers around the comment — no metaphors or CS jargon.
- When changing code, update the comments around it so they stay accurate.
- Any intentionally suppressed lint or type rule needs a nearby comment explaining why.

## Tests are required

- Every change needs unit tests, including features behind labs flags.
- New user-facing features need a "happy path" Playwright e2e test before leaving labs.
- Aim for ≥80% coverage on the diff; CI checks this. There is no `coverage` script at the root — generate the
  reports in the workspaces you touched, then compare from the root:

    ```sh
    pnpm test:unit --coverage                              # writes coverage/lcov.info
    pnpm coverage:diff                                     # from the root, needs diff_cover installed
    ```

## Commits

- Split the work into logically separate commits: one concern per commit. Keep refactors, formatting and behaviour
  changes in separate commits.
- Short imperative subject line, no conventional-commit prefix (`feat:`, `fix:`, …).
- Add a body only when it says something the diff does not; keep it to a line or two.

## Pull requests

- Don't open PR. This should be done by the human, not the agent.
- A feature or enhancement needs an accepted feature request in element-meta (labelled `X-Accepting-PRs` or
  `X-Accepting-PoC-PRs`) before any code is written. Link it with `Part of element-hq/element-meta#N`, not `Fixes`.
  See [Feature requests](https://github.com/element-hq/element-meta/blob/develop/docs/process/feature-requests.md).
