/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type IPusherRequest } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

import { Action } from "../dispatcher/actions";
import defaultDispatcher from "../dispatcher/dispatcher";
import { MatrixClientPeg } from "../MatrixClientPeg";
import { type PortalChannel } from "./portalChannel";

/**
 * Let the Matrix server send notifications to the portal, also while it is closed. A frame can't receive them.
 * @returns a function to stop.
 */
export function registerPortalPusher(channel: PortalChannel): () => void {
    let pusher: IPusherRequest | undefined;
    let isStarted = false;

    const register = async (): Promise<void> => {
        if (!pusher || !isStarted) return;
        try {
            await MatrixClientPeg.get()?.setPusher(pusher);
        } catch (e) {
            logger.error("Unable to register for notifications", e);
        }
    };
    channel.on("push", (message) => {
        pusher = message.pusher;
        void register();
    });
    const ref = defaultDispatcher.register((payload) => {
        if (payload.action === Action.ClientStarted) {
            isStarted = true;
            void register();
        }
    });
    return () => defaultDispatcher.unregister(ref);
}
