"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  AlertTriangle,
  Clock,
  Award,
  Bookmark,
  ArrowLeft,
  RotateCcw,
  FileText,
} from "lucide-react";
import { SessionQuestionDTO } from "./QuestionCard";

export interface SessionMetaDTO {
  id: string;
  mode: string;
  title: string;
  status: string;
  isTimed: boolean;
  durationSeconds: number | null;
  startedAt: string;
  endsAt: string | null;
  submittedAt: string | null;
  totalQuestions: number;
  maxMarks: number;
  obtainedMarks: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  timeSpentSeconds: number;
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function SessionResults({
  session,
  questions,
  onToggleBookmark,
}: {
  session: SessionMetaDTO;
  questions: SessionQuestionDTO[];
  onToggleBookmark: (questionId: string) => void;
}) {
  const [filter, setFilter] = useState<string>("ALL");

  const pct =
    session.maxMarks > 0
      ? Math.round((session.obtainedMarks / session.maxMarks) * 1000) / 10
      : 0;

  // Subject breakdown
  const subjectStatsMap = new Map<
    string,
    { name: string; total: number; obtained: number; maxMarks: number; correct: number }
  >();
  // Case breakdown
  const caseStatsMap = new Map<
    number,
    { caseNumber: number; title: string; total: number; obtained: number; maxMarks: number }
  >();

  for (const q of questions) {
    const s = subjectStatsMap.get(q.subject.id) ?? {
      name: q.subject.name,
      total: 0,
      obtained: 0,
      maxMarks: 0,
      correct: 0,
    };
    s.total += 1;
    s.obtained += q.marksAwarded ?? 0;
    s.maxMarks += q.maxMarks;
    if (q.outcome === "CORRECT") s.correct += 1;
    subjectStatsMap.set(q.subject.id, s);

    if (q.caseStudy) {
      const c = caseStatsMap.get(q.caseStudy.caseNumber) ?? {
        caseNumber: q.caseStudy.caseNumber,
        title: q.caseStudy.title,
        total: 0,
        obtained: 0,
        maxMarks: 0,
      };
      c.total += 1;
      c.obtained += q.marksAwarded ?? 0;
      c.maxMarks += q.maxMarks;
      caseStatsMap.set(q.caseStudy.caseNumber, c);
    }
  }

  const filteredQuestions = questions.filter((q) => {
    if (filter === "ALL") return true;
    return q.outcome === filter;
  });

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-2">
            <Award className="h-3.5 w-3.5" />
            Assessment Completed
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{session.title}</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/subjects"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Subjects
          </Link>
          <Link
            href="/mock-papers"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Mock Papers
          </Link>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="col-span-2 bg-slate-900 text-white rounded-xl p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-300 uppercase tracking-wider">
              Score Achieved
            </div>
            <div className="text-3xl font-bold mt-1">
              {session.obtainedMarks}{" "}
              <span className="text-lg font-normal text-slate-400">/ {session.maxMarks}</span>
            </div>
            <div className="text-xs text-blue-300 mt-1 font-medium">{pct}% Overall Accuracy</div>
          </div>
          <div className="h-16 w-16 rounded-full border-4 border-blue-500/40 flex items-center justify-center text-base font-bold bg-blue-600/20">
            {Math.round(pct)}%
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Correct
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{session.correctCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Full marks</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
            <AlertTriangle className="h-4 w-4" />
            Partial (MCMA)
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{session.partialCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Proportional marks</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-700">
            <XCircle className="h-4 w-4" />
            Incorrect
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{session.incorrectCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">0 marks (no negative)</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <Clock className="h-4 w-4" />
            Time & Skipped
          </div>
          <div className="text-lg font-bold text-slate-900 mt-2">
            {formatDuration(session.timeSpentSeconds)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {session.unattemptedCount} unattempted
          </div>
        </div>
      </div>

      {/* Subject-wise & Case-wise Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Subject-wise Performance</h3>
          <div className="space-y-3">
            {[...subjectStatsMap.values()].map((s) => {
              const spct = s.maxMarks > 0 ? Math.round((s.obtained / s.maxMarks) * 100) : 0;
              return (
                <div key={s.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">{s.name}</span>
                    <span className="text-slate-600 font-semibold">
                      {Math.round(s.obtained * 100) / 100} / {s.maxMarks} ({spct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${spct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {caseStatsMap.size > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Case-wise Performance</h3>
            <div className="space-y-3">
              {[...caseStatsMap.values()].map((c) => {
                const cpct = c.maxMarks > 0 ? Math.round((c.obtained / c.maxMarks) * 100) : 0;
                return (
                  <div key={c.caseNumber} className="space-y-1">
                    <div className="flex justify-between text-xs gap-2">
                      <span className="font-medium text-slate-800 truncate">
                        Case {String(c.caseNumber).padStart(2, "0")}: {c.title}
                      </span>
                      <span className="text-slate-600 font-semibold shrink-0">
                        {Math.round(c.obtained * 100) / 100} / {c.maxMarks} ({cpct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${cpct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Detailed Question Review */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">
            Detailed Question Review ({filteredQuestions.length})
          </h3>
          <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-lg border border-slate-200">
            {[
              { id: "ALL", label: `All (${questions.length})` },
              { id: "CORRECT", label: `Correct (${session.correctCount})` },
              { id: "PARTIAL", label: `Partial (${session.partialCount})` },
              { id: "INCORRECT", label: `Incorrect (${session.incorrectCount})` },
              { id: "UNATTEMPTED", label: `Skipped (${session.unattemptedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredQuestions.map((q) => {
            const correctSet = new Set(q.correctAnswers || []);
            const selectedSet = new Set(q.selectedOptions || []);

            const statusBadge =
              q.outcome === "CORRECT"
                ? {
                    bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
                    icon: CheckCircle2,
                    label: "Correct",
                  }
                : q.outcome === "PARTIAL"
                  ? {
                      bg: "bg-amber-50 text-amber-700 border-amber-200",
                      icon: AlertTriangle,
                      label: "Partially Correct",
                    }
                  : q.outcome === "INCORRECT"
                    ? {
                        bg: "bg-rose-50 text-rose-700 border-rose-200",
                        icon: XCircle,
                        label: "Incorrect",
                      }
                    : {
                        bg: "bg-slate-100 text-slate-600 border-slate-200",
                        icon: MinusCircle,
                        label: "Unattempted",
                      };

            const Icon = statusBadge.icon;

            return (
              <div
                key={q.id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Q{q.orderIndex + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200 text-slate-800">
                      {q.questionType}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadge.bg}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {statusBadge.label}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      Marks: {q.marksAwarded ?? 0} / {q.maxMarks}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(q.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                      q.isBookmarked
                        ? "bg-amber-50 text-amber-700 border-amber-300"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${
                        q.isBookmarked ? "fill-amber-500 text-amber-500" : ""
                      }`}
                    />
                    {q.isBookmarked ? "Saved" : "Bookmark"}
                  </button>
                </div>

                {q.caseStudy && (
                  <div className="px-5 py-2.5 bg-blue-50/50 border-b border-blue-100 text-xs text-slate-700">
                    <span className="font-semibold text-blue-900">
                      Case {String(q.caseStudy.caseNumber).padStart(2, "0")} — {q.caseStudy.title}:{" "}
                    </span>
                    {q.caseStudy.description}
                  </div>
                )}

                <div className="p-5 space-y-4">
                  <p className="text-sm sm:text-base font-medium text-slate-900">{q.statement}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt) => {
                      const isCorrect = correctSet.has(opt.label);
                      const isSelected = selectedSet.has(opt.label);

                      let cardStyle = "bg-white border-slate-200 text-slate-700";
                      if (isCorrect && isSelected) {
                        cardStyle = "bg-emerald-50 border-emerald-400 text-emerald-950 font-medium";
                      } else if (isCorrect && !isSelected) {
                        cardStyle = "bg-emerald-50/40 border-emerald-300 border-dashed text-emerald-900";
                      } else if (!isCorrect && isSelected) {
                        cardStyle = "bg-rose-50 border-rose-400 text-rose-900";
                      }

                      return (
                        <div
                          key={opt.label}
                          className={`p-3 rounded-lg border text-xs sm:text-sm flex items-start justify-between gap-2 ${cardStyle}`}
                        >
                          <div>
                            {opt.label !== opt.text && (
                              <span className="font-bold mr-1.5">{opt.label}.</span>
                            )}
                            <span>{opt.text}</span>
                          </div>
                          <div className="shrink-0 flex flex-col items-end gap-0.5 text-[10px] font-bold uppercase">
                            {isCorrect && <span className="text-emerald-700">Correct</span>}
                            {isSelected && (
                              <span className={isCorrect ? "text-emerald-700" : "text-rose-700"}>
                                Your Pick
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200 space-y-1.5 text-xs">
                    <div className="flex flex-wrap gap-4 text-slate-700">
                      <span>
                        <strong>Your Selection:</strong>{" "}
                        {q.selectedOptions.length > 0 ? q.selectedOptions.join(", ") : "None"}
                      </span>
                      <span>
                        <strong>Correct Answer(s):</strong>{" "}
                        <span className="text-emerald-700 font-bold">
                          {(q.correctAnswers || []).join(", ")}
                        </span>
                      </span>
                    </div>
                    {(q.explanation || q.hint) && (
                      <div className="text-slate-700 pt-1">
                        <strong>{q.explanation ? "Worked Solution:" : "Hint:"}</strong>{" "}
                        {q.explanation || q.hint}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-1">
                      <FileText className="h-3 w-3" />
                      Source: {q.sourcePdf}, Page {q.sourcePage}, Original #{q.originalNumber}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
