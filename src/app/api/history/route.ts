import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const outcomeFilter = url.searchParams.get("outcome") || "ALL";
    const subjectSlug = url.searchParams.get("subject") || "ALL";

    const attempts = await prisma.attemptHistory.findMany({
      where: { userId: user.id },
      orderBy: { attemptedAt: "desc" },
      include: {
        session: { select: { id: true, title: true, mode: true } },
        question: {
          include: {
            subject: { select: { id: true, slug: true, name: true, colorHex: true } },
            caseStudy: { select: { id: true, caseNumber: true, title: true } },
            options: { orderBy: { orderIndex: "asc" } },
            answerKeys: true,
          },
        },
      },
    });

    const notes = await prisma.questionNote.findMany({ where: { userId: user.id } });
    const noteMap = new Map(notes.map((n) => [n.questionId, n.note]));
    const bookmarks = await prisma.bookmark.findMany({ where: { userId: user.id } });
    const bookmarkSet = new Set(bookmarks.map((b) => b.questionId));

    const filtered = attempts.filter((a) => {
      if (outcomeFilter !== "ALL" && a.outcome !== outcomeFilter) return false;
      if (subjectSlug !== "ALL" && a.question.subject.slug !== subjectSlug) return false;
      return true;
    });

    return NextResponse.json({
      attempts: filtered.map((a) => ({
        id: a.id,
        attemptedAt: a.attemptedAt,
        selectedOptions: JSON.parse(a.selectedOptionsJson) as string[],
        marksAwarded: a.marksAwarded,
        maxMarks: a.maxMarks,
        outcome: a.outcome,
        session: a.session,
        isBookmarked: bookmarkSet.has(a.questionId),
        note: noteMap.get(a.questionId) ?? "",
        question: {
          id: a.question.id,
          originalNumber: a.question.originalNumber,
          questionType: a.question.questionType,
          statement: a.question.statement,
          subject: a.question.subject,
          caseStudy: a.question.caseStudy,
          sourcePdf: a.question.sourcePdf,
          sourcePage: a.question.sourcePage,
          options: a.question.options,
          correctAnswers: a.question.answerKeys.map((ak) => ak.optionLabel),
          explanation: a.question.explanation,
          hint: a.question.hint,
        },
      })),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load attempt history." }, { status: 500 });
  }
}
