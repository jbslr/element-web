/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { useSyncExternalStore } from "react";

/**
 * When to show one screen at a time. The second condition covers phones in landscape orientation, so that rotating a
 * phone does not switch layout. Keep in sync with the media queries in `mobile.pcss`.
 */
export const MOBILE_LAYOUT_QUERY = "(max-width: 768px), (max-height: 500px) and (pointer: coarse)";

/** Matches when the main pointing device is a finger, whatever the screen size. */
export const TOUCH_DEVICE_QUERY = "(pointer: coarse)";

/** Whether the mobile layout currently applies. */
export function isMobileLayout(): boolean {
    return window.matchMedia(MOBILE_LAYOUT_QUERY).matches;
}

/** Whether the main pointing device is a finger. */
export function isTouchDevice(): boolean {
    return window.matchMedia(TOUCH_DEVICE_QUERY).matches;
}

/** Whether the app is shown inside of another page, which then takes care of the browser's window. */
export function isInFrame(): boolean {
    return window.parent !== window;
}

function subscribe(onChange: () => void): () => void {
    const query = window.matchMedia(MOBILE_LAYOUT_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

/** Hook version of {@link isMobileLayout}, which re-renders when the result changes. */
export function useIsMobileLayout(): boolean {
    return useSyncExternalStore(subscribe, isMobileLayout);
}
