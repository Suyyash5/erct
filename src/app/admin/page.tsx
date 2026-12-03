"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Search,
  Upload,
  FileText,
  Edit3,
  AlertTriangle,
  CheckCircle2,
  X,
  Save,
  LogIn,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

interface AdminQuestionDTO {
  id: string;
  originalNumber: number;
  questionType: "MCSA" | "MCMA";
  statement: string;
  explanation: string | null;
  hint: string | null;
  sourcePdf: string;
  sourcePage: number;
  maxMarks: number;
  isActive: boolean;
  needsReview: boolean;
  reviewNotes: string | null;
  subjectId: string;
  caseId: string | null;
  subject: { id: string; slug: string; name: string };
  caseStudy: { id: string; caseNumber: number; title: string } | null;
  options: Array<{ label: string; text: string }>;
  answers: string[];
  sourceRefs: Array<{ pdf: string; page: number; originalNumber: number }>;
}

interface SubjectOpt {
  id: string;
  slug: string;
  name: string;
}

interface CaseOpt {
  id: string;
  caseNumber: number;
  title: string;
}

interface ImportBatchDTO {
  id: string;
  filename: string;
  totalExtracted: number;
  flaggedCount: number;
  duplicatesSkipped: number;
  status: string;
  createdAt: string;
  summaryJson: string;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<"bank" | "import">("bank");

  const [questions, setQuestions] = useState<AdminQuestionDTO[]>([]);
  const [subjects, setSubjects] = useState<SubjectOpt[]>([]);
  const [cases, setCases] = useState<CaseOpt[]>([]);
  const [sourcePdfs, setSourcePdfs] = useState<Array<{ name: string; count: number }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [pdfFilter, setPdfFilter] = useState("ALL");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [loadingBank, setLoadingBank] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<AdminQuestionDTO | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // PDF Import state
  const [batches, setBatches] = useState<ImportBatchDTO[]>([]);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [previewData, setPreviewData] = useState<{
    filename: string;
    totalExtracted: number;
    flaggedCount: number;
    questions: Array<{
      originalNumber: number;
      questionType: string;
      statement: string;
      answers: string[];
      sourcePage: number;
      needsReview: boolean;
      reviewNotes: string | null;
    }>;
  } | null>(null);

  const loadQuestions = useCallback(async () => {
    if (!user || user.role !== "ADMIN") return;
    setLoadingBank(true);
    try {
      const qs = new URLSearchParams({
        subject: subjectFilter,
        type: typeFilter,
        sourcePdf: pdfFilter,
        needsReview: String(flaggedOnly),
        search,
        page: String(page),
        pageSize: "20",
      });
      const res = await fetch(`/api/admin/questions?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setQuestions(d.questions || []);
        setSubjects(d.subjects || []);
        setCases(d.cases || []);
        setSourcePdfs(d.sourcePdfs || []);
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
      }
    } finally {
      setLoadingBank(false);
    }
  }, [user, subjectFilter, typeFilter, pdfFilter, flaggedOnly, search, page]);

  const loadBatches = useCallback(async () => {
    if (!user || user.role !== "ADMIN") return;
    const res = await fetch("/api/admin/import-pdf", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setBatches(d.batches || []);
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    let active = true;
    const qs = new URLSearchParams({
      subject: subjectFilter,
      type: typeFilter,
      sourcePdf: pdfFilter,
      needsReview: String(flaggedOnly),
      search,
      page: String(page),
      pageSize: "20",
    });
    fetch(`/api/admin/questions?${qs.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setQuestions(d.questions || []);
        setSubjects(d.subjects || []);
        setCases(d.cases || []);
        setSourcePdfs(d.sourcePdfs || []);
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
      })
      .finally(() => {
        if (active) setLoadingBank(false);
      });
    return () => {
      active = false;
    };
  }, [user, subjectFilter, typeFilter, pdfFilter, flaggedOnly, search, page]);

  useEffect(() => {
    if (tab !== "import" || !user || user.role !== "ADMIN") return;
    let active = true;
    fetch("/api/admin/import-pdf", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setBatches(d.batches || []);
      });
    return () => {
      active = false;
    };
  }, [tab, user]);

  const saveQuestionEdit = async () => {
    if (!editing) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/questions/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statement: editing.statement,
          questionType: editing.questionType,
          subjectId: editing.subjectId,
          caseId: editing.caseId,
          maxMarks: Number(editing.maxMarks),
          isActive: editing.isActive,
          needsReview: editing.needsReview,
          reviewNotes: editing.reviewNotes,
          explanation: editing.explanation,
          hint: editing.hint,
          options: editing.options,
          answers: editing.answers,
        }),
      });
      if (res.ok) {
        setEditing(null);
        await loadQuestions();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleActiveQuick = async (q: AdminQuestionDTO) => {
    await fetch(`/api/admin/questions/${q.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !q.isActive }),
    });
    loadQuestions();
  };

  const runPdfImport = async (mode: "preview" | "commit") => {
    if (!pdfFile) return;
    setImporting(true);
    setImportMessage("");
    try {
      const fd = new FormData();
      fd.append("file", pdfFile);
      fd.append("mode", mode);
      const res = await fetch("/api/admin/import-pdf", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportMessage(data.error || "PDF processing failed.");
        return;
      }
      if (mode === "preview") {
        setPreviewData(data.preview);
        setImportMessage(
          `Extracted ${data.preview.totalExtracted} questions (${data.preview.flaggedCount} flagged for verification).`
        );
      } else {
        setPreviewData(null);
        setPdfFile(null);
        setImportMessage(
          `Import complete: ${data.inserted} inserted, ${data.duplicatesSkipped} duplicates skipped, ${data.flaggedCount} flagged.`
        );
        loadBatches();
        loadQuestions();
      }
    } finally {
      setImporting(false);
    }
  };

  if (!authLoading && (!user || user.role !== "ADMIN")) {
    return (
      <AppShell
        title="Admin Question Bank Management"
        subtitle="Restricted to ERCT administrators"
      >
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <ShieldCheck className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Administrator Access Required</h2>
          <p className="text-xs text-slate-500">
            Sign in with an Admin account to manage imported
            PDFs, verify answer keys, and edit question metadata.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white"
          >
            <LogIn className="h-3.5 w-3.5" />
            Go to Sign In
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Admin Question Bank & PDF Importer"
      subtitle="Verify extracted PDF questions, edit answer keys, assign cases, and manage imports"
    >
      <div className="space-y-5">
        {/* Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab("bank")}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "bank" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Question Bank ({total})
            </button>
            <button
              type="button"
              onClick={() => setTab("import")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "import" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              PDF Importer & Batches
            </button>
          </div>
          <span className="text-xs text-slate-500 px-2">
            No AI-generated questions permitted — all entries traced to source PDFs
          </span>
        </div>

        {tab === "bank" ? (
          <div className="space-y-4">
            {/* Filter bar */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search question statement..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <select
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value);
                  setPage(1);
                }}
                className="text-xs rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="ALL">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={pdfFilter}
                onChange={(e) => {
                  setPdfFilter(e.target.value);
                  setPage(1);
                }}
                className="text-xs rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="ALL">All Source PDFs</option>
                {sourcePdfs.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.count})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="flex-1 text-xs rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value="ALL">All Types</option>
                  <option value="MCSA">MCSA</option>
                  <option value="MCMA">MCMA</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={flaggedOnly}
                    onChange={(e) => {
                      setFlaggedOnly(e.target.checked);
                      setPage(1);
                    }}
                  />
                  Flagged
                </label>
              </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              {loadingBank ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading questions...</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {questions.map((q) => (
                    <div
                      key={q.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        !q.isActive ? "bg-slate-50 opacity-70" : ""
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">#{q.originalNumber}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                            {q.questionType}
                          </span>
                          <span className="font-medium text-blue-700">{q.subject.name}</span>
                          {q.caseStudy && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                              Case {String(q.caseStudy.caseNumber).padStart(2, "0")}
                            </span>
                          )}
                          {q.needsReview && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                              <AlertTriangle className="h-3 w-3" />
                              Needs Review
                            </span>
                          )}
                          <span className="text-emerald-700 font-bold">
                            Key: {q.answers.join(", ") || "MISSING"}
                          </span>
                        </div>

                        <p className="text-sm text-slate-900 font-medium">{q.statement}</p>

                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <FileText className="h-3 w-3" />
                          <span>
                            {q.sourcePdf} • Page {q.sourcePage} • {q.maxMarks} mark(s)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleActiveQuick(q)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            q.isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-600 border-slate-300"
                          }`}
                        >
                          {q.isActive ? "Active" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(JSON.parse(JSON.stringify(q)))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Pagination */}
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} questions)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* PDF Upload Box */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Import PDF Question Sheet (PyMuPDF + pdfplumber + OCR fallback)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Automatically parses subjects, case studies, MCQ/MSQ types, options A–D, answer
                  keys, and explanations. Uncertain extractions are flagged for manual verification
                  rather than silently guessed.
                </p>
              </div>

              {importMessage && (
                <div className="rounded-lg bg-blue-50 border border-blue-200 px-4 py-3 text-xs font-medium text-blue-900">
                  {importMessage}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200"
                />
                <button
                  type="button"
                  disabled={!pdfFile || importing}
                  onClick={() => runPdfImport("preview")}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  {importing ? "Extracting..." : "Preview Extraction"}
                </button>
                <button
                  type="button"
                  disabled={!pdfFile || importing}
                  onClick={() => runPdfImport("commit")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {importing ? "Importing..." : "Import Into Database"}
                </button>
              </div>

              {previewData && (
                <div className="border-t border-slate-200 pt-4 space-y-2 max-h-80 overflow-y-auto">
                  <div className="text-xs font-bold text-slate-700">
                    Preview ({previewData.totalExtracted} questions, {previewData.flaggedCount}{" "}
                    flagged)
                  </div>
                  {previewData.questions.slice(0, 25).map((pq, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-start justify-between gap-3"
                    >
                      <div>
                        <span className="font-bold">#{pq.originalNumber}</span> [{pq.questionType}]{" "}
                        {pq.statement}
                        {pq.needsReview && (
                          <div className="text-amber-700 font-semibold mt-0.5">
                            Flagged: {pq.reviewNotes}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 font-bold text-emerald-700">
                        Key: {pq.answers.join(",") || "—"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Import Batch History */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Import Audit History</h3>
              <div className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{b.filename}</div>
                      <div className="text-slate-500">
                        Extracted: {b.totalExtracted} • Flagged: {b.flaggedCount} • Duplicates
                        skipped: {b.duplicatesSkipped}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {b.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Edit Question Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">
                  {editing.sourcePdf} • Page {editing.sourcePage} • Original #{editing.originalNumber}
                </div>
                <h3 className="text-base font-bold text-slate-900">Edit Question & Answer Key</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                  <select
                    value={editing.subjectId}
                    onChange={(e) => setEditing({ ...editing, subjectId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Question Type</label>
                  <select
                    value={editing.questionType}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        questionType: e.target.value as "MCSA" | "MCMA",
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    <option value="MCSA">MCSA (Single)</option>
                    <option value="MCMA">MCMA (Multiple)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Marks</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={editing.maxMarks}
                    onChange={(e) =>
                      setEditing({ ...editing, maxMarks: Number(e.target.value) || 1 })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Case Assignment</label>
                <select
                  value={editing.caseId || ""}
                  onChange={(e) => setEditing({ ...editing, caseId: e.target.value || null })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                >
                  <option value="">Standalone (No Case)</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      Case {String(c.caseNumber).padStart(2, "0")}: {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Statement</label>
                <textarea
                  rows={3}
                  value={editing.statement}
                  onChange={(e) => setEditing({ ...editing, statement: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">
                  Options & Correct Answer Key(s)
                </label>
                {editing.options.map((opt, idx) => {
                  const checked = editing.answers.includes(opt.label);
                  return (
                    <div key={opt.label} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          let next: string[];
                          if (editing.questionType === "MCSA") {
                            next = [opt.label];
                          } else {
                            next = checked
                              ? editing.answers.filter((a) => a !== opt.label)
                              : [...editing.answers, opt.label].sort();
                          }
                          setEditing({ ...editing, answers: next });
                        }}
                        title="Mark as correct option"
                      />
                      <span className="font-bold w-5">{opt.label}.</span>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => {
                          const nextOpts = [...editing.options];
                          nextOpts[idx] = { ...opt, text: e.target.value };
                          setEditing({ ...editing, options: nextOpts });
                        }}
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hint</label>
                  <textarea
                    rows={2}
                    value={editing.hint || ""}
                    onChange={(e) => setEditing({ ...editing, hint: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Worked Explanation
                  </label>
                  <textarea
                    rows={2}
                    value={editing.explanation || ""}
                    onChange={(e) => setEditing({ ...editing, explanation: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 p-2"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editing.isActive}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  />
                  Active in Question Bank
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editing.needsReview}
                    onChange={(e) => setEditing({ ...editing, needsReview: e.target.checked })}
                  />
                  Flagged for Manual Review
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={saveQuestionEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
