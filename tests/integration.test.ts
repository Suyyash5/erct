import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { allocatePaperMarks } from "../src/lib/scoring";
import { ensureSessionTimerChecked, finalizeSession } from "../src/lib/session-engine";

const createdSessionIds: string[] = [];

afterAll(async () => {
  if (createdSessionIds.length > 0) {
    await prisma.attemptHistory.deleteMany({
      where: { sessionId: { in: createdSessionIds } },
    });
    await prisma.practiceSession.deleteMany({
      where: { id: { in: createdSessionIds } },
    });
  }
  await prisma.$disconnect();
});

describe("ERCT Question Bank & Exam Engine Integration", () => {
  it("contains all 936 verified questions, 58 cases, and valid answer keys", async () => {
    const qCount = await prisma.question.count();
    const cCount = await prisma.caseStudy.count();
    expect(qCount).toBe(936);
    expect(cCount).toBe(58);

    const cases = await prisma.caseStudy.findMany({
      include: { questions: true },
    });
    for (const c of cases) {
      expect(c.questions.length).toBeGreaterThanOrEqual(8);
    }

    const officialPapers = await prisma.examPaper.findMany({
      where: { isOfficialTemplate: true },
      include: { questions: true },
    });
    expect(officialPapers.length).toBe(3);
    expect(
      officialPapers.some((p) => p.title === "Official ERCT Full-Length Simulation Paper (Set A)")
    ).toBe(false);

    for (const prefix of [
      "UNISAGE ERCT 2026 Practice Mock",
      "ERCT High-Difficulty Practice Mock",
      "Proposed ERCT Sem 5 Practice Paper",
    ]) {
      const paper = officialPapers.find((p) => p.title.startsWith(prefix));
      expect(paper).toBeDefined();
      expect(paper?.totalQuestions).toBe(72);
      expect(paper?.totalMarks).toBe(100);
      const sumMarks = paper?.questions.reduce((acc, q) => acc + q.marks, 0);
      expect(sumMarks).toBe(100);
    }

    const questionsWithoutKeys = await prisma.question.count({
      where: { answerKeys: { none: {} } },
    });
    expect(questionsWithoutKeys).toBe(0);
  });

  it("runs a 7-case, 70-question, 100-mark exam, scores partial MCMA, and auto-submits expired timer", async () => {
    const user = await prisma.user.findUnique({ where: { email: "student@erct.edu" } });
    expect(user).not.toBeNull();

    const cases = await prisma.caseStudy.findMany({
      take: 7,
      orderBy: { caseNumber: "asc" },
      include: {
        questions: {
          orderBy: { caseOrder: "asc" },
          include: { answerKeys: true },
        },
      },
    });
    const orderedQuestions = cases.flatMap((c) => c.questions);
    expect(orderedQuestions.length).toBe(70);

    const markMap = allocatePaperMarks(orderedQuestions, 100);
    const totalMax = Object.values(markMap).reduce((a, b) => a + b, 0);
    expect(totalMax).toBe(100);

    const items = orderedQuestions.map((q, idx) => ({
      questionId: q.id,
      maxMarks: markMap[q.id],
      orderIndex: idx,
      caseId: q.caseId,
    }));

    // Create an expired timed session to test automatic submission
    const pastStart = new Date(Date.now() - 3600 * 1000);
    const pastEnd = new Date(Date.now() - 10 * 1000);

    const session = await prisma.practiceSession.create({
      data: {
        userId: user!.id,
        mode: "FULL_EXAM",
        title: "Vitest Automated Exam Verification",
        isTimed: true,
        durationSeconds: 3590,
        startedAt: pastStart,
        endsAt: pastEnd,
        status: "IN_PROGRESS",
        totalQuestions: items.length,
        maxMarks: 100,
        unattemptedCount: items.length,
        sessionQuestionsJson: JSON.stringify(items),
      },
    });
    createdSessionIds.push(session.id);

    // Find 1 MCSA correct, 1 MCMA partial, 1 MCMA with wrong option
    const mcsaQ = orderedQuestions.find((q) => q.questionType === "MCSA")!;
    const mcmaQ1 = orderedQuestions.find(
      (q) => q.questionType === "MCMA" && q.answerKeys.length >= 2
    )!;
    const mcmaQ2 = orderedQuestions.find(
      (q) => q.questionType === "MCMA" && q.id !== mcmaQ1.id && q.answerKeys.length < 4
    )!;

    const mcma1Correct = mcmaQ1.answerKeys.map((a) => a.optionLabel);
    const mcma2WrongOpt = ["A", "B", "C", "D"].find(
      (l) => !mcmaQ2.answerKeys.some((a) => a.optionLabel === l)
    )!;

    await prisma.studentResponse.createMany({
      data: [
        {
          sessionId: session.id,
          questionId: mcsaQ.id,
          selectedOptionsJson: JSON.stringify([mcsaQ.answerKeys[0].optionLabel]),
          maxMarks: markMap[mcsaQ.id],
        },
        {
          sessionId: session.id,
          questionId: mcmaQ1.id,
          selectedOptionsJson: JSON.stringify([mcma1Correct[0]]), // partial
          maxMarks: markMap[mcmaQ1.id],
        },
        {
          sessionId: session.id,
          questionId: mcmaQ2.id,
          selectedOptionsJson: JSON.stringify([
            mcmaQ2.answerKeys[0].optionLabel,
            mcma2WrongOpt,
          ]), // contains wrong option -> 0
          maxMarks: markMap[mcmaQ2.id],
        },
      ],
    });

    // Ensure expired timer triggers automatic submission
    const checked = await ensureSessionTimerChecked(session.id);
    expect(checked?.status).toBe("SUBMITTED");
    expect(checked?.correctCount).toBe(1);
    expect(checked?.partialCount).toBe(1);
    expect(checked?.incorrectCount).toBe(1);
    expect(checked?.unattemptedCount).toBe(67);

    const expectedMarks =
      Math.round(
        (markMap[mcsaQ.id] + (1 / mcma1Correct.length) * markMap[mcmaQ1.id]) * 1000
      ) / 1000;
    expect(checked?.obtainedMarks).toBe(expectedMarks);

    // Calling finalizeSession again should be idempotent and not duplicate history
    await finalizeSession(session.id);
    const historyCount = await prisma.attemptHistory.count({
      where: { sessionId: session.id },
    });
    expect(historyCount).toBe(3);
  });
});
