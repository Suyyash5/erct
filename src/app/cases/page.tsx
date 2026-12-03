"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Play, CheckCircle2, Clock, FileText } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface CaseCardDTO {
  id: string;
  caseNumber: number;
  title: string;
  description: string;
  difficulty: string | null;
  subject: { id: string; slug: string; name: string; colorHex: string };
  questionCount: number;
  mcsaCount: number;
  mcmaCount: number;
  sourcePdf: string;
  sourcePage: number;
  attemptStatus: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  bestScore: number | null;
  maxMarks: number;
  lastSessionId: string | null;
  attemptsCount: number;
}

export default function CasesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [cases, setCases] = useState<CaseCardDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/cases", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setCases(d.cases || []))
      .finally(() => setLoading(false));
  }, [user]);

  const subjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cases) map.set(c.subject.slug, c.subject.name);
    return [...map.entries()];
  }, [cases]);

  const filtered = cases.filter((c) => {
    if (subjectFilter !== "ALL" && c.subject.slug !== subjectFilter) return false;
    if (difficultyFilter === "UNSPECIFIED" && c.difficulty !== null) return false;
    if (
      difficultyFilter !== "ALL" &&
      difficultyFilter !== "UNSPECIFIED" &&
      c.difficulty !== difficultyFilter
    )
      return false;
    return true;
  });

  // Group filtered cases by subject
  const grouped = useMemo(() => {
    const map = new Map<string, { subjectName: string; colorHex: string; items: CaseCardDTO[] }>();
    for (const c of filtered) {
      const entry = map.get(c.subject.slug) ?? {
        subjectName: c.subject.name,
        colorHex: c.subject.colorHex,
        items: [],
      };
      entry.items.push(c);
      map.set(c.subject.slug, entry);
    }
    return [...map.values()];
  }, [filtered]);

  const startCase = async (c: CaseCardDTO) => {
    if (!user) {
      router.push("/login");
      return;
    }
    setStartingId(c.id);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "CASE_STUDY", caseId: c.id }),
      });
      const data = await res.json();
      if (res.ok) {
        router.push(`/session/${data.sessionId}`);
      }
    } finally {
      setStartingId(null);
    }
  };

  return (
    <AppShell
      title={`Industry Case Studies (All ${cases.length || 58} Cases)`}
      subtitle="Practice complete 10-question industry scenarios with pinned case descriptions and worked solutions"
    >
      <div className="space-y-6">
        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="text-xs font-medium rounded-lg border border-slate-300 px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Subjects ({cases.length} Cases)</option>
              {subjects.map(([slug, name]) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </select>

            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="text-xs font-medium rounded-lg border border-slate-300 px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Difficulty Levels</option>
              <option value="MODERATE">MODERATE</option>
              <option value="DIFFICULT">DIFFICULT</option>
              <option value="UNSPECIFIED">YEAR 3 CHALLENGES</option>
            </select>
          </div>

          <div className="text-xs text-slate-500">
            Showing <strong>{filtered.length}</strong> of {cases.length} imported cases ({cases.reduce((acc, c) => acc + c.questionCount, 0)} questions)
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading industry case studies...
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map((group) => (
              <section key={group.subjectName} className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: group.colorHex }}
                  />
                  <h2 className="text-base font-bold text-slate-900">{group.subjectName}</h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {group.items.map((c) => (
                    <div
                      key={c.id}
                      className="bg-white rounded-xl border border-slate-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
                    >
                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-900 text-white">
                              <Briefcase className="h-3.5 w-3.5" />
                              CASE {String(c.caseNumber).padStart(2, "0")}
                            </span>
                            {c.difficulty && (
                              <span
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                  c.difficulty === "DIFFICULT"
                                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                                    : "bg-sky-50 text-sky-700 border border-sky-200"
                                }`}
                              >
                                {c.difficulty}
                              </span>
                            )}
                          </div>

                          {c.attemptStatus === "COMPLETED" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Best: {c.bestScore}/{c.maxMarks}
                            </span>
                          ) : c.attemptStatus === "IN_PROGRESS" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="h-3.5 w-3.5" />
                              In Progress
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Not attempted</span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                        <p className="text-xs sm:text-sm text-slate-600 line-clamp-3 leading-relaxed">
                          {c.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                          <span>
                            <strong>{c.questionCount}</strong> Questions ({c.mcsaCount} MCSA,{" "}
                            {c.mcmaCount} MCMA)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3 w-3" />
                            {c.sourcePdf} (p.{c.sourcePage})
                          </span>
                        </div>
                      </div>

                      <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                        {c.lastSessionId && c.attemptStatus !== "NOT_STARTED" ? (
                          <button
                            type="button"
                            onClick={() => router.push(`/session/${c.lastSessionId}`)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            {c.attemptStatus === "IN_PROGRESS" ? "Resume Attempt" : "Review Last"}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Individual case practice</span>
                        )}

                        <button
                          type="button"
                          disabled={startingId === c.id}
                          onClick={() => startCase(c)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          {startingId === c.id
                            ? "Loading..."
                            : c.attemptsCount > 0
                              ? "Practice Again"
                              : "Open Case"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
