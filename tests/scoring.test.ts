import { describe, expect, it } from "vitest";
import { allocatePaperMarks, scoreQuestion } from "../src/lib/scoring";

describe("ERCT Scoring Engine", () => {
  it("scores correct MCSA response with full marks", () => {
    const res = scoreQuestion("MCSA", ["B"], ["B"], 2);
    expect(res.marksAwarded).toBe(2);
    expect(res.outcome).toBe("CORRECT");
  });

  it("scores incorrect MCSA response with zero marks (no negative marking)", () => {
    const res = scoreQuestion("MCSA", ["B"], ["A"], 2);
    expect(res.marksAwarded).toBe(0);
    expect(res.outcome).toBe("INCORRECT");
  });

  it("scores unattempted MCSA and MCMA responses with zero marks", () => {
    const mcsa = scoreQuestion("MCSA", ["A"], [], 1);
    const mcma = scoreQuestion("MCMA", ["A", "B", "D"], [], 3);
    expect(mcsa.marksAwarded).toBe(0);
    expect(mcsa.outcome).toBe("UNATTEMPTED");
    expect(mcma.marksAwarded).toBe(0);
    expect(mcma.outcome).toBe("UNATTEMPTED");
  });

  it("scores fully correct MCMA response (A, B, D) with 100% marks", () => {
    const res = scoreQuestion("MCMA", ["A", "B", "D"], ["A", "B", "D"], 3);
    expect(res.marksAwarded).toBe(3);
    expect(res.outcome).toBe("CORRECT");
  });

  it("scores partially correct MCMA responses proportionally", () => {
    const twoOfThree = scoreQuestion("MCMA", ["A", "B", "D"], ["A", "B"], 3);
    expect(twoOfThree.marksAwarded).toBe(2);
    expect(twoOfThree.outcome).toBe("PARTIAL");

    const oneOfThree = scoreQuestion("MCMA", ["A", "B", "D"], ["A"], 3);
    expect(oneOfThree.marksAwarded).toBe(1);
    expect(oneOfThree.outcome).toBe("PARTIAL");
  });

  it("scores MCMA with even ONE incorrect option as ZERO marks", () => {
    const ac = scoreQuestion("MCMA", ["A", "B", "D"], ["A", "C"], 3);
    expect(ac.marksAwarded).toBe(0);
    expect(ac.outcome).toBe("INCORRECT");

    const abcd = scoreQuestion("MCMA", ["A", "B", "D"], ["A", "B", "C", "D"], 3);
    expect(abcd.marksAwarded).toBe(0);
    expect(abcd.outcome).toBe("INCORRECT");
  });

  it("allocates 70-question ERCT paper marks to sum to exactly 100", () => {
    const mockQuestions = Array.from({ length: 70 }, (_, i) => ({
      id: `q-${i + 1}`,
      questionType: i % 3 === 0 ? "MCMA" : "MCSA",
      difficulty: i >= 30 ? "DIFFICULT" : "MODERATE",
    }));
    const marksMap = allocatePaperMarks(mockQuestions, 100);
    const total = Object.values(marksMap).reduce((a, b) => a + b, 0);
    expect(total).toBe(100);
  });
});
