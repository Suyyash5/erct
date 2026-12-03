import { prisma } from "./prisma";
import { scoreQuestion, roundMarks } from "./scoring";

export interface SessionQuestionItem {
  questionId: string;
  maxMarks: number;
  orderIndex: number;
  caseId: string | null;
}

/**
 * Evaluates and finalizes an in-progress session, computing exact MCSA and MCMA scores,
 * updating StudentResponse rows, finalizing PracticeSession totals, and appending
 * immutable rows to AttemptHistory.
 */
export async function finalizeSession(sessionId: string, overrideTimeSpentSeconds?: number) {
  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
    include: {
      responses: true,
    },
  });

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }

  if (session.status === "SUBMITTED") {
    return session;
  }

  const orderedItems = JSON.parse(session.sessionQuestionsJson) as SessionQuestionItem[];
  const questionIds = orderedItems.map((i) => i.questionId);

  const questions = await prisma.question.findMany({
    where: { id: { in: questionIds } },
    include: { answerKeys: true },
  });
  const questionMap = new Map(questions.map((q) => [q.id, q]));
  const responseMap = new Map(session.responses.map((r) => [r.questionId, r]));

  let obtainedMarks = 0;
  let correctCount = 0;
  let partialCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;

  const now = new Date();
  const computedTimeSpent =
    overrideTimeSpentSeconds ??
    Math.max(
      session.timeSpentSeconds,
      Math.floor((now.getTime() - session.startedAt.getTime()) / 1000)
    );
  const clampedTimeSpent =
    session.isTimed && session.durationSeconds
      ? Math.min(computedTimeSpent, session.durationSeconds)
      : computedTimeSpent;

  await prisma.$transaction(async (tx) => {
    for (const item of orderedItems) {
      const q = questionMap.get(item.questionId);
      if (!q) continue;

      const resp = responseMap.get(item.questionId);
      const selectedOptions = resp
        ? (JSON.parse(resp.selectedOptionsJson) as string[])
        : [];
      const correctOptions = q.answerKeys.map((ak) => ak.optionLabel);

      const scored = scoreQuestion(q.questionType, correctOptions, selectedOptions, item.maxMarks);

      obtainedMarks += scored.marksAwarded;
      if (scored.outcome === "CORRECT") correctCount++;
      else if (scored.outcome === "PARTIAL") partialCount++;
      else if (scored.outcome === "INCORRECT") incorrectCount++;
      else unattemptedCount++;

      await tx.studentResponse.upsert({
        where: {
          sessionId_questionId: {
            sessionId: session.id,
            questionId: item.questionId,
          },
        },
        update: {
          marksAwarded: scored.marksAwarded,
          maxMarks: item.maxMarks,
          outcome: scored.outcome,
        },
        create: {
          sessionId: session.id,
          questionId: item.questionId,
          selectedOptionsJson: JSON.stringify(selectedOptions),
          isMarkedForReview: resp?.isMarkedForReview ?? false,
          isVisited: resp?.isVisited ?? false,
          marksAwarded: scored.marksAwarded,
          maxMarks: item.maxMarks,
          outcome: scored.outcome,
        },
      });

      // Append to immutable AttemptHistory if attempted (or record full exam attempt)
      if (selectedOptions.length > 0) {
        await tx.attemptHistory.create({
          data: {
            userId: session.userId,
            questionId: item.questionId,
            sessionId: session.id,
            selectedOptionsJson: JSON.stringify(selectedOptions),
            marksAwarded: scored.marksAwarded,
            maxMarks: item.maxMarks,
            outcome: scored.outcome,
            attemptedAt: now,
          },
        });
      }
    }

    await tx.practiceSession.update({
      where: { id: session.id },
      data: {
        status: "SUBMITTED",
        submittedAt: now,
        obtainedMarks: roundMarks(obtainedMarks),
        correctCount,
        partialCount,
        incorrectCount,
        unattemptedCount,
        timeSpentSeconds: clampedTimeSpent,
      },
    });
  });

  return prisma.practiceSession.findUnique({ where: { id: session.id } });
}

/**
 * Checks if a timed session has expired and auto-submits it if needed.
 */
export async function ensureSessionTimerChecked(sessionId: string) {
  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
  });
  if (!session) return null;

  if (
    session.status === "IN_PROGRESS" &&
    session.isTimed &&
    session.endsAt &&
    new Date() >= session.endsAt
  ) {
    return finalizeSession(session.id, session.durationSeconds ?? undefined);
  }
  return session;
}
