import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();

    const cases = await prisma.caseStudy.findMany({
      orderBy: { caseNumber: "asc" },
      include: {
        subject: { select: { id: true, slug: true, name: true, colorHex: true } },
        questions: {
          where: { isActive: true },
          select: { id: true, questionType: true },
        },
      },
    });

    const sessionsByCase = new Map<
      string,
      { status: string; bestScore: number; maxMarks: number; lastSessionId: string; attempts: number }
    >();

    if (user) {
      const caseSessions = await prisma.practiceSession.findMany({
        where: { userId: user.id, mode: "CASE_STUDY", caseId: { not: null } },
        orderBy: { startedAt: "desc" },
      });

      for (const s of caseSessions) {
        if (!s.caseId) continue;
        const existing = sessionsByCase.get(s.caseId);
        if (!existing) {
          sessionsByCase.set(s.caseId, {
            status: s.status === "SUBMITTED" ? "COMPLETED" : "IN_PROGRESS",
            bestScore: s.status === "SUBMITTED" ? s.obtainedMarks : 0,
            maxMarks: s.maxMarks,
            lastSessionId: s.id,
            attempts: 1,
          });
        } else {
          existing.attempts += 1;
          if (s.status === "SUBMITTED" && s.obtainedMarks > existing.bestScore) {
            existing.bestScore = s.obtainedMarks;
          }
          if (s.status === "SUBMITTED" && existing.status !== "COMPLETED") {
            existing.status = "COMPLETED";
          }
        }
      }
    }

    const result = cases.map((c) => {
      const statusInfo = sessionsByCase.get(c.id);
      return {
        id: c.id,
        caseNumber: c.caseNumber,
        title: c.title,
        description: c.description,
        difficulty: c.difficulty,
        subject: c.subject,
        questionCount: c.questions.length,
        mcsaCount: c.questions.filter((q) => q.questionType === "MCSA").length,
        mcmaCount: c.questions.filter((q) => q.questionType === "MCMA").length,
        sourcePdf: c.sourcePdf,
        sourcePage: c.sourcePage,
        attemptStatus: statusInfo?.status ?? "NOT_STARTED",
        bestScore: statusInfo?.bestScore ?? null,
        maxMarks: statusInfo?.maxMarks ?? c.questions.length,
        lastSessionId: statusInfo?.lastSessionId ?? null,
        attemptsCount: statusInfo?.attempts ?? 0,
      };
    });

    return NextResponse.json({ cases: result });
  } catch (err) {
    console.error("Cases GET error:", err);
    return NextResponse.json({ error: "Failed to load case studies." }, { status: 500 });
  }
}
