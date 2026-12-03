import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await requireUser();
    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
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

    const notes = await prisma.questionNote.findMany({
      where: { userId: user.id },
    });
    const noteMap = new Map(notes.map((n) => [n.questionId, n.note]));

    const attempts = await prisma.attemptHistory.findMany({
      where: { userId: user.id, questionId: { in: bookmarks.map((b) => b.questionId) } },
      orderBy: { attemptedAt: "desc" },
    });
    const latestAttemptMap = new Map<string, { outcome: string; attemptedAt: Date }>();
    for (const a of attempts) {
      if (!latestAttemptMap.has(a.questionId)) {
        latestAttemptMap.set(a.questionId, { outcome: a.outcome, attemptedAt: a.attemptedAt });
      }
    }

    return NextResponse.json({
      bookmarks: bookmarks.map((b) => ({
        id: b.id,
        createdAt: b.createdAt,
        note: noteMap.get(b.questionId) ?? "",
        latestAttempt: latestAttemptMap.get(b.questionId) ?? null,
        question: {
          id: b.question.id,
          originalNumber: b.question.originalNumber,
          questionType: b.question.questionType,
          statement: b.question.statement,
          subject: b.question.subject,
          caseStudy: b.question.caseStudy,
          sourcePdf: b.question.sourcePdf,
          sourcePage: b.question.sourcePage,
          options: b.question.options,
          correctAnswers: b.question.answerKeys.map((ak) => ak.optionLabel),
          explanation: b.question.explanation,
          hint: b.question.hint,
        },
      })),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load bookmarks." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const questionId = String(body.questionId || "");
    if (!questionId) {
      return NextResponse.json({ error: "questionId is required." }, { status: 400 });
    }

    const existing = await prisma.bookmark.findUnique({
      where: { userId_questionId: { userId: user.id, questionId } },
    });

    if (existing) {
      await prisma.bookmark.delete({ where: { id: existing.id } });
      return NextResponse.json({ isBookmarked: false });
    }

    await prisma.bookmark.create({
      data: { userId: user.id, questionId },
    });
    return NextResponse.json({ isBookmarked: true });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to toggle bookmark." }, { status: 500 });
  }
}
