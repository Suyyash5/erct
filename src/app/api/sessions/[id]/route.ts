import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ensureSessionTimerChecked, SessionQuestionItem } from "@/lib/session-engine";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const checked = await ensureSessionTimerChecked(id);
    if (!checked || checked.userId !== user.id) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const isSubmitted = checked.status === "SUBMITTED";
    const items = JSON.parse(checked.sessionQuestionsJson) as SessionQuestionItem[];
    const questionIds = items.map((i) => i.questionId);

    const [questions, responses, bookmarks, notes] = await Promise.all([
      prisma.question.findMany({
        where: { id: { in: questionIds } },
        include: {
          subject: { select: { id: true, slug: true, name: true, colorHex: true } },
          caseStudy: {
            select: {
              id: true,
              caseNumber: true,
              title: true,
              description: true,
              difficulty: true,
              sourcePdf: true,
              sourcePage: true,
            },
          },
          options: { orderBy: { orderIndex: "asc" } },
          answerKeys: isSubmitted,
        },
      }),
      prisma.studentResponse.findMany({
        where: { sessionId: checked.id },
      }),
      prisma.bookmark.findMany({
        where: { userId: user.id, questionId: { in: questionIds } },
        select: { questionId: true },
      }),
      prisma.questionNote.findMany({
        where: { userId: user.id, questionId: { in: questionIds } },
        select: { questionId: true, note: true },
      }),
    ]);

    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const responseMap = new Map(responses.map((r) => [r.questionId, r]));
    const bookmarkSet = new Set(bookmarks.map((b) => b.questionId));
    const noteMap = new Map(notes.map((n) => [n.questionId, n.note]));

    const orderedQuestions = items
      .map((item) => {
        const q = questionMap.get(item.questionId);
        if (!q) return null;
        const resp = responseMap.get(q.id);
        const selectedOptions = resp
          ? (JSON.parse(resp.selectedOptionsJson) as string[])
          : [];

        // Strictly withhold answerKeys, explanation, and hint until submitted
        return {
          id: q.id,
          orderIndex: item.orderIndex,
          originalNumber: q.originalNumber,
          caseOrder: q.caseOrder,
          questionType: q.questionType,
          statement: q.statement,
          maxMarks: item.maxMarks,
          subject: q.subject,
          caseStudy: q.caseStudy,
          sourcePdf: q.sourcePdf,
          sourcePage: q.sourcePage,
          difficulty: q.difficulty,
          options: q.options.map((o) => ({ label: o.label, text: o.text })),
          selectedOptions,
          isMarkedForReview: resp?.isMarkedForReview ?? false,
          isVisited: resp?.isVisited ?? false,
          isBookmarked: bookmarkSet.has(q.id),
          note: noteMap.get(q.id) ?? "",
          ...(isSubmitted
            ? {
                correctAnswers: q.answerKeys.map((ak) => ak.optionLabel),
                explanation: q.explanation,
                hint: q.hint,
                marksAwarded: resp?.marksAwarded ?? 0,
                outcome: resp?.outcome ?? "UNATTEMPTED",
              }
            : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return NextResponse.json({
      session: {
        id: checked.id,
        mode: checked.mode,
        title: checked.title,
        status: checked.status,
        isTimed: checked.isTimed,
        durationSeconds: checked.durationSeconds,
        startedAt: checked.startedAt,
        endsAt: checked.endsAt,
        submittedAt: checked.submittedAt,
        totalQuestions: checked.totalQuestions,
        maxMarks: checked.maxMarks,
        obtainedMarks: checked.obtainedMarks,
        correctCount: checked.correctCount,
        partialCount: checked.partialCount,
        incorrectCount: checked.incorrectCount,
        unattemptedCount: checked.unattemptedCount,
        timeSpentSeconds: checked.timeSpentSeconds,
      },
      questions: orderedQuestions,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    console.error("Session GET error:", err);
    return NextResponse.json({ error: "Failed to load session." }, { status: 500 });
  }
}
