import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const subjectSlug = url.searchParams.get("subject") || "ALL";
    const questionType = url.searchParams.get("type") || "ALL";
    const sourcePdf = url.searchParams.get("sourcePdf") || "ALL";
    const needsReview = url.searchParams.get("needsReview") === "true";
    const search = (url.searchParams.get("search") || "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(10, Number(url.searchParams.get("pageSize") || 25)));

    const where: Record<string, unknown> = {};
    if (subjectSlug !== "ALL") {
      where.subject = { slug: subjectSlug };
    }
    if (questionType !== "ALL") {
      where.questionType = questionType;
    }
    if (sourcePdf !== "ALL") {
      where.sourcePdf = sourcePdf;
    }
    if (needsReview) {
      where.needsReview = true;
    }
    if (search) {
      where.statement = { contains: search };
    }

    const [total, questions, subjects, cases, pdfGroups] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ sourcePdf: "asc" }, { originalNumber: "asc" }],
        include: {
          subject: { select: { id: true, slug: true, name: true } },
          caseStudy: { select: { id: true, caseNumber: true, title: true } },
          options: { orderBy: { orderIndex: "asc" } },
          answerKeys: true,
        },
      }),
      prisma.subject.findMany({ orderBy: { orderIndex: "asc" } }),
      prisma.caseStudy.findMany({ orderBy: { caseNumber: "asc" }, select: { id: true, caseNumber: true, title: true } }),
      prisma.question.groupBy({ by: ["sourcePdf"], _count: { id: true } }),
    ]);

    return NextResponse.json({
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      questions: questions.map((q) => ({
        ...q,
        answers: q.answerKeys.map((ak) => ak.optionLabel),
        sourceRefs: JSON.parse(q.sourceRefsJson || "[]"),
      })),
      subjects,
      cases,
      sourcePdfs: pdfGroups.map((g) => ({ name: g.sourcePdf, count: g._count.id })),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }
    console.error("Admin questions GET error:", err);
    return NextResponse.json({ error: "Failed to load question bank." }, { status: 500 });
  }
}
