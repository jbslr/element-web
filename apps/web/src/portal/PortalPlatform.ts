/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { EventType, type MatrixEvent, type Room } from "matrix-js-sdk/src/matrix";

import WebPlatform from "../vector/platform/WebPlatform";
import { type PortalChannel } from "./portalChannel";

/** The name which the Matrix server would send in a push message. */
function getRoomName(room: Room): string | undefined {
    const name: unknown = room.currentState.getStateEvents(EventType.RoomName, "")?.getContent().name;
    return (typeof name === "string" && name) || room.getCanonicalAlias() || undefined;
}

/**
 * Leaves notifications to the portal, because a frame can't show any. Behaves like any website until it is connected.
 */
export class PortalPlatform extends WebPlatform {
    private channel?: PortalChannel;

    public connect(channel: PortalChannel): void {
        this.channel = channel;
    }

    public getHumanReadableName(): string {
        return "Portal Platform"; // no translation required: only used for analytics
    }

    public supportsNotifications(): boolean {
        return !!this.channel || super.supportsNotifications();
    }

    // The portal asks the user, and drops the notifications if they have refused
    public maySendNotifications(): boolean {
        return !!this.channel || super.maySendNotifications();
    }

    public async requestNotificationPermission(): Promise<string> {
        return this.channel ? "granted" : super.requestNotificationPermission();
    }

    public setNotificationCount(count: number): void {
        super.setNotificationCount(count);
        this.channel?.send("unread", { count });
    }

    public displayNotification(
        title: string,
        msg: string,
        avatarUrl: string | null,
        room: Room,
        ev?: MatrixEvent,
    ): Notification {
        const channel = this.channel;
        if (!channel) return super.displayNotification(title, msg, avatarUrl, room, ev);

        // Invitations don't have a sender, although the room knows them
        const senderId = ev?.getSender();
        const sender = ev?.sender ?? (senderId ? room.getMember(senderId) : null);
        channel.send("notice", {
            notice: {
                room_id: room.roomId,
                room_name: getRoomName(room),
                event_id: ev?.getId(),
                sender_display_name: sender?.name ?? senderId,
                membership: ev?.getType() === EventType.RoomMember ? "invite" : undefined,
            },
        });
        // The only thing the app does with a notification is closing it
        return { close: () => channel.send("dismiss", { room_id: room.roomId }) } as Notification;
    }
}
