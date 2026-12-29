/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockPortal, PORTAL_ORIGIN, sendMessage } from "./portal-mock";
import { PortalChannel } from "./portalChannel";

describe("PortalChannel", () => {
    let portal: ReturnType<typeof mockPortal>;
    let channel: PortalChannel;

    beforeEach(() => {
        portal = mockPortal();
        channel = new PortalChannel(PORTAL_ORIGIN);
    });

    afterEach(() => {
        channel.close();
        vi.restoreAllMocks();
    });

    it("sends messages to the portal only", () => {
        channel.send("unread", { count: 3 });
        expect(portal.postMessage).toHaveBeenCalledWith({ type: "unread", count: 3 }, PORTAL_ORIGIN);
    });

    it("receives messages from the window and origin of the portal only", () => {
        const handler = vi.fn();
        channel.on("visible", handler);
        const message = { type: "visible", visible: false };

        sendMessage(message, "https://evil.example", portal.window);
        sendMessage(message, PORTAL_ORIGIN, window);
        expect(handler).not.toHaveBeenCalled();

        sendMessage(message, PORTAL_ORIGIN, portal.window);
        expect(handler).toHaveBeenCalledWith(message);
    });

    it.each([
        ["visible", { visible: "yes" }],
        ["log-out", {}],
        ["apps", { hosts: "wiki.example" }],
        ["apps", { hosts: [1] }],
        ["session", { session: null }],
        ["session", { session: { access_token: "a" } }],
        ["session", { session: { access_token: "a", client_id: "c", refresh_token: 1 } }],
        ["push", { pusher: { app_id: "portal" } }],
        ["open-room", { room_id: "#room:server" }],
        ["open-room", { room_id: "!room:server?action=chat" }],
        ["open-room", { room_id: "!room/../login" }],
    ] as const)("ignores invalid %s messages", (type, content) => {
        const handler = vi.fn();
        channel.on(type, handler);
        sendMessage({ type, ...content }, PORTAL_ORIGIN, portal.window);
        expect(handler).not.toHaveBeenCalled();
    });

    it("ignores everything else", () => {
        for (const data of [null, "start", {}, { type: "toString" }, { type: "constructor" }]) {
            expect(() => sendMessage(data, PORTAL_ORIGIN, portal.window)).not.toThrow();
        }
    });

    it("stops listening when closed", () => {
        const handler = vi.fn();
        channel.on("start", handler);
        channel.close();
        portal.say("start", {});
        expect(handler).not.toHaveBeenCalled();
    });
});
