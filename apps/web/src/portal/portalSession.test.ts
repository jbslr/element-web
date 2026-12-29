/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, type Mocked, vi } from "vitest";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";
import { type CryptoApi } from "matrix-js-sdk/src/crypto-api";

import { Action } from "../dispatcher/actions";
import defaultDispatcher from "../dispatcher/dispatcher";
import * as OtherDevices from "../hooks/useHasOtherVerifiedDevices";
import * as Lifecycle from "../Lifecycle";
import { MatrixClientPeg } from "../MatrixClientPeg";
import SdkConfig from "../SdkConfig";
import { mockPortal, PORTAL_ORIGIN } from "./portal-mock";
import { PortalChannel } from "./portalChannel";
import { isNewSession, trackLogout, waitForSession } from "./portalSession";

const SESSION = { access_token: "access", refresh_token: "refresh", client_id: "client" };

describe("portalSession", () => {
    let portal: ReturnType<typeof mockPortal>;
    let channel: PortalChannel;
    const answers = (): string[] => portal.postMessage.mock.calls.map(([message]) => message.type);

    beforeEach(() => {
        portal = mockPortal();
        channel = new PortalChannel(PORTAL_ORIGIN);
        SdkConfig.put({
            portal_url: `${PORTAL_ORIGIN}/`,
            default_server_config: { "m.homeserver": { base_url: "https://matrix.example" } },
        });
        vi.spyOn(Lifecycle, "clearStorage").mockResolvedValue();
        vi.spyOn(Lifecycle, "onLoggedOut").mockResolvedValue();
        vi.spyOn(Lifecycle, "configureFromCompletedOAuthLogin").mockResolvedValue({} as any);
    });

    afterEach(() => {
        channel.close();
        SdkConfig.reset();
        sessionStorage.clear();
        vi.restoreAllMocks();
    });

    describe("waitForSession", () => {
        const start = async (userId: string | null): Promise<ReturnType<typeof vi.fn>> => {
            vi.spyOn(Lifecycle, "getStoredSessionOwner").mockResolvedValue(userId ? [userId, false] : [null, null]);
            const done = vi.fn();
            void waitForSession(channel).then(done);
            await vi.waitFor(() =>
                expect(portal.postMessage).toHaveBeenCalledWith({ type: "ready", user_id: userId }, PORTAL_ORIGIN),
            );
            return done;
        };

        it("goes on with the stored session once the portal agrees", async () => {
            const done = await start("@anna:example");
            expect(done).not.toHaveBeenCalled();
            portal.say("start", {});
            await vi.waitFor(() => expect(done).toHaveBeenCalled());
        });

        it("does not replace a stored session", async () => {
            const done = await start("@anna:example");
            portal.say("session", { session: SESSION });
            await Promise.resolve();
            expect(Lifecycle.configureFromCompletedOAuthLogin).not.toHaveBeenCalled();
            expect(done).not.toHaveBeenCalled();
        });

        it("stores the session from the portal, for the server in the config", async () => {
            const done = await start(null);
            portal.say("start", {});
            portal.say("session", { session: { ...SESSION, homeserver: "https://evil.example" } as any });
            portal.say("session", { session: SESSION });
            await vi.waitFor(() => expect(done).toHaveBeenCalled());
            expect(Lifecycle.configureFromCompletedOAuthLogin).toHaveBeenCalledTimes(1);
            expect(Lifecycle.configureFromCompletedOAuthLogin).toHaveBeenCalledWith({
                accessToken: "access",
                refreshToken: "refresh",
                clientId: "client",
                homeserverUrl: "https://matrix.example",
            });
            expect(answers()).toEqual(["ready", "session-stored"]);
        });

        it("reports a session which can't be used, and accepts another one", async () => {
            const done = await start(null);
            vi.mocked(Lifecycle.configureFromCompletedOAuthLogin).mockRejectedValueOnce(new Error("offline"));
            portal.say("session", { session: SESSION });
            await vi.waitFor(() => expect(answers()).toEqual(["ready", "session-failed"]));
            expect(done).not.toHaveBeenCalled();

            portal.say("session", { session: SESSION });
            await vi.waitFor(() => expect(done).toHaveBeenCalled());
        });

        it("deletes a session which the server has ended", async () => {
            vi.spyOn(Lifecycle, "isSoftLogout").mockReturnValue(true);
            await start(null);
            expect(Lifecycle.clearStorage).toHaveBeenCalledWith({ deleteEverything: true });
        });
    });

    it("recognises a new session, but only in the portal", () => {
        expect(isNewSession()).toBe(false);
        sessionStorage.setItem("mx_fresh_login", "true");
        expect(isNewSession()).toBe(true);
        SdkConfig.reset();
        expect(isNewSession()).toBe(false);
    });

    describe("trackLogout", () => {
        let stop: () => void;
        const restart = vi.fn();
        const crypto = {
            getDeviceVerificationStatus: vi.fn(),
            getActiveSessionBackupVersion: vi.fn(),
            isSecretStorageReady: vi.fn(),
            exportRoomKeys: vi.fn(),
        } as unknown as Mocked<CryptoApi>;
        const client = {
            getCrypto: () => crypto,
            getSafeUserId: () => "@anna:example",
            getDeviceId: () => "DEVICE",
        } as unknown as MatrixClient;

        beforeEach(() => {
            restart.mockClear();
            const dispatch = defaultDispatcher.dispatch.bind(defaultDispatcher);
            vi.spyOn(defaultDispatcher, "dispatch").mockImplementation((payload, sync) => {
                // Only recorded, because there is no app to log out
                if (payload.action !== "logout") dispatch(payload, sync);
            });
            vi.spyOn(MatrixClientPeg, "get").mockReturnValue(client);
            crypto.getDeviceVerificationStatus.mockResolvedValue({ crossSigningVerified: true } as any);
            crypto.getActiveSessionBackupVersion.mockResolvedValue(null);
            crypto.isSecretStorageReady.mockResolvedValue(false);
            crypto.exportRoomKeys.mockResolvedValue([{} as any]);
            vi.spyOn(OtherDevices, "hasOtherVerifiedDevices").mockResolvedValue(false);
            stop = trackLogout(channel, restart);
        });

        afterEach(() => stop());

        const expectLogout = (): Promise<void> =>
            vi.waitFor(() => expect(defaultDispatcher.dispatch).toHaveBeenCalledWith({ action: "logout" }));

        it("asks first if nobody could read the messages afterwards", async () => {
            portal.say("log-out", { anyway: false });
            await vi.waitFor(() => expect(answers()).toEqual(["keys-at-risk"]));
            expect(defaultDispatcher.dispatch).not.toHaveBeenCalled();

            portal.say("log-out", { anyway: true });
            await expectLogout();
        });

        it("asks first if it can't find out", async () => {
            crypto.getActiveSessionBackupVersion.mockRejectedValue(new Error("offline"));
            portal.say("log-out", { anyway: false });
            await vi.waitFor(() => expect(answers()).toEqual(["keys-at-risk"]));
        });

        it("logs out if there are no messages yet", async () => {
            crypto.exportRoomKeys.mockResolvedValue([]);
            portal.say("log-out", { anyway: false });
            await expectLogout();
        });

        it("logs out if there is a recovery key", async () => {
            crypto.getActiveSessionBackupVersion.mockResolvedValue("1");
            crypto.isSecretStorageReady.mockResolvedValue(true);
            portal.say("log-out", { anyway: false });
            await expectLogout();
        });

        it("logs out if there is another device", async () => {
            vi.mocked(OtherDevices.hasOtherVerifiedDevices).mockResolvedValue(true);
            portal.say("log-out", { anyway: false });
            await expectLogout();
        });

        it("logs out if the user has never confirmed this device", async () => {
            crypto.getDeviceVerificationStatus.mockResolvedValue({ crossSigningVerified: false } as any);
            portal.say("log-out", { anyway: false });
            await expectLogout();
        });

        it("asks before it deletes the session if the app hasn't started", async () => {
            vi.mocked(MatrixClientPeg.get).mockReturnValue(null);
            portal.say("log-out", { anyway: false });
            await vi.waitFor(() => expect(answers()).toEqual(["keys-at-risk"]));
            expect(Lifecycle.onLoggedOut).not.toHaveBeenCalled();

            portal.say("log-out", { anyway: true });
            await vi.waitFor(() => expect(Lifecycle.onLoggedOut).toHaveBeenCalled());
        });

        it("reports a logout after the storage has been cleared, and starts again", async () => {
            const cleared = Promise.withResolvers<void>();
            vi.spyOn(Lifecycle, "waitForLogoutCleanup").mockReturnValue(cleared.promise);
            defaultDispatcher.fire(Action.OnLoggedOut, true);
            await vi.waitFor(() => expect(Lifecycle.waitForLogoutCleanup).toHaveBeenCalled());
            expect(answers()).toEqual([]);

            cleared.resolve();
            await vi.waitFor(() => expect(restart).toHaveBeenCalled());
            expect(answers()).toEqual(["logged-out"]);
        });

        it("starts again if the app finds no session", async () => {
            const owner = vi.spyOn(Lifecycle, "getStoredSessionOwner").mockResolvedValue(["@anna:example", false]);
            defaultDispatcher.dispatch({ action: "view_welcome_page" }, true);
            await Promise.resolve();
            expect(restart).not.toHaveBeenCalled();

            owner.mockResolvedValue([null, null]);
            defaultDispatcher.dispatch({ action: "view_welcome_page" }, true);
            defaultDispatcher.dispatch({ action: "view_welcome_page" }, true);
            await vi.waitFor(() => expect(restart).toHaveBeenCalled());
            expect(answers()).toEqual(["logged-out"]);
        });

        it("logs out when the server has ended the session", async () => {
            defaultDispatcher.fire(Action.ClientNotViable, true);
            await vi.waitFor(() => expect(Lifecycle.onLoggedOut).toHaveBeenCalled());
        });
    });
});
