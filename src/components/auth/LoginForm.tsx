"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SESSION_END_KEY } from "@/redux/api/baseApi";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useLoginMutation } from "@/redux/api/authApi";
import { setCredentials } from "@/redux/slices/authSlice";
import { store } from "@/redux";

interface LoginFormProps {
    expectedRole: string;
    roleLabel: string;
    colorScheme: {
        primary: string;
        primaryHover: string;
        primaryLight: string;
        accent: string;
    };
    redirectPath: string;
    logoSrc?: string;
}

// Tailwind only generates classes it can see literally in the source, so the
// accent bar classes cannot be built from strings at runtime.
const ACCENT_BARS: Record<string, string> = {
    "blue-600": "from-blue-600 to-blue-200",
    "emerald-600": "from-emerald-600 to-emerald-200",
    "purple-600": "from-purple-600 to-purple-200",
    "amber-600": "from-amber-600 to-amber-200",
    "rose-600": "from-rose-600 to-rose-200",
};

export default function LoginForm({
    expectedRole,
    roleLabel,
    colorScheme,
    redirectPath,
    logoSrc,
}: LoginFormProps) {
    // Uncontrolled inputs: anything typed before React hydrates (slow devices,
    // heavy hero image) stays in the field instead of being wiped by state.
    const emailRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [sessionEnded, setSessionEnded] = useState<string | null>(null);
    const router = useRouter();

    // Shown once after an automatic logout (see SessionKeeper), so the person knows why they are here.
    useEffect(() => {
        const reason = sessionStorage.getItem(SESSION_END_KEY);
        if (!reason) return;
        sessionStorage.removeItem(SESSION_END_KEY);
        setSessionEnded(reason === "idle" ? "You were logged out after 10 minutes without activity. Log in again to continue." : "Your session ended. Log in again to continue.");
    }, []);

    const [login] = useLoginMutation();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        const email = emailRef.current?.value.trim() ?? "";
        const password = passwordRef.current?.value ?? "";

        try {
            const res = await login({ email, password }).unwrap();

            const userRole = res.user?.role;

            // Validate that the user has the expected role
            if (userRole !== expectedRole) {
                setError(`Access denied. You don't have a ${roleLabel} profile. Please use your ${roleLabel} credentials.`);
                setLoading(false);
                return;
            }

            // Store auth data in Redux and localStorage
            store.dispatch(
                setCredentials({
                    user: res.user,
                    token: res.access_token,
                })
            );

            if (typeof window !== 'undefined') {
                localStorage.setItem('userRole', userRole);
            }

            router.push(redirectPath);
        } catch (err: unknown) {
            const error = err as { data?: { message?: string }; message?: string };
            const msg =
                typeof error?.data?.message === "string"
                    ? error.data.message
                    : error?.message ?? "Login failed. Please try again.";
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-stretch">
            {/* Left Side: Hero Section (Desktop Only) */}
            <div className="hidden lg:flex lg:w-1/2 bg-slate-900 relative flex-col justify-between px-12 py-5 overflow-hidden">
                <div className="absolute inset-0 z-0">
                    <div className={`absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 ${colorScheme.accent}/20 rounded-full blur-3xl`}></div>
                    <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl"></div>
                </div>

                <div className="relative z-10">
                    <div className="flex items-center space-x-3 text-white mb-5">
                        <Image
                            src="/sidebar_logo_expanded.png"
                            alt="Mount Litera Zee School"
                            width={128}
                            height={64}
                            className="h-16 w-auto opacity-90"
                            priority
                        />
                        <span className="text-xl font-bold tracking-wide">
                            Mount Litera Zee School, North Kolkata,
                            Barrackpore Portal
                        </span>
                    </div>

                    <h1 className="text-3xl font-bold text-white leading-tight mb-3">
                        Nurturing Potential,<br />
                        <span className={colorScheme.accent}>Unleashing Brilliance</span>
                    </h1>
                    <p className="text-slate-400 text-lg max-w-md leading-relaxed mb-5">
                        Welcome to the {roleLabel} portal. Access your dashboard to manage academics,
                        resources, and more.
                    </p>

                    <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-slate-700/50">
                        <Image
                            src="/MLZS_contents/Students Stage 1.png"
                            alt="Mount Litera Zee School, North Kolkata, Barrackpore"
                            width={640}
                            height={408}
                            priority
                            className="object-cover w-full h-auto opacity-90 hover:opacity-100 transition-opacity duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/40 to-transparent"></div>
                    </div>
                </div>


                <div className="relative z-10 text-slate-500 text-sm">
                    © {new Date().getFullYear()} Rudraksh Educational Trust. All
                    rights reserved.
                </div>
            </div>

            {/* Right Side: Login Form */}
            <div className="w-full lg:w-1/2 bg-slate-50 flex items-center justify-center p-8">
                <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-xl border border-gray-100 relative overflow-hidden">
                    <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${ACCENT_BARS[colorScheme.primary] ?? "from-blue-600 to-blue-200"}`}></div>

                    <div className="mb-8 text-center lg:text-left">
                        <div className="lg:hidden flex justify-center mb-6">
                            <Image
                                src={logoSrc || "/MLZS_contents/Horizontal MLZS Logo.png"}
                                alt="Mount Litera Zee School, North Kolkata, Barrackpore"
                                width={160}
                                height={90}
                                className="h-auto w-40"
                            />
                        </div>
                        <h2 className="text-3xl font-bold text-slate-800 mb-2">
                            {roleLabel} Portal
                        </h2>
                        <p className="text-slate-500">Sign in to access your {roleLabel.toLowerCase()} dashboard</p>
                    </div>

                    {sessionEnded && !error && (
                        <div role="status" className="bg-amber-50 text-amber-900 p-4 rounded-xl mb-6 text-sm border border-amber-200 flex items-center gap-3">
                            <div className="w-2 h-2 shrink-0 bg-amber-500 rounded-full"></div>
                            {sessionEnded}
                        </div>
                    )}

                    {error && (
                        <div className="bg-red-50 text-red-600 p-4 rounded-xl mb-6 text-sm border border-red-100 flex items-center gap-3">
                            <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-1.5">
                            <label className="block text-sm font-bold text-slate-700">
                                Email Address
                            </label>
                            <input
                                type="email"
                                ref={emailRef}
                                defaultValue=""
                                className="w-full border rounded p-2 text-gray-900 placeholder-gray-500 focus:ring focus:ring-blue-500"
                                placeholder="name@school.com"
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex justify-between items-center">
                                <label className="block text-sm font-bold text-slate-700">
                                    Password
                                </label>
                                <a
                                    href={`/change-password?role=${expectedRole}`}
                                    className={`text-xs font-semibold text-${colorScheme.primary} hover:text-${colorScheme.primaryHover}`}
                                >
                                    Forgot Password?
                                </a>
                            </div>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    ref={passwordRef}
                                    defaultValue=""
                                    className="w-full border rounded p-2 pr-10 text-gray-900 placeholder-gray-500 focus:ring focus:ring-blue-500"
                                    placeholder="••••••••"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition-colors"
                                    tabIndex={-1}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className={`w-full bg-${colorScheme.primary} text-white py-3.5 rounded-xl font-bold text-lg hover:bg-${colorScheme.primaryHover} transition-all shadow-lg shadow-${colorScheme.primaryLight} hover:shadow-${colorScheme.primaryLight} transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed`}
                        >
                            {loading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <svg
                                        className="animate-spin h-5 w-5 text-white"
                                        xmlns="http://www.w3.org/2000/svg"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                    >
                                        <circle
                                            className="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            strokeWidth="4"
                                        ></circle>
                                        <path
                                            className="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                    </svg>
                                    Signing In...
                                </span>
                            ) : (
                                "Sign In"
                            )}
                        </button>

                        <div className="text-center pt-2">
                            <Link
                                href="/"
                                className="inline-flex items-center space-x-2 text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors"
                            >
                                <ArrowLeft size={16} />
                                <span>Back to Home</span>
                            </Link>
                        </div>
                    </form>

                    {/* Role info */}
                    <div className="mt-6 pt-6 border-t border-gray-100">
                        <p className="text-xs text-slate-500 text-center">
                            Only for {roleLabel} accounts
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}