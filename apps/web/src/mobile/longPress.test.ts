/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { enableLongPress, isIos } from "./longPress";

describe("longPress", () => {
    const onContextMenu = vi.fn((ev: Event) => ev.preventDefault());
    let stop: () => void;

    const touch = (type: string, target: Element, x = 10, y = 20): Event => {
        const ev = new Event(type, { bubbles: true, cancelable: true });
        Object.assign(ev, { touches: type === "touchend" ? [] : [{ clientX: x, clientY: y }] });
        target.dispatchEvent(ev);
        return ev;
    };

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = `
            <p id="outside"></p>
            <div class="mx_EventTile"><span id="text"></span><a href="#x"><b id="link"></b></a><img id="image"></div>`;
        document.body.addEventListener("contextmenu", onContextMenu);
        stop = enableLongPress();
    });

    afterEach(() => {
        stop();
        document.body.removeEventListener("contextmenu", onContextMenu);
        onContextMenu.mockClear();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    const get = (id: string): Element => document.getElementById(id)!;

    it("opens the menu at the finger, and keeps it open when the finger is lifted", () => {
        touch("touchstart", get("text"));
        vi.advanceTimersByTime(600);
        expect(onContextMenu).toHaveBeenCalledTimes(1);
        expect(onContextMenu.mock.calls[0][0]).toMatchObject({ clientX: 10, clientY: 20 });
        expect(touch("touchend", get("text")).defaultPrevented).toBe(true);
    });

    it("ignores taps", () => {
        touch("touchstart", get("text"));
        vi.advanceTimersByTime(100);
        expect(touch("touchend", get("text")).defaultPrevented).toBe(false);
        vi.advanceTimersByTime(600);
        expect(onContextMenu).not.toHaveBeenCalled();
    });

    it("ignores scrolling but tolerates a slightly moving finger", () => {
        touch("touchstart", get("text"));
        touch("touchmove", get("text"), 10, 60);
        vi.advanceTimersByTime(600);
        expect(onContextMenu).not.toHaveBeenCalled();

        touch("touchstart", get("text"));
        touch("touchmove", get("text"), 12, 22);
        vi.advanceTimersByTime(600);
        expect(onContextMenu).toHaveBeenCalledTimes(1);
    });

    it.each(["outside", "link", "image"])("leaves the native behaviour alone for: %s", (id) => {
        touch("touchstart", get(id));
        vi.advanceTimersByTime(600);
        expect(onContextMenu).not.toHaveBeenCalled();
    });

    it.each([
        ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", 5, true],
        ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5, true],
        ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0, false],
        ["Mozilla/5.0 (Linux; Android 16; Pixel 9)", 5, false],
    ])("detects iOS: %s with %i touch points", (userAgent, maxTouchPoints, expected) => {
        vi.stubGlobal("navigator", { userAgent, maxTouchPoints });
        expect(isIos()).toBe(expected);
        vi.unstubAllGlobals();
    });
});
