"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { LOGIN_PATH, SESSION_END_KEY } from "@/redux/api/baseApi";

/**
 * Logs people out after 10 minutes without activity, as the client asked.
 *
 * - Mouse, keyboard, scroll and touch in any open tab of the site count as
 *   activity. The time of the last activity is kept in localStorage, so every
 *   tab shares it.
 * - While the person is active, the login token is renewed (POST /auth/refresh)
 *   every few minutes. The server's tokens last 15 minutes, so a session nobody
 *   renews also stops working on the server.
 * - A warning with "Stay logged in" appears one minute before the logout.
 * - While Razorpay's payment window is open, the student counts as active: what
 *   they do there happens in Razorpay's frame, which this page can't see.
 *
 * Every time here is this browser's own clock. The token's iat/exp are never
 * compared with it, so a PC whose clock is a few minutes off behaves the same;
 * an expired token is left to the server, whose 401 ends the session (baseApi).
 */
export const IDLE_LIMIT_MS = 10 * 60_000;
const WARN_BEFORE_MS = 60_000;
const RENEW_AFTER_MS = 4 * 60_000;
const CHECK_EVERY_MS = 5_000;
const RECORD_EVERY_MS = 5_000;
const ACTIVITY_KEY = "lastActivityAt";
/** When this browser last got a token (login or renewal), by its own clock. */
const RENEWED_KEY = "tokenRenewedAt";

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;

function storedTime(key: string) {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : 0;
}
const lastActivity = () => storedTime(ACTIVITY_KEY);

function loginPath() {
    let role = localStorage.getItem("userRole") ?? "";
    if (!role) {
        try {
            role = JSON.parse(localStorage.getItem("authUser") ?? "{}").role ?? "";
        } catch {
            role = "";
        }
    }
    return LOGIN_PATH[role] ?? "/";
}

function endSession(reason: "idle" | "expired") {
    const path = loginPath();
    localStorage.removeItem("accessToken");
    localStorage.removeItem("authUser");
    localStorage.removeItem("userRole");
    localStorage.removeItem(RENEWED_KEY);
    sessionStorage.setItem(SESSION_END_KEY, reason);
    window.location.assign(path);
}

const paymentWindowOpen = () => {
    const container = document.querySelector<HTMLElement>(".razorpay-container");
    return !!container && container.offsetParent !== null;
};

export default function SessionKeeper() {
    const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
    const lastRecorded = useRef(0);
    const renewing = useRef(false);
    /** The token seen at the previous check; undefined before the first check of this page. */
    const seenToken = useRef<string | null | undefined>(undefined);

    const recordActivity = useCallback((force = false) => {
        const now = Date.now();
        if (!force && now - lastRecorded.current < RECORD_EVERY_MS) return;
        lastRecorded.current = now;
        localStorage.setItem(ACTIVITY_KEY, String(now));
    }, []);

    const renew = useCallback(async (token: string) => {
        if (renewing.current) return;
        renewing.current = true;
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/auth/refresh`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.status === 401) {
                if (localStorage.getItem("accessToken") === token) endSession("expired");
                return;
            }
            const body = res.ok ? await res.json().catch(() => null) : null;
            // Another tab may have logged out or renewed meanwhile; only replace the token this request used.
            if (body?.access_token && localStorage.getItem("accessToken") === token) {
                localStorage.setItem("accessToken", body.access_token);
                localStorage.setItem(RENEWED_KEY, String(Date.now()));
                seenToken.current = body.access_token;
            }
        } catch {
            // Offline or the server is unreachable: try again on the next check.
        } finally {
            renewing.current = false;
        }
    }, []);

    const check = useCallback(() => {
        const token = localStorage.getItem("accessToken");
        const previous = seenToken.current;
        seenToken.current = token;
        if (!token) {
            setSecondsLeft(null);
            return;
        }
        const now = Date.now();
        // A new token while this page is open: a login here, or a login or renewal in another
        // tab. Either means someone is active. (On a fresh page load the stored times are kept,
        // so reopening the site after a long absence still ends the session.)
        if (previous !== undefined && previous !== token) {
            recordActivity(true);
            localStorage.setItem(RENEWED_KEY, String(now));
        }
        if (!storedTime(RENEWED_KEY)) localStorage.setItem(RENEWED_KEY, String(now));
        if (!lastActivity()) recordActivity(true);
        if (paymentWindowOpen()) recordActivity(true);

        const idle = now - lastActivity();
        if (idle >= IDLE_LIMIT_MS) return endSession("idle");
        const left = IDLE_LIMIT_MS - idle;
        setSecondsLeft(left <= WARN_BEFORE_MS ? Math.ceil(left / 1000) : null);

        // Renew only for someone active recently, so an idle session is never kept alive.
        if (now - storedTime(RENEWED_KEY) >= RENEW_AFTER_MS && idle < RENEW_AFTER_MS) void renew(token);
    }, [recordActivity, renew]);

    useEffect(() => {
        const onActivity = () => recordActivity();
        for (const event of ACTIVITY_EVENTS) window.addEventListener(event, onActivity, { passive: true, capture: true });
        const onVisible = () => { if (document.visibilityState === "visible") check(); };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", check);
        // Another tab recorded activity or renewed the token: re-check here too.
        const onStorage = (event: StorageEvent) => { if (event.key === ACTIVITY_KEY || event.key === "accessToken") check(); };
        window.addEventListener("storage", onStorage);
        check();
        const timer = window.setInterval(check, CHECK_EVERY_MS);
        return () => {
            for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, onActivity, { capture: true });
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("focus", check);
            window.removeEventListener("storage", onStorage);
            window.clearInterval(timer);
        };
    }, [check, recordActivity]);

    // Count down every second while the warning is showing.
    useEffect(() => {
        if (secondsLeft == null) return;
        const tick = window.setTimeout(check, 1000);
        return () => window.clearTimeout(tick);
    }, [secondsLeft, check]);

    if (secondsLeft == null) return null;

    const stay = () => {
        recordActivity(true);
        check();
    };
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = String(secondsLeft % 60).padStart(2, "0");

    return (
        <div className="fixed inset-0 z-100000 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center" role="presentation">
            <div role="alertdialog" aria-modal="true" aria-labelledby="idle-title" aria-describedby="idle-text" className="w-full max-w-md overflow-hidden rounded-xl border-t-4 border-amber-500 bg-white shadow-2xl">
                <div className="flex items-start gap-3 p-5">
                    <div className="rounded-full bg-amber-50 p-2.5 text-amber-600"><Clock size={22} aria-hidden="true" /></div>
                    <div className="min-w-0">
                        <h2 id="idle-title" className="text-lg font-bold text-gray-800">Are you still there?</h2>
                        <p id="idle-text" className="mt-1 text-sm text-gray-600">
                            You&apos;ll be logged out in <strong className="tabular-nums text-gray-900">{minutes}:{seconds}</strong> because there has been no activity for a while. Save any work you want to keep.
                        </p>
                    </div>
                </div>
                <div className="flex flex-col-reverse gap-3 border-t border-gray-200 bg-gray-50 p-4 sm:flex-row sm:justify-end">
                    <button type="button" onClick={() => endSession("idle")} className="min-h-10 rounded-lg bg-gray-100 px-5 text-sm font-semibold text-gray-700 hover:bg-gray-200">Log out now</button>
                    <button type="button" autoFocus onClick={stay} className="min-h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700">Stay logged in</button>
                </div>
            </div>
        </div>
    );
}
