/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import type { Page } from "@playwright/test";
import { test, expect } from "../../element-web-test";
import { createBot, logIntoElement } from "../crypto/utils";

/** Nothing may be wider than the screen, as the user cannot scroll to it. */
async function expectToFit(page: Page, selector: string): Promise<void> {
    const box = await page.locator(selector).first().boundingBox();
    const width = page.viewportSize()!.width;
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

/** No tab of the opened settings may have to be scrolled sideways. */
async function expectTabsToFit(page: Page): Promise<void> {
    const panel = page.locator(".mx_TabbedView_tabPanelContent");
    for (const tab of await page.getByRole("tab").all()) {
        await tab.tap();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await expect
            .poll(() => panel.evaluate((el) => el.scrollWidth - el.clientWidth), { message: await tab.innerText() })
            .toBe(0);
    }
}

/** Emulates a phone. `isMobile` makes the browser report a coarse pointer. */
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

test.describe("Mobile layout", () => {
    test.use({
        ...phone,
        displayName: "Alice",
        room: async ({ app, user }, use) => {
            const roomId = await app.client.createRoom({ name: "Garden" });
            await use({ roomId });
        },
    });

    const roomTile = (page: Page, name: string) => page.getByRole("option", { name: `Open room ${name}` });
    const composer = (page: Page) => page.getByRole("textbox", { name: /message/ });

    /**
     * The toasts cover the top of the screen. Tap rather than click: a click leaves a mouse pointer behind, which phones
     * do not have, and messages react to it.
     */
    async function dismissToasts(page: Page): Promise<void> {
        await page.getByRole("alert").getByRole("button", { name: "Later" }).tap();
        await expect(page.getByRole("heading", { name: "Verify this device" })).not.toBeVisible();
        // Not shown by every browser
        const notifications = page.getByRole("alert").filter({ hasText: "Notifications" });
        const appeared = await notifications.waitFor({ timeout: 1000 }).then(
            () => true,
            () => false,
        );
        if (appeared) await notifications.getByRole("button", { name: "Dismiss" }).tap();
    }

    test.beforeEach(async ({ page, room }) => {
        await page.goto("/#/home");
        await roomTile(page, "Garden").waitFor();
        await dismissToasts(page);
    });

    test("opens a room from the list and returns with the back button", async ({ page }) => {
        await expect(page.getByRole("button", { name: "Back" })).not.toBeVisible();
        await roomTile(page, "Garden").tap();

        await expect(page.getByRole("heading", { name: "Garden", level: 1 })).toBeVisible();
        await expect(roomTile(page, "Garden")).not.toBeVisible();
        await expectToFit(page, ".mx_RoomHeader");
        await expectToFit(page, ".mx_MessageComposer");

        await page.getByRole("button", { name: "Back" }).tap();
        await expect(roomTile(page, "Garden")).toBeVisible();
        await expect(page).toHaveURL(/#\/home$/);
    });

    test("returns to the list with the browser's back button", async ({ page }) => {
        await roomTile(page, "Garden").tap();
        await expect(composer(page)).toBeVisible();
        await page.goBack();
        await expect(roomTile(page, "Garden")).toBeVisible();
    });

    test("returns to the list from a room which was opened with a link", async ({ page, room }) => {
        // Leave the app first, as otherwise only the hash changes
        await page.goto("about:blank");
        await page.goto(`/#/room/${room.roomId}`);
        await expect(composer(page)).toBeVisible();
        await dismissToasts(page);
        await page.getByRole("button", { name: "Back" }).tap();
        await expect(roomTile(page, "Garden")).toBeVisible();
    });

    test("inserts a new line with Enter and sends with the button", async ({ page }) => {
        await roomTile(page, "Garden").tap();
        await composer(page).tap();
        await page.keyboard.type("one");
        await page.keyboard.press("Enter");
        await page.keyboard.type("two");
        await expect(page.locator(".mx_EventTile_body")).toHaveCount(0);

        await page.getByRole("button", { name: "Send message" }).tap();
        await expect(page.locator(".mx_EventTile_body")).toHaveText(/one\s*two/);
    });

    test("stays on the list when switching spaces", async ({ page, app, room }) => {
        await app.client.createSpace({
            name: "Hobbies",
            initial_state: [
                { type: "m.space.child", state_key: room.roomId, content: { via: [room.roomId.split(":")[1]] } },
            ],
        });
        await app.client.createRoom({ name: "Office" });
        await expect(roomTile(page, "Office")).toBeVisible();

        await page.getByRole("treeitem", { name: "Hobbies" }).getByRole("button", { name: "Hobbies" }).tap();
        await expect(roomTile(page, "Office")).not.toBeVisible();
        await roomTile(page, "Garden").tap();
        await expect(composer(page)).toBeVisible();

        // The space is still selected after coming back
        await page.getByRole("button", { name: "Back" }).tap();
        await expect(roomTile(page, "Garden")).toBeVisible();
        await expect(roomTile(page, "Office")).not.toBeVisible();
    });

    test("shows the right panel on the whole screen", async ({ page }) => {
        await roomTile(page, "Garden").tap();
        await page.locator(".mx_RoomHeader").getByRole("button", { name: "Room info" }).last().tap();
        const panel = page.locator(".mx_RightPanel");
        await expect(panel).toBeVisible();
        expect(await panel.boundingBox()).toMatchObject({ x: 0, width: 390 });

        await panel.getByTestId("base-card-close-button").tap();
        await expect(composer(page)).toBeVisible();
    });

    test("offers message actions after tapping a message", async ({ page, app, room }) => {
        await app.client.sendMessage(room.roomId, "Hello");
        await roomTile(page, "Garden").tap();
        await page.getByText("Hello", { exact: true }).tap();
        await page.getByRole("button", { name: "Reply in thread" }).tap();
        await expect(page.locator(".mx_ThreadView")).toBeVisible();
        await expectToFit(page, ".mx_ThreadView");
    });

    test("fits the settings on the screen", async ({ page, app }) => {
        await app.settings.openUserSettings("Preferences");
        await expectToFit(page, ".mx_UserSettingsDialog");
        await expectToFit(page, ".mx_SettingsTab");

        // The tab is longer than the screen, so it has to be the tab which scrolls
        const panel = page.locator(".mx_TabbedView_tabPanelContent");
        const box = await panel.boundingBox();
        expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
        expect(await panel.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

        await expectTabsToFit(page);
        await app.settings.closeDialog();
    });

    test("fits the room settings on a very narrow screen", async ({ page, app }) => {
        await page.setViewportSize({ width: 360, height: 640 });
        await roomTile(page, "Garden").tap();
        await app.settings.openRoomSettings("General");
        await expectTabsToFit(page);
    });
});

test.describe("Mobile layout during login", () => {
    test.use({ ...phone, displayName: "Alice" });

    test("fits the confirmation of a new device on the screen", async ({ page, homeserver, credentials }) => {
        const { recoveryKey } = await createBot(page, homeserver, credentials, true);
        await logIntoElement(page, credentials);

        const useRecoveryKey = page.locator(".mx_AuthPage").getByRole("button", { name: "Use recovery key" });
        await expect(useRecoveryKey).toBeVisible();
        await expectToFit(page, ".mx_CompleteSecurityBody");
        await expectToFit(page, ".mx_SetupEncryptionBody");
        await useRecoveryKey.tap();

        await page.getByTitle("Recovery key").fill(recoveryKey.encodedPrivateKey!);
        await expectToFit(page, ".mx_AccessSecretStorageDialog");
        await expectToFit(page, ".mx_AccessSecretStorageDialog input");
        await page.getByRole("button", { name: "Continue" }).tap();
        await page.getByRole("button", { name: "Done" }).tap();
        await expect(page).toHaveURL(/#\/home$/);
    });
});

test("Regular layout is used on large screens", async ({ page, app, user }) => {
    await app.client.createRoom({ name: "Garden" });
    await app.viewRoomByName("Garden");
    await expect(page.getByRole("option", { name: "Open room Garden" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: /message/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back" })).not.toBeVisible();
});
