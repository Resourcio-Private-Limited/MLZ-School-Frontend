"use client";

// What counts as "new" behind each sidebar link, per portal. Each hook returns { [sidebar href]: true }
// for links with something new, and marks a section seen while the user is on the page that shows it.
// Messages are separate (components/messages/unread.tsx) because they have a count.
import { useMemo, useSyncExternalStore } from "react";
import { useGetAnnouncementsQuery, useGetNoticesQuery } from "@/redux/api/operationsApi";
import { useGetAdmitCardsQuery, useGetDashboardQuery, useGetMonthlyFeesQuery, useGetNotificationsQuery, useListReportCardsQuery } from "@/redux/api/studentApi";
import { useGetClassAssessmentsQuery, useGetTeacherClassesQuery } from "@/redux/api/teacherApi";
import { useGetAllTeachersQuery } from "@/redux/api/principalApi";
import { useGetAllUsersQuery, useGetSuperAdminExpensesQuery, useGetSuperAdminIncomesQuery } from "@/redux/api/superAdminApi";
import { useGetClassroomsWithFeesQuery, useGetExpensesQuery, useGetIncomesQuery, useGetLatestPaymentsQuery } from "@/redux/api/accountsApi";
import { activityPoll, useActivity, useMarkSeenWhile, type ActivityItem } from "@/components/navigation/activity";

export type ActivityDots = Record<string, boolean>;

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** True from the md breakpoint up, where a portal's home page content is visible (phones show the tile menu instead). */
function useWideScreen() {
    return useSyncExternalStore(
        (onChange) => {
            const mq = window.matchMedia("(min-width: 768px)");
            mq.addEventListener("change", onChange);
            return () => mq.removeEventListener("change", onChange);
        },
        () => window.matchMedia("(min-width: 768px)").matches,
        () => false,
    );
}

/** Notice Board: every portal. */
function useNoticeDot(enabled: boolean, href: string, pathname: string) {
    const { data } = useGetNoticesQuery(undefined, activityPoll(enabled));
    const items = useMemo(() => data?.map((n): ActivityItem => ({ key: n.id, at: n.createdAt })), [data]);
    const { hasNew, markSeen } = useActivity("notices", items);
    useMarkSeenWhile(under(pathname, href), markSeen);
    return hasNew;
}

// ─── Student ────────────────────────────────────────────────────────

export function useStudentActivity(enabled: boolean, pathname: string, homeShown: boolean): ActivityDots {
    const wide = useWideScreen();
    const year = new Date().getFullYear();
    const { data: dashboard } = useGetDashboardQuery(undefined, activityPoll(enabled));
    const classroomId = dashboard?.classroom?.id ?? "";
    const { data: announcements } = useGetAnnouncementsQuery(classroomId, { ...activityPoll(enabled), skip: !enabled || !classroomId });
    const { data: admitCards } = useGetAdmitCardsQuery(undefined, activityPoll(enabled));
    const { data: reportCards } = useListReportCardsQuery(undefined, activityPoll(enabled));
    const { data: fees } = useGetMonthlyFeesQuery(year, activityPoll(enabled));
    const { data: notificationList } = useGetNotificationsQuery(undefined, activityPoll(enabled));

    // Home: online classes a teacher has scheduled.
    const classes = useMemo(() => dashboard?.upcomingOnlineClasses?.map((c): ActivityItem => ({ key: c.id })), [dashboard]);
    const home = useActivity("student.onlineClasses", classes);
    // On phones /student shows the tile menu, so Home counts as seen only once its content is on screen.
    useMarkSeenWhile(pathname === "/student" && (wide || homeShown), home.markSeen);

    // Classroom: teacher announcements (shown on the Classroom page and its Announcements page, not under Messages).
    const annItems = useMemo(() => announcements?.map((a): ActivityItem => ({ key: a.id, at: a.createdAt })), [announcements]);
    const classroom = useActivity("student.announcements", annItems);
    useMarkSeenWhile(pathname === "/student/classroom" || under(pathname, "/student/classroom/announcements"), classroom.markSeen);

    // Results: an exam's results released.
    const resultItems = useMemo(() => reportCards?.flatMap((r) => (["HALF_YEARLY", "FINAL"] as const)
        .filter((exam) => r.exams?.[exam]?.released)
        .map((exam): ActivityItem => ({ key: `${r.session}:${r.classroomId}:${exam}`, at: r.exams[exam].publishedAt }))), [reportCards]);
    const results = useActivity("student.results", resultItems);
    useMarkSeenWhile(under(pathname, "/student/results"), results.markSeen);

    // Admit Cards: a card released.
    const cardItems = useMemo(() => admitCards?.map((c): ActivityItem => ({ key: c.id, at: c.releaseAt ?? c.issuedAt })), [admitCards]);
    const cards = useActivity("student.admitCards", cardItems);
    useMarkSeenWhile(under(pathname, "/student/admit-cards"), cards.markSeen);

    // Payment Area: a new amount due (a month billed, other fees or a late fee added).
    const dueItems = useMemo(() => fees && [
        ...(fees.fees ?? []).filter((f) => f.billable && !f.isPaid && f.totalAmount > 0).map((f): ActivityItem => ({ key: `${f.year}-${f.month}:${f.totalAmount}` })),
        ...(fees.earlierDues ?? []).map((d): ActivityItem => ({ key: `${d.year}-${d.month}:${d.amount}` })),
    ], [fees]);
    const dues = useActivity("student.dues", dueItems);
    useMarkSeenWhile(under(pathname, "/student/payment"), dues.markSeen);

    // Notifications: anything the server has notified the student about.
    const notificationItems = useMemo(() => notificationList?.map((n): ActivityItem => ({ key: n.id, at: n.createdAt })), [notificationList]);
    const notifications = useActivity("student.notifications", notificationItems);
    useMarkSeenWhile(under(pathname, "/student/notifications"), notifications.markSeen);

    const notices = useNoticeDot(enabled, "/student/noticeboard", pathname);
    return {
        "/student": home.hasNew,
        "/student/notifications": notifications.hasNew,
        "/student/classroom": classroom.hasNew,
        "/student/noticeboard": notices,
        "/student/results": results.hasNew,
        "/student/admit-cards": cards.hasNew,
        "/student/payment": dues.hasNew,
    };
}

// ─── Teacher ────────────────────────────────────────────────────────

export function useTeacherActivity(enabled: boolean, pathname: string): ActivityDots {
    // Marks Entry: the principal opened marks entry (or Marks Updation after publishing) for the teacher's own class.
    const { data: classes } = useGetTeacherClassesQuery(undefined, activityPoll(enabled, true));
    const own = classes?.find((c) => c.isClassTeacher)?.id ?? "";
    const half = useGetClassAssessmentsQuery({ classroomId: own, examType: "HALF_YEARLY" }, { ...activityPoll(enabled, true), skip: !enabled || !own });
    const final = useGetClassAssessmentsQuery({ classroomId: own, examType: "FINAL" }, { ...activityPoll(enabled, true), skip: !enabled || !own });
    const markItems = useMemo(() => {
        if (!classes) return undefined;
        const items: ActivityItem[] = [];
        for (const [exam, q] of [["HALF_YEARLY", half.data], ["FINAL", final.data]] as const) {
            if (q?.entryEnabled) items.push({ key: `${own}:${exam}:${q.resultsPublished ? "updation" : "entry"}` });
        }
        return items;
    }, [classes, own, half.data, final.data]);
    const marks = useActivity("teacher.marksOpen", markItems);
    useMarkSeenWhile(under(pathname, "/teacher/exams") || /^\/teacher\/classroom\/[^/]+\/exams/.test(pathname), marks.markSeen);

    const notices = useNoticeDot(enabled, "/teacher/noticeboard", pathname);
    return { "/teacher/noticeboard": notices, "/teacher/exams": marks.hasNew };
}

// ─── Principal ──────────────────────────────────────────────────────

export function usePrincipalActivity(enabled: boolean, pathname: string): ActivityDots {
    // Teachers: a teacher added by the Super Admin.
    const { data: teachers } = useGetAllTeachersQuery(undefined, activityPoll(enabled, true));
    const teacherItems = useMemo(() => teachers?.map((t): ActivityItem => ({ key: t.id })), [teachers]);
    const staff = useActivity("principal.teachers", teacherItems);
    useMarkSeenWhile(under(pathname, "/principal/teachers"), staff.markSeen);

    const notices = useNoticeDot(enabled, "/principal/noticeboard", pathname);
    return { "/principal/noticeboard": notices, "/principal/teachers": staff.hasNew };
}

// ─── Super Admin ────────────────────────────────────────────────────

export function useSuperAdminActivity(enabled: boolean, pathname: string): ActivityDots {
    // Users: someone added elsewhere (for example a student admitted by the principal).
    const { data: users } = useGetAllUsersQuery(undefined, activityPoll(enabled, true));
    const userItems = useMemo(() => users && [...(users.principals ?? []), ...(users.teachers ?? []), ...(users.staff ?? []), ...(users.students ?? [])].map((u): ActivityItem => ({ key: `${u.role}:${u.userId || u.id}` })), [users]);
    const people = useActivity("superAdmin.users", userItems);
    useMarkSeenWhile(under(pathname, "/super-admin/users"), people.markSeen);

    // Financial Overview: income or expenses recorded by the accounts office.
    const { data: incomes } = useGetSuperAdminIncomesQuery(undefined, activityPoll(enabled));
    const { data: expenses } = useGetSuperAdminExpensesQuery(undefined, activityPoll(enabled));
    const moneyItems = useMemo(() => incomes && expenses && [
        ...incomes.map((i): ActivityItem => ({ key: `income:${i.id}`, at: i.createdAt })),
        ...expenses.map((e): ActivityItem => ({ key: `expense:${e.id}`, at: e.createdAt })),
    ], [incomes, expenses]);
    const money = useActivity("superAdmin.finance", moneyItems);
    useMarkSeenWhile(under(pathname, "/super-admin/financial"), money.markSeen);

    const notices = useNoticeDot(enabled, "/super-admin/noticeboard", pathname);
    return { "/super-admin/users": people.hasNew, "/super-admin/financial": money.hasNew, "/super-admin/noticeboard": notices };
}

// ─── Accounts ───────────────────────────────────────────────────────

/**
 * Fee payments received in the last 10 days, grouped by class name. New until the accountant opens
 * Latest Payments (all) or that class's fee page (that class). Also used by the dashboard's class cards.
 */
export function useNewPayments(enabled = true) {
    const { data: payments } = useGetLatestPaymentsQuery(undefined, activityPoll(enabled));
    const items = useMemo(() => payments?.map((p): ActivityItem => ({ key: p.id, at: p.paidAt, group: p.student.classroomName })), [payments]);
    const activity = useActivity("accounts.payments", items);
    const newByClass = useMemo(() => {
        const counts = new Map<string, number>();
        for (const p of activity.newItems) if (p.group) counts.set(p.group, (counts.get(p.group) ?? 0) + 1);
        return counts;
    }, [activity.newItems]);
    return { ...activity, newByClass };
}

export function useAccountsActivity(enabled: boolean, pathname: string): ActivityDots {
    const payments = useNewPayments(enabled);
    const { data: classrooms } = useGetClassroomsWithFeesQuery(undefined, activityPoll(enabled, true));
    useMarkSeenWhile(under(pathname, "/accounts/payments"), payments.markSeen);
    // /accounts/student/<classroomId>: that class's fee page.
    const classId = pathname.match(/^\/accounts\/student\/([^/]+)/)?.[1] ?? "";
    const className = classrooms?.find((c) => c.classroomId === classId)?.className ?? "";
    const { markSeen: markPayments } = payments;
    const markClass = useMemo(() => () => markPayments((p) => p.group === className), [markPayments, className]);
    useMarkSeenWhile(!!className, markClass);

    // Income and expenses recorded by someone else (your own entries are made on that page, so they are seen).
    const { data: incomes } = useGetIncomesQuery(undefined, activityPoll(enabled));
    const { data: expenses } = useGetExpensesQuery(undefined, activityPoll(enabled));
    const incomeItems = useMemo(() => incomes?.map((i): ActivityItem => ({ key: i.id, at: i.createdAt })), [incomes]);
    const expenseItems = useMemo(() => expenses?.map((e): ActivityItem => ({ key: e.id, at: e.createdAt })), [expenses]);
    const income = useActivity("accounts.income", incomeItems);
    const expense = useActivity("accounts.expenses", expenseItems);
    useMarkSeenWhile(under(pathname, "/accounts/income"), income.markSeen);
    useMarkSeenWhile(under(pathname, "/accounts/expenses"), expense.markSeen);

    const notices = useNoticeDot(enabled, "/accounts/noticeboard", pathname);
    return {
        "/accounts": payments.hasNew,
        "/accounts/payments": payments.hasNew,
        "/accounts/income": income.hasNew,
        "/accounts/expenses": expense.hasNew,
        "/accounts/noticeboard": notices,
    };
}
