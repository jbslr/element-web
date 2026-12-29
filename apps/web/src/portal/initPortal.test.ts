/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Action } from "../dispatcher/actions";
import defaultDispatcher from "../dispatcher/dispatcher";
import { type ActiveRoomChangedPayload } from "../dispatcher/payloads/ActiveRoomChangedPayload";
import * as Lifecycle from "../Lifecycle";
import SdkConfig from "../SdkConfig";
import SettingsStore from "../settings/SettingsStore";
import portalConfig from "../../config.portal.json";
import { initPortal } from "./initPortal";
import { mockPortal, PORTAL_ORIGIN } from "./portal-mock";

describe("initPortal", () => {
    let stop: (() => void) | undefined;

    beforeEach(() => {
        SdkConfig.put({ portal_url: `${PORTAL_ORIGIN}/portal/` });
        vi.spyOn(Lifecycle, "getStoredSessionOwner").mockResolvedValue(["@anna:example", false]);
        window.location.hash = "";
    });

    afterEach(() => {
        stop?.();
        stop = undefined;
        SdkConfig.reset();
        vi.restoreAllMocks();
    });

    const start = async (): Promise<ReturnType<typeof mockPortal>> => {
        const portal = mockPortal();
        const started = initPortal();
        await vi.waitFor(() => expect(portal.postMessage).toHaveBeenCalled());
        portal.say("start", {});
        stop = await started;
        return portal;
    };

    it("does nothing without a portal in the config", async () => {
        SdkConfig.reset();
        const portal = mockPortal();
        await initPortal();
        expect(portal.postMessage).not.toHaveBeenCalled();
    });

    it("leads to the portal when opened on its own", async () => {
        const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
        void initPortal();
        expect(replace).toHaveBeenCalledWith(`${PORTAL_ORIGIN}/portal/`);
    });

    it("opens rooms, also before the app has started", async () => {
        const portal = mockPortal();
        const started = initPortal();
        await vi.waitFor(() => expect(portal.postMessage).toHaveBeenCalled());
        portal.say("open-room", { room_id: "!a:example" });
        expect(window.location.hash).toBe("#/room/!a:example");
        portal.say("start", {});
        stop = await started;
    });

    it("opens rooms after the first screen while the app is starting", async () => {
        const portal = await start();
        portal.say("open-room", { room_id: "!a:example" });
        expect(window.location.hash).toBe("");
        defaultDispatcher.fire(Action.ViewHomePage, true);
        await vi.waitFor(() => expect(window.location.hash).toBe("#/room/!a:example"));

        portal.say("open-room", { room_id: "!b:example" });
        expect(window.location.hash).toBe("#/room/!b:example");
    });

    it("forgets the page of the former start", async () => {
        sessionStorage.setItem("mx_screen_after_login", "{}");
        await start();
        expect(sessionStorage.getItem("mx_screen_after_login")).toBeNull();
    });

    it("treats the user as away while the portal shows something else", async () => {
        const portal = await start();
        const onBlur = vi.fn();
        window.addEventListener("blur", onBlur);
        portal.say("visible", { visible: true });
        expect(onBlur).not.toHaveBeenCalled();
        portal.say("visible", { visible: false });
        expect(onBlur).toHaveBeenCalled();
        window.removeEventListener("blur", onBlur);
    });

    it("only takes the focus while the user sees it", async () => {
        const portal = await start();
        const field = document.body.appendChild(document.createElement("input"));
        portal.say("visible", { visible: false });
        field.focus();
        expect(document.activeElement).not.toBe(field);
        portal.say("visible", { visible: true });
        field.focus();
        expect(document.activeElement).toBe(field);
        field.remove();
    });

    it("tells the portal which room is open", async () => {
        const portal = await start();
        defaultDispatcher.dispatch<ActiveRoomChangedPayload>(
            { action: Action.ActiveRoomChanged, oldRoomId: null, newRoomId: "!a:example" },
            true,
        );
        expect(portal.postMessage).toHaveBeenLastCalledWith({ type: "viewing", room_id: "!a:example" }, PORTAL_ORIGIN);
    });

    describe("links", () => {
        /** Whether the app has kept the browser from following the link. */
        const click = (href: string, init: MouseEventInit = {}, attributes = ""): boolean => {
            const parent = document.body.appendChild(document.createElement("div"));
            parent.innerHTML = `<a href="${href}" target="_blank" ${attributes}><b>Link</b></a>`;
            let isHandled = false;
            parent.querySelector("a")!.addEventListener("click", (ev) => {
                isHandled = ev.defaultPrevented;
                // The test must not follow it either
                ev.preventDefault();
            });
            const ev = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
            parent.querySelector("b")!.dispatchEvent(ev);
            parent.remove();
            return isHandled;
        };

        it("to apps of the portal are opened there", async () => {
            const portal = await start();
            const url = "https://cloud.example/f/12?a=b#c";
            expect(click(url)).toBe(false);

            portal.say("apps", { hosts: ["cloud.example"] });
            expect(click(url)).toBe(true);
            expect(portal.postMessage).toHaveBeenLastCalledWith({ type: "open-link", url }, PORTAL_ORIGIN);
        });

        it("without a link element are opened there as well", async () => {
            const original = window.open;
            const open = vi.fn().mockReturnValue(null);
            window.open = open;
            const portal = await start();
            portal.say("apps", { hosts: ["cloud.example"] });
            window.open("https://cloud.example/s/1", "_blank");
            expect(open).not.toHaveBeenCalled();
            expect(portal.postMessage).toHaveBeenLastCalledWith(
                { type: "open-link", url: "https://cloud.example/s/1" },
                PORTAL_ORIGIN,
            );
            window.open("https://other.example/", "_blank");
            expect(open).toHaveBeenCalledWith("https://other.example/", "_blank");
            stop?.();
            stop = undefined;
            expect(window.open).toBe(open);
            window.open = original;
        });

        it.each([
            ["https://other.example/"],
            ["https://cloud.example.evil.example/"],
            ["https://cloud.example:1234/"],
            ["mailto:anna@cloud.example"],
            ["https://cloud.example/", { ctrlKey: true }],
            ["https://cloud.example/", { metaKey: true }],
            ["https://cloud.example/", { button: 1 }],
            ["https://cloud.example/", {}, "download"],
        ])("are left to the browser: %s %o %s", async (href, init?: MouseEventInit, attributes?: string) => {
            const portal = await start();
            portal.say("apps", { hosts: ["cloud.example"] });
            portal.postMessage.mockClear();
            expect(click(href, init, attributes)).toBe(false);
            expect(portal.postMessage).not.toHaveBeenCalled();
        });
    });

    it("has a config with working defaults", () => {
        SdkConfig.put(portalConfig);
        expect(SettingsStore.getValue("language")).toBe("de");
        expect(SettingsStore.getValue("audioNotificationsEnabled")).toBe(false);
        expect(SettingsStore.getValue("UIFeature.widgets")).toBe(false);
        // Nothing may lead to the services of Element
        expect(JSON.stringify(SdkConfig.get("integrations_ui_url"))).not.toContain("vector.im");
    });
});
