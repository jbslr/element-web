/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import React, { type JSX } from "react";
import { IconButton } from "@vector-im/compound-web";
import ArrowLeftIcon from "@vector-im/compound-design-tokens/assets/web/icons/arrow-left";

import { _t } from "../languageHandler";
import { goToRoomList } from "./mobileHistory";

/** Button which returns from a room, or any other page, to the room list. */
export function MobileBackButton(): JSX.Element {
    return (
        <IconButton className="mx_MobileBackButton" size="44px" aria-label={_t("action|back")} onClick={goToRoomList}>
            <ArrowLeftIcon />
        </IconButton>
    );
}
