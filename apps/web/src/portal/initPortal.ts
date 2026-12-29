/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { Action } from "../dispatcher/actions";
import defaultDispatcher from "../dispatcher/dispatcher";
import { type ActiveRoomChangedPayload } from "../dispatcher/payloads/ActiveRoomChangedPayload";
import { isInFrame } from "../mobile/mobileMode";
import PlatformPeg from "../PlatformPeg";
import SdkConfig from "../SdkConfig";
import { PortalChannel } from "./portalChannel";
import { PortalPlatform } from "./PortalPlatform";
import { registerPortalPusher } from "./portalPusher";
import { trackLogout, waitForSession } from "./portalSession";

/** Start over, without the page that belonged to the last user. */
function restart(): void {
    window.history.replaceState(null, "", window.location.pathname);
    window.location.reload();
}

/** Tell the portal which room is on the screen. */
function trackViewedRoom(channel: PortalChannel): () => void {
    const ref = defaultDispatcher.register((payload) => {
        if (payload.action === Action.ActiveRoomChanged) {
            channel.send("viewing", { room_id: (payload as ActiveRoomChangedPayload).newRoomId });
        } else if (payload.action === Action.OnLoggedOut) {
            channel.send("viewing", { room_id: null });
        }
    });
    return () => defaultDispatcher.unregister(ref);
}

/**
 * Connect to the portal named in `config.json`, and wait until it has a session for us. Does nothing if there is none.
 * Call once, after the config has loaded and before the app does.
 * @returns a function which removes the event listeners again.
 */
export async function initPortal(): Promise<() => void> {
    const address = SdkConfig.get("portal_url");
    if (!address) return () => {};
    if (!isInFrame()) {
        window.location.replace(address);
        // Don't start the app while the browser is leaving
        return new Promise(() => {});
    }

    const channel = new PortalChannel(new URL(address).origin);
    const platform = PlatformPeg.get();
    if (platform instanceof PortalPlatform) platform.connect(channel);

    channel.on("open-room", ({ room_id: roomId }) => {
        // Like following a link, which also works while the app is starting
        window.location.hash = `#/room/${roomId}`;
    });
    channel.on("visible", ({ visible }) => {
        // The browser doesn't tell us. Without this, messages would be marked as read behind another page.
        if (!visible) window.dispatchEvent(new Event("blur"));
    });
    const cleanUp = [
        registerPortalPusher(channel),
        trackLogout(channel, restart),
        trackViewedRoom(channel),
        () => channel.close(),
    ];
    await waitForSession(channel);
    return () => cleanUp.forEach((fn) => fn());
}
