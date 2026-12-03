import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();

    const totalAvailableQuestions = await prisma.question.count({
      where: { isActive: true },
    });

    const totalCases = await prisma.caseStudy.count();

    const subjects = await prisma.subject.findMany({
      orderBy: { orderIndex: "asc" },
      include: {
        questions: {
          where: { isActive: true },
          select: { id: true, questionType: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json({
        authenticated: false,
        summary: {
          totalAvailableQuestions,
          totalCases,
          totalAttempted: 0,
          correctCount: 0,
          partialCount: 0,
          incorrectCount: 0,
          accuracyPercentage: 0,
          totalPracticeSessions: 0,
          averageMarksPercentage: 0,
          bookmarksCount: 0,
        },
        subjectProgress: subjects.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          colorHex: s.colorHex,
          totalQuestions: s.questions.length,
          attempted: 0,
          correct: 0,
          partial: 0,
          incorrect: 0,
          accuracy: 0,
        })),
        weakSubjects: [],
        strongestSubjects: [],
        areasRequiringImprovement: [],
        mcsaVsMcma: {
          mcsa: { attempted: 0, correct: 0, accuracy: 0 },
          mcma: { attempted: 0, correct: 0, partial: 0, accuracy: 0 },
        },
        casePerformance: [],
        performanceOverTime: [],
        recentSessions: [],
      });
    }

    const [attempts, sessions, bookmarksCount, cases] = await Promise.all([
      prisma.attemptHistory.findMany({
        where: { userId: user.id },
        orderBy: { attemptedAt: "asc" },
        include: {
          question: {
            select: {
              id: true,
              subjectId: true,
              questionType: true,
              caseId: true,
              statement: true,
            },
          },
        },
      }),
      prisma.practiceSession.findMany({
        where: { userId: user.id },
        orderBy: { startedAt: "desc" },
        include: {
          subject: { select: { name: true, slug: true } },
          caseStudy: { select: { caseNumber: true, title: true } },
        },
      }),
      prisma.bookmark.count({ where: { userId: user.id } }),
      prisma.caseStudy.findMany({
        orderBy: { caseNumber: "asc" },
        select: { id: true, caseNumber: true, title: true, difficulty: true },
      }),
    ]);

    // Latest outcome per distinct question for coverage & accuracy
    const latestByQuestion = new Map<
      string,
      { outcome: string; subjectId: string; questionType: string; marksAwarded: number; maxMarks: number }
    >();

    // Track incorrect frequency per subject & question
    const incorrectFrequencyByQuestion = new Map<string, { count: number; subjectId: string; statement: string }>();

    let mcsaAttempted = 0;
    let mcsaCorrect = 0;
    let mcmaAttempted = 0;
    let mcmaFullCorrect = 0;
    let mcmaPartial = 0;
    let mcmaMarksSum = 0;
    let mcmaMaxSum = 0;

    for (const a of attempts) {
      latestByQuestion.set(a.questionId, {
        outcome: a.outcome,
        subjectId: a.question.subjectId,
        questionType: a.question.questionType,
        marksAwarded: a.marksAwarded,
        maxMarks: a.maxMarks,
      });

      if (a.question.questionType === "MCSA") {
        mcsaAttempted++;
        if (a.outcome === "CORRECT") mcsaCorrect++;
      } else {
        mcmaAttempted++;
        if (a.outcome === "CORRECT") mcmaFullCorrect++;
        if (a.outcome === "PARTIAL") mcmaPartial++;
        mcmaMarksSum += a.marksAwarded;
        mcmaMaxSum += a.maxMarks;
      }

      if (a.outcome === "INCORRECT") {
        const cur = incorrectFrequencyByQuestion.get(a.questionId);
        if (cur) cur.count++;
        else {
          incorrectFrequencyByQuestion.set(a.questionId, {
            count: 1,
            subjectId: a.question.subjectId,
            statement: a.question.statement,
          });
        }
      }
    }

    let totalCorrect = 0;
    let totalPartial = 0;
    let totalIncorrect = 0;
    for (const v of latestByQuestion.values()) {
      if (v.outcome === "CORRECT") totalCorrect++;
      else if (v.outcome === "PARTIAL") totalPartial++;
      else if (v.outcome === "INCORRECT") totalIncorrect++;
    }

    const totalAttempted = latestByQuestion.size;
    const accuracyPercentage =
      totalAttempted > 0
        ? Math.round(((totalCorrect + totalPartial * 0.5) / totalAttempted) * 1000) / 10
        : 0;

    const submittedSessions = sessions.filter((s) => s.status === "SUBMITTED");
    const averageMarksPercentage =
      submittedSessions.length > 0
        ? Math.round(
            (submittedSessions.reduce(
              (acc, s) => acc + (s.maxMarks > 0 ? (s.obtainedMarks / s.maxMarks) * 100 : 0),
              0
            ) /
              submittedSessions.length) *
              10
          ) / 10
        : 0;

    const subjectProgress = subjects.map((s) => {
      let attempted = 0;
      let correct = 0;
      let partial = 0;
      let incorrect = 0;
      for (const q of s.questions) {
        const latest = latestByQuestion.get(q.id);
        if (latest) {
          attempted++;
          if (latest.outcome === "CORRECT") correct++;
          else if (latest.outcome === "PARTIAL") partial++;
          else if (latest.outcome === "INCORRECT") incorrect++;
        }
      }
      const accuracy =
        attempted > 0 ? Math.round(((correct + partial * 0.5) / attempted) * 1000) / 10 : 0;
      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        colorHex: s.colorHex,
        totalQuestions: s.questions.length,
        attempted,
        correct,
        partial,
        incorrect,
        accuracy,
      };
    });

    const attemptedSubjects = subjectProgress.filter((s) => s.attempted > 0);
    const weakSubjects = [...attemptedSubjects]
      .filter((s) => s.accuracy < 70 || s.incorrect > 0)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 4);

    const strongestSubjects = [...attemptedSubjects]
      .sort((a, b) => b.accuracy - a.accuracy)
      .slice(0, 4);

    const areasRequiringImprovement = [...attemptedSubjects]
      .filter((s) => s.accuracy < 75 || s.incorrect > 0)
      .sort((a, b) => a.accuracy - b.accuracy)
      .map((s) => ({
        subjectSlug: s.slug,
        subjectName: s.name,
        accuracy: s.accuracy,
        incorrectCount: s.incorrect,
        attemptedCount: s.attempted,
        recommendation:
          s.accuracy < 50
            ? `Review core concepts and practice ${s.incorrect} incorrect questions in ${s.name}.`
            : `Reattempt missed questions and focus on MCMA precision in ${s.name}.`,
      }));

    // Case-wise performance from responses in submitted sessions
    const caseResponses = await prisma.studentResponse.findMany({
      where: {
        session: { userId: user.id, status: "SUBMITTED" },
        question: { caseId: { not: null } },
      },
      include: {
        question: { select: { caseId: true } },
      },
    });

    const casePerfMap = new Map<string, { marks: number; maxMarks: number; count: number }>();
    for (const r of caseResponses) {
      if (!r.question.caseId) continue;
      const cur = casePerfMap.get(r.question.caseId) ?? { marks: 0, maxMarks: 0, count: 0 };
      cur.marks += r.marksAwarded;
      cur.maxMarks += r.maxMarks;
      cur.count += 1;
      casePerfMap.set(r.question.caseId, cur);
    }

    const casePerformance = cases
      .filter((c) => casePerfMap.has(c.id))
      .map((c) => {
        const stats = casePerfMap.get(c.id)!;
        return {
          caseNumber: c.caseNumber,
          label: `Case ${String(c.caseNumber).padStart(2, "0")}`,
          title: c.title,
          difficulty: c.difficulty,
          percentage: stats.maxMarks > 0 ? Math.round((stats.marks / stats.maxMarks) * 1000) / 10 : 0,
          attempts: Math.round(stats.count / 10),
        };
      });

    const performanceOverTime = [...submittedSessions]
      .reverse()
      .slice(-15)
      .map((s, idx) => ({
        index: idx + 1,
        label: s.submittedAt
          ? new Date(s.submittedAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })
          : `#${idx + 1}`,
        title: s.title,
        percentage: s.maxMarks > 0 ? Math.round((s.obtainedMarks / s.maxMarks) * 1000) / 10 : 0,
        mode: s.mode,
      }));

    const frequentIncorrectTopics = [...incorrectFrequencyByQuestion.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 6)
      .map(([questionId, info]) => ({
        questionId,
        statement: info.statement,
        incorrectAttempts: info.count,
        subjectName: subjects.find((s) => s.id === info.subjectId)?.name ?? "Unknown",
      }));

    return NextResponse.json({
      authenticated: true,
      summary: {
        totalAvailableQuestions,
        totalCases,
        totalAttempted,
        correctCount: totalCorrect,
        partialCount: totalPartial,
        incorrectCount: totalIncorrect,
        accuracyPercentage,
        totalPracticeSessions: submittedSessions.length,
        averageMarksPercentage,
        bookmarksCount,
      },
      subjectProgress,
      weakSubjects,
      strongestSubjects,
      areasRequiringImprovement,
      frequentIncorrectTopics,
      mcsaVsMcma: {
        mcsa: {
          attempted: mcsaAttempted,
          correct: mcsaCorrect,
          accuracy: mcsaAttempted > 0 ? Math.round((mcsaCorrect / mcsaAttempted) * 1000) / 10 : 0,
        },
        mcma: {
          attempted: mcmaAttempted,
          correct: mcmaFullCorrect,
          partial: mcmaPartial,
          accuracy: mcmaMaxSum > 0 ? Math.round((mcmaMarksSum / mcmaMaxSum) * 1000) / 10 : 0,
        },
      },
      casePerformance,
      performanceOverTime,
      recentSessions: sessions.slice(0, 8).map((s) => ({
        id: s.id,
        title: s.title,
        mode: s.mode,
        status: s.status,
        totalQuestions: s.totalQuestions,
        obtainedMarks: s.obtainedMarks,
        maxMarks: s.maxMarks,
        percentage: s.maxMarks > 0 ? Math.round((s.obtainedMarks / s.maxMarks) * 1000) / 10 : 0,
        startedAt: s.startedAt,
        submittedAt: s.submittedAt,
        isTimed: s.isTimed,
        timeSpentSeconds: s.timeSpentSeconds,
      })),
    });
  } catch (err) {
    console.error("Dashboard GET error:", err);
    return NextResponse.json({ error: "Failed to load dashboard." }, { status: 500 });
  }
}
