/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type IPusherRequest, type MatrixClient, SyncState } from "matrix-js-sdk/src/matrix";

import defaultDispatcher from "../dispatcher/dispatcher";
import { MatrixClientPeg } from "../MatrixClientPeg";
import SettingsStore from "../settings/SettingsStore";
import { mockPortal, PORTAL_ORIGIN } from "./portal-mock";
import { PortalChannel } from "./portalChannel";
import { registerPortalPusher } from "./portalPusher";

describe("registerPortalPusher", () => {
    const pusher = { app_id: "portal", pushkey: "key" } as IPusherRequest;
    const setPusher = vi.fn();
    const getPushers = vi.fn();
    const removePusher = vi.fn();
    let portal: ReturnType<typeof mockPortal>;
    let channel: PortalChannel;
    let stop: () => void;

    const startClient = (): void =>
        defaultDispatcher.dispatch({ action: "MatrixActions.sync", state: SyncState.Prepared }, true);

    beforeEach(() => {
        setPusher.mockReset().mockResolvedValue({});
        vi.spyOn(MatrixClientPeg, "get").mockReturnValue({
            setPusher,
            getPushers,
            removePusher,
        } as unknown as MatrixClient);
        getPushers.mockReset().mockResolvedValue({ pushers: [] });
        vi.spyOn(SettingsStore, "getValueAt").mockReturnValue(null);
        portal = mockPortal();
        channel = new PortalChannel(PORTAL_ORIGIN);
        stop = registerPortalPusher(channel);
    });

    afterEach(() => {
        stop();
        channel.close();
        vi.restoreAllMocks();
    });

    it("waits for the first sync", async () => {
        portal.say("push", { pusher });
        expect(setPusher).not.toHaveBeenCalled();
        startClient();
        await vi.waitFor(() => expect(setPusher).toHaveBeenCalledExactlyOnceWith(pusher));
    });

    it("registers what the portal sends later", async () => {
        startClient();
        expect(setPusher).not.toHaveBeenCalled();
        portal.say("push", { pusher });
        const changed = { ...pusher, lang: "en" };
        portal.say("push", { pusher: changed });
        await vi.waitFor(() => expect(setPusher).toHaveBeenLastCalledWith(changed));
    });

    it("survives errors of the server", async () => {
        setPusher.mockRejectedValueOnce(new Error("offline"));
        startClient();
        portal.say("push", { pusher });
        await vi.waitFor(() => expect(setPusher).toHaveBeenCalledTimes(1));
        portal.say("push", { pusher });
        await vi.waitFor(() => expect(setPusher).toHaveBeenCalledTimes(2));
    });

    it("stops the notifications when the user turns them off", async () => {
        const watch = vi.spyOn(SettingsStore, "watchSetting");
        stop();
        stop = registerPortalPusher(channel);
        startClient();
        portal.say("push", { pusher });
        await vi.waitFor(() => expect(setPusher).toHaveBeenLastCalledWith(pusher));

        vi.mocked(SettingsStore.getValueAt).mockImplementation((_level, name) =>
            name === "deviceNotificationsEnabled" ? false : null,
        );
        const onChange = watch.mock.calls.find(([name]) => name === "deviceNotificationsEnabled")![2];
        onChange("deviceNotificationsEnabled", null, "device" as any, false, false);
        await vi.waitFor(() => expect(removePusher).toHaveBeenCalledWith("key", "portal"));
    });

    it("leaves notifications off which were turned off on another device", async () => {
        getPushers.mockResolvedValue({ pushers: [{ ...pusher, "org.matrix.msc3881.enabled": false }] });
        startClient();
        portal.say("push", { pusher });
        await vi.waitFor(() => expect(getPushers).toHaveBeenCalled());
        await Promise.resolve();
        expect(setPusher).not.toHaveBeenCalled();
    });
});
