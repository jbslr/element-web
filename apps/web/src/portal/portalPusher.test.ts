/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type IPusherRequest, type MatrixClient } from "matrix-js-sdk/src/matrix";

import { Action } from "../dispatcher/actions";
import defaultDispatcher from "../dispatcher/dispatcher";
import { MatrixClientPeg } from "../MatrixClientPeg";
import { mockPortal, PORTAL_ORIGIN } from "./portal-mock";
import { PortalChannel } from "./portalChannel";
import { registerPortalPusher } from "./portalPusher";

describe("registerPortalPusher", () => {
    const pusher = { app_id: "portal", pushkey: "key" } as IPusherRequest;
    const setPusher = vi.fn();
    let portal: ReturnType<typeof mockPortal>;
    let channel: PortalChannel;
    let stop: () => void;

    beforeEach(() => {
        setPusher.mockReset().mockResolvedValue({});
        vi.spyOn(MatrixClientPeg, "get").mockReturnValue({ setPusher } as unknown as MatrixClient);
        portal = mockPortal();
        channel = new PortalChannel(PORTAL_ORIGIN);
        stop = registerPortalPusher(channel);
    });

    afterEach(() => {
        stop();
        channel.close();
        vi.restoreAllMocks();
    });

    it("waits until the client has started", () => {
        portal.say("push", { pusher });
        expect(setPusher).not.toHaveBeenCalled();
        defaultDispatcher.fire(Action.ClientStarted, true);
        expect(setPusher).toHaveBeenCalledExactlyOnceWith(pusher);
    });

    it("registers what the portal sends later", () => {
        defaultDispatcher.fire(Action.ClientStarted, true);
        expect(setPusher).not.toHaveBeenCalled();
        portal.say("push", { pusher });
        const changed = { ...pusher, lang: "en" };
        portal.say("push", { pusher: changed });
        expect(setPusher).toHaveBeenLastCalledWith(changed);
    });

    it("survives errors of the server", async () => {
        setPusher.mockRejectedValueOnce(new Error("offline"));
        defaultDispatcher.fire(Action.ClientStarted, true);
        portal.say("push", { pusher });
        await Promise.resolve();
        portal.say("push", { pusher });
        expect(setPusher).toHaveBeenCalledTimes(2);
    });
});
