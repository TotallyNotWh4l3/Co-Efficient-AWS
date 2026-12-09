// ===================================================
// ファイル名: Dashboard.js
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: ダッシュボードモデル (DynamoDB) — 1ユーザー1アイテム: DASHBOARD#<userId> / #
// ===================================================

import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";
import { DEFAULT_DASHBOARD } from "../../../shared/constants/defaults/defaultDashboard.js";
import { footprint, canPlaceAt, reflowModules } from "../../../shared/utils/grid.js";

/**
 * Finds the first empty cell (lowest index, row-major) that a w x h module
 * can be placed into without overlapping an existing module or spilling
 * past the right edge of the grid. If the module doesn't fit anywhere in
 * the current rows x columns grid, grows the grid by one row at a time
 * until it does — a cell only ever becomes "invisible" (empty) by a module
 * being removed from it, never by the grid refusing to hold a new module.
 */
function findFirstFreeCell(existingModules, columns, rows, w, h) {
    const occupied = new Set();
    for (const module of existingModules) {
        const mw = module.layout?.w ?? 1;
        const mh = module.layout?.h ?? 1;
        for (const cell of footprint(module.cellIndex, mw, mh, columns)) {
            occupied.add(cell);
        }
    }

    let gridRows = rows;
    for (;;) {
        const totalCells = columns * gridRows;
        for (let index = 0; index < totalCells; index += 1) {
            const startCol = index % columns;
            if (startCol + w > columns) continue; // would spill off the right edge
            const startRow = Math.floor(index / columns);
            if (startRow + h > gridRows) continue; // would spill past the bottom edge

            const candidateCells = footprint(index, w, h, columns);
            if (candidateCells.every((cell) => !occupied.has(cell))) {
                return { cellIndex: index, rows: gridRows };
            }
        }
        // Nothing fits in the current grid — grow it by one row and try again.
        gridRows += 1;
    }
}

// Upper bounds keep a bad request from making the placement loops run until timeout.
const MAX_COLUMNS = 12;
const MAX_ROWS = 50;

const clamp = (value, max, fallback = 1) => {
    const n = Math.trunc(Number(value));
    return Number.isFinite(n) ? Math.max(1, Math.min(max, n)) : fallback;
};

const key = (userId) => ({ pk: `DASHBOARD#${Number(userId)}`, sk: "#" });

async function load(userId) {
    const result = await db.send(
        new GetCommand({ TableName: TABLE, Key: key(userId), ConsistentRead: true }),
    );
    return result.Item;
}

function defaultItem(userId) {
    const { columns, rows, gap, padding } = DEFAULT_DASHBOARD.layout;
    return {
        ...key(userId),
        name: DEFAULT_DASHBOARD.name,
        columns,
        rows,
        gap,
        padding,
        modules: (DEFAULT_DASHBOARD.modules ?? []).map((module) => ({
            id: crypto.randomUUID(),
            type: module.type,
            settings: module.settings ?? {},
            layout: module.layout ?? { w: 1, h: 1 },
            cellIndex: module.cellIndex ?? 0,
        })),
        version: 1,
    };
}

// Writes only if nobody else saved since we read (version check).
async function save(item, expectedVersion) {
    await db.send(
        new PutCommand({
            TableName: TABLE,
            Item: { ...item, version: (expectedVersion ?? 0) + 1 },
            ...(expectedVersion === undefined
                ? { ConditionExpression: "attribute_not_exists(pk)" }
                : {
                      ConditionExpression: "version = :v",
                      ExpressionAttributeValues: { ":v": expectedVersion },
                  }),
        }),
    );
}

// Read, change, write; retries when two requests collide. `change` edits the
// item in place and returns the result to hand back to the caller.
async function mutate(userId, change) {
    for (let attempt = 0; ; attempt += 1) {
        const stored = await load(userId);
        const item = stored ?? defaultItem(userId);
        const before = JSON.stringify(item);
        const result = change(item);
        if (stored && JSON.stringify(item) === before) return result;
        try {
            await save(item, stored?.version);
            return result;
        } catch (error) {
            if (error.name !== "ConditionalCheckFailedException" || attempt >= 4) throw error;
        }
    }
}

function toState(item) {
    return {
        id: "main",
        name: item?.name ?? "Main Dashboard",
        layout: {
            columns: item?.columns ?? 3,
            rows: item?.rows ?? 4,
            gap: item?.gap ?? 16,
            padding: item?.padding ?? 16,
        },
        modules: [...(item?.modules ?? [])].sort((a, b) => a.cellIndex - b.cellIndex),
    };
}

const homeLayout = (w, h, cellIndex, columns) => ({
    w,
    h,
    hc: cellIndex % columns,
    hr: Math.floor(cellIndex / columns),
});

const Dashboard = {
    /** Creates this user's dashboard with the default modules, only if they don't have one yet. */
    async ensureSeeded(userId) {
        await mutate(userId, () => {});
    },

    async getState(userId) {
        return toState(await load(userId));
    },

    async updateLayout(userId, updates) {
        return mutate(userId, (item) => {
            if (typeof updates.name === "string") item.name = updates.name.slice(0, 100);
            if (updates.gap !== undefined) item.gap = updates.gap;
            if (updates.padding !== undefined) item.padding = updates.padding;

            // Changing columns/rows changes what every cellIndex means, so re-flow.
            const changedModuleIds = [];
            if (updates.columns !== undefined || updates.rows !== undefined) {
                const columns = clamp(updates.columns ?? item.columns, MAX_COLUMNS);
                const rows = clamp(updates.rows ?? item.rows, MAX_ROWS);
                const result = reflowModules(item.modules, item.columns, columns, rows);

                for (const next of result.modules) {
                    const module = item.modules.find((m) => m.id === next.id);
                    const same =
                        module.cellIndex === next.cellIndex &&
                        ["w", "h", "hc", "hr"].every((k) => module.layout[k] === next.layout[k]);
                    if (same) continue;
                    module.cellIndex = next.cellIndex;
                    module.layout = next.layout;
                    changedModuleIds.push(next.id);
                }
                item.columns = columns;
                item.rows = result.rows;
            }

            return { ...toState(item), changedModuleIds };
        });
    },

    /** Adds a module into the first empty cell it fits in, growing the rows only if needed. */
    async addModule(userId, type, settings, layout) {
        return mutate(userId, (item) => {
            const w = clamp(layout?.w ?? 1, item.columns);
            const h = clamp(layout?.h ?? 1, MAX_ROWS);
            const { cellIndex, rows } = findFirstFreeCell(item.modules, item.columns, item.rows, w, h);
            const module = {
                id: crypto.randomUUID(),
                type,
                settings: settings ?? {},
                layout: homeLayout(w, h, cellIndex, item.columns),
                cellIndex,
            };
            item.rows = rows;
            item.modules.push(module);
            return module;
        });
    },

    /** Resizes in place if it still fits, otherwise re-places it like addModule does. */
    async updateModuleLayout(userId, moduleId, layout) {
        return mutate(userId, (item) => {
            const target = item.modules.find((m) => m.id === moduleId);
            if (!target) return null;

            const { columns, rows } = item;
            const w = clamp(layout?.w ?? 1, columns);
            const h = clamp(layout?.h ?? 1, MAX_ROWS);
            const others = item.modules.filter((m) => m.id !== moduleId);

            const fitsInPlace = canPlaceAt({
                col: target.cellIndex % columns,
                row: Math.floor(target.cellIndex / columns),
                w,
                h,
                columns,
                rows,
                others,
            }).ok;

            if (!fitsInPlace) {
                const placed = findFirstFreeCell(others, columns, rows, w, h);
                target.cellIndex = placed.cellIndex;
                item.rows = placed.rows;
            }
            target.layout = homeLayout(w, h, target.cellIndex, columns);
            return target;
        });
    },

    /** Returns null (not found), { error: "out_of_bounds" | "occupied" }, or { module }. */
    async moveModule(userId, moduleId, cellIndex) {
        return mutate(userId, (item) => {
            const target = item.modules.find((m) => m.id === moduleId);
            if (!target) return null;

            const { columns, rows } = item;
            const { w = 1, h = 1 } = target.layout;
            const check = canPlaceAt({
                col: cellIndex % columns,
                row: Math.floor(cellIndex / columns),
                w,
                h,
                columns,
                rows,
                others: item.modules.filter((m) => m.id !== moduleId),
            });
            if (!check.ok) return { error: check.reason };

            target.cellIndex = cellIndex;
            target.layout = homeLayout(w, h, cellIndex, columns);
            return { module: target };
        });
    },

    async removeModule(userId, moduleId) {
        return mutate(userId, (item) => {
            const count = item.modules.length;
            item.modules = item.modules.filter((m) => m.id !== moduleId);
            return item.modules.length < count;
        });
    },

    /** Merges one key into a module's settings. */
    async updateModuleSettings(userId, moduleId, settingKey, value) {
        return mutate(userId, (item) => {
            const target = item.modules.find((m) => m.id === moduleId);
            if (!target) return null;
            target.settings = { ...target.settings, [settingKey]: value };
            return target;
        });
    },
};

export default Dashboard;
