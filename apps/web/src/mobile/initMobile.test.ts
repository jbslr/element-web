/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SdkConfig from "../SdkConfig";
import SettingsStore from "../settings/SettingsStore";
import { initMobile } from "./initMobile";
import { mockScreen } from "./screen-mock";

const SETTING = "MessageComposerInput.ctrlEnterToSend";

describe("initMobile", () => {
    let stop: (() => void) | undefined;

    beforeEach(() => {
        SdkConfig.reset();
    });

    afterEach(() => {
        stop?.();
        stop = undefined;
        SdkConfig.reset();
        document.documentElement.removeAttribute("style");
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("makes Enter insert a new line on touch devices", () => {
        mockScreen({ mobile: true, touch: true });
        stop = initMobile();
        expect(SettingsStore.getValue(SETTING)).toBe(true);
        expect(SdkConfig.get("mobile_guide_toast")).toBe(false);
    });

    it("does not change the Enter key on other devices", () => {
        mockScreen({ mobile: true, touch: false });
        stop = initMobile();
        expect(SettingsStore.getValue(SETTING)).toBe(false);
    });

    it("respects the defaults from config.json", () => {
        SdkConfig.put({ setting_defaults: { [SETTING]: false, breadcrumbs: true } });
        mockScreen({ mobile: true, touch: true });
        stop = initMobile();
        expect(SdkConfig.get("setting_defaults")).toEqual({ [SETTING]: false, breadcrumbs: true });
    });

    it("leaves the height to the page around it when shown in a frame", () => {
        vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 }));
        vi.spyOn(window, "parent", "get").mockReturnValue({} as typeof window);
        mockScreen({ mobile: true, touch: true });
        stop = initMobile();
        expect(document.documentElement.style.getPropertyValue("--mx-mobile-viewport-height")).toBe("");
    });

    it("follows the height of the visual viewport, except when zoomed in", () => {
        const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
        vi.stubGlobal("visualViewport", viewport);
        const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
        const getHeight = (): string => document.documentElement.style.getPropertyValue("--mx-mobile-viewport-height");

        mockScreen({ mobile: true, touch: true });
        stop = initMobile();
        expect(getHeight()).toBe("800px");

        Object.assign(viewport, { height: 450, offsetTop: 100 });
        viewport.dispatchEvent(new Event("resize"));
        expect(getHeight()).toBe("450px");
        expect(scrollTo).toHaveBeenCalledWith(0, 0);

        Object.assign(viewport, { height: 200, scale: 2 });
        viewport.dispatchEvent(new Event("resize"));
        expect(getHeight()).toBe("450px");
    });
});
