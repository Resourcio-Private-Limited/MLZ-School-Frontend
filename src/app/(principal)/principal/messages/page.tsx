"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import MessagesCenter, { type MessageRecipient } from "@/components/messages/MessagesCenter";
import { useGetAllStudentsQuery, useGetPrincipalMessageRecipientsQuery } from "@/redux/api/principalApi";
import { useGetConversationsQuery } from "@/redux/api/operationsApi";

const ROLE_LABELS: Record<string, string> = { SUPER_ADMIN: "Super Admin", ACCOUNTANT: "Accountant", TEACHER: "Teacher" };

// Tabs, in this order. The principal can write to teachers, the school office and every active student.
const TEACHERS = "Teachers";
const OFFICE = "School office";
const STUDENTS = "Students";

// "Class 7 - Section B" -> "Class 7"; "Nursery - Section A" -> "Nursery"
const classOf = (classroomName: string) => classroomName.replace(/\s*-?\s*section\s*\w+\s*$/i, "").trim() || classroomName;

export default function PrincipalMessagesPage() {
    // The principal layout renders children client-side only (after its auth check), so localStorage is available here.
    const [currentUserId] = useState<string>(() => {
        try {
            return JSON.parse(localStorage.getItem("authUser") || "{}").id ?? "";
        } catch {
            return "";
        }
    });
    const { data: people, isLoading: loadingPeople, isError, refetch } = useGetPrincipalMessageRecipientsQuery();
    const { data: conversations, isLoading: loadingConversations } = useGetConversationsQuery(currentUserId, { skip: !currentUserId });
    // Every student, in school order (class, section, class roll), with their login id from GET /principal/students.
    const { data: studentList, isLoading: loadingStudents, isError: studentsFailed, refetch: refetchStudents } = useGetAllStudentsQuery();

    const recipients = useMemo<MessageRecipient[]>(() => {
        const listed = people ?? [];
        const teachers = listed.filter((p) => p.role === "TEACHER").map((p) => ({ id: p.id, name: p.name, role: ROLE_LABELS[p.role] ?? p.role, group: TEACHERS }));
        const office = listed.filter((p) => p.role !== "TEACHER").map((p) => ({ id: p.id, name: p.name, role: ROLE_LABELS[p.role] ?? p.role, group: OFFICE }));

        const seen = new Set(listed.map((p) => p.id));
        const students: MessageRecipient[] = [];
        for (const s of studentList ?? []) {
            // Deactivated students can't receive messages; their old conversations still show below, read-only.
            if (!s.userId || s.isActive === false || seen.has(s.userId)) continue;
            seen.add(s.userId);
            students.push({ id: s.userId, name: s.fullName, role: "Student", group: STUDENTS, className: classOf(s.classroomName), section: s.section });
        }

        // Students who wrote in but aren't in the active list (deactivated, or the list failed to load): readable, and
        // replies stay on only when the list is unavailable, because then we can't tell.
        const byUser = new Map((studentList ?? []).filter((s) => s.userId).map((s) => [s.userId, s]));
        for (const c of conversations ?? []) {
            if (c.otherUserRole !== "STUDENT" || seen.has(c.otherUserId)) continue;
            seen.add(c.otherUserId);
            const s = byUser.get(c.otherUserId);
            students.push({
                id: c.otherUserId,
                name: c.otherUserName || s?.fullName || "Student",
                role: "Student",
                group: STUDENTS,
                className: s ? classOf(s.classroomName) : undefined,
                section: s?.section,
                readOnly: !!s || !studentsFailed,
            });
        }
        return [...teachers, ...office, ...students];
    }, [people, conversations, studentList, studentsFailed]);

    // Nothing else is rendered until we know who is signed in and who can be written to.
    if (!currentUserId || loadingPeople || loadingConversations || loadingStudents) {
        return (
            <div className="flex justify-center py-20" role="status" aria-label="Loading messages">
                <Loader2 className="motion-safe:animate-spin text-purple-600" aria-hidden="true" />
            </div>
        );
    }

    if (isError) {
        return (
            <div className="bg-white rounded-xl shadow-sm border p-12 text-center">
                <p className="font-medium text-gray-800">Messages couldn&apos;t be loaded.</p>
                <p className="mt-1 text-sm text-gray-500">It might be a temporary problem — try again in a moment.</p>
                <button onClick={() => refetch()} className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 transition-colors">Try again</button>
            </div>
        );
    }

    // "New Message" sends one separate message to each person picked (individuals, whole groups, classes or everyone).
    return (
        <>
            {studentsFailed && (
                <div role="status" className="mx-3 mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:mx-6 sm:mt-8">
                    <span>The student list couldn&apos;t be loaded, so only students who have written to you are shown.</span>
                    <button onClick={() => refetchStudents()} className="min-h-10 font-semibold underline underline-offset-2">Try again</button>
                </div>
            )}
            <MessagesCenter title="Principal Messages" recipients={recipients} massMessaging />
        </>
    );
}
