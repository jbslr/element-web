/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

// @vitest-environment happy-dom

import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "test-utils-rtl";

import { enableTapActions } from "./tapActions";

describe("enableTapActions", () => {
    const onMouseEnter = vi.fn();
    let stop: () => void;

    beforeEach(() => {
        onMouseEnter.mockClear();
        stop = enableTapActions();
    });

    afterEach(() => stop());

    const renderTile = (children?: React.ReactNode): void => {
        render(
            <div>
                <p>Outside</p>
                <div className="mx_EventTile" onMouseEnter={onMouseEnter}>
                    <span>Message</span>
                    {children}
                </div>
            </div>,
        );
    };

    it("makes a tapped message behave as if hovered", () => {
        renderTile();
        fireEvent.click(screen.getByText("Message"));
        expect(onMouseEnter).toHaveBeenCalledTimes(1);
    });

    it("does nothing if the actions are already showing", () => {
        renderTile(<div className="mx_MessageActionBar" />);
        fireEvent.click(screen.getByText("Message"));
        expect(onMouseEnter).not.toHaveBeenCalled();
    });

    it("ignores taps elsewhere", () => {
        renderTile();
        fireEvent.click(screen.getByText("Outside"));
        expect(onMouseEnter).not.toHaveBeenCalled();
    });
});
