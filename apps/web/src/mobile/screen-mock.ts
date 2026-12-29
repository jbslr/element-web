/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { vi, type MockInstance } from "vitest";

import { MOBILE_LAYOUT_QUERY, TOUCH_DEVICE_QUERY } from "./mobileMode";

interface MockedScreen {
    /** Switch the mobile layout on or off, as if the window was resized. */
    setMobile: (mobile: boolean) => void;
    spy: MockInstance;
}

/** Pretend to be on a device with a small screen and/or a touch screen. Undo with `vi.restoreAllMocks()`. */
export function mockScreen(options: { mobile: boolean; touch?: boolean }): MockedScreen {
    const matches: Record<string, boolean> = {
        [MOBILE_LAYOUT_QUERY]: options.mobile,
        [TOUCH_DEVICE_QUERY]: options.touch ?? options.mobile,
    };
    const listeners = new Set<() => void>();
    const spy = vi.spyOn(window, "matchMedia").mockImplementation(
        (query) =>
            ({
                matches: matches[query] ?? false,
                addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
                removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
            }) as unknown as MediaQueryList,
    );
    return {
        spy,
        setMobile: (mobile) => {
            matches[MOBILE_LAYOUT_QUERY] = mobile;
            listeners.forEach((listener) => listener());
        },
    };
}
