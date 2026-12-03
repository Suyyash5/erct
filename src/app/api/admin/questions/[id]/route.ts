import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (typeof body.statement === "string") updateData.statement = body.statement;
    if (typeof body.questionType === "string" && ["MCSA", "MCMA"].includes(body.questionType)) {
      updateData.questionType = body.questionType;
    }
    if (typeof body.subjectId === "string") updateData.subjectId = body.subjectId;
    if (body.caseId !== undefined) updateData.caseId = body.caseId || null;
    if (typeof body.maxMarks === "number" && body.maxMarks > 0) updateData.maxMarks = body.maxMarks;
    if (typeof body.isActive === "boolean") updateData.isActive = body.isActive;
    if (typeof body.needsReview === "boolean") updateData.needsReview = body.needsReview;
    if (body.reviewNotes !== undefined) updateData.reviewNotes = body.reviewNotes || null;
    if (body.explanation !== undefined) updateData.explanation = body.explanation || null;
    if (body.hint !== undefined) updateData.hint = body.hint || null;

    await prisma.$transaction(async (tx) => {
      await tx.question.update({
        where: { id },
        data: updateData,
      });

      if (Array.isArray(body.options)) {
        for (const opt of body.options as Array<{ label: string; text: string }>) {
          await tx.option.upsert({
            where: { questionId_label: { questionId: id, label: opt.label } },
            update: { text: opt.text },
            create: {
              questionId: id,
              label: opt.label,
              text: opt.text,
              orderIndex: ["A", "B", "C", "D"].indexOf(opt.label),
            },
          });
        }
      }

      if (Array.isArray(body.answers)) {
        const cleanAnswers: string[] = Array.from(
          new Set<string>(
            body.answers.map((a: unknown) => String(a).trim().toUpperCase()).filter(Boolean)
          )
        );
        await tx.answerKey.deleteMany({ where: { questionId: id } });
        if (cleanAnswers.length > 0) {
          await tx.answerKey.createMany({
            data: cleanAnswers.map((label: string) => ({ questionId: id, optionLabel: label })),
          });
        }
      }
    });

    const updated = await prisma.question.findUnique({
      where: { id },
      include: {
        subject: { select: { id: true, slug: true, name: true } },
        caseStudy: { select: { id: true, caseNumber: true, title: true } },
        options: { orderBy: { orderIndex: "asc" } },
        answerKeys: true,
      },
    });

    return NextResponse.json({
      question: updated
        ? { ...updated, answers: updated.answerKeys.map((ak) => ak.optionLabel) }
        : null,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }
    console.error("Admin question PATCH error:", err);
    return NextResponse.json({ error: "Failed to update question." }, { status: 500 });
  }
}
