/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatrixEvent, Room, type RoomMember } from "matrix-js-sdk/src/matrix";
import { stubClient } from "test-utils";
import "vitest-canvas-mock";

import WebPlatform from "../vector/platform/WebPlatform";
import { type PortalChannel } from "./portalChannel";
import { PortalPlatform } from "./PortalPlatform";

describe("PortalPlatform", () => {
    const channel = { send: vi.fn() };
    let platform: PortalPlatform;

    beforeEach(() => {
        vi.stubGlobal("Notification", { permission: "denied", requestPermission: async () => "denied" });
        vi.spyOn(WebPlatform.prototype as any, "registerServiceWorker").mockResolvedValue(undefined);
        channel.send.mockReset();
        platform = new PortalPlatform();
    });

    afterEach(() => {
        platform.destroy();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    const connect = (): void => platform.connect(channel as unknown as PortalChannel);

    it("asks the browser until it is connected", async () => {
        expect(platform.maySendNotifications()).toBe(false);
        expect(await platform.requestNotificationPermission()).toBe("denied");
        connect();
        expect(platform.supportsNotifications()).toBe(true);
        expect(platform.maySendNotifications()).toBe(true);
        expect(await platform.requestNotificationPermission()).toBe("granted");
    });

    it("reports the number of unread rooms", () => {
        connect();
        platform.setNotificationCount(2);
        expect(channel.send).toHaveBeenCalledWith("unread", { count: 2 });
    });

    describe("displayNotification", () => {
        const client = stubClient();
        const room = new Room("!room:example", client, "@me:example");
        const sentNotice = (): unknown => channel.send.mock.calls[0][1].notice;

        it("sends notices without the text of the message", () => {
            connect();
            const message = new MatrixEvent({
                type: "m.room.message",
                event_id: "$event",
                sender: "@anna:example",
                content: { body: "secret" },
            });
            platform.displayNotification("Anna", "secret", null, room, message);
            expect(channel.send).toHaveBeenCalledWith("notice", {
                notice: {
                    room_id: "!room:example",
                    room_name: undefined,
                    event_id: "$event",
                    sender_display_name: "@anna:example",
                    membership: undefined,
                },
            });
            expect(JSON.stringify(channel.send.mock.calls)).not.toContain("secret");
        });

        it("marks invitations and names the room", () => {
            connect();
            room.currentState.setStateEvents([
                new MatrixEvent({
                    type: "m.room.name",
                    state_key: "",
                    event_id: "$name",
                    room_id: room.roomId,
                    content: { name: "Zugführung" },
                }),
            ]);
            const invitation = new MatrixEvent({
                type: "m.room.member",
                state_key: "@me:example",
                sender: "@anna:example",
            });
            vi.spyOn(room, "getMember").mockReturnValueOnce({ name: "Anna" } as RoomMember);
            platform.displayNotification("Zugführung", "", null, room, invitation);
            expect(sentNotice()).toMatchObject({
                room_name: "Zugführung",
                sender_display_name: "Anna",
                membership: "invite",
            });
        });

        it("withdraws the notifications of the room when closed", () => {
            connect();
            platform.displayNotification("Anna", "", null, room).close();
            expect(channel.send).toHaveBeenLastCalledWith("dismiss", { room_id: "!room:example" });
        });
    });
});
