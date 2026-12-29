/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { vi } from "vitest";

import { type FromPortal } from "./portalChannel";

export const PORTAL_ORIGIN = "https://portal.example";

/** Pretends that the app is shown in a frame of the portal. */
export function mockPortal(): {
    window: Window;
    postMessage: ReturnType<typeof vi.fn>;
    say<T extends keyof FromPortal>(type: T, content: FromPortal[T]): void;
} {
    const postMessage = vi.fn();
    const portal = { postMessage } as unknown as Window;
    vi.spyOn(window, "parent", "get").mockReturnValue(portal as typeof window);
    return {
        window: portal,
        postMessage,
        say: (type, content) => sendMessage({ type, ...content }, PORTAL_ORIGIN, portal),
    };
}

/** Deliver a message to the app, as the browser would. */
export function sendMessage(data: unknown, origin: string, source: Window): void {
    const ev = new MessageEvent("message", { data, origin });
    Object.defineProperty(ev, "source", { value: source });
    window.dispatchEvent(ev);
}
