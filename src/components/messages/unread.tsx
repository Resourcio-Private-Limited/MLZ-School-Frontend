"use client";

// Unread messages, shared by MessagesCenter and the portal layouts (sidebar, phone menu, classroom cards).
//
// The server keeps no read state for messages (the Message model has no readAt), so this browser
// remembers, per signed-in user, the time of the newest message seen in each conversation. A
// conversation is unread when the other person sent its latest message after that time.
// Limitation: the read state lives in this browser only, so another device shows the same
// messages as unread until they are opened there.
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useGetConversationsQuery, type ConversationItem } from "@/redux/api/operationsApi";

type ReadMap = Record<string, string>;

const CHANGE_EVENT = "mlzs:messages-read";
const storageKey = (userId: string) => `messagesRead:${userId}`;

function subscribe(onChange: () => void) {
    window.addEventListener("storage", onChange); // other tabs
    window.addEventListener(CHANGE_EVENT, onChange); // this tab
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(CHANGE_EVENT, onChange);
    };
}

function currentUserId(): string {
    try { return JSON.parse(localStorage.getItem("authUser") || "{}").id || ""; } catch { return ""; }
}

/** "<userId>\n<stored JSON>": a string, so React compares snapshots by value. */
function snapshot(): string {
    const id = currentUserId();
    if (!id) return "";
    return `${id}\n${localStorage.getItem(storageKey(id)) ?? ""}`;
}

function parse(raw: string): ReadMap {
    try {
        const value = JSON.parse(raw || "{}");
        return value && typeof value === "object" ? value : {};
    } catch { return {}; }
}

const time = (iso: string | undefined) => (iso ? Date.parse(iso) || 0 : 0);

export function isUnread(c: ConversationItem, read: ReadMap) {
    return c.direction === "received" && time(c.lastMessageAt) > time(read[c.otherUserId]);
}

function write(userId: string, update: (map: ReadMap) => boolean) {
    const map = parse(localStorage.getItem(storageKey(userId)) ?? "");
    if (!update(map)) return;
    try { localStorage.setItem(storageKey(userId), JSON.stringify(map)); } catch { /* storage full or blocked: dots stay */ }
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * The signed-in user's conversations and which of them hold unread messages. Polls every 30 s while
 * the tab is focused; MessagesCenter asks for the same list, so RTK Query shares one request.
 */
export function useUnreadMessages() {
    const snap = useSyncExternalStore(subscribe, snapshot, () => "");
    const cut = snap.indexOf("\n");
    const userId = cut === -1 ? "" : snap.slice(0, cut);
    const raw = cut === -1 ? "" : snap.slice(cut + 1);
    const read = useMemo(() => parse(raw), [raw]);

    const { data: conversations = [] } = useGetConversationsQuery(userId, { skip: !userId, pollingInterval: 30000, skipPollingIfUnfocused: true });
    const unreadIds = useMemo(() => new Set(conversations.filter((c) => isUnread(c, read)).map((c) => c.otherUserId)), [conversations, read]);

    /** Marks a conversation read up to `at` (the newest message seen). Never moves the mark backwards. */
    const markRead = useCallback((otherUserId: string, at: string) => {
        if (!userId || !at) return;
        write(userId, (map) => {
            if (time(map[otherUserId]) >= time(at)) return false;
            map[otherUserId] = at;
            return true;
        });
    }, [userId]);

    const markAllRead = useCallback(() => {
        if (!userId) return;
        write(userId, (map) => {
            let changed = false;
            for (const c of conversations) {
                if (time(map[c.otherUserId]) < time(c.lastMessageAt)) { map[c.otherUserId] = c.lastMessageAt; changed = true; }
            }
            return changed;
        });
    }, [userId, conversations]);

    return { userId, conversations, unreadIds, unreadCount: unreadIds.size, markRead, markAllRead };
}

/** Small amber dot (matches the sidebar's "new" badges). Pair it with screen-reader text where it carries meaning. */
export function UnreadDot({ className = "" }: { className?: string }) {
    return <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400 ${className}`} />;
}

/** Amber count pill, as on the Principal's Results link. */
export function UnreadCount({ count, className = "" }: { count: number; className?: string }) {
    if (count <= 0) return null;
    return <span aria-hidden className={`inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900 ${className}`}>{count > 99 ? "99+" : count}</span>;
}
