/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "test-utils-rtl";

import { isMobileLayout, isTouchDevice, useIsMobileLayout } from "./mobileMode";
import { mockScreen } from "./screen-mock";

describe("mobileMode", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("tells small screens and touch devices apart", () => {
        mockScreen({ mobile: true, touch: false });
        expect(isMobileLayout()).toBe(true);
        expect(isTouchDevice()).toBe(false);

        mockScreen({ mobile: false, touch: true });
        expect(isMobileLayout()).toBe(false);
        expect(isTouchDevice()).toBe(true);
    });

    it("updates the hook when the screen changes", () => {
        const screen = mockScreen({ mobile: false });
        const { result } = renderHook(() => useIsMobileLayout());
        expect(result.current).toBe(false);

        act(() => screen.setMobile(true));
        expect(result.current).toBe(true);
    });
});
