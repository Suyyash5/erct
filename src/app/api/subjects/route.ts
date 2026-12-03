import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();

    const subjects = await prisma.subject.findMany({
      orderBy: { orderIndex: "asc" },
      include: {
        questions: {
          where: { isActive: true },
          select: { id: true, questionType: true },
        },
      },
    });

    // Latest outcome per question for this user
    const latestOutcomeByQ = new Map<string, string>();
    if (user) {
      const attempts = await prisma.attemptHistory.findMany({
        where: { userId: user.id },
        orderBy: { attemptedAt: "asc" },
        select: { questionId: true, outcome: true },
      });
      for (const a of attempts) {
        latestOutcomeByQ.set(a.questionId, a.outcome);
      }
    }

    const result = subjects.map((s) => {
      const total = s.questions.length;
      const mcsaCount = s.questions.filter((q) => q.questionType === "MCSA").length;
      const mcmaCount = s.questions.filter((q) => q.questionType === "MCMA").length;

      let attempted = 0;
      let correct = 0;
      let partial = 0;
      let incorrect = 0;

      for (const q of s.questions) {
        const out = latestOutcomeByQ.get(q.id);
        if (out) {
          attempted++;
          if (out === "CORRECT") correct++;
          else if (out === "PARTIAL") partial++;
          else if (out === "INCORRECT") incorrect++;
        }
      }

      const remaining = total - attempted;
      const accuracy =
        attempted > 0 ? Math.round(((correct + partial * 0.5) / attempted) * 1000) / 10 : 0;

      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        description: s.description,
        colorHex: s.colorHex,
        totalQuestions: total,
        mcsaCount,
        mcmaCount,
        attemptedCount: attempted,
        remainingCount: remaining,
        correctCount: correct,
        partialCount: partial,
        incorrectCount: incorrect,
        accuracy,
      };
    });

    return NextResponse.json({ subjects: result });
  } catch (err) {
    console.error("Subjects GET error:", err);
    return NextResponse.json({ error: "Failed to load subjects." }, { status: 500 });
  }
}
