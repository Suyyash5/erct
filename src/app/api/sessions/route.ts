import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { allocatePaperMarks } from "@/lib/scoring";
import { SessionQuestionItem } from "@/lib/session-engine";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function GET() {
  try {
    const user = await requireUser();
    const sessions = await prisma.practiceSession.findMany({
      where: { userId: user.id },
      orderBy: { startedAt: "desc" },
      include: {
        subject: { select: { name: true, slug: true } },
        caseStudy: { select: { caseNumber: true, title: true } },
      },
    });
    return NextResponse.json({ sessions });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in to view sessions." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load sessions." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const mode = String(body.mode || "");

    const isTimed = Boolean(body.isTimed);
    const durationMinutes = body.durationMinutes ? Number(body.durationMinutes) : null;
    const durationSeconds = isTimed && durationMinutes && durationMinutes > 0 ? Math.round(durationMinutes * 60) : null;
    const startedAt = new Date();
    const endsAt = durationSeconds ? new Date(startedAt.getTime() + durationSeconds * 1000) : null;

    let title = "Practice Session";
    let subjectId: string | null = null;
    let caseId: string | null = null;
    let paperId: string | null = null;
    let items: SessionQuestionItem[] = [];

    if (mode.startsWith("SUBJECT_")) {
      const subjectSlug = String(body.subjectSlug || "");
      const subject = await prisma.subject.findUnique({ where: { slug: subjectSlug } });
      if (!subject) {
        return NextResponse.json({ error: "Subject not found." }, { status: 404 });
      }
      subjectId = subject.id;

      let candidates = await prisma.question.findMany({
        where: { subjectId: subject.id, isActive: true },
        orderBy: [{ caseId: "asc" }, { originalNumber: "asc" }],
      });

      if (mode === "SUBJECT_MCSA") {
        candidates = candidates.filter((q) => q.questionType === "MCSA");
        title = `${subject.name} — MCSA Practice`;
      } else if (mode === "SUBJECT_MCMA") {
        candidates = candidates.filter((q) => q.questionType === "MCMA");
        title = `${subject.name} — MCMA Practice`;
      } else if (mode === "SUBJECT_INCORRECT") {
        const attempts = await prisma.attemptHistory.findMany({
          where: { userId: user.id, questionId: { in: candidates.map((c) => c.id) } },
          orderBy: { attemptedAt: "asc" },
        });
        const latestOutcome = new Map<string, string>();
        for (const a of attempts) latestOutcome.set(a.questionId, a.outcome);
        candidates = candidates.filter((q) => {
          const o = latestOutcome.get(q.id);
          return o === "INCORRECT" || o === "PARTIAL";
        });
        title = `${subject.name} — Incorrect Questions`;
      } else if (mode === "SUBJECT_UNATTEMPTED") {
        const attempts = await prisma.attemptHistory.findMany({
          where: { userId: user.id, questionId: { in: candidates.map((c) => c.id) } },
          select: { questionId: true },
        });
        const attemptedSet = new Set(attempts.map((a) => a.questionId));
        candidates = candidates.filter((q) => !attemptedSet.has(q.id));
        title = `${subject.name} — Unattempted Questions`;
      } else if (mode === "SUBJECT_RANDOM") {
        candidates = shuffle(candidates);
        title = `${subject.name} — Random Practice`;
      } else {
        title = `${subject.name} — All Questions`;
      }

      if (candidates.length === 0) {
        return NextResponse.json(
          { error: "No questions match this filter in the selected subject." },
          { status: 400 }
        );
      }

      const limit = body.limit ? Math.max(1, Math.min(Number(body.limit), candidates.length)) : candidates.length;
      const selected = candidates.slice(0, limit);
      items = selected.map((q, idx) => ({
        questionId: q.id,
        maxMarks: q.maxMarks,
        orderIndex: idx,
        caseId: q.caseId,
      }));
    } else if (mode === "CASE_STUDY") {
      const requestedCaseId = body.caseId ? String(body.caseId) : null;
      const requestedCaseNumber = body.caseNumber ? Number(body.caseNumber) : null;
      const caseStudy = requestedCaseId
        ? await prisma.caseStudy.findUnique({ where: { id: requestedCaseId } })
        : requestedCaseNumber
          ? await prisma.caseStudy.findUnique({ where: { caseNumber: requestedCaseNumber } })
          : null;

      if (!caseStudy) {
        return NextResponse.json({ error: "Case study not found." }, { status: 404 });
      }

      caseId = caseStudy.id;
      subjectId = caseStudy.subjectId;
      title = `Case ${String(caseStudy.caseNumber).padStart(2, "0")}: ${caseStudy.title}`;

      const questions = await prisma.question.findMany({
        where: { caseId: caseStudy.id, isActive: true },
        orderBy: [{ caseOrder: "asc" }, { originalNumber: "asc" }],
      });

      if (questions.length === 0) {
        return NextResponse.json({ error: "No active questions in this case." }, { status: 400 });
      }

      items = questions.map((q, idx) => ({
        questionId: q.id,
        maxMarks: q.maxMarks,
        orderIndex: idx,
        caseId: caseStudy.id,
      }));
    } else if (mode === "FULL_EXAM") {
      const requiredCases = body.totalCases ? Number(body.totalCases) : 7;
      const targetMarks = body.targetTotalMarks ? Number(body.targetTotalMarks) : 100;

      const resolvedPaperId =
        body.paperId ||
        (body.preset === "UNISAGE_2026"
          ? (
              await prisma.examPaper.findFirst({
                where: { title: { startsWith: "UNISAGE ERCT 2026 Practice Mock" } },
                select: { id: true },
              })
            )?.id
          : undefined);

      if (resolvedPaperId) {
        const paper = await prisma.examPaper.findUnique({
          where: { id: String(resolvedPaperId) },
          include: {
            questions: {
              orderBy: { orderIndex: "asc" },
              include: { question: true },
            },
          },
        });
        if (!paper) {
          return NextResponse.json({ error: "Exam paper not found." }, { status: 404 });
        }
        paperId = paper.id;
        title = paper.title;
        items = paper.questions.map((pq, idx) => ({
          questionId: pq.questionId,
          maxMarks: pq.marks,
          orderIndex: idx,
          caseId: pq.question.caseId,
        }));
      } else {
        const allCases = await prisma.caseStudy.findMany({
          orderBy: { caseNumber: "asc" },
          include: {
            questions: {
              where: { isActive: true },
              orderBy: [{ caseOrder: "asc" }, { originalNumber: "asc" }],
            },
          },
        });

        let chosenCases: typeof allCases = allCases;
        if (Array.isArray(body.caseNumbers) && body.caseNumbers.length > 0) {
          const wanted = body.caseNumbers.map(Number);
          chosenCases = wanted
            .map((num: number) => allCases.find((c) => c.caseNumber === num))
            .filter((c: (typeof allCases)[number] | undefined): c is (typeof allCases)[number] =>
              Boolean(c)
            );
        } else if (body.preset === "RANDOM") {
          chosenCases = shuffle(allCases).slice(0, requiredCases);
        } else {
          // Balanced default: 7 cases covering all 6 subjects
          const balancedNums = [1, 3, 5, 7, 9, 11, 2];
          chosenCases = balancedNums
            .map((num) => allCases.find((c) => c.caseNumber === num))
            .filter((c: (typeof allCases)[number] | undefined): c is (typeof allCases)[number] =>
              Boolean(c)
            )
            .slice(0, requiredCases);
        }

        if (chosenCases.length !== requiredCases) {
          return NextResponse.json(
            { error: `Full ERCT examination requires exactly ${requiredCases} complete cases.` },
            { status: 400 }
          );
        }

        const orderedQuestions = chosenCases.flatMap((c) => c.questions);
        if (orderedQuestions.length === 0) {
          return NextResponse.json({ error: "Selected cases contain no questions." }, { status: 400 });
        }

        let markMap: Record<string, number>;
        if (body.customMarks && typeof body.customMarks === "object") {
          markMap = body.customMarks as Record<string, number>;
          const totalCustom = orderedQuestions.reduce((acc, q) => acc + Number(markMap[q.id] ?? 0), 0);
          if (Math.abs(totalCustom - targetMarks) > 0.001) {
            return NextResponse.json(
              { error: `Custom question marks must sum to exactly ${targetMarks} (got ${totalCustom}).` },
              { status: 400 }
            );
          }
        } else {
          markMap = allocatePaperMarks(orderedQuestions, targetMarks);
        }

        // Persist an ExamPaper record for reproducibility
        const paper = await prisma.examPaper.create({
          data: {
            title: body.title || `ERCT Full Simulation (${chosenCases.length} Cases, ${orderedQuestions.length}Q)`,
            description: `Configured ${chosenCases.length}-case ERCT paper totaling ${targetMarks} marks.`,
            totalCases: chosenCases.length,
            questionsPerCase: Math.round(orderedQuestions.length / chosenCases.length),
            totalQuestions: orderedQuestions.length,
            totalMarks: targetMarks,
            createdById: user.id,
            configJson: JSON.stringify({ caseNumbers: chosenCases.map((c) => c.caseNumber) }),
            cases: {
              create: chosenCases.map((c, idx) => ({
                caseId: c.id,
                orderIndex: idx,
              })),
            },
            questions: {
              create: orderedQuestions.map((q, idx) => ({
                questionId: q.id,
                orderIndex: idx,
                marks: Number(markMap[q.id] ?? 1),
              })),
            },
          },
        });

        paperId = paper.id;
        title = paper.title;
        items = orderedQuestions.map((q, idx) => ({
          questionId: q.id,
          maxMarks: Number(markMap[q.id] ?? 1),
          orderIndex: idx,
          caseId: q.caseId,
        }));
      }
    } else if (mode === "BOOKMARKED") {
      const bookmarks = await prisma.bookmark.findMany({
        where: { userId: user.id },
        include: { question: true },
        orderBy: { createdAt: "desc" },
      });
      const active = bookmarks.map((b) => b.question).filter((q) => q.isActive);
      if (active.length === 0) {
        return NextResponse.json({ error: "You have no bookmarked questions yet." }, { status: 400 });
      }
      title = "Bookmarked Questions Practice";
      items = active.map((q, idx) => ({
        questionId: q.id,
        maxMarks: q.maxMarks,
        orderIndex: idx,
        caseId: q.caseId,
      }));
    } else if (mode === "INCORRECT_REVIEW") {
      const attempts = await prisma.attemptHistory.findMany({
        where: { userId: user.id },
        orderBy: { attemptedAt: "asc" },
      });
      const latestOutcome = new Map<string, string>();
      for (const a of attempts) latestOutcome.set(a.questionId, a.outcome);
      const wrongIds = [...latestOutcome.entries()]
        .filter(([, out]) => out === "INCORRECT" || out === "PARTIAL")
        .map(([qid]) => qid);

      const questions = await prisma.question.findMany({
        where: { id: { in: wrongIds }, isActive: true },
      });
      if (questions.length === 0) {
        return NextResponse.json({ error: "No incorrect questions to review right now." }, { status: 400 });
      }
      title = "Review Incorrect Questions";
      items = questions.map((q, idx) => ({
        questionId: q.id,
        maxMarks: q.maxMarks,
        orderIndex: idx,
        caseId: q.caseId,
      }));
    } else {
      return NextResponse.json({ error: "Unsupported practice mode." }, { status: 400 });
    }

    const totalMarks = items.reduce((acc, item) => acc + item.maxMarks, 0);

    const session = await prisma.practiceSession.create({
      data: {
        userId: user.id,
        mode,
        title,
        subjectId,
        caseId,
        paperId,
        isTimed,
        durationSeconds,
        startedAt,
        endsAt,
        status: "IN_PROGRESS",
        totalQuestions: items.length,
        maxMarks: Math.round(totalMarks * 1000) / 1000,
        unattemptedCount: items.length,
        sessionQuestionsJson: JSON.stringify(items),
        responses: {
          create: items.map((item) => ({
            questionId: item.questionId,
            maxMarks: item.maxMarks,
            selectedOptionsJson: "[]",
            isMarkedForReview: false,
            isVisited: item.orderIndex === 0,
            outcome: "UNATTEMPTED",
          })),
        },
      },
    });

    return NextResponse.json({ sessionId: session.id, session });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in to start a session." }, { status: 401 });
    }
    console.error("Session POST error:", err);
    return NextResponse.json({ error: "Failed to create practice session." }, { status: 500 });
  }
}
