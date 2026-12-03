import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

function isWorkerdRuntime(): boolean {
  return (
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== "undefined" ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers")
  );
}

export async function GET() {
  try {
    await requireAdmin();
    const batches = await prisma.pdfImportBatch.findMany({
      orderBy: { createdAt: "desc" },
      include: { importedBy: { select: { name: true, email: true } } },
    });
    return NextResponse.json({ batches });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to load import history." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let tempPath: string | null = null;
  let unlinkFile: ((p: string) => Promise<void>) | null = null;
  try {
    const admin = await requireAdmin();

    if (isWorkerdRuntime()) {
      return NextResponse.json(
        {
          error:
            "PDF CLI extraction via Python is unavailable in the Cloudflare Workers runtime. Import PDFs locally and sync to D1.",
        },
        { status: 501 }
      );
    }

    const [fs, os, path, { execFile }, { promisify }] = await Promise.all([
      import("fs/promises"),
      import("os"),
      import("path"),
      import("child_process"),
      import("util"),
    ]);
    unlinkFile = fs.unlink;
    const execFileAsync = promisify(execFile);

    const formData = await req.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") || "commit"); // "preview" | "commit"

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "PDF file is required." }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ error: "Only .pdf files are supported." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const safeName = path.basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
    tempPath = path.join(os.tmpdir(), `erct_import_${Date.now()}_${safeName}`);
    await fs.writeFile(tempPath, buffer);

    const scriptPath = path.resolve(process.cwd(), "scripts", "pdf_importer.py");
    const { stdout } = await execFileAsync("python", [scriptPath, tempPath], {
      maxBuffer: 20 * 1024 * 1024,
    });

    const extracted = JSON.parse(stdout) as {
      filename: string;
      pageCount: number;
      cases: Array<{
        caseNumber: number;
        subjectSlug: string;
        difficulty: string;
        title: string;
        description: string;
        sourcePage: number;
      }>;
      questions: Array<{
        originalNumber: number;
        subjectSlug: string;
        caseNumber: number | null;
        questionType: "MCSA" | "MCMA";
        statement: string;
        options: Array<{ label: string; text: string }>;
        answers: string[];
        hint: string | null;
        explanation: string | null;
        difficulty: string | null;
        sourcePage: number;
        needsReview: boolean;
        reviewNotes: string | null;
        contentHash: string;
      }>;
      totalExtracted: number;
      flaggedCount: number;
    };

    if (mode === "preview") {
      return NextResponse.json({ preview: extracted });
    }

    const subjects = await prisma.subject.findMany();
    const subjectBySlug = new Map(subjects.map((s) => [s.slug, s.id]));
    const fallbackSubjectId = subjectBySlug.get("scenario-based-case-studies") || subjects[0]?.id;

    let inserted = 0;
    let duplicatesSkipped = 0;
    const caseIdByNumber = new Map<number, string>();

    for (const c of extracted.cases) {
      const subjectId = subjectBySlug.get(c.subjectSlug) || fallbackSubjectId;
      if (!subjectId) continue;
      const savedCase = await prisma.caseStudy.upsert({
        where: { caseNumber: c.caseNumber },
        update: {},
        create: {
          caseNumber: c.caseNumber,
          title: c.title,
          description: c.description,
          difficulty: c.difficulty,
          subjectId,
          sourcePdf: safeName,
          sourcePage: c.sourcePage,
        },
      });
      caseIdByNumber.set(c.caseNumber, savedCase.id);
    }

    for (const q of extracted.questions) {
      const subjectId = subjectBySlug.get(q.subjectSlug) || fallbackSubjectId;
      if (!subjectId) continue;

      const norm = q.statement.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
      const optsNorm = q.options.map((o) => o.text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()).join("|");
      const contentHash = crypto.createHash("sha256").update(`${norm}::${optsNorm}`).digest("hex");

      const ref = { pdf: safeName, page: q.sourcePage, originalNumber: q.originalNumber };
      const existing = await prisma.question.findUnique({ where: { contentHash } });

      if (existing) {
        const refs = JSON.parse(existing.sourceRefsJson || "[]") as Array<{
          pdf: string;
          page: number;
          originalNumber: number;
        }>;
        if (!refs.some((r) => r.pdf === ref.pdf && r.originalNumber === ref.originalNumber)) {
          refs.push(ref);
          await prisma.question.update({
            where: { id: existing.id },
            data: { sourceRefsJson: JSON.stringify(refs) },
          });
        }
        duplicatesSkipped++;
        continue;
      }

      await prisma.question.create({
        data: {
          subjectId,
          caseId: q.caseNumber ? caseIdByNumber.get(q.caseNumber) ?? null : null,
          originalNumber: q.originalNumber,
          questionType: q.questionType,
          statement: q.statement,
          hint: q.hint,
          explanation: q.explanation,
          difficulty: q.difficulty,
          sourcePdf: safeName,
          sourcePage: q.sourcePage,
          sourceRefsJson: JSON.stringify([ref]),
          needsReview: q.needsReview,
          reviewNotes: q.reviewNotes,
          contentHash,
          options: {
            create: q.options.map((o, idx) => ({
              label: o.label,
              text: o.text,
              orderIndex: idx,
            })),
          },
          answerKeys: {
            create: q.answers.map((label) => ({ optionLabel: label })),
          },
        },
      });
      inserted++;
    }

    const batch = await prisma.pdfImportBatch.create({
      data: {
        filename: safeName,
        totalExtracted: extracted.totalExtracted,
        flaggedCount: extracted.flaggedCount,
        duplicatesSkipped,
        status: extracted.flaggedCount > 0 ? "NEEDS_REVIEW" : "COMPLETED",
        importedById: admin.id,
        summaryJson: JSON.stringify({
          pageCount: extracted.pageCount,
          inserted,
          casesDetected: extracted.cases.length,
        }),
      },
    });

    return NextResponse.json({
      batch,
      inserted,
      duplicatesSkipped,
      flaggedCount: extracted.flaggedCount,
      totalExtracted: extracted.totalExtracted,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }
    console.error("PDF import error:", err);
    return NextResponse.json({ error: "Failed to process PDF file." }, { status: 500 });
  } finally {
    if (tempPath && unlinkFile) {
      await unlinkFile(tempPath).catch(() => {});
    }
  }
}
