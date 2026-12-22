// Signed-in session helpers shared by the API layer and the idle timer.
//
// The server's tokens are short-lived (JWT_EXPIRES_IN, 15 minutes by default) and
// are renewed through POST /auth/refresh while the person is active. After
// IDLE_LOGOUT_MINUTES without activity the website logs the person out, as the
// client asked. Keep this below the server's JWT_EXPIRES_IN.

export const IDLE_LOGOUT_MINUTES = 10;
/** How long before the logout the "Stay logged in" warning appears. */
export const IDLE_WARNING_SECONDS = 60;

export const LAST_ACTIVITY_KEY = "lastActivity";
/** When this browser received the current token, by its own clock (server and PC clocks can differ). */
export const TOKEN_RECEIVED_KEY = "tokenReceivedAt";
const END_REASON_KEY = "sessionEndReason";

export type SessionEndReason = "idle" | "expired";

const LOGIN_PATH: Record<string, string> = {
    STUDENT: "/login/student",
    TEACHER: "/login/teacher",
    PRINCIPAL: "/login/principal",
    ACCOUNTANT: "/login/accounts",
    SUPER_ADMIN: "/login/super-admin",
};

export function getToken() {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("accessToken");
}

/** Records activity now, shared by every open tab. */
export function markActivity(at = Date.now()) {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(at));
}

const storedTime = (key: string) => {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : null;
};

export function lastActivity() {
    return storedTime(LAST_ACTIVITY_KEY);
}

export function tokenReceivedAt() {
    return storedTime(TOKEN_RECEIVED_KEY);
}

/** Stores a new token and when it arrived. */
export function storeToken(token: string, at = Date.now()) {
    localStorage.setItem("accessToken", token);
    localStorage.setItem(TOKEN_RECEIVED_KEY, String(at));
}

/**
 * How long a JWT lasts in milliseconds (exp - iat), or null when it can't be read.
 * Only the difference is used, so a PC clock that is off doesn't matter.
 */
export function tokenLifetime(token: string): number | null {
    try {
        const part = token.split(".")[1];
        const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")));
        if (typeof json.exp !== "number" || typeof json.iat !== "number" || json.exp <= json.iat) return null;
        return (json.exp - json.iat) * 1000;
    } catch {
        return null;
    }
}

/**
 * Ends the session: clears the stored login and goes to the portal's login page,
 * which explains why (see takeSessionEndReason).
 */
export function endSession(reason: SessionEndReason) {
    if (typeof window === "undefined") return;
    const loginPath = LOGIN_PATH[localStorage.getItem("userRole") ?? ""] ?? "/";
    localStorage.removeItem("accessToken");
    localStorage.removeItem("authUser");
    localStorage.removeItem("userRole");
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    localStorage.removeItem(TOKEN_RECEIVED_KEY);
    sessionStorage.setItem(END_REASON_KEY, reason);
    window.location.assign(loginPath);
}

/** The message for the login page after a session ended, read once. */
export function takeSessionEndReason(): string | null {
    if (typeof window === "undefined") return null;
    const reason = sessionStorage.getItem(END_REASON_KEY);
    sessionStorage.removeItem(END_REASON_KEY);
    if (reason === "idle") return `You were logged out after ${IDLE_LOGOUT_MINUTES} minutes without activity. Sign in again to continue.`;
    if (reason === "expired") return "Your session has ended. Sign in again to continue.";
    return null;
}
