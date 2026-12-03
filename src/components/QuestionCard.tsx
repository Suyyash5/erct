"use client";

import React, { useState } from "react";
import {
  Bookmark,
  Flag,
  CheckSquare,
  CircleDot,
  StickyNote,
  FileText,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export interface OptionItem {
  label: string;
  text: string;
}

export interface CaseStudyInfo {
  id: string;
  caseNumber: number;
  title: string;
  description: string;
  difficulty: string | null;
  sourcePdf: string;
  sourcePage: number;
}

export interface SessionQuestionDTO {
  id: string;
  orderIndex: number;
  originalNumber: number;
  caseOrder: number | null;
  questionType: "MCSA" | "MCMA" | string;
  statement: string;
  maxMarks: number;
  subject: { id: string; slug: string; name: string; colorHex: string };
  caseStudy: CaseStudyInfo | null;
  sourcePdf: string;
  sourcePage: number;
  difficulty: string | null;
  options: OptionItem[];
  selectedOptions: string[];
  isMarkedForReview: boolean;
  isVisited: boolean;
  isBookmarked: boolean;
  note: string;
  // Present only after submission
  correctAnswers?: string[];
  explanation?: string | null;
  hint?: string | null;
  marksAwarded?: number;
  outcome?: string;
}

export function QuestionCard({
  question,
  displayNumber,
  totalCount,
  onSelectChange,
  onToggleBookmark,
  onToggleMarkForReview,
  onSaveNote,
  showInlineCaseContext = false,
}: {
  question: SessionQuestionDTO;
  displayNumber: number;
  totalCount: number;
  onSelectChange: (nextSelected: string[]) => void;
  onToggleBookmark: () => void;
  onToggleMarkForReview: () => void;
  onSaveNote: (note: string) => Promise<void>;
  showInlineCaseContext?: boolean;
}) {
  const [noteOpen, setNoteOpen] = useState(Boolean(question.note));
  const [noteDraft, setNoteDraft] = useState(question.note || "");
  const [savingNote, setSavingNote] = useState(false);
  const [caseExpanded, setCaseExpanded] = useState(true);

  const isMcma = question.questionType === "MCMA";

  const handleOptionClick = (label: string) => {
    if (!isMcma) {
      // MCSA: single select only
      onSelectChange([label]);
      return;
    }
    // MCMA: toggle individual option
    const exists = question.selectedOptions.includes(label);
    const next = exists
      ? question.selectedOptions.filter((l) => l !== label)
      : [...question.selectedOptions, label].sort();
    onSelectChange(next);
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      await onSaveNote(noteDraft);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header bar */}
      <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-slate-900 text-white">
            Q{displayNumber} of {totalCount}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${
              isMcma
                ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                : "bg-sky-50 text-sky-700 border border-sky-200"
            }`}
          >
            {isMcma ? (
              <CheckSquare className="h-3.5 w-3.5" />
            ) : (
              <CircleDot className="h-3.5 w-3.5" />
            )}
            {isMcma ? "MCMA (Multiple Answers)" : "MCSA (Single Answer)"}
          </span>
          <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {question.maxMarks} {question.maxMarks === 1 ? "Mark" : "Marks"}
          </span>
          <span className="text-xs text-slate-500 hidden sm:inline">
            {question.subject.name}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMarkForReview}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              question.isMarkedForReview
                ? "bg-violet-50 text-violet-700 border-violet-300"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {question.isMarkedForReview ? "Marked for Review" : "Mark for Review"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              question.isBookmarked
                ? "bg-amber-50 text-amber-700 border-amber-300"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
            title="Bookmark question"
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${question.isBookmarked ? "fill-amber-500 text-amber-500" : ""}`}
            />
            <span className="hidden sm:inline">
              {question.isBookmarked ? "Bookmarked" : "Bookmark"}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Case Study Context when rendered outside split-pane */}
      {showInlineCaseContext && question.caseStudy && (
        <div className="border-b border-slate-200 bg-blue-50/50">
          <button
            type="button"
            onClick={() => setCaseExpanded((v) => !v)}
            className="w-full px-5 py-2.5 flex items-center justify-between text-left cursor-pointer hover:bg-blue-50/80 transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
                Case {String(question.caseStudy.caseNumber).padStart(2, "0")}:{" "}
                {question.caseStudy.title}
              </span>
              {question.caseStudy.difficulty && (
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-blue-100 text-blue-800">
                  {question.caseStudy.difficulty}
                </span>
              )}
            </div>
            {caseExpanded ? (
              <ChevronUp className="h-4 w-4 text-blue-700" />
            ) : (
              <ChevronDown className="h-4 w-4 text-blue-700" />
            )}
          </button>
          {caseExpanded && (
            <div className="px-5 pb-4 text-sm text-slate-700 leading-relaxed">
              {question.caseStudy.description}
            </div>
          )}
        </div>
      )}

      {/* MCMA Instruction Banner */}
      {isMcma && (
        <div className="px-5 py-2.5 bg-indigo-50/70 border-b border-indigo-100 flex items-start gap-2 text-xs text-indigo-900">
          <AlertCircle className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Select ALL applicable correct options.</span>{" "}
            <span className="text-indigo-700">
              Partial marks are awarded for correct subsets; selecting any incorrect option yields 0 marks.
            </span>
          </div>
        </div>
      )}

      {/* Question Body */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="text-base sm:text-[17px] font-medium text-slate-900 leading-relaxed">
          {question.statement}
        </div>

        {/* Options */}
        <div className="space-y-2.5">
          {question.options.map((opt) => {
            const selected = question.selectedOptions.includes(opt.label);
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => handleOptionClick(opt.label)}
                className={`w-full text-left flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? isMcma
                      ? "bg-indigo-50/80 border-indigo-500 ring-1 ring-indigo-500"
                      : "bg-blue-50/80 border-blue-600 ring-1 ring-blue-600"
                    : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60"
                }`}
              >
                <div className="pt-0.5 shrink-0">
                  {isMcma ? (
                    <div
                      className={`h-5 w-5 rounded flex items-center justify-center border text-xs font-bold transition-colors ${
                        selected
                          ? "bg-indigo-600 border-indigo-600 text-white"
                          : "border-slate-300 bg-white text-transparent"
                      }`}
                    >
                      ✓
                    </div>
                  ) : (
                    <div
                      className={`h-5 w-5 rounded-full flex items-center justify-center border transition-colors ${
                        selected
                          ? "border-blue-600 bg-blue-600"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {selected && <div className="h-2 w-2 rounded-full bg-white" />}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 text-sm sm:text-[15px] leading-relaxed text-slate-800">
                  {opt.label !== opt.text && (
                    <span className="font-bold text-slate-900 mr-2">{opt.label}.</span>
                  )}
                  <span>{opt.text}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer metadata & personal notes */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <FileText className="h-3.5 w-3.5" />
            <span>
              Source: {question.sourcePdf} (p.{question.sourcePage}, #{question.originalNumber})
            </span>
          </div>

          <button
            type="button"
            onClick={() => setNoteOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>{noteOpen ? "Hide Note" : question.note ? "Edit Note" : "Add Personal Note"}</span>
          </button>
        </div>

        {noteOpen && (
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-2">
            <textarea
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write your revision note or formula reminder for this question..."
              className="w-full text-xs bg-white rounded-md border border-slate-300 p-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingNote}
                onClick={handleSaveNote}
                className="px-3 py-1 rounded-md text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {savingNote ? "Saving..." : "Save Note"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
