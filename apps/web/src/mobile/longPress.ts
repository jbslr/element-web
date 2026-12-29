/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

/** How long a finger must stay down, similar to the native delay. */
const LONG_PRESS_MS = 500;
/** How far a finger may move before the touch counts as scrolling. */
const MOVE_TOLERANCE_PX = 10;

/** Whether this is iOS or iPadOS, where browsers do not send `contextmenu` events for a long press. */
export function isIos(): boolean {
    // iPadOS identifies itself as a Mac, but no Mac has a touch screen.
    return (
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    );
}

/**
 * Send a `contextmenu` event when a message is long-pressed, as other platforms do, so that its menu opens.
 * @returns a function to stop doing so.
 */
export function enableLongPress(): () => void {
    let timer: number | undefined;
    let start: { x: number; y: number } | undefined;
    let menuOpened = false;

    const cancel = (): void => {
        window.clearTimeout(timer);
        timer = undefined;
    };

    const onTouchStart = (ev: TouchEvent): void => {
        cancel();
        menuOpened = false;
        const target = ev.target;
        if (ev.touches.length !== 1 || !(target instanceof Element)) return;
        // Links and images have a native menu, and text being edited needs native selection.
        if (!target.closest(".mx_EventTile") || target.closest("a, img, input, textarea, [contenteditable]")) return;

        const { clientX, clientY } = ev.touches[0];
        start = { x: clientX, y: clientY };
        timer = window.setTimeout(() => {
            // The handler calls preventDefault if it opened a menu
            menuOpened = !target.dispatchEvent(
                new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY, button: 2 }),
            );
        }, LONG_PRESS_MS);
    };

    const onTouchMove = (ev: TouchEvent): void => {
        if (!start || !ev.touches.length) return;
        const { clientX, clientY } = ev.touches[0];
        if (Math.hypot(clientX - start.x, clientY - start.y) > MOVE_TOLERANCE_PX) cancel();
    };

    const onTouchEnd = (ev: TouchEvent): void => {
        cancel();
        // Lifting the finger would otherwise click the menu's backdrop and close it straight away
        if (menuOpened && ev.cancelable) ev.preventDefault();
        menuOpened = false;
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    document.addEventListener("touchcancel", cancel);

    return () => {
        cancel();
        document.removeEventListener("touchstart", onTouchStart);
        document.removeEventListener("touchmove", onTouchMove);
        document.removeEventListener("touchend", onTouchEnd);
        document.removeEventListener("touchcancel", cancel);
    };
}
