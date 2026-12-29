/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import React, { type JSX, type ReactNode, useContext, useEffect, useRef } from "react";

import PageTypes from "../PageTypes";
import { SDKContext } from "../contexts/SDKContext";
import SpacePanel from "../components/views/spaces/SpacePanel";
import { MobileBackButton } from "./MobileBackButton";
import { useIsMobileLayout } from "./mobileMode";

interface Props {
    /** The type of page being viewed. The home page is shown as the room list. */
    pageType?: string;
    /** The room being viewed, if any. */
    roomId: string | null;
    /** The room list. */
    leftPanel: ReactNode;
    /** The current page, e.g. the room. */
    page: ReactNode;
    /** The regular layout, shown unchanged on larger screens. */
    children: ReactNode;
}

/**
 * Shows either the room list or the current page on small screens, and the regular layout everywhere else.
 *
 * The page is not mounted while the room list is showing, so a room cannot be marked as read while it is out of view.
 */
export function MobileLayout({ pageType, roomId, leftPanel, page, children }: Props): ReactNode {
    const isMobile = useIsMobileLayout();
    const { rightPanelStore } = useContext(SDKContext);

    const previousRoomId = useRef(roomId);
    useEffect(() => {
        const leftRoomId = previousRoomId.current;
        previousRoomId.current = roomId;
        // The right panel covers the whole room here, so do not let it reopen on the next visit.
        if (isMobile && leftRoomId && leftRoomId !== roomId) rightPanelStore.hide(leftRoomId);
    }, [isMobile, roomId, rightPanelStore]);

    if (!isMobile) return children;

    let screen: JSX.Element;
    if (pageType === PageTypes.HomePage) {
        screen = (
            <div className="mx_MobileLayout mx_MobileLayout_list">
                <SpacePanel />
                {leftPanel}
            </div>
        );
    } else {
        screen = (
            <div className="mx_MobileLayout mx_MobileLayout_page">
                <div className="mx_MobileLayout_bar">
                    <MobileBackButton />
                </div>
                {page}
            </div>
        );
    }
    return screen;
}
