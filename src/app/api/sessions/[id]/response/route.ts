import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ensureSessionTimerChecked } from "@/lib/session-engine";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await req.json();

    const session = await ensureSessionTimerChecked(id);
    if (!session || session.userId !== user.id) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    if (session.status !== "IN_PROGRESS") {
      return NextResponse.json(
        { error: "Session has already been submitted or expired.", status: session.status },
        { status: 409 }
      );
    }

    const questionId = String(body.questionId || "");
    if (!questionId) {
      return NextResponse.json({ error: "questionId is required." }, { status: 400 });
    }

    const question = await prisma.question.findUnique({ where: { id: questionId } });
    if (!question) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }

    const updateData: {
      selectedOptionsJson?: string;
      isMarkedForReview?: boolean;
      isVisited?: boolean;
    } = {};

    if (Array.isArray(body.selectedOptions)) {
      let clean = Array.from(
        new Set(body.selectedOptions.map((o: unknown) => String(o).trim().toUpperCase()).filter(Boolean))
      );
      if (question.questionType === "MCSA" && clean.length > 1) {
        clean = [clean[clean.length - 1]];
      }
      updateData.selectedOptionsJson = JSON.stringify(clean);
    }

    if (typeof body.isMarkedForReview === "boolean") {
      updateData.isMarkedForReview = body.isMarkedForReview;
    }

    if (typeof body.isVisited === "boolean") {
      updateData.isVisited = body.isVisited;
    }

    const saved = await prisma.studentResponse.upsert({
      where: {
        sessionId_questionId: {
          sessionId: session.id,
          questionId,
        },
      },
      update: updateData,
      create: {
        sessionId: session.id,
        questionId,
        selectedOptionsJson: updateData.selectedOptionsJson ?? "[]",
        isMarkedForReview: updateData.isMarkedForReview ?? false,
        isVisited: updateData.isVisited ?? true,
      },
    });

    if (typeof body.timeSpentSeconds === "number" && body.timeSpentSeconds >= 0) {
      await prisma.practiceSession.update({
        where: { id: session.id },
        data: { timeSpentSeconds: Math.floor(body.timeSpentSeconds) },
      });
    }

    return NextResponse.json({
      response: {
        questionId: saved.questionId,
        selectedOptions: JSON.parse(saved.selectedOptionsJson),
        isMarkedForReview: saved.isMarkedForReview,
        isVisited: saved.isVisited,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    console.error("Response PATCH error:", err);
    return NextResponse.json({ error: "Failed to save response." }, { status: 500 });
  }
}
