"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import ModalShell from "@/components/principal/ModalShell";
import { useRefreshTokenMutation } from "@/redux/api/authApi";
import {
    IDLE_LOGOUT_MINUTES,
    IDLE_WARNING_SECONDS,
    endSession,
    getToken,
    lastActivity,
    markActivity,
    storeToken,
    tokenLifetime,
    tokenReceivedAt,
} from "@/lib/session";

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll", "mousemove"] as const;
/** Activity is written at most this often, so mouse movement doesn't hammer localStorage. */
const ACTIVITY_WRITE_MS = 5_000;

const paymentWindowOpen = () => {
    const container = document.querySelector<HTMLElement>(".razorpay-container");
    // getClientRects, not offsetParent: Razorpay's container is position: fixed, whose offsetParent is always null.
    return !!container && container.getClientRects().length > 0;
};

const BUTTON: Record<string, string> = {
    STUDENT: "bg-blue-600 hover:bg-blue-700",
    TEACHER: "bg-emerald-600 hover:bg-emerald-700",
    PRINCIPAL: "bg-purple-600 hover:bg-purple-700",
    ACCOUNTANT: "bg-amber-600 hover:bg-amber-700",
    SUPER_ADMIN: "bg-rose-600 hover:bg-rose-700",
};

/**
 * Keeps a signed-in person logged in while they are active and logs them out
 * after IDLE_LOGOUT_MINUTES without activity (the client's rule). Activity in
 * any tab counts. The token is renewed through POST /auth/refresh once a quarter
 * of its life has passed and there has been activity since it arrived. Its age
 * is measured from when this browser received it, by this browser's clock, so a
 * PC clock that differs from the server's doesn't matter.
 * Does nothing while nobody is signed in.
 */
export default function SessionTimeout() {
    const [refresh] = useRefreshTokenMutation();
    const refreshing = useRef(false);
    const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
    const [role, setRole] = useState("");

    const check = useCallback(async () => {
        const token = getToken();
        if (!token) {
            setSecondsLeft(null);
            return;
        }
        const now = Date.now();
        let last = lastActivity();
        // The Razorpay payment window is a separate frame, so what the student does
        // there can't be seen here: while it is open, the student counts as active.
        if (last === null || paymentWindowOpen()) {
            markActivity(now);
            last = now;
        }
        const limit = IDLE_LOGOUT_MINUTES * 60_000;
        if (now - last >= limit) {
            endSession("idle");
            return;
        }
        const left = Math.ceil((limit - (now - last)) / 1000);
        setSecondsLeft(left <= IDLE_WARNING_SECONDS ? left : null);
        setRole(localStorage.getItem("userRole") ?? "");

        let received = tokenReceivedAt();
        if (received === null) {
            // Signed in before this timer existed: count the token's age from now.
            localStorage.setItem("tokenReceivedAt", String(now));
            received = now;
        }
        const lifetime = tokenLifetime(token);
        if (!lifetime || refreshing.current || last <= received || now - received < lifetime / 4) return;
        refreshing.current = true;
        try {
            const res = await refresh().unwrap();
            // Logged out in the meantime: don't bring the token back.
            if (getToken() && typeof res?.access_token === "string" && res.access_token) storeToken(res.access_token);
        } catch (err) {
            if ((err as { status?: unknown })?.status === 401) endSession("expired");
            // Anything else (offline, server restarting): try again on the next check.
        } finally {
            refreshing.current = false;
        }
    }, [refresh]);

    useEffect(() => {
        let lastWrite = 0;
        const onActivity = () => {
            const now = Date.now();
            if (now - lastWrite < ACTIVITY_WRITE_MS || !getToken()) return;
            lastWrite = now;
            markActivity(now);
        };
        const onVisible = () => {
            if (document.visibilityState === "visible") void check();
        };
        // Logged out in another tab: reload, and the portal's own check sends this tab to the login page.
        const onStorage = (e: StorageEvent) => {
            if (e.key === "accessToken" && !e.newValue && !window.location.pathname.startsWith("/login")) window.location.reload();
        };

        for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true, capture: true });
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", onVisible);
        window.addEventListener("storage", onStorage);
        const timer = window.setInterval(() => void check(), 1_000);
        void check();
        return () => {
            for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity, { capture: true });
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("focus", onVisible);
            window.removeEventListener("storage", onStorage);
            window.clearInterval(timer);
        };
    }, [check]);

    if (secondsLeft === null) return null;

    const stay = () => {
        markActivity();
        setSecondsLeft(null);
        void check();
    };

    return (
        <ModalShell label="You will be logged out soon" role="alertdialog" onClose={stay} className="fixed inset-0 z-[99998] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Clock size={20} /></span>
                    <div className="min-w-0">
                        <h2 className="text-lg font-bold text-gray-800">Are you still there?</h2>
                        <p className="mt-1 text-sm text-gray-600">
                            You&apos;ll be logged out in <strong className="tabular-nums">{secondsLeft} {secondsLeft === 1 ? "second" : "seconds"}</strong> because there has been no activity for {IDLE_LOGOUT_MINUTES - 1} minutes. Anything you haven&apos;t saved will be lost.
                        </p>
                    </div>
                </div>
                <div className="mt-5 flex justify-end">
                    <button onClick={stay} className={`min-h-10 rounded-lg px-5 text-sm font-semibold text-white ${BUTTON[role] ?? "bg-slate-800 hover:bg-slate-900"}`}>Stay logged in</button>
                </div>
            </div>
        </ModalShell>
    );
}
