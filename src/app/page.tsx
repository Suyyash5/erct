"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Briefcase,
  ClipboardList,
  AlertCircle,
  Bookmark,
  BarChart3,
  CheckCircle2,
  XCircle,
  Target,
  Clock,
  ArrowRight,
  LogIn,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface DashboardData {
  authenticated: boolean;
  summary: {
    totalAvailableQuestions: number;
    totalCases: number;
    totalAttempted: number;
    correctCount: number;
    partialCount: number;
    incorrectCount: number;
    accuracyPercentage: number;
    totalPracticeSessions: number;
    averageMarksPercentage: number;
    bookmarksCount: number;
  };
  subjectProgress: Array<{
    id: string;
    slug: string;
    name: string;
    colorHex: string;
    totalQuestions: number;
    attempted: number;
    correct: number;
    partial: number;
    incorrect: number;
    accuracy: number;
  }>;
  weakSubjects: Array<{
    id: string;
    slug: string;
    name: string;
    accuracy: number;
    incorrect: number;
    attempted: number;
  }>;
  recentSessions: Array<{
    id: string;
    title: string;
    mode: string;
    status: string;
    totalQuestions: number;
    obtainedMarks: number;
    maxMarks: number;
    percentage: number;
    startedAt: string;
    submittedAt: string | null;
  }>;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (active) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const startQuickIncorrectReview = async () => {
    setActionError("");
    if (!user) {
      router.push("/login");
      return;
    }
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "INCORRECT_REVIEW" }),
    });
    const json = await res.json();
    if (!res.ok) {
      setActionError(json.error || "No incorrect questions available yet.");
      return;
    }
    router.push(`/session/${json.sessionId}`);
  };

  const summary = data?.summary;

  return (
    <AppShell
      title="Student Preparation Dashboard"
      subtitle="Track subject mastery, industry case studies, and ERCT examination readiness"
    >
      <div className="space-y-6">
        {!loading && !user && (
          <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-300 mb-1">
                Verified Question Bank Ready
              </div>
              <h2 className="text-lg font-bold">
                Sign in to persist your ERCT progress, bookmarks, and mock test history
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                All {summary?.totalAvailableQuestions ?? 936} questions and{" "}
                {summary?.totalCases ?? 58} industry cases are imported exclusively from your 7
                official PDFs.
              </p>
            </div>
            <Link
              href="/login"
              className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </Link>
          </div>
        )}

        {actionError && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs font-medium">
            {actionError}
          </div>
        )}

        {/* Top KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">Available Bank</div>
            <div className="text-2xl font-bold text-slate-900 mt-1.5">
              {loading ? "—" : summary?.totalAvailableQuestions ?? 936}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">7 official PDFs</div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">Questions Attempted</div>
            <div className="text-2xl font-bold text-blue-700 mt-1.5">
              {loading ? "—" : summary?.totalAttempted ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {summary && summary.totalAvailableQuestions > 0
                ? `${Math.round((summary.totalAttempted / summary.totalAvailableQuestions) * 100)}% coverage`
                : "0% coverage"}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Answered Correctly
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1.5">
              {loading ? "—" : summary?.correctCount ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              +{summary?.partialCount ?? 0} partial MCMA
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
              <XCircle className="h-3.5 w-3.5" />
              Incorrect
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1.5">
              {loading ? "—" : summary?.incorrectCount ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Needs revision</div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Target className="h-3.5 w-3.5 text-blue-600" />
              Overall Accuracy
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1.5">
              {loading ? "—" : `${summary?.accuracyPercentage ?? 0}%`}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Avg marks: {summary?.averageMarksPercentage ?? 0}%
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              Practice Sessions
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1.5">
              {loading ? "—" : summary?.totalPracticeSessions ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Completed runs</div>
          </div>
        </div>

        {/* 6 Quick-Access Action Cards */}
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Quick Access</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Link
              href="/subjects"
              className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-blue-400 hover:shadow-md transition-all flex items-start justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  Subject-wise Practice
                </div>
                <p className="text-xs text-slate-500">
                  Filter by MCSA, MCMA, Unattempted, Incorrect, or Random sets across 10 subjects.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-600 mt-1 shrink-0" />
            </Link>

            <Link
              href="/cases"
              className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-blue-400 hover:shadow-md transition-all flex items-start justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Briefcase className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  Case-based Practice
                </div>
                <p className="text-xs text-slate-500">
                  Solve all {summary?.totalCases ?? 58} industry case studies with pinned scenario view.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-600 mt-1 shrink-0" />
            </Link>

            <Link
              href="/mock-papers"
              className="group bg-slate-900 text-white rounded-xl border border-slate-900 p-5 hover:bg-slate-800 hover:shadow-md transition-all flex items-start justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold">Ready-Made Mock Papers</div>
                <p className="text-xs text-slate-300">
                  Attempt UNISAGE ERCT 2026, High-Difficulty Mock, or Proposed Sem 5 Paper (72Q, 100 Marks).
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-blue-300 mt-1 shrink-0" />
            </Link>

            <button
              type="button"
              onClick={startQuickIncorrectReview}
              className="text-left group bg-white rounded-xl border border-slate-200 p-5 hover:border-rose-300 hover:shadow-md transition-all flex items-start justify-between gap-3 cursor-pointer"
            >
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-slate-900 group-hover:text-rose-700">
                  Review Incorrect Questions
                </div>
                <p className="text-xs text-slate-500">
                  Reattempt previously missed or partially scored questions to close gaps.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-rose-600 mt-1 shrink-0" />
            </button>

            <Link
              href="/bookmarks"
              className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-amber-300 hover:shadow-md transition-all flex items-start justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Bookmark className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-slate-900 group-hover:text-amber-700">
                  Bookmarked Questions
                </div>
                <p className="text-xs text-slate-500">
                  {summary?.bookmarksCount ?? 0} saved questions with personal revision notes.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600 mt-1 shrink-0" />
            </Link>

            <Link
              href="/analytics"
              className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-emerald-300 hover:shadow-md transition-all flex items-start justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                  Performance Analytics
                </div>
                <p className="text-xs text-slate-500">
                  Charts for MCSA vs MCMA, subject accuracy, case mastery, and trends.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 mt-1 shrink-0" />
            </Link>
          </div>
        </div>

        {/* Subject Progress + Weak Subjects & Recent History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">Subject-wise Progress</h2>
              <Link href="/subjects" className="text-xs font-semibold text-blue-600 hover:underline">
                Practice Subjects →
              </Link>
            </div>
            <div className="space-y-3.5">
              {(data?.subjectProgress ?? []).map((s) => {
                const cov =
                  s.totalQuestions > 0 ? Math.round((s.attempted / s.totalQuestions) * 100) : 0;
                return (
                  <div key={s.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-800 truncate">{s.name}</span>
                      <span className="text-slate-500 shrink-0">
                        {s.attempted}/{s.totalQuestions} attempted •{" "}
                        <strong className="text-slate-800">{s.accuracy}% acc</strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${cov}%`, backgroundColor: s.colorHex || "#2563eb" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Weak Subjects */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                Weak Subjects Requiring Revision
              </h2>
              {!data?.weakSubjects || data.weakSubjects.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {user
                    ? "Complete a few practice sets to identify subjects needing targeted revision."
                    : "Sign in and attempt practice sessions to track weak areas."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.weakSubjects.map((ws) => (
                    <div
                      key={ws.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-rose-50/60 border border-rose-200/80"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {ws.name}
                        </div>
                        <div className="text-[11px] text-rose-700">
                          {ws.accuracy}% accuracy • {ws.incorrect} incorrect
                        </div>
                      </div>
                      <Link
                        href={`/subjects?focus=${ws.slug}`}
                        className="shrink-0 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-rose-200 text-rose-700 hover:bg-rose-100"
                      >
                        Revise
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Practice History */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Recent Practice History</h2>
                <Link
                  href="/bookmarks?tab=history"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  View All
                </Link>
              </div>
              {!data?.recentSessions || data.recentSessions.length === 0 ? (
                <p className="text-xs text-slate-500">No sessions recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.recentSessions.slice(0, 5).map((rs) => (
                    <Link
                      key={rs.id}
                      href={`/session/${rs.id}`}
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {rs.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rs.totalQuestions} questions •{" "}
                          {new Date(rs.startedAt).toLocaleDateString("en-IN", {
                            month: "short",
                            day: "numeric",
                          })}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-bold ${
                          rs.status === "SUBMITTED"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {rs.status === "SUBMITTED"
                          ? `${rs.obtainedMarks}/${rs.maxMarks}`
                          : "Resume"}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
