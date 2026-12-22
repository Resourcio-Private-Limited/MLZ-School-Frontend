"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useDispatch } from "react-redux";
import { Home, User, FileText, Bell, LogOut, ChevronLeft, ChevronRight, Loader2, MessageSquare, Users, ClipboardCheck } from "lucide-react";
import { logout } from "@/redux/slices/authSlice";
import { useGetPrincipalNotificationsQuery, useGetPrincipalProfileQuery } from "@/redux/api/principalApi";
import { Tooltip } from "@/components/ui/tooltip";
import { RetiredRouteNotice } from "@/components/RetiredRouteNotice";
import { useUnreadMessages } from "@/components/messages/unread";
import { usePrincipalActivity } from "@/components/navigation/portalActivity";
import MobileRoleNavigation, { MobileBackToMenu } from "@/components/navigation/MobileRoleNavigation";

function PrincipalLayoutContent({
    children,
}: {
    children: React.ReactNode;
}) {
    const [isCollapsed, setIsCollapsed] = useState(false);
    // Conversations whose latest message is unread, shown on the Messages link.
    const { unreadCount: unreadMessages } = useUnreadMessages();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const showMobileMenu = pathname === '/principal' && !searchParams.get('view');
    const [isAuthChecked, setIsAuthChecked] = useState(false);
    // Links with something new behind them (notices, admit cards, payments …) get a dot.
    const dots = usePrincipalActivity(isAuthChecked, pathname);
    const dispatch = useDispatch();
    const router = useRouter();
    const { data: profile, isLoading } = useGetPrincipalProfileQuery();
    // Unread changes to published marks, shown on the Results link.
    const { data: notifications } = useGetPrincipalNotificationsQuery(undefined, { skip: !isAuthChecked, pollingInterval: 60_000 });
    const unreadChanges = notifications?.filter((n) => !n.isRead).length ?? 0;

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem("accessToken");
            const authUser = localStorage.getItem("authUser");
            if (!token || !authUser) {
                router.push("/login/principal");
            } else {
                try {
                    const user = JSON.parse(authUser);
                    if (user.role !== 'PRINCIPAL') {
                        router.push("/login/principal");
                    }
                } catch {
                    router.push("/login/principal");
                }
            }
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot localStorage auth gate; project rule: keep portal auth checks as they are (CLAUDE.md)
            setIsAuthChecked(true);
        }
    }, [router]);

    const handleLogout = () => {
        dispatch(logout());
        localStorage.removeItem("accessToken");
        localStorage.removeItem("authUser");
        localStorage.removeItem("userRole");
        router.push("/login/principal");
    };

    const displayName = profile?.fullName ?? "Principal";
    const displayEmail = profile?.userEmail ?? profile?.email ?? "";

    if (!isAuthChecked || (isLoading && isAuthChecked)) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="flex flex-col items-center">
                    <Loader2 className="w-10 h-10 motion-safe:animate-spin text-purple-600 mb-4" aria-hidden="true" />
                    <p className="text-gray-500">Loading...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-dvh bg-gray-50">
            {/* Sidebar */}
            <aside className={`hidden md:flex ${isCollapsed ? 'w-20' : 'w-64'} bg-slate-900 shadow-xl flex-col transition-all duration-300 relative border-r border-slate-800`}>
                {/* Toggle Button */}
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    className="absolute -right-3 top-8 bg-purple-600 text-white rounded-full p-1.5 shadow-lg hover:bg-purple-500 transition-colors z-10 border-2 border-slate-900"
                >
                    {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                </button>

                <div className="p-4 border-b border-slate-800">
                    {!isCollapsed ? (
                        <div className="flex flex-col items-center">
                            {/* Expanded Logo */}
                            <div className="relative w-32 h-auto mb-2">
                                <Image
                                    src="/sidebar_logo_expanded.png"
                                    alt="Mount Litera Zee School"
                                    width={128}
                                    height={64}
                                    priority
                                    className="h-auto w-32 object-contain rounded-lg"
                                />
                            </div>
                            <p className="text-xs text-slate-400 font-medium tracking-wider uppercase">Principal Portal</p>
                        </div>
                    ) : (
                        /* Collapsed Logo (Favicon) */
                        <div className="flex justify-center">
                            <Image
                                src="/favicon.png"
                                alt="Mount Litera Zee School, North Kolkata, Barrackpore"
                                width={40}
                                height={40}
                                className="h-10 w-10 object-contain rounded-lg"
                            />
                        </div>
                    )}
                </div>

                <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
                    <NavLink dot={!!dots["/principal"]} href="/principal" icon={<Home size={20} />} label="Home" isCollapsed={isCollapsed} />
                    <NavLink dot={!!dots["/principal/teachers"]} href="/principal/teachers" icon={<Users size={20} />} label="Teachers" isCollapsed={isCollapsed} />
                    <NavLink dot={!!dots["/principal/admit-card"]} href="/principal/admit-card" icon={<FileText size={20} />} label="Create Admit Card" isCollapsed={isCollapsed} />
                    <NavLink dot={!!dots["/principal/results"]} href="/principal/results" icon={<ClipboardCheck size={20} />} label="Results" isCollapsed={isCollapsed} badge={unreadChanges} />
                    <NavLink dot={!!dots["/principal/messages"]} href="/principal/messages" icon={<MessageSquare size={20} />} label="Messages" isCollapsed={isCollapsed} badge={unreadMessages} />
                    <NavLink dot={!!dots["/principal/noticeboard"]} href="/principal/noticeboard" icon={<Bell size={20} />} label="Notice Board" isCollapsed={isCollapsed} />
                    <NavLink dot={!!dots["/principal/profile"]} href="/principal/profile" icon={<User size={20} />} label="Profile" isCollapsed={isCollapsed} />
                </nav>

                <div className="p-4 border-t border-slate-800 bg-slate-900/50 space-y-3">
                    {!isCollapsed ? (
                        <>
                            <div className="flex items-center space-x-3 mb-3">
                                <Avatar name={displayName} image={profile?.profileImage ?? null} />
                                <div>
                                    <p className="font-medium text-sm text-slate-200 truncate max-w-35">{displayName}</p>
                                    {displayEmail && <p className="text-xs text-slate-500 truncate max-w-35">{displayEmail}</p>}
                                </div>
                            </div>
                            <button
                                onClick={handleLogout}
                                className="flex items-center justify-center space-x-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white p-3 rounded-lg transition-colors text-sm font-semibold shadow-lg hover:shadow-red-600/50 w-full"
                            >
                                <LogOut size={18} />
                                <span>Logout</span>
                            </button>
                        </>
                    ) : (
                        <div className="flex flex-col items-center space-y-3">
                            <Avatar name={displayName} image={profile?.profileImage ?? null} />
                            <Tooltip content="Logout" side="right">
                            <button
                                onClick={handleLogout}
                                className="bg-red-600 hover:bg-red-700 active:bg-red-800 text-white p-3 rounded-lg transition-colors shadow-lg hover:shadow-red-600/50"
                            >
                                <LogOut size={18} />
                            </button>
                            </Tooltip>
                        </div>
                    )}
                </div>
            </aside>

            {/* Main Content */}
            <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-10">
                <RetiredRouteNotice />
                <div className="md:hidden">{showMobileMenu ? <MobileRoleNavigation dots={dots} title="Principal Portal" subtitle="Choose an area to continue" items={[{href:'/principal?view=home',label:'Home',icon:Home},{href:'/principal/teachers',label:'Teachers',icon:Users},{href:'/principal/admit-card',label:'Admit Cards',icon:FileText},{href:'/principal/results',label:'Results',icon:ClipboardCheck,badge:unreadChanges},{href:'/principal/messages',label:'Messages',icon:MessageSquare,badge:unreadMessages},{href:'/principal/noticeboard',label:'Notice Board',icon:Bell},{href:'/principal/profile',label:'Profile',icon:User}]} /> : <MobileBackToMenu href="/principal" />}</div><div className={showMobileMenu ? 'hidden md:block' : ''}>{children}</div>
            </main>
        </div>
    );
}

export default function PrincipalLayout(props: { children: React.ReactNode }) {
    return <Suspense fallback={<div className="min-h-screen bg-gray-50" />}><PrincipalLayoutContent {...props} /></Suspense>;
}

function Avatar({ name, image }: { name: string; image: string | null }) {
    if (image) {
        return <Image src={image} alt="" width={40} height={40} unoptimized className="w-10 h-10 shrink-0 rounded-full border border-purple-700/50 object-cover" />;
    }
    return (
        <div aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full bg-purple-900/50 border border-purple-700/50 flex items-center justify-center text-purple-400 font-bold">
            {name?.[0] ?? "P"}
        </div>
    );
}

function NavLink({ href, icon, label, isCollapsed, badge = 0, dot = false }: { href: string; icon: React.ReactNode; label: string; isCollapsed: boolean; badge?: number; dot?: boolean }) {
    const pathname = usePathname();
    const active = href === "/principal" ? pathname === "/principal" || pathname.startsWith("/principal/classroom/") : pathname === href || pathname.startsWith(`${href}/`);
    return (
        <Link
            href={href}
            aria-current={active ? "page" : undefined}
            aria-label={badge > 0 ? `${label}, ${badge} new` : dot ? `${label}, something new` : undefined}
            className={`relative flex items-center ${isCollapsed ? 'justify-center' : 'space-x-3'} p-3 rounded-lg hover:bg-purple-600 hover:text-white transition-all duration-200 group ${active ? 'bg-purple-600 text-white' : 'text-slate-400'}`}
        >
            <Tooltip content={label} side="right">
                <span className="group-hover:scale-110 transition-transform duration-200">{icon}</span>
            </Tooltip>
            {!isCollapsed && <span className="font-medium">{label}</span>}
            {badge > 0 && (isCollapsed
                ? <span aria-hidden className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400" />
                : <span aria-hidden className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900">{badge > 99 ? "99+" : badge}</span>)}
            {badge === 0 && dot && (isCollapsed
                ? <span aria-hidden className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400" />
                : <span aria-hidden className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" />)}
        </Link>
    );
}
