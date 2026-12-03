"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Flag,
  Send,
  BookOpenText,
  CheckCircle2,
  X,
} from "lucide-react";
import { QuestionCard, SessionQuestionDTO } from "./QuestionCard";
import { SessionMetaDTO, SessionResults } from "./SessionResults";

function formatClock(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function SessionRunner({ sessionId }: { sessionId: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [session, setSession] = useState<SessionMetaDTO | null>(null);
  const [questions, setQuestions] = useState<SessionQuestionDTO[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingIndicator, setSavingIndicator] = useState(false);

  const autoSubmittedRef = useRef(false);
  const elapsedRef = useRef(0);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load session.");
        return;
      }
      setSession(data.session);
      setQuestions(data.questions || []);
      setElapsedSeconds(data.session.timeSpentSeconds || 0);
      elapsedRef.current = data.session.timeSpentSeconds || 0;

      if (data.session.isTimed && data.session.endsAt && data.session.status === "IN_PROGRESS") {
        const rem = Math.max(
          0,
          Math.floor((new Date(data.session.endsAt).getTime() - Date.now()) / 1000)
        );
        setRemainingSeconds(rem);
      }
    } catch {
      setError("Network error while loading session.");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/sessions/${sessionId}`, { cache: "no-store" })
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setError(data.error || "Unable to load session.");
          return;
        }
        setSession(data.session);
        setQuestions(data.questions || []);
        setElapsedSeconds(data.session.timeSpentSeconds || 0);
        elapsedRef.current = data.session.timeSpentSeconds || 0;

        if (data.session.isTimed && data.session.endsAt && data.session.status === "IN_PROGRESS") {
          const rem = Math.max(
            0,
            Math.floor((new Date(data.session.endsAt).getTime() - Date.now()) / 1000)
          );
          setRemainingSeconds(rem);
        }
      })
      .catch(() => {
        if (active) setError("Network error while loading session.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleSubmitSession = useCallback(
    async (isAuto = false) => {
      if (submitting) return;
      if (isAuto && autoSubmittedRef.current) return;
      if (isAuto) autoSubmittedRef.current = true;
      setSubmitting(true);
      try {
        const res = await fetch(`/api/sessions/${sessionId}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timeSpentSeconds: elapsedRef.current }),
        });
        if (res.ok) {
          setShowConfirmModal(false);
          await loadSession();
        }
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId, submitting, loadSession]
  );

  // Timer & Elapsed tracker
  useEffect(() => {
    if (!session || session.status !== "IN_PROGRESS") return;

    const timer = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);

      if (session.isTimed && session.endsAt) {
        const rem = Math.max(
          0,
          Math.floor((new Date(session.endsAt).getTime() - Date.now()) / 1000)
        );
        setRemainingSeconds(rem);
        if (rem <= 0 && !autoSubmittedRef.current) {
          handleSubmitSession(true);
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [session, handleSubmitSession]);

  const patchResponse = useCallback(
    async (
      questionId: string,
      patch: {
        selectedOptions?: string[];
        isMarkedForReview?: boolean;
        isVisited?: boolean;
      }
    ) => {
      setSavingIndicator(true);
      try {
        await fetch(`/api/sessions/${sessionId}/response`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId,
            ...patch,
            timeSpentSeconds: elapsedRef.current,
          }),
        });
      } finally {
        setSavingIndicator(false);
      }
    },
    [sessionId]
  );

  const goToIndex = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= questions.length) return;
      setCurrentIdx(idx);
      const target = questions[idx];
      if (target && !target.isVisited) {
        setQuestions((prev) =>
          prev.map((q, i) => (i === idx ? { ...q, isVisited: true } : q))
        );
        patchResponse(target.id, { isVisited: true });
      }
    },
    [questions, patchResponse]
  );

  const currentQuestion = questions[currentIdx];

  const handleSelectChange = (nextSelected: string[]) => {
    if (!currentQuestion) return;
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === currentQuestion.id
          ? { ...q, selectedOptions: nextSelected, isVisited: true }
          : q
      )
    );
    patchResponse(currentQuestion.id, {
      selectedOptions: nextSelected,
      isVisited: true,
    });
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    handleSelectChange([]);
  };

  const handleToggleMarkForReview = (advance = false) => {
    if (!currentQuestion) return;
    const nextVal = advance ? true : !currentQuestion.isMarkedForReview;
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === currentQuestion.id
          ? { ...q, isMarkedForReview: nextVal, isVisited: true }
          : q
      )
    );
    patchResponse(currentQuestion.id, {
      isMarkedForReview: nextVal,
      isVisited: true,
    });
    if (advance && currentIdx < questions.length - 1) {
      goToIndex(currentIdx + 1);
    }
  };

  const handleToggleBookmark = async (questionId: string) => {
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId }),
    });
    if (res.ok) {
      const data = await res.json();
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, isBookmarked: data.isBookmarked } : q))
      );
    }
  };

  const handleSaveNote = async (questionId: string, note: string) => {
    const res = await fetch("/api/notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, note }),
    });
    if (res.ok) {
      setQuestions((prev) => prev.map((q) => (q.id === questionId ? { ...q, note } : q)));
    }
  };

  // Group questions by CaseStudy for Exam/Case navigation
  const caseGroups = useMemo(() => {
    const groups: Array<{
      caseNumber: number;
      title: string;
      description: string;
      difficulty: string | null;
      indices: number[];
    }> = [];
    const byNum = new Map<number, number>();
    questions.forEach((q, idx) => {
      if (!q.caseStudy) return;
      const cnum = q.caseStudy.caseNumber;
      if (!byNum.has(cnum)) {
        byNum.set(cnum, groups.length);
        groups.push({
          caseNumber: cnum,
          title: q.caseStudy.title,
          description: q.caseStudy.description,
          difficulty: q.caseStudy.difficulty,
          indices: [idx],
        });
      } else {
        groups[byNum.get(cnum)!].indices.push(idx);
      }
    });
    return groups;
  }, [questions]);

  const attemptedCount = questions.filter((q) => q.selectedOptions.length > 0).length;
  const unattemptedCount = questions.length - attemptedCount;
  const markedCount = questions.filter((q) => q.isMarkedForReview).length;

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Loading assessment session...
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="bg-rose-50 rounded-xl border border-rose-200 p-6 text-sm text-rose-700">
        {error || "Session not found."}
      </div>
    );
  }

  if (session.status === "SUBMITTED") {
    return (
      <SessionResults
        session={session}
        questions={questions}
        onToggleBookmark={handleToggleBookmark}
      />
    );
  }

  const isCaseSplitView =
    (session.mode === "CASE_STUDY" || session.mode === "FULL_EXAM") &&
    Boolean(currentQuestion?.caseStudy);

  const showFiveMinWarning =
    session.isTimed && remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 300;

  return (
    <div className="space-y-4">
      {/* Top Sticky Assessment Control Bar */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
              {session.mode === "FULL_EXAM"
                ? "Full ERCT Simulation"
                : session.mode === "CASE_STUDY"
                  ? "Case Study Practice"
                  : "Practice Session"}
            </span>
            {savingIndicator && (
              <span className="text-[11px] text-slate-400">Saving...</span>
            )}
          </div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            {session.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {session.isTimed && remainingSeconds !== null ? (
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-mono font-bold border ${
                remainingSeconds <= 300
                  ? "bg-rose-50 text-rose-700 border-rose-300 animate-pulse"
                  : "bg-slate-900 text-white border-slate-900"
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatClock(remainingSeconds)}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
              <Clock className="h-3.5 w-3.5" />
              <span>Untimed ({formatClock(elapsedSeconds)})</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {session.mode === "CASE_STUDY"
              ? "Submit Case"
              : session.mode === "FULL_EXAM"
                ? "Submit Examination"
                : "Submit Practice"}
          </button>
        </div>
      </div>

      {/* 5-Minute Warning Banner */}
      {showFiveMinWarning && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-medium">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
          <span>
            Warning: Less than 5 minutes remaining ({formatClock(remainingSeconds!)}). Your
            examination will submit automatically when the timer reaches 00:00.
          </span>
        </div>
      )}

      {/* Case Switcher Tabs for Full Exam */}
      {session.mode === "FULL_EXAM" && caseGroups.length > 1 && (
        <div className="bg-white rounded-xl border border-slate-200 p-2 flex items-center gap-1.5 overflow-x-auto">
          {caseGroups.map((cg, idx) => {
            const isCurrentCase = currentQuestion?.caseStudy?.caseNumber === cg.caseNumber;
            const answeredInCase = cg.indices.filter(
              (qi) => questions[qi]?.selectedOptions.length > 0
            ).length;
            return (
              <button
                key={cg.caseNumber}
                type="button"
                onClick={() => goToIndex(cg.indices[0])}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isCurrentCase
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <span>Case {idx + 1}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded ${
                    isCurrentCase
                      ? "bg-blue-600 text-white"
                      : "bg-white text-slate-600"
                  }`}
                >
                  {answeredInCase}/{cg.indices.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left/Top Case Panel when in Case Study or Full Exam */}
        {isCaseSplitView && currentQuestion?.caseStudy && (
          <div className="xl:col-span-4 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden xl:sticky xl:top-20">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpenText className="h-4 w-4 text-blue-300 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider truncate">
                  Case {String(currentQuestion.caseStudy.caseNumber).padStart(2, "0")}
                </span>
              </div>
              {currentQuestion.caseStudy.difficulty && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-600 text-white">
                  {currentQuestion.caseStudy.difficulty}
                </span>
              )}
            </div>
            <div className="p-4 sm:p-5 space-y-3 max-h-[380px] xl:max-h-[calc(100vh-12rem)] overflow-y-auto">
              <div className="text-xs font-semibold text-blue-700">
                {currentQuestion.subject.name}
              </div>
              <h3 className="text-base font-bold text-slate-900 leading-snug">
                {currentQuestion.caseStudy.title}
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {currentQuestion.caseStudy.description}
              </p>
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                Source: {currentQuestion.caseStudy.sourcePdf} (Page{" "}
                {currentQuestion.caseStudy.sourcePage})
              </div>
            </div>
          </div>
        )}

        {/* Center Question Card & Controls */}
        <div
          className={`${
            isCaseSplitView ? "xl:col-span-5" : "xl:col-span-8"
          } space-y-4`}
        >
          {currentQuestion && (
            <QuestionCard
              question={currentQuestion}
              displayNumber={currentIdx + 1}
              totalCount={questions.length}
              onSelectChange={handleSelectChange}
              onToggleBookmark={() => handleToggleBookmark(currentQuestion.id)}
              onToggleMarkForReview={() => handleToggleMarkForReview(false)}
              onSaveNote={(note) => handleSaveNote(currentQuestion.id, note)}
              showInlineCaseContext={!isCaseSplitView}
            />
          )}

          {/* Action Navigation Footer */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => goToIndex(currentIdx - 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              <button
                type="button"
                disabled={!currentQuestion || currentQuestion.selectedOptions.length === 0}
                onClick={handleClearResponse}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Response
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleMarkForReview(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100 cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                Mark & Next
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goToIndex(currentIdx + 1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finish & Submit
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Question Palette */}
        <div
          className={`${
            isCaseSplitView ? "xl:col-span-3" : "xl:col-span-4"
          } bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-4 xl:sticky xl:top-20`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Question Palette
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              {attemptedCount}/{questions.length} Answered
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-emerald-600 inline-block" />
              Answered ({attemptedCount})
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-violet-600 inline-block" />
              Review ({markedCount})
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-amber-100 border border-amber-400 inline-block" />
              Visited
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-slate-100 border border-slate-300 inline-block" />
              Not Visited
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto pr-1 space-y-3">
            {session.mode === "FULL_EXAM" && caseGroups.length > 0 ? (
              caseGroups.map((cg, gIdx) => (
                <div key={cg.caseNumber} className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Case {gIdx + 1} (Case #{String(cg.caseNumber).padStart(2, "0")})
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {cg.indices.map((idx) => {
                      const q = questions[idx];
                      const isCurrent = idx === currentIdx;
                      const isAnswered = q.selectedOptions.length > 0;
                      let btnClass =
                        "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200";
                      if (q.isMarkedForReview) {
                        btnClass = "bg-violet-600 text-white border-violet-600";
                      } else if (isAnswered) {
                        btnClass = "bg-emerald-600 text-white border-emerald-600";
                      } else if (q.isVisited) {
                        btnClass = "bg-amber-50 text-amber-900 border-amber-300";
                      }
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => goToIndex(idx)}
                          className={`relative h-8 rounded-md text-xs font-semibold border transition-all cursor-pointer ${btnClass} ${
                            isCurrent ? "ring-2 ring-blue-600 ring-offset-1" : ""
                          }`}
                        >
                          {idx + 1}
                          {q.isMarkedForReview && isAnswered && (
                            <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 border border-white" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = q.selectedOptions.length > 0;
                  let btnClass =
                    "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200";
                  if (q.isMarkedForReview) {
                    btnClass = "bg-violet-600 text-white border-violet-600";
                  } else if (isAnswered) {
                    btnClass = "bg-emerald-600 text-white border-emerald-600";
                  } else if (q.isVisited) {
                    btnClass = "bg-amber-50 text-amber-900 border-amber-300";
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToIndex(idx)}
                      className={`relative h-9 rounded-md text-xs font-semibold border transition-all cursor-pointer ${btnClass} ${
                        isCurrent ? "ring-2 ring-blue-600 ring-offset-1" : ""
                      }`}
                    >
                      {idx + 1}
                      {q.isMarkedForReview && isAnswered && (
                        <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 border border-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pre-Submission Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Confirm Submission</h3>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600">
                Once submitted, your answers will be scored under ERCT rules (with MCMA partial
                marking and zero negative marking) and answer keys will be revealed.
              </p>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Total Questions</div>
                  <div className="text-lg font-bold text-slate-900">{questions.length}</div>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                  <div className="text-xs text-emerald-700">Attempted</div>
                  <div className="text-lg font-bold text-emerald-900">{attemptedCount}</div>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="text-xs text-amber-700">Unattempted</div>
                  <div className="text-lg font-bold text-amber-900">{unattemptedCount}</div>
                </div>
                <div className="p-3 rounded-lg bg-violet-50 border border-violet-200">
                  <div className="text-xs text-violet-700">Marked for Review</div>
                  <div className="text-lg font-bold text-violet-900">{markedCount}</div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Continue Attempting
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitSession(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Scoring..." : "Confirm & Submit"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
