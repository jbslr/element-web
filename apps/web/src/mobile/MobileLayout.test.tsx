/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "test-utils-rtl";
import userEvent from "@testing-library/user-event";
import { TestSDKContext } from "test-utils";

import PageTypes from "../PageTypes";
import { SDKContext } from "../contexts/SDKContext";
import type RightPanelStore from "../stores/right-panel/RightPanelStore";
import { MobileLayout } from "./MobileLayout";
import * as mobileHistory from "./mobileHistory";
import { mockScreen } from "./screen-mock";

vi.mock("../components/views/spaces/SpacePanel", () => ({ default: () => <div>Spaces</div> }));

describe("<MobileLayout />", () => {
    const hide = vi.fn();

    const getComponent = (pageType: string, roomId: string | null = null): React.ReactElement => {
        const context = new TestSDKContext();
        context._RightPanelStore = { hide } as unknown as RightPanelStore;
        return (
            <SDKContext.Provider value={context}>
                <MobileLayout pageType={pageType} roomId={roomId} leftPanel="Room list" page="Page">
                    Regular layout
                </MobileLayout>
            </SDKContext.Provider>
        );
    };

    afterEach(() => {
        vi.restoreAllMocks();
        hide.mockClear();
    });

    it("shows the regular layout on large screens", () => {
        mockScreen({ mobile: false });
        const { container } = render(getComponent(PageTypes.RoomView, "!room:server"));
        expect(container).toHaveTextContent(/^Regular layout$/);
    });

    it("shows only the spaces and rooms for the home page", () => {
        mockScreen({ mobile: true });
        const { container } = render(getComponent(PageTypes.HomePage));
        expect(container).toHaveTextContent(/^SpacesRoom list$/);
        expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    });

    it("shows only the page, with a back button, for a room", async () => {
        mockScreen({ mobile: true });
        const goToRoomList = vi.spyOn(mobileHistory, "goToRoomList").mockImplementation(() => {});
        const { container } = render(getComponent(PageTypes.RoomView, "!room:server"));
        expect(container).toHaveTextContent(/^Page$/);

        await userEvent.click(screen.getByRole("button", { name: "Back" }));
        expect(goToRoomList).toHaveBeenCalled();
    });

    it("switches layout when the screen size changes", () => {
        const mocked = mockScreen({ mobile: false });
        const { container } = render(getComponent(PageTypes.RoomView, "!room:server"));
        act(() => mocked.setMobile(true));
        expect(container).toHaveTextContent(/^Page$/);
    });

    it("closes the right panel of a room when leaving it", () => {
        mockScreen({ mobile: true });
        const { rerender } = render(getComponent(PageTypes.RoomView, "!room:server"));
        expect(hide).not.toHaveBeenCalled();
        rerender(getComponent(PageTypes.HomePage));
        expect(hide).toHaveBeenCalledExactlyOnceWith("!room:server");
    });

    it("leaves the right panel alone on large screens", () => {
        mockScreen({ mobile: false });
        const { rerender } = render(getComponent(PageTypes.RoomView, "!room:server"));
        rerender(getComponent(PageTypes.HomePage));
        expect(hide).not.toHaveBeenCalled();
    });
});
