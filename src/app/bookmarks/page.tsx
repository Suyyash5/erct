"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bookmark,
  History,
  Play,
  StickyNote,
  LogIn,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface BookmarkedItem {
  id: string;
  createdAt: string;
  note: string;
  latestAttempt: { outcome: string; attemptedAt: string } | null;
  question: {
    id: string;
    originalNumber: number;
    questionType: string;
    statement: string;
    subject: { name: string; slug: string };
    caseStudy: { caseNumber: number; title: string } | null;
    sourcePdf: string;
    sourcePage: number;
    options: Array<{ label: string; text: string }>;
    correctAnswers: string[];
    explanation: string | null;
    hint: string | null;
  };
}

interface HistoryItem {
  id: string;
  attemptedAt: string;
  selectedOptions: string[];
  marksAwarded: number;
  maxMarks: number;
  outcome: string;
  session: { id: string; title: string; mode: string };
  isBookmarked: boolean;
  note: string;
  question: BookmarkedItem["question"];
}

interface SavedSessionItem {
  id: string;
  title: string;
  mode: string;
  status: string;
  totalQuestions: number;
  maxMarks: number;
  obtainedMarks: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  startedAt: string;
  submittedAt: string | null;
}

export default function BookmarksAndHistoryPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = useState<"bookmarks" | "sessions" | "history">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const t = params.get("tab");
      if (t === "history") return "history";
      if (t === "sessions") return "sessions";
    }
    return "bookmarks";
  });
  const [bookmarks, setBookmarks] = useState<BookmarkedItem[]>([]);
  const [sessions, setSessions] = useState<SavedSessionItem[]>([]);
  const [attempts, setAttempts] = useState<HistoryItem[]>([]);
  const [outcomeFilter, setOutcomeFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadData = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [bRes, sRes, hRes] = await Promise.all([
        fetch("/api/bookmarks", { cache: "no-store" }),
        fetch("/api/sessions", { cache: "no-store" }),
        fetch(`/api/history?outcome=${outcomeFilter}`, { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const bd = await bRes.json();
        setBookmarks(bd.bookmarks || []);
        const drafts: Record<string, string> = {};
        for (const b of bd.bookmarks || []) {
          drafts[b.question.id] = b.note || "";
        }
        setNoteDrafts((prev) => ({ ...drafts, ...prev }));
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        setSessions(sd.sessions || []);
      }
      if (hRes.ok) {
        const hd = await hRes.json();
        setAttempts(hd.attempts || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!user) {
      Promise.resolve().then(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    Promise.all([
      fetch("/api/bookmarks", { cache: "no-store" }),
      fetch("/api/sessions", { cache: "no-store" }),
      fetch(`/api/history?outcome=${outcomeFilter}`, { cache: "no-store" }),
    ])
      .then(async ([bRes, sRes, hRes]) => {
        if (!active) return;
        if (bRes.ok) {
          const bd = await bRes.json();
          setBookmarks(bd.bookmarks || []);
          const drafts: Record<string, string> = {};
          for (const b of bd.bookmarks || []) {
            drafts[b.question.id] = b.note || "";
          }
          setNoteDrafts((prev) => ({ ...drafts, ...prev }));
        }
        if (sRes.ok) {
          const sd = await sRes.json();
          setSessions(sd.sessions || []);
        }
        if (hRes.ok) {
          const hd = await hRes.json();
          setAttempts(hd.attempts || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, outcomeFilter]);

  const startMode = async (mode: "BOOKMARKED" | "INCORRECT_REVIEW") => {
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    const data = await res.json();
    if (res.ok) {
      router.push(`/session/${data.sessionId}`);
    }
  };

  const toggleBookmark = async (questionId: string) => {
    await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId }),
    });
    loadData();
  };

  const saveNote = async (questionId: string) => {
    setSavingId(questionId);
    try {
      await fetch("/api/notes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, note: noteDrafts[questionId] ?? "" }),
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AppShell
      title="Bookmarks & Attempt History"
      subtitle="Reattempt bookmarked questions, edit personal revision notes, and inspect every historical attempt"
    >
      {!user && !loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <h2 className="text-base font-bold text-slate-900">Sign in to manage bookmarks and history</h2>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Controls Header */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setTab("bookmarks")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === "bookmarks" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Bookmarked ({bookmarks.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("sessions")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === "sessions" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                Saved Sessions ({sessions.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === "history" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Attempt History ({attempts.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "bookmarks" && bookmarks.length > 0 && (
                <button
                  type="button"
                  onClick={() => startMode("BOOKMARKED")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Practice Bookmarked
                </button>
              )}
              {tab === "history" && (
                <>
                  <select
                    value={outcomeFilter}
                    onChange={(e) => setOutcomeFilter(e.target.value)}
                    className="text-xs font-medium rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="ALL">All Outcomes</option>
                    <option value="INCORRECT">Incorrect Only</option>
                    <option value="PARTIAL">Partially Correct</option>
                    <option value="CORRECT">Correct Only</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => startMode("INCORRECT_REVIEW")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Reattempt Incorrect
                  </button>
                </>
              )}
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              Loading records...
            </div>
          ) : tab === "bookmarks" ? (
            bookmarks.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                No bookmarked questions yet. Use the Bookmark button during practice or review to save tricky questions.
              </div>
            ) : (
              <div className="space-y-4">
                {bookmarks.map((b) => (
                  <div
                    key={b.id}
                    className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          {b.question.subject.name}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          {b.question.questionType}
                        </span>
                        <span className="text-slate-400">
                          {b.question.sourcePdf} (p.{b.question.sourcePage}, #{b.question.originalNumber})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(b.question.id)}
                        className="text-xs font-semibold text-amber-700 hover:text-rose-700 cursor-pointer"
                      >
                        Remove Bookmark
                      </button>
                    </div>

                    <p className="text-sm font-medium text-slate-900">{b.question.statement}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {b.question.options.map((opt) => {
                        const isAns = b.question.correctAnswers.includes(opt.label);
                        return (
                          <div
                            key={opt.label}
                            className={`p-2.5 rounded-lg border ${
                              isAns
                                ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-medium"
                                : "bg-slate-50 border-slate-200 text-slate-700"
                            }`}
                          >
                            <strong>{opt.label}.</strong> {opt.text}
                          </div>
                        );
                      })}
                    </div>

                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <StickyNote className="h-3.5 w-3.5" />
                        Personal Note
                      </div>
                      <textarea
                        rows={2}
                        value={noteDrafts[b.question.id] ?? b.note}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [b.question.id]: e.target.value }))
                        }
                        placeholder="Add your personal revision note..."
                        className="w-full text-xs bg-white rounded border border-slate-300 p-2"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={savingId === b.question.id}
                          onClick={() => saveNote(b.question.id)}
                          className="px-3 py-1 rounded text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                        >
                          {savingId === b.question.id ? "Saving..." : "Save Note"}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === "sessions" ? (
            sessions.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                No practice or mock exam sessions recorded yet. Start any session to see it saved here.
              </div>
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => {
                  const completed = s.status === "SUBMITTED" || s.status === "EXPIRED";
                  return (
                    <div
                      key={s.id}
                      className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              completed
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {completed ? s.status : "IN PROGRESS"}
                          </span>
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {s.title}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                          <span>{s.totalQuestions} questions</span>
                          {completed ? (
                            <span className="font-semibold text-slate-700">
                              Score: {s.obtainedMarks.toFixed(1)} / {s.maxMarks} ({s.correctCount} correct, {s.partialCount} partial, {s.incorrectCount} incorrect)
                            </span>
                          ) : (
                            <span>All answers auto-saved so far</span>
                          )}
                          <span>Started {new Date(s.startedAt).toLocaleString("en-IN")}</span>
                        </div>
                      </div>
                      <Link
                        href={`/session/${s.id}`}
                        className={`shrink-0 inline-flex items-center justify-center px-3.5 py-2 rounded-lg text-xs font-bold ${
                          completed
                            ? "bg-slate-900 text-white hover:bg-slate-800"
                            : "bg-blue-600 text-white hover:bg-blue-700"
                        }`}
                      >
                        {completed ? "Review Results" : "Resume Session"}
                      </Link>
                    </div>
                  );
                })}
              </div>
            )
          ) : attempts.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              No question attempts match the selected filter.
            </div>
          ) : (
            <div className="space-y-3">
              {attempts.map((a) => (
                <div
                  key={a.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {a.outcome === "CORRECT" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct
                        </span>
                      ) : a.outcome === "PARTIAL" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Partial
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                          <XCircle className="h-3.5 w-3.5" />
                          Incorrect
                        </span>
                      )}
                      <span className="font-semibold text-slate-800">
                        {a.question.subject.name}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600">
                        {a.marksAwarded}/{a.maxMarks} marks
                      </span>
                    </div>
                    <Link
                      href={`/session/${a.session.id}`}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      {a.session.title} →
                    </Link>
                  </div>

                  <p className="text-sm font-medium text-slate-900">{a.question.statement}</p>

                  <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                    <span>
                      <strong>Selected:</strong> {a.selectedOptions.join(", ") || "None"}
                    </span>
                    <span>
                      <strong>Correct:</strong>{" "}
                      <span className="text-emerald-700 font-semibold">
                        {a.question.correctAnswers.join(", ")}
                      </span>
                    </span>
                    <span className="text-slate-400">
                      Attempted {new Date(a.attemptedAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
