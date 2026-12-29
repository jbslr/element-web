# Mobile layout

This fork adds a layout for small screens to Element Web. Everything belonging to it lives in this directory, plus a few
small hooks in upstream files, so that new versions of Element Web can be merged with little effort.

## How it works

On small screens, `MobileLayout` shows one thing at a time instead of columns:

- the **home page** (`#/home`) shows the spaces and the room list,
- **any other page** fills the screen and has a back button.

There is no additional navigation state, so links and the browser's back button work as usual. The room is not mounted
while the room list is showing, so messages are not marked as read behind it.

`mobileMode.ts` defines when this applies. The same media query is used in `mobile.pcss`.

On touch devices, whatever their size, `initMobile.ts` also makes Enter start a new line, shows the message actions after
a tap (`tapActions.ts`) and opens the message menu after a long press on iOS (`longPress.ts`).

## Changes to upstream files

All of them are marked with `MOBILE-FORK`, except for the one in `index.html`. Find them with `git grep MOBILE-FORK`.

| File                                         | Change                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `src/vector/index.ts`                        | Loads the styles and `initMobile`; no redirect to `mobile_guide/`         |
| `src/vector/index.html`                      | `viewport-fit` and `interactive-widget` in the viewport meta tag          |
| `src/components/structures/LoggedInView.tsx` | Wraps the content in `MobileLayout`                                       |
| `src/components/structures/MatrixChat.tsx`   | Starts on the room list instead of in the last room                       |
| `src/stores/spaces/SpaceStore.ts`            | Selecting a space stays on the room list; returning to it keeps the space |
| `src/stores/ReleaseAnnouncementStore.ts`     | No announcements of new features, which don't fit on the screen           |
| `src/SupportedBrowser.ts`                    | No "browser not supported" notice on touch devices                        |

The tests next to these files have matching changes.

## Updating to a new upstream version

`develop` is an unmodified copy of upstream, and the fork's commits are on the `mobile` branch.

```sh
git config rerere.enabled true # once: remembers how conflicts were resolved
git fetch origin               # origin is element-hq/element-web
git rebase origin/develop mobile
pnpm install
pnpm vitest run --project 'element-web (unit)' apps/web/src/mobile
cd apps/web && pnpm test:playwright playwright/e2e/mobile --project=Chrome --ignore-snapshots
```

To follow releases rather than daily development, rebase onto a release tag instead of `origin/develop`.

`mobileSelectors.test.ts` fails if a class used in `mobile.pcss` is gone. That would not show up as a conflict.

## Removing it

Once upstream has a mobile layout of its own, delete this directory and `playwright/e2e/mobile`, and revert the changes
listed above.
