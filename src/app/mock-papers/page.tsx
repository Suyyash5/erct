"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Clock,
  Play,
  CheckCircle2,
  FileText,
  ChevronDown,
  ChevronUp,
  Layers,
  Award,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface PaperCaseDTO {
  id: string;
  caseNumber: number;
  title: string;
  difficulty: string | null;
  sourcePdf: string;
  subject: { id: string; slug: string; name: string; colorHex: string };
  questionCount: number;
}

interface MockPaperDTO {
  id: string;
  title: string;
  description: string | null;
  totalCases: number;
  questionsPerCaseLabel: string;
  totalQuestions: number;
  totalMarks: number;
  sourcePdf: string;
  mcsaCount: number;
  mcmaCount: number;
  marksBreakdown: Array<{ marks: number; count: number }>;
  cases: PaperCaseDTO[];
  attemptStatus: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  bestScore: number | null;
  lastSessionId: string | null;
  attemptsCount: number;
}

export default function ReadyMadeMockPapersPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [papers, setPapers] = useState<MockPaperDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [isTimed, setIsTimed] = useState(true);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [expandedPaperId, setExpandedPaperId] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/exam-papers", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list: MockPaperDTO[] = d.papers || [];
        setPapers(list);
        if (list.length > 0) {
          setExpandedPaperId(list[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, [user]);

  const startMockPaper = async (paper: MockPaperDTO) => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (isTimed && (!durationMinutes || durationMinutes < 5)) {
      setError("Timed examination duration must be at least 5 minutes.");
      return;
    }
    setError("");
    setStartingId(paper.id);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "FULL_EXAM",
          paperId: paper.id,
          isTimed,
          durationMinutes: isTimed ? durationMinutes : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to start mock paper.");
        return;
      }
      router.push(`/session/${data.sessionId}`);
    } finally {
      setStartingId(null);
    }
  };

  return (
    <AppShell
      title="Ready-Made Mock Papers"
      subtitle="Pre-assembled full-length ERCT papers: UNISAGE ERCT 2026, High-Difficulty Mock & Proposed Sem 5 Paper"
    >
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Global Timer Preference Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold border border-blue-200">
                <ClipboardList className="h-3.5 w-3.5" />
                Official Curated Mock Series
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Select Timer Mode Before Launching Any Paper
              </h2>
              <p className="text-xs text-slate-500">
                Each ready-made paper preserves exact case order, question weights, and official
                ERCT MCSA/MCMA scoring rules (partial marks for valid subsets, 0 on any wrong choice).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsTimed(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  isTimed
                    ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                Timed Exam
              </button>
              <button
                type="button"
                onClick={() => setIsTimed(false)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  !isTimed
                    ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Practice Without Timer
              </button>
            </div>
          </div>

          {isTimed && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-600 mr-1">Countdown Duration:</span>
              {[60, 90, 120, 150, 180].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMinutes(mins)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    durationMinutes === mins
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {mins} min
                </button>
              ))}
              <input
                type="number"
                min={5}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-20 px-2.5 py-1 rounded-lg text-xs border border-slate-300 font-semibold"
                aria-label="Custom duration in minutes"
              />
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Paper Cards */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : papers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No ready-made mock papers available in the database yet.
          </div>
        ) : (
          <div className="space-y-5">
            {papers.map((paper) => {
              const upperTitle = paper.title.toUpperCase();
              const isHighlighted = !upperTitle.includes("SET A");
              const badgeLabel = upperTitle.includes("UNISAGE")
                ? "UNISAGE 2026 Mock"
                : upperTitle.includes("HIGH-DIFFICULTY")
                  ? "High-Difficulty Mock"
                  : upperTitle.includes("PROPOSED")
                    ? "Proposed Sem 5 Paper"
                    : "Official Paper";
              const isExpanded = expandedPaperId === paper.id;
              return (
                <div
                  key={paper.id}
                  className={`rounded-2xl border shadow-xs overflow-hidden transition-all ${
                    isHighlighted
                      ? "bg-white border-blue-200 ring-1 ring-blue-100"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="p-6 space-y-5">
                    {/* Top Row: Badges & Status */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                              isHighlighted
                                ? "bg-blue-600 text-white"
                                : "bg-slate-900 text-white"
                            }`}
                          >
                            <Award className="h-3 w-3" />
                            {badgeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            <FileText className="h-3 w-3 text-slate-500" />
                            {paper.sourcePdf}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                          {paper.title}
                        </h3>
                        {paper.description && (
                          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
                            {paper.description}
                          </p>
                        )}
                      </div>

                      {/* Attempt badge */}
                      <div className="shrink-0">
                        {paper.attemptStatus === "COMPLETED" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Best: {paper.bestScore?.toFixed(1)} / {paper.totalMarks} ({paper.attemptsCount}{" "}
                            {paper.attemptsCount === 1 ? "attempt" : "attempts"})
                          </span>
                        ) : paper.attemptStatus === "IN_PROGRESS" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="h-3.5 w-3.5" />
                            Attempt In Progress
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                            Ready to Attempt
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3">
                        <div className="text-[11px] font-medium text-slate-500">Total Cases</div>
                        <div className="text-lg font-bold text-slate-900 mt-0.5">
                          {paper.totalCases}
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3">
                        <div className="text-[11px] font-medium text-slate-500">Questions / Case</div>
                        <div className="text-lg font-bold text-slate-900 mt-0.5">
                          {paper.questionsPerCaseLabel}
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3">
                        <div className="text-[11px] font-medium text-slate-500">Total Questions</div>
                        <div className="text-lg font-bold text-blue-700 mt-0.5">
                          {paper.totalQuestions}
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3">
                        <div className="text-[11px] font-medium text-slate-500">Question Split</div>
                        <div className="text-sm font-bold text-slate-900 mt-1">
                          {paper.mcsaCount} MCSA • {paper.mcmaCount} MCMA
                        </div>
                      </div>
                      <div className="bg-slate-900 text-white rounded-xl p-3">
                        <div className="text-[11px] text-slate-300">Total Marks</div>
                        <div className="text-lg font-bold mt-0.5">{paper.totalMarks}</div>
                      </div>
                    </div>

                    {/* Marks Weight Pills & Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500">Marks Distribution:</span>
                        {paper.marksBreakdown.map((b) => (
                          <span
                            key={b.marks}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200"
                          >
                            {b.count} × {b.marks} {b.marks === 1 ? "mark" : "marks"}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => setExpandedPaperId(isExpanded ? null : paper.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 ml-1 cursor-pointer"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          {isExpanded ? "Hide" : "Preview"} {paper.cases.length} Cases
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {paper.lastSessionId && (
                          <Link
                            href={`/session/${paper.lastSessionId}`}
                            className="px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            {paper.attemptStatus === "IN_PROGRESS"
                              ? "Resume Active Attempt"
                              : "View Last Result"}
                          </Link>
                        )}
                        <button
                          type="button"
                          disabled={startingId === paper.id}
                          onClick={() => startMockPaper(paper)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs disabled:opacity-50 cursor-pointer transition-colors"
                        >
                          <Play className="h-4 w-4" />
                          {startingId === paper.id ? "Launching Paper..." : "Start Mock Paper"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expandable Case Breakdown */}
                  {isExpanded && (
                    <div className="bg-slate-50 border-t border-slate-200 px-6 py-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                        Included Cases & Sections ({paper.cases.length} Cases)
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {paper.cases.map((c, idx) => (
                          <div
                            key={c.id}
                            className="bg-white rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-bold text-blue-700">
                                  Case {idx + 1} (Bank #{String(c.caseNumber).padStart(2, "0")})
                                </span>
                                <span
                                  className="inline-block w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: c.subject.colorHex }}
                                />
                                <span className="text-[11px] text-slate-500 truncate">
                                  {c.subject.name}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-slate-900 truncate">
                                {c.title}
                              </div>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                              {c.questionCount} Q
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
