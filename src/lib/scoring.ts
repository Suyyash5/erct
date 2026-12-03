export type QuestionKind = "MCSA" | "MCMA";
export type QuestionOutcome = "CORRECT" | "PARTIAL" | "INCORRECT" | "UNATTEMPTED";

export interface ScoreResult {
  marksAwarded: number;
  maxMarks: number;
  outcome: QuestionOutcome;
  correctCount: number;
  selectedCorrectCount: number;
  selectedIncorrectCount: number;
}

/**
 * Deterministic scoring engine for ERCT MCSA and MCMA questions.
 *
 * Rules:
 * - No negative marking.
 * - Unattempted (empty selection): 0 marks.
 * - MCSA: Full marks iff selected set === correct set (single option); otherwise 0.
 * - MCMA: Let C = correct options set, S = selected options set.
 *   - If S contains any option outside C -> 0 marks (INCORRECT).
 *   - Otherwise -> (|S| / |C|) * maxMarks (CORRECT if |S| === |C|, PARTIAL if 0 < |S| < |C|).
 */
export function scoreQuestion(
  questionType: string,
  correctOptions: string[],
  selectedOptions: string[],
  maxMarks: number
): ScoreResult {
  const cleanCorrect = Array.from(
    new Set(correctOptions.map((o) => o.trim().toUpperCase()).filter(Boolean))
  );
  const cleanSelected = Array.from(
    new Set(selectedOptions.map((o) => o.trim().toUpperCase()).filter(Boolean))
  );

  if (cleanSelected.length === 0) {
    return {
      marksAwarded: 0,
      maxMarks,
      outcome: "UNATTEMPTED",
      correctCount: cleanCorrect.length,
      selectedCorrectCount: 0,
      selectedIncorrectCount: 0,
    };
  }

  const correctSet = new Set(cleanCorrect);
  const selectedCorrect = cleanSelected.filter((opt) => correctSet.has(opt));
  const selectedIncorrect = cleanSelected.filter((opt) => !correctSet.has(opt));

  if (questionType === "MCSA") {
    const isExact =
      cleanSelected.length === 1 &&
      cleanCorrect.length === 1 &&
      selectedCorrect.length === 1;
    return {
      marksAwarded: isExact ? roundMarks(maxMarks) : 0,
      maxMarks,
      outcome: isExact ? "CORRECT" : "INCORRECT",
      correctCount: cleanCorrect.length,
      selectedCorrectCount: selectedCorrect.length,
      selectedIncorrectCount: selectedIncorrect.length,
    };
  }

  // MCMA partial marking rule
  if (selectedIncorrect.length > 0 || cleanCorrect.length === 0) {
    return {
      marksAwarded: 0,
      maxMarks,
      outcome: "INCORRECT",
      correctCount: cleanCorrect.length,
      selectedCorrectCount: selectedCorrect.length,
      selectedIncorrectCount: selectedIncorrect.length,
    };
  }

  const ratio = selectedCorrect.length / cleanCorrect.length;
  const marksAwarded = roundMarks(ratio * maxMarks);
  const outcome: QuestionOutcome =
    selectedCorrect.length === cleanCorrect.length ? "CORRECT" : "PARTIAL";

  return {
    marksAwarded,
    maxMarks,
    outcome,
    correctCount: cleanCorrect.length,
    selectedCorrectCount: selectedCorrect.length,
    selectedIncorrectCount: 0,
  };
}

export function roundMarks(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Allocates integer or fractional marks across paper questions so the total
 * equals `targetTotal` (default 100 for official 7-case, 70-question ERCT).
 * Prioritizes giving 2 marks to MCMA questions and DIFFICULT case questions
 * when targetTotal = 100 and question count = 70 (30 x 2 + 40 x 1 = 100).
 */
export function allocatePaperMarks(
  questions: Array<{ id: string; questionType: string; difficulty?: string | null }>,
  targetTotal = 100
): Record<string, number> {
  const n = questions.length;
  if (n === 0) return {};

  const result: Record<string, number> = {};

  if (targetTotal >= n && Number.isInteger(targetTotal)) {
    const base = Math.floor(targetTotal / n);
    let extra = targetTotal - base * n;
    for (const q of questions) {
      result[q.id] = base;
    }
    // Give +1 extra mark to MCMA questions first, then DIFFICULT questions, then remaining
    const sorted = [...questions].sort((a, b) => {
      const scoreA = (a.questionType === "MCMA" ? 2 : 0) + (a.difficulty === "DIFFICULT" ? 1 : 0);
      const scoreB = (b.questionType === "MCMA" ? 2 : 0) + (b.difficulty === "DIFFICULT" ? 1 : 0);
      return scoreB - scoreA;
    });
    for (const q of sorted) {
      if (extra <= 0) break;
      result[q.id] += 1;
      extra -= 1;
    }
    return result;
  }

  // General fallback for arbitrary targetTotal
  const perQuestion = Math.floor((targetTotal / n) * 100) / 100;
  let sum = 0;
  questions.forEach((q, idx) => {
    if (idx === n - 1) {
      result[q.id] = Math.round((targetTotal - sum) * 100) / 100;
    } else {
      result[q.id] = perQuestion;
      sum += perQuestion;
    }
  });
  return result;
}
