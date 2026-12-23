"use client";

// "Something new here" dots for the portal sidebars.
//
// The server has no read or seen state, so this browser remembers, per signed-in user and per
// section (notices, admit cards, payments …), which items the user has already seen. An item is new
// until the user opens the page that shows it. On the first visit on a device, items older than
// SEED_DAYS, and items without a date, count as seen, so an old account doesn't light up everywhere.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

export type ActivityItem = {
    /** Changes whenever the item becomes worth looking at again (e.g. id + status). */
    key: string;
    /** When the item appeared, if known. */
    at?: string | null;
    /** Sub-group, such as a class, so part of a section can be marked seen. */
    group?: string;
};

type Store = Record<string, string[]>;

const CHANGE_EVENT = "mlzs:activity-seen";
const SEED_DAYS = 7;
const storageKey = (userId: string) => `activitySeen:${userId}`;

function subscribe(onChange: () => void) {
    window.addEventListener("storage", onChange);
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(CHANGE_EVENT, onChange);
    };
}

function currentUserId(): string {
    try { return JSON.parse(localStorage.getItem("authUser") || "{}").id || ""; } catch { return ""; }
}

function snapshot(): string {
    const id = currentUserId();
    return id ? `${id}\n${localStorage.getItem(storageKey(id)) ?? ""}` : "";
}

function parse(raw: string): Store {
    try {
        const value = JSON.parse(raw || "{}");
        return value && typeof value === "object" ? value : {};
    } catch { return {}; }
}

function update(userId: string, change: (store: Store) => boolean) {
    const store = parse(localStorage.getItem(storageKey(userId)) ?? "");
    if (!change(store)) return;
    try { localStorage.setItem(storageKey(userId), JSON.stringify(store)); } catch { /* storage full or blocked: dots stay */ }
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * New items in one section. Pass a memoised `items` list (undefined while loading).
 * `markSeen()` marks everything shown now as seen; `markSeen(i => …)` only the matching items.
 */
export function useActivity(section: string, items: ActivityItem[] | undefined) {
    const snap = useSyncExternalStore(subscribe, snapshot, () => "");
    const cut = snap.indexOf("\n");
    const userId = cut === -1 ? "" : snap.slice(0, cut);
    const raw = cut === -1 ? "" : snap.slice(cut + 1);
    const seenList = useMemo(() => parse(raw)[section], [raw, section]);

    const newItems = useMemo(() => {
        if (!items || !seenList) return [];
        const seen = new Set(seenList);
        return items.filter((i) => !seen.has(i.key));
    }, [items, seenList]);

    // First time this section is seen on this device: recent items stay new, older ones don't.
    useEffect(() => {
        if (!userId || !items || seenList) return;
        const cutoff = Date.now() - SEED_DAYS * 86_400_000;
        update(userId, (store) => {
            if (store[section]) return false;
            store[section] = items.filter((i) => !i.at || (Date.parse(i.at) || 0) < cutoff).map((i) => i.key);
            return true;
        });
    }, [userId, items, seenList, section]);

    const markSeen = useCallback((match?: (item: ActivityItem) => boolean) => {
        if (!userId || !items) return;
        update(userId, (store) => {
            const current = new Set(items.map((i) => i.key));
            const before = store[section] ?? [];
            // Forget keys that no longer exist, so the list stays as small as the data.
            const next = new Set(before.filter((k) => current.has(k)));
            for (const i of items) if (!match || match(i)) next.add(i.key);
            if (next.size === before.length && before.every((k) => next.has(k))) return false;
            store[section] = [...next];
            return true;
        });
    }, [userId, items, section]);

    return { newItems, hasNew: newItems.length > 0, markSeen };
}

/** Marks a section seen while `active` (the user is on its page), including items that arrive meanwhile. */
export function useMarkSeenWhile(active: boolean, markSeen: () => void) {
    useEffect(() => { if (active) markSeen(); }, [active, markSeen]);
}

/**
 * Query options for the sidebar dots: off until the portal's auth check has passed, then refreshed every
 * 2 minutes (5 for heavier lists such as all users or class marks) while the tab is focused.
 */
export function activityPoll(enabled: boolean, slow = false) {
    return { skip: !enabled, pollingInterval: slow ? 300_000 : 120_000, skipPollingIfUnfocused: true } as const;
}
