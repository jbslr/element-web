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

/**
 * Open the rooms the portal asks for. While the app is starting, they have to wait, or its first screen would take
 * their place.
 */
function followRooms(channel: PortalChannel): { onAccepted: () => void; stop: () => void } {
    let isStarting = false;
    let waiting: string | undefined;
    // Like following a link
    const open = (roomId: string): void => {
        window.location.hash = `#/room/${roomId}`;
    };
    channel.on("open-room", ({ room_id: roomId }) => {
        if (isStarting) waiting = roomId;
        else open(roomId);
    });
    const ref = defaultDispatcher.register(({ action }) => {
        if (!isStarting || (action !== Action.ViewHomePage && action !== Action.ViewRoom)) return;
        isStarting = false;
        // After the first screen
        if (waiting) setTimeout(open, 0, waiting);
    });
    return {
        // The app reads the address when it is loaded, so until now rooms could be put there
        onAccepted: () => {
            isStarting = true;
        },
        stop: () => defaultDispatcher.unregister(ref),
    };
}

/**
 * Follow whether the user sees the app or another page of the portal, which the browser doesn't tell us.
 * @returns a function to stop.
 */
function followVisibility(channel: PortalChannel): () => void {
    let isVisible = false;
    channel.on("visible", (message) => {
        isVisible = message.visible;
        // Without this, messages would be marked as read behind another page
        if (!isVisible) window.dispatchEvent(new Event("blur"));
    });
    // Browsers let hidden frames take the focus, and then the user would write into a room without seeing it
    // oxlint-disable-next-line typescript/unbound-method -- called with the right `this` below
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options): void {
        if (isVisible) focus.call(this, options);
    };
    return () => {
        HTMLElement.prototype.focus = focus;
    };
}

/**
 * Let the portal open links to its other apps, instead of a new tab.
 * @returns a function to stop.
 */
function handOverLinks(channel: PortalChannel): () => void {
    let hosts: string[] = [];
    channel.on("apps", (message) => {
        hosts = message.hosts;
    });
    const handOver = (link: HTMLAnchorElement): boolean => {
        if (!["http:", "https:"].includes(link.protocol) || !hosts.includes(link.host)) return false;
        channel.send("open-link", { url: link.href });
        return true;
    };
    const onClick = (ev: MouseEvent): void => {
        // The user can still ask for a new tab or a download
        if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
        const link = ev.target instanceof Element ? ev.target.closest<HTMLAnchorElement>("a[href]") : null;
        // Links in the message field are only text
        if (!link || link.isContentEditable || link.hasAttribute("download")) return;
        if (handOver(link)) ev.preventDefault();
    };
    // Early, because some components stop the event
    window.addEventListener("click", onClick, true);
    // Link previews don't use a link
    const open = window.open;
    window.open = (address, ...args): Window | null => {
        const link = document.createElement("a");
        link.href = String(address ?? "");
        return handOver(link) ? null : open.call(window, address, ...args);
    };
    return () => {
        window.removeEventListener("click", onClick, true);
        window.open = open;
    };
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

    // The page a former start began with. Upstream only replaces it if there is another one in the address.
    sessionStorage.removeItem("mx_screen_after_login");
    const rooms = followRooms(channel);
    const cleanUp = [
        registerPortalPusher(channel),
        trackLogout(channel, restart),
        trackViewedRoom(channel),
        followVisibility(channel),
        handOverLinks(channel),
        rooms.stop,
        () => channel.close(),
    ];
    await waitForSession(channel);
    rooms.onAccepted();
    return () => cleanUp.forEach((fn) => fn());
}
