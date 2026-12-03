"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";
import { AlertTriangle, TrendingUp, Award, BookOpen, LogIn } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface AnalyticsData {
  authenticated: boolean;
  summary: {
    totalAvailableQuestions: number;
    totalAttempted: number;
    correctCount: number;
    partialCount: number;
    incorrectCount: number;
    accuracyPercentage: number;
    totalPracticeSessions: number;
    averageMarksPercentage: number;
  };
  subjectProgress: Array<{
    id: string;
    slug: string;
    name: string;
    totalQuestions: number;
    attempted: number;
    accuracy: number;
  }>;
  weakSubjects: Array<{ id: string; slug: string; name: string; accuracy: number; incorrect: number }>;
  strongestSubjects: Array<{ id: string; slug: string; name: string; accuracy: number }>;
  areasRequiringImprovement: Array<{
    subjectSlug: string;
    subjectName: string;
    accuracy: number;
    incorrectCount: number;
    attemptedCount: number;
    recommendation: string;
  }>;
  frequentIncorrectTopics: Array<{
    questionId: string;
    statement: string;
    incorrectAttempts: number;
    subjectName: string;
  }>;
  mcsaVsMcma: {
    mcsa: { attempted: number; correct: number; accuracy: number };
    mcma: { attempted: number; correct: number; partial: number; accuracy: number };
  };
  casePerformance: Array<{
    caseNumber: number;
    label: string;
    title: string;
    percentage: number;
  }>;
  performanceOverTime: Array<{
    index: number;
    label: string;
    title: string;
    percentage: number;
  }>;
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [user]);

  const subjectChartData = (data?.subjectProgress ?? [])
    .filter((s) => s.attempted > 0)
    .map((s) => ({
      name: s.name.length > 20 ? `${s.name.slice(0, 18)}…` : s.name,
      accuracy: s.accuracy,
      coverage: s.totalQuestions > 0 ? Math.round((s.attempted / s.totalQuestions) * 100) : 0,
    }));

  const mcsaMcmaData = data
    ? [
        { type: "MCSA (Single)", accuracy: data.mcsaVsMcma.mcsa.accuracy, attempts: data.mcsaVsMcma.mcsa.attempted },
        { type: "MCMA (Multiple)", accuracy: data.mcsaVsMcma.mcma.accuracy, attempts: data.mcsaVsMcma.mcma.attempted },
      ]
    : [];

  return (
    <AppShell
      title="Performance Analytics"
      subtitle="Visual diagnostics across subjects, MCSA vs MCMA accuracy, cases, and trends over time"
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading analytics...
        </div>
      ) : !data?.authenticated ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <h2 className="text-base font-bold text-slate-900">Sign in to view your performance analytics</h2>
          <p className="text-xs text-slate-500">
            Analytics are computed strictly from your submitted practice sessions and ERCT exams.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Subject-wise Accuracy (%)
              </h3>
              {subjectChartData.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                  Attempt at least one subject practice session to populate this chart.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjectChartData} margin={{ top: 5, right: 15, left: 0, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-15} textAnchor="end" interval={0} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="accuracy" name="Accuracy %" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                MCSA vs MCMA Performance (%)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mcsaMcmaData} margin={{ top: 5, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="type" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="accuracy" name="Score %" fill="#2563eb" radius={[6, 6, 0, 0]} barSize={60} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex justify-around text-xs text-slate-600">
                <span>
                  MCSA: <strong>{data.mcsaVsMcma.mcsa.correct}</strong>/{data.mcsaVsMcma.mcsa.attempted}
                </span>
                <span>
                  MCMA: <strong>{data.mcsaVsMcma.mcma.correct}</strong> full,{" "}
                  <strong>{data.mcsaVsMcma.mcma.partial}</strong> partial /{" "}
                  {data.mcsaVsMcma.mcma.attempted}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">Performance Over Time (%)</h3>
              </div>
              {data.performanceOverTime.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                  Submit practice sessions or mock exams to track progress over time.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.performanceOverTime}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="percentage"
                        name="Score %"
                        stroke="#0f766e"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Case-wise Performance (%)</h3>
              {data.casePerformance.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                  Complete any Case Study or Full Mock Exam to view case-by-case accuracy.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.casePerformance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="percentage" name="Case Score %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Strongest vs Weakest + Areas Requiring Improvement */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Award className="h-4 w-4 text-emerald-600" />
                Strongest Subjects
              </div>
              {data.strongestSubjects.length === 0 ? (
                <p className="text-xs text-slate-500">No attempted subjects yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.strongestSubjects.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs"
                    >
                      <span className="font-medium text-slate-800 truncate mr-2">{s.name}</span>
                      <span className="font-bold text-emerald-700 shrink-0">{s.accuracy}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Areas Requiring Improvement
              </div>
              {data.areasRequiringImprovement.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No weak areas detected yet based on your completed attempts.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.areasRequiringImprovement.map((area) => (
                    <div
                      key={area.subjectSlug}
                      className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-900">
                          {area.subjectName} ({area.accuracy}% accuracy)
                        </div>
                        <p className="text-xs text-slate-600">{area.recommendation}</p>
                      </div>
                      <Link
                        href="/subjects"
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Practice Now
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Most Frequently Incorrect Questions */}
          {data.frequentIncorrectTopics.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Most Frequently Incorrect Questions
              </h3>
              <div className="divide-y divide-slate-100">
                {data.frequentIncorrectTopics.map((item) => (
                  <div key={item.questionId} className="py-3 flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold text-blue-700">
                        {item.subjectName}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-800">{item.statement}</p>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      {item.incorrectAttempts}x missed
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
