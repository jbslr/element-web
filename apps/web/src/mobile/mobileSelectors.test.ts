/*
Copyright 2026 jbslr

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const MOBILE_DIR = fileURLToPath(new URL(".", import.meta.url));
const SRC_DIR = path.join(MOBILE_DIR, "..");

/**
 * Class names which are put together at runtime, so they cannot be found in the source. If one of these is renamed, it
 * has to be noticed by looking at the app.
 */
const ignored: string[] = [];

/**
 * Guards against Element renaming or removing something which our styles rely on: that would not cause a conflict when
 * rebasing, the styles would just stop working.
 */
describe("mobile.pcss", () => {
    it("only uses classes which exist in the source", () => {
        const css = readFileSync(path.join(MOBILE_DIR, "mobile.pcss"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        const used = new Set(css.match(/(?<=[.#])mx_[\w-]+/g));
        expect(used.size).toBeGreaterThan(0);

        const existing = new Set<string>();
        for (const file of readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })) {
            if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue;
            for (const name of readFileSync(path.join(SRC_DIR, file), "utf8").match(/\bmx_[\w-]+/g) ?? [])
                existing.add(name);
        }

        expect([...used].filter((name) => !existing.has(name) && !ignored.includes(name))).toEqual([]);
    });
});
