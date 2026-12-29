/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import defaultDispatcher from "../dispatcher/dispatcher";
import { Action } from "../dispatcher/actions";
import { goToRoomList, trackMobileHistory } from "./mobileHistory";

const navigate = (from: string, to: string, state: unknown = null): void => {
    history.replaceState(state, "", to);
    window.dispatchEvent(
        new HashChangeEvent("hashchange", { oldURL: `http://localhost/${from}`, newURL: `http://localhost/${to}` }),
    );
};

describe("mobileHistory", () => {
    let stop: () => void;
    beforeEach(() => {
        history.replaceState(null, "", "#/room/!first:server");
        vi.spyOn(history, "back").mockImplementation(() => {});
        vi.spyOn(defaultDispatcher, "dispatch").mockImplementation(() => {});
        stop = trackMobileHistory();
    });

    afterEach(() => {
        stop();
        vi.restoreAllMocks();
    });

    const expectDispatched = (): void => {
        expect(history.back).not.toHaveBeenCalled();
        expect(defaultDispatcher.dispatch).toHaveBeenCalledWith({ action: Action.ViewHomePage, context_switch: true });
    };

    it("goes back if the room was opened from the room list", () => {
        navigate("#/home", "#/room/!a:server");
        goToRoomList();
        expect(history.back).toHaveBeenCalled();
        expect(defaultDispatcher.dispatch).not.toHaveBeenCalled();
    });

    it("does not go back in a frame, where that could leave the app", () => {
        vi.spyOn(window, "parent", "get").mockReturnValue({} as typeof window);
        navigate("#/home", "#/room/!a:server");
        goToRoomList();
        expectDispatched();
    });

    it("opens the room list if the app was started in the room", () => {
        goToRoomList();
        expectDispatched();
    });

    it("opens the room list if the room was opened from another room", () => {
        navigate("#/room/!a:server", "#/room/!b:server");
        goToRoomList();
        expectDispatched();
    });

    it("does not leave the app after returning to the room it was started in", () => {
        const startState = history.state;
        navigate("#/room/!first:server", "#/home");
        // The user goes back from the room list, which restores the state of that entry
        navigate("#/home", "#/room/!first:server", startState);
        goToRoomList();
        expectDispatched();
    });
});
