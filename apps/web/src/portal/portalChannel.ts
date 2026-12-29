/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type IPusherRequest } from "matrix-js-sdk/src/matrix";
import { logger } from "matrix-js-sdk/src/logger";

/** A login which the portal has completed for us. */
export interface PortalLogin {
    access_token: string;
    refresh_token?: string;
    client_id: string;
}

/** What the portal can tell us. */
export interface FromPortal {
    /** Go on with the stored session. */
    "start": object;
    /** Start with a new session. */
    "session": { session: PortalLogin };
    /** Log out. Unless `anyway` is set, not if nobody could read the user's messages afterwards. */
    "log-out": { anyway: boolean };
    /** Show a room. */
    "open-room": { room_id: string };
    /** Whether the portal is showing the chat, rather than another page. */
    "visible": { visible: boolean };
    /** Hosts of the apps in the portal, with the port unless it is the usual one. */
    "apps": { hosts: string[] };
    /** Where the Matrix server should send notifications. */
    "push": { pusher: IPusherRequest };
}

/** A new message, in the format of the push gateway Sygnal. Never contains what was written. */
export interface PortalNotice {
    room_id: string;
    room_name?: string;
    event_id?: string;
    sender_display_name?: string;
    membership?: "invite";
}

/** What we can tell the portal. */
export interface ToPortal {
    /** Sent once per start, which then waits for `start` or `session`. */
    "ready": { user_id: string | null };
    "session-stored": object;
    "session-failed": object;
    "logged-out": object;
    /** Answer to `log-out`: the user has to be asked first. */
    "keys-at-risk": object;
    /** The number of rooms with notifications. */
    "unread": { count: number };
    /** The room on the screen. */
    "viewing": { room_id: string | null };
    "notice": { notice: PortalNotice };
    /** The notifications of the room are out of date. */
    "dismiss": { room_id: string };
    /** The user has clicked on a link to one of the `apps`. */
    "open-link": { url: string };
}

type Handlers = { [T in keyof FromPortal]?: (message: FromPortal[T]) => void };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

/** Checks the content of every message, so that the rest of the code can rely on it. */
const isValid: { [T in keyof FromPortal]: (message: Record<string, unknown>) => boolean } = {
    "start": () => true,
    "session": ({ session }) =>
        isObject(session) &&
        isText(session.access_token) &&
        isText(session.client_id) &&
        (session.refresh_token === undefined || isText(session.refresh_token)),
    "log-out": ({ anyway }) => typeof anyway === "boolean",
    // This ends up in the address
    "open-room": ({ room_id: roomId }) => isText(roomId) && /^![^\s/?#%]{1,254}$/.test(roomId),
    "visible": ({ visible }) => typeof visible === "boolean",
    "apps": ({ hosts }) => Array.isArray(hosts) && hosts.every(isText),
    "push": ({ pusher }) => isObject(pusher) && isText(pusher.pushkey) && isText(pusher.app_id),
};

/** Exchanges messages with the portal, which shows this app in a frame. */
export class PortalChannel {
    private handlers: Handlers = {};

    /**
     * @param origin - the origin of the portal. Messages from anywhere else are ignored.
     * @param portal - the window of the portal.
     */
    public constructor(
        private readonly origin: string,
        private readonly portal: Window = window.parent,
    ) {
        window.addEventListener("message", this.onMessage);
    }

    /** Stop listening. */
    public close(): void {
        window.removeEventListener("message", this.onMessage);
    }

    /** Call `handler` for all future messages of this type, instead of the previous handler. */
    public on<T extends keyof FromPortal>(type: T, handler: (message: FromPortal[T]) => void): void {
        this.handlers[type] = handler as Handlers[T];
    }

    public send<T extends keyof ToPortal>(type: T, content: ToPortal[T]): void {
        // The browser drops the message if the frame has been embedded by anyone else
        this.portal.postMessage({ ...content, type }, this.origin);
    }

    private onMessage = (ev: MessageEvent): void => {
        if (ev.origin !== this.origin || ev.source !== this.portal || !isObject(ev.data)) return;
        const type = ev.data.type as keyof FromPortal;
        if (!Object.hasOwn(isValid, type) || !isValid[type](ev.data)) {
            // Not the content, which may contain tokens
            logger.warn("Ignoring an unknown message from the portal");
            return;
        }
        (this.handlers[type] as ((message: unknown) => void) | undefined)?.(ev.data);
    };
}
