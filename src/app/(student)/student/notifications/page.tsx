"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { useGetNotificationsQuery } from "@/redux/api/studentApi";
import { clock, groupByDay, paginate } from "@/components/student/helpers";
import Pagination from "@/components/student/Pagination";

export default function NotificationsPage() {
    const [page, setPage] = useState(1);
    const { data, isLoading, error, refetch } = useGetNotificationsQuery(undefined, { refetchOnMountOrArgChange: true });
    // Newest first.
    const notifications = [...(data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const { pageCount, current, pageRows } = paginate(notifications, page);
    const groups = groupByDay(pageRows, (n) => n.createdAt);

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-3xl font-bold text-gray-800">Notifications</h1>
            </div>

            <div className="bg-white rounded-xl shadow-md border-t-4 border-blue-500">
                <div className="p-6 border-b border-gray-100 flex items-center space-x-3">
                    <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
                        <BellRing size={24} />
                    </div>
                    <h2 className="text-xl font-bold text-gray-800">All Notifications</h2>
                </div>

                <div className="p-6 space-y-4">
                    {isLoading ? (
                        <div className="text-center py-12" role="status">
                            <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-gray-500">Loading notifications...</p>
                        </div>
                    ) : error ? (
                        <div className="text-center py-12 text-red-500">
                            <p>Failed to load notifications. It might be a temporary problem — try again in a moment.</p>
                            <button
                                onClick={() => refetch()}
                                className="min-h-10 mt-4 bg-white border border-gray-200 hover:border-blue-300 hover:bg-blue-50 rounded-lg px-4 py-2 text-sm font-medium text-gray-700 transition-colors"
                            >
                                Try again
                            </button>
                        </div>
                    ) : notifications.length > 0 ? (
                        groups.map((group) => (
                            <section key={group.label} aria-label={group.label} className="space-y-4">
                                <h3 className="rounded-lg bg-gray-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">{group.label}</h3>
                                {group.items.map((n) => (
                                    <div key={n.id} className="border border-gray-100 rounded-xl p-5 hover:bg-gray-50 transition-all duration-200 hover:shadow-sm">
                                        <div className="flex items-start justify-between gap-3 mb-2">
                                            <h4 className="min-w-0 font-bold text-gray-800">{n.title}</h4>
                                            <time dateTime={n.createdAt} className="shrink-0 text-xs text-gray-500 font-medium">{clock(n.createdAt)}</time>
                                        </div>
                                        <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{n.content}</p>
                                    </div>
                                ))}
                            </section>
                        ))
                    ) : (
                        <div className="text-center py-12">
                            <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                                <BellRing size={32} />
                            </div>
                            <p className="text-gray-500 font-medium">No notifications yet.</p>
                        </div>
                    )}
                </div>
                {!isLoading && !error && <Pagination total={notifications.length} page={current} pageCount={pageCount} onPage={setPage} />}
            </div>
        </div>
    );
}
