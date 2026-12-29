# Running inside the ABC-Zug portal

With this, Element Web is the chat of the [ABC-Zug portal](https://abc-zug.info/portal/), which shows it in a frame. It
builds on the layout in `src/mobile`. Everything belonging to it lives in this directory, plus a few small hooks in
upstream files.

It is only active if `config.json` contains `portal_url`. If the app is then opened outside of the portal, it leads
there.

## Who does what

The app has an address of its own, on the same site as the portal. So neither of them can read what the other one has
stored, and the browser doesn't treat the frame as a third party.

- **Login:** the login pages refuse to be shown in a frame. The portal logs the user in and hands over the session. After
  that, only this app knows the tokens and keeps them up to date.
- **Notifications:** a frame can neither show nor receive any. The portal does both. This app tells it about new messages
  while it is open, and registers the portal's push subscription at the Matrix server for the rest of the time.
- **Links:** the portal names the hosts of its other apps. This app hands it the links that lead there, instead of opening
  a new tab.
- **Keyboard:** the portal makes the frame smaller while the on-screen keyboard is open.

## Messages

Both sides send objects with a `type`, and check the origin and the window of what they receive. `portalChannel.ts`
describes all messages. The counterpart is `src/chat/bridge.rs` in the portal.

1. This app starts and sends `ready` with the user of the stored session, if there is one.
2. The portal answers with `start` if this is the right user, with `log-out` if not, or with a new `session`.
3. Only then does the actual app load.

After a logout, this app sends `logged-out` and starts from the beginning.

A session of somebody else is only deleted here. It stays in the user's list of devices, because the server has to be
asked with a client that has started.

## Changes to upstream files

They are marked with `PORTAL-FORK`. Find them with `git grep PORTAL-FORK`.

| File                                       | Change                                                      |
| ------------------------------------------ | ----------------------------------------------------------- |
| `src/vector/index.ts`                      | Waits for the portal before the app loads                   |
| `src/vector/init.tsx`                      | Uses `PortalPlatform` in a frame                            |
| `src/components/structures/MatrixChat.tsx` | Sets up encryption after a login by the portal              |
| `src/settings/Settings.tsx`                | `audioNotificationsEnabled` can be changed in `config.json` |
| `src/IConfigOptions.ts`                    | The option `portal_url`                                     |

## Building

```sh
cp config.portal.json config.json
pnpm build
```

The result is in `webapp`. The portal's README describes how to serve it.
