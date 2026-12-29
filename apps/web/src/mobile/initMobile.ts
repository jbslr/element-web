/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import SdkConfig from "../SdkConfig";
import { enableLongPress, isIos } from "./longPress";
import { trackMobileHistory } from "./mobileHistory";
import { isInFrame, isTouchDevice } from "./mobileMode";
import { enableTapActions } from "./tapActions";

const VIEWPORT_HEIGHT_PROPERTY = "--mx-mobile-viewport-height";

function applyConfigDefaults(): void {
    // This fork is usable on phones, so do not suggest installing the native app instead.
    SdkConfig.add({ mobile_guide_toast: false });

    if (isTouchDevice()) {
        // On-screen keyboards have no convenient Shift+Enter. This is only a default: the user's own setting wins.
        SdkConfig.add({
            setting_defaults: {
                "MessageComposerInput.ctrlEnterToSend": true,
                ...SdkConfig.get().setting_defaults,
            },
        });
    }
}

/**
 * Keep the app above the on-screen keyboard. iOS draws the keyboard over the page without resizing it, and scrolls the
 * page instead.
 */
function trackViewportHeight(): () => void {
    // UIStore only knows the size of the page, which does not change when iOS shows the keyboard
    // oxlint-disable-next-line no-restricted-properties
    const viewport = window.visualViewport;
    if (!viewport) return () => {};

    const update = (): void => {
        // The visual viewport also shrinks when zooming in, which must not change the layout
        if (viewport.scale !== 1) return;
        document.documentElement.style.setProperty(VIEWPORT_HEIGHT_PROPERTY, `${viewport.height}px`);
        if (viewport.offsetTop > 0) window.scrollTo(0, 0);
    };
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
}

/**
 * Set up everything the mobile layout needs outside of React. Call once, after the config has loaded.
 * @returns a function which removes the event listeners again.
 */
export function initMobile(): () => void {
    applyConfigDefaults();

    const cleanUp = [trackMobileHistory()];
    if (isTouchDevice()) cleanUp.push(enableTapActions());
    // A frame doesn't know about the keyboard. The page around it has to resize it.
    if (isTouchDevice() && !isInFrame()) cleanUp.push(trackViewportHeight());
    if (isIos()) cleanUp.push(enableLongPress());
    return () => cleanUp.forEach((fn) => fn());
}
