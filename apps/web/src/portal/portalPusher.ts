/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type IPusherRequest, type MatrixClient, PUSHER_ENABLED, SyncState } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import defaultDispatcher from "../dispatcher/dispatcher";
import { MatrixClientPeg } from "../MatrixClientPeg";
import SettingsStore from "../settings/SettingsStore";
import { SettingLevel } from "../settings/SettingLevel";
import { type PortalChannel } from "./portalChannel";

const SETTINGS = ["notificationsEnabled", "deviceNotificationsEnabled"] as const;

/** Whether the user has turned off notifications on this device in the settings. */
function isTurnedOff(): boolean {
    return SETTINGS.some((name) => SettingsStore.getValueAt(SettingLevel.DEVICE, name, null, true, true) === false);
}

/** Whether the user has turned off notifications for this device in the list of sessions, maybe on another device. */
async function isPaused(client: MatrixClient, { pushkey }: IPusherRequest): Promise<boolean> {
    const { pushers } = await client.getPushers();
    // Not with `findIn`, which skips `false`
    const names: (string | null | undefined)[] = [PUSHER_ENABLED.name, PUSHER_ENABLED.altName];
    return pushers.some(
        (it) =>
            it.pushkey === pushkey &&
            Object.entries(it).some(([name, value]) => names.includes(name) && value === false),
    );
}

/**
 * Let the Matrix server send notifications to the portal, also while it is closed. A frame can't receive them.
 * @returns a function to stop.
 */
export function registerPortalPusher(channel: PortalChannel): () => void {
    let pusher: IPusherRequest | undefined;
    let isStarted = false;

    const register = async (): Promise<void> => {
        const client = MatrixClientPeg.get();
        if (!pusher || !isStarted || !client) return;
        try {
            if (isTurnedOff()) {
                await client.removePusher(pusher.pushkey, pusher.app_id);
            } else if (!(await isPaused(client, pusher))) {
                await client.setPusher(pusher);
            }
        } catch (e) {
            logger.error("Unable to register for notifications", e);
        }
    };
    channel.on("push", (message) => {
        pusher = message.pusher;
        void register();
    });
    const ref = defaultDispatcher.register((payload) => {
        // Only now the settings are known: they depend on the push rules from the server
        if (payload.action === "MatrixActions.sync" && payload.state === SyncState.Prepared) {
            isStarted = true;
            void register();
        }
    });
    const watchers = SETTINGS.map((name) => SettingsStore.watchSetting(name, null, () => void register()));
    return () => {
        defaultDispatcher.unregister(ref);
        watchers.forEach((watcher) => SettingsStore.unwatchSetting(watcher));
    };
}
