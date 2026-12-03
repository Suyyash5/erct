import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();

    const papers = await prisma.examPaper.findMany({
      where: { isOfficialTemplate: true },
      orderBy: { createdAt: "desc" },
      include: {
        cases: {
          orderBy: { orderIndex: "asc" },
          include: {
            caseStudy: {
              include: {
                subject: { select: { id: true, slug: true, name: true, colorHex: true } },
              },
            },
          },
        },
        questions: {
          orderBy: { orderIndex: "asc" },
          include: {
            question: {
              select: { id: true, questionType: true, caseId: true, sourcePdf: true },
            },
          },
        },
      },
    });

    const statsByPaper = new Map<
      string,
      { status: string; bestScore: number; lastSessionId: string; attempts: number }
    >();

    if (user) {
      const sessions = await prisma.practiceSession.findMany({
        where: { userId: user.id, mode: "FULL_EXAM", paperId: { not: null } },
        orderBy: { startedAt: "desc" },
      });

      for (const s of sessions) {
        if (!s.paperId) continue;
        const completed = s.status === "SUBMITTED" || s.status === "EXPIRED";
        const existing = statsByPaper.get(s.paperId);
        if (!existing) {
          statsByPaper.set(s.paperId, {
            status: completed ? "COMPLETED" : "IN_PROGRESS",
            bestScore: completed ? s.obtainedMarks : 0,
            lastSessionId: s.id,
            attempts: 1,
          });
        } else {
          existing.attempts += 1;
          if (completed && s.obtainedMarks > existing.bestScore) {
            existing.bestScore = s.obtainedMarks;
          }
          if (completed && existing.status !== "COMPLETED") {
            existing.status = "COMPLETED";
          }
        }
      }
    }

    const result = papers.map((p) => {
      let configSourcePdf: string | null = null;
      try {
        const parsed = JSON.parse(p.configJson || "{}") as { sourcePdf?: string };
        configSourcePdf = parsed.sourcePdf ?? null;
      } catch {
        configSourcePdf = null;
      }

      const questionCountByCase = new Map<string, number>();
      const marksBreakdown = new Map<number, number>();
      let mcsaCount = 0;
      let mcmaCount = 0;

      for (const pq of p.questions) {
        if (pq.question.questionType === "MCSA") mcsaCount += 1;
        else mcmaCount += 1;

        if (pq.question.caseId) {
          questionCountByCase.set(
            pq.question.caseId,
            (questionCountByCase.get(pq.question.caseId) ?? 0) + 1
          );
        }
        marksBreakdown.set(pq.marks, (marksBreakdown.get(pq.marks) ?? 0) + 1);
      }

      const orderedCases = p.cases.map((pc) => ({
        id: pc.caseStudy.id,
        caseNumber: pc.caseStudy.caseNumber,
        title: pc.caseStudy.title,
        difficulty: pc.caseStudy.difficulty,
        sourcePdf: pc.caseStudy.sourcePdf,
        subject: pc.caseStudy.subject,
        questionCount: questionCountByCase.get(pc.caseStudy.id) ?? 0,
      }));

      const counts = orderedCases.map((c) => c.questionCount).filter((n) => n > 0);
      const minPerCase = counts.length > 0 ? Math.min(...counts) : p.questionsPerCase;
      const maxPerCase = counts.length > 0 ? Math.max(...counts) : p.questionsPerCase;
      const questionsPerCaseLabel =
        minPerCase === maxPerCase ? `${minPerCase}` : `${minPerCase}–${maxPerCase}`;

      const statusInfo = statsByPaper.get(p.id);

      return {
        id: p.id,
        title: p.title,
        description: p.description,
        totalCases: p.totalCases,
        questionsPerCaseLabel,
        totalQuestions: p.totalQuestions,
        totalMarks: p.totalMarks,
        sourcePdf: configSourcePdf ?? orderedCases[0]?.sourcePdf ?? "Official ERCT Bank",
        mcsaCount,
        mcmaCount,
        marksBreakdown: [...marksBreakdown.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([marks, count]) => ({ marks, count })),
        cases: orderedCases,
        attemptStatus: statusInfo?.status ?? "NOT_STARTED",
        bestScore: statusInfo?.bestScore ?? null,
        lastSessionId: statusInfo?.lastSessionId ?? null,
        attemptsCount: statusInfo?.attempts ?? 0,
      };
    });

    return NextResponse.json({ papers: result });
  } catch (err) {
    console.error("Exam papers GET error:", err);
    return NextResponse.json({ error: "Failed to load mock papers." }, { status: 500 });
  }
}
