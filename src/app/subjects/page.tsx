"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Play,
  Shuffle,
  AlertCircle,
  CheckSquare,
  CircleDot,
  Sparkles,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface SubjectCardDTO {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  colorHex: string;
  totalQuestions: number;
  mcsaCount: number;
  mcmaCount: number;
  attemptedCount: number;
  remainingCount: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  accuracy: number;
}

const PRACTICE_MODES = [
  {
    id: "SUBJECT_ALL",
    label: "Practice All Questions",
    desc: "Every question in this subject in sequence.",
    icon: BookOpen,
  },
  {
    id: "SUBJECT_MCSA",
    label: "Practice MCSA Only",
    desc: "Single-answer multiple choice questions only.",
    icon: CircleDot,
  },
  {
    id: "SUBJECT_MCMA",
    label: "Practice MCMA Only",
    desc: "Multiple-answer questions with partial-marking rules.",
    icon: CheckSquare,
  },
  {
    id: "SUBJECT_INCORRECT",
    label: "Practice Incorrect Questions",
    desc: "Reattempt questions you previously missed or partially solved.",
    icon: AlertCircle,
  },
  {
    id: "SUBJECT_UNATTEMPTED",
    label: "Practice Unattempted Questions",
    desc: "Focus strictly on questions not attempted yet.",
    icon: Sparkles,
  },
  {
    id: "SUBJECT_RANDOM",
    label: "Random Practice",
    desc: "Shuffled subset from this subject's verified question bank.",
    icon: Shuffle,
  },
];

export default function SubjectsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [subjects, setSubjects] = useState<SubjectCardDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState<SubjectCardDTO | null>(null);
  const [mode, setMode] = useState("SUBJECT_ALL");
  const [limit, setLimit] = useState<number>(20);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/subjects", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setSubjects(d.subjects || []))
      .finally(() => setLoading(false));
  }, [user]);

  const openPracticeModal = (subj: SubjectCardDTO) => {
    setSelectedSubject(subj);
    setMode("SUBJECT_ALL");
    setLimit(Math.min(20, subj.totalQuestions));
    setError("");
  };

  const startSession = async () => {
    if (!selectedSubject) return;
    if (!user) {
      router.push("/login");
      return;
    }
    setStarting(true);
    setError("");
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          subjectSlug: selectedSubject.slug,
          limit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to start practice session.");
        return;
      }
      router.push(`/session/${data.sessionId}`);
    } catch {
      setError("Network error while starting session.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <AppShell
      title="Subject-wise Practice"
      subtitle="Master each ERCT subject with MCSA, MCMA, Incorrect, Unattempted, and Random practice modes"
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading subjects...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {subjects.map((subj) => {
            const pct =
              subj.totalQuestions > 0
                ? Math.round((subj.attemptedCount / subj.totalQuestions) * 100)
                : 0;
            return (
              <div
                key={subj.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div className="h-1.5 w-full" style={{ backgroundColor: subj.colorHex }} />
                  <div className="p-5 space-y-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-bold text-slate-900 leading-snug">
                          {subj.name}
                        </h2>
                        <span className="shrink-0 px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                          {subj.totalQuestions} Qs
                        </span>
                      </div>
                      {subj.description && (
                        <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                          {subj.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 text-[11px] font-medium">
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                        {subj.mcsaCount} MCSA
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {subj.mcmaCount} MCMA
                      </span>
                      {subj.incorrectCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                          {subj.incorrectCount} Incorrect
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">
                          Attempted: <strong>{subj.attemptedCount}</strong> • Remaining:{" "}
                          <strong>{subj.remainingCount}</strong>
                        </span>
                        <span className="font-bold text-slate-900">{subj.accuracy}% acc</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: subj.colorHex }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{pct}% covered</span>
                  <button
                    type="button"
                    onClick={() => openPracticeModal(subj)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Configure Practice
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Practice Mode Selector Modal */}
      {selectedSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-blue-700 uppercase tracking-wider">
                  Subject Practice Setup
                </div>
                <h3 className="text-base font-bold text-slate-900">{selectedSubject.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubject(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Select Practice Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PRACTICE_MODES.map((m) => {
                    const Icon = m.icon;
                    const active = mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? "bg-blue-50 border-blue-600 ring-1 ring-blue-600"
                            : "bg-white border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <Icon className="h-4 w-4 text-blue-600" />
                          {m.label}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">{m.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Questions in Session
                  </label>
                  <span className="text-xs font-bold text-slate-900">
                    Up to {limit} questions (max {selectedSubject.totalQuestions})
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 15, 20, 30, selectedSubject.totalQuestions]
                    .filter((v, i, a) => v > 0 && v <= selectedSubject.totalQuestions && a.indexOf(v) === i)
                    .sort((a, b) => a - b)
                    .map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setLimit(val)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          limit === val
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {val === selectedSubject.totalQuestions ? `All (${val})` : val}
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedSubject(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={starting}
                onClick={startSession}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                {starting ? "Starting..." : "Start Practice"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
