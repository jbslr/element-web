/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import defaultDispatcher from "../dispatcher/dispatcher";
import { Action } from "../dispatcher/actions";
import { type ViewHomePagePayload } from "../dispatcher/payloads/ViewHomePagePayload";
import { isInFrame } from "./mobileMode";

const ROOM_LIST_HASH = "#/home";

interface MobileHistoryState {
    /** Whether the history entry before this one is the room list. */
    mxOpenedFromList?: boolean;
}

function markEntry(openedFromList: boolean): void {
    const state = history.state as MobileHistoryState | null;
    // Entries which already have a mark are being revisited, and what comes before them has not changed.
    if (state?.mxOpenedFromList !== undefined) return;
    history.replaceState({ ...state, mxOpenedFromList: openedFromList }, "");
}

function onHashChange(ev: HashChangeEvent): void {
    markEntry(new URL(ev.oldURL).hash === ROOM_LIST_HASH);
}

/**
 * Start recording, on each browser history entry, whether it was opened from the room list.
 * @returns a function to stop recording.
 */
export function trackMobileHistory(): () => void {
    markEntry(false);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
}

/** Return to the room list, keeping the current space. */
export function goToRoomList(): void {
    // In a frame, the last entry may belong to the page around it
    if (!isInFrame() && (history.state as MobileHistoryState | null)?.mxOpenedFromList) {
        // Go back rather than adding an entry, so that the system back gesture does not reopen the room.
        history.back();
        return;
    }
    defaultDispatcher.dispatch<ViewHomePagePayload>({ action: Action.ViewHomePage, context_switch: true });
}
