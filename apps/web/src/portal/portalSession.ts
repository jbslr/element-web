/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { logger } from "matrix-js-sdk/src/logger";
import { type MatrixClient } from "matrix-js-sdk/src/matrix";

import { Action } from "../dispatcher/actions";
import defaultDispatcher from "../dispatcher/dispatcher";
import { hasOtherVerifiedDevices } from "../hooks/useHasOtherVerifiedDevices";
import * as Lifecycle from "../Lifecycle";
import { MatrixClientPeg } from "../MatrixClientPeg";
import SdkConfig from "../SdkConfig";
import { type PortalChannel, type PortalLogin } from "./portalChannel";

async function storeSession(login: PortalLogin): Promise<void> {
    // Not from the portal, so that it can't send the user's data to another server
    const homeserverUrl = SdkConfig.get("default_server_config")?.["m.homeserver"]?.base_url;
    if (!homeserverUrl) throw new Error("There is no homeserver in config.json");

    await Lifecycle.configureFromCompletedOAuthLogin({
        accessToken: login.access_token,
        refreshToken: login.refresh_token,
        clientId: login.client_id,
        homeserverUrl,
    });
}

/**
 * Report which user is logged in, and wait until the portal has agreed to them or has sent another session.
 *
 * The login pages can't be shown in a frame, so the portal logs the user in.
 */
export async function waitForSession(channel: PortalChannel): Promise<void> {
    // The server doesn't accept the session any more, and there is no way to renew it here
    if (Lifecycle.isSoftLogout()) await Lifecycle.clearStorage({ deleteEverything: true });

    const [userId] = await Lifecycle.getStoredSessionOwner();
    let isStoring = false;
    const accepted = new Promise<void>((resolve) => {
        channel.on("start", () => {
            if (userId) resolve();
        });
        channel.on("session", ({ session }) => {
            // Never replace a session: its keys would be lost, and it would stay on the server
            if (userId || isStoring) return;
            isStoring = true;
            storeSession(session).then(
                () => {
                    channel.send("session-stored", {});
                    resolve();
                },
                (e) => {
                    logger.error("Unable to use the session from the portal", e);
                    isStoring = false;
                    channel.send("session-failed", {});
                },
            );
        });
    });
    channel.send("ready", { user_id: userId });
    await accepted;
}

/**
 * Whether the session has been stored just now, but hasn't been used yet. The user may have to set up encryption or
 * confirm this device.
 */
export function isNewSession(): boolean {
    return !!SdkConfig.get("portal_url") && sessionStorage.getItem("mx_fresh_login") === "true";
}

/** Whether nobody could read the user's messages any more if this session was gone. When in doubt, they have to be asked. */
async function areKeysAtRisk(client: MatrixClient | null): Promise<boolean> {
    // The app is still starting, or runs in another tab
    const crypto = client?.getCrypto();
    if (!client || !crypto) return true;
    const [userId, deviceId] = [client.getSafeUserId(), client.getDeviceId() ?? ""];
    try {
        // As long as the user hasn't confirmed this device, it has nothing that the others don't have
        const status = await crypto.getDeviceVerificationStatus(userId, deviceId);
        if (!status?.crossSigningVerified) return false;
        if ((await crypto.getActiveSessionBackupVersion()) !== null && (await crypto.isSecretStorageReady())) {
            return false;
        }
        if (await hasOtherVerifiedDevices(userId, deviceId, crypto)) return false;
        // A new user has nothing to lose yet
        return (await crypto.exportRoomKeys()).length > 0;
    } catch (e) {
        logger.warn("Unable to check the backup of the keys", e);
        return true;
    }
}

/**
 * Follow requests of the portal to log out, and report when the user is logged out for any reason.
 * @param restart - starts the app again, which then waits for the next session.
 * @returns a function to stop.
 */
export function trackLogout(channel: PortalChannel, restart: () => void): () => void {
    channel.on("log-out", async ({ anyway }) => {
        if (!anyway && (await areKeysAtRisk(MatrixClientPeg.get()))) {
            channel.send("keys-at-risk", {});
        } else if (!MatrixClientPeg.get()) {
            // The app hasn't started, for example because this is the session of somebody else
            await Lifecycle.onLoggedOut();
        } else {
            defaultDispatcher.dispatch({ action: "logout" });
        }
    });

    let isLoggedOut = false;
    const onLoggedOut = async (): Promise<void> => {
        if (isLoggedOut) return;
        isLoggedOut = true;
        // This action comes just before the storage is cleared
        await new Promise((resolve) => setTimeout(resolve, 0));
        await Lifecycle.waitForLogoutCleanup();
        channel.send("logged-out", {});
        restart();
    };
    const ref = defaultDispatcher.register((payload) => {
        if (payload.action === Action.OnLoggedOut) {
            void onLoggedOut();
        } else if (payload.action === Action.ClientNotViable) {
            // The server has ended the session. Upstream would ask the user to log in again here.
            setTimeout(() => void Lifecycle.onLoggedOut(), 0);
        } else if (payload.action === "view_welcome_page") {
            // The app has nobody to show anything to, for example because the browser has deleted a part of its data
            void Lifecycle.getStoredSessionOwner().then(([userId]) => (userId ? undefined : onLoggedOut()));
        }
    });
    return () => defaultDispatcher.unregister(ref);
}
