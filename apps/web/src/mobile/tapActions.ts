/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

/**
 * Show the actions of a message when it is tapped.
 *
 * They are shown while hovering over the message. Browsers do send mouse events for a tap, but after the element which
 * was tapped before has been removed, e.g. the room list, they leave out the `mouseout` event. React ignores the
 * `mouseover` event in that case, as it expects to be told about both, so the message would not react to the tap.
 * @returns a function to stop doing so.
 */
export function enableTapActions(): () => void {
    const onClick = (ev: MouseEvent): void => {
        const tile = ev.target instanceof Element ? ev.target.closest(".mx_EventTile") : null;
        if (!tile?.parentElement || tile.querySelector(".mx_MessageActionBar")) return;
        // React derives `onMouseEnter` of the tile from this
        tile.parentElement.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: tile }));
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
}
