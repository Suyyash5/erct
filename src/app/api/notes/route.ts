import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export async function PUT(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const questionId = String(body.questionId || "");
    const note = String(body.note || "");

    if (!questionId) {
      return NextResponse.json({ error: "questionId is required." }, { status: 400 });
    }

    if (note.trim() === "") {
      await prisma.questionNote.deleteMany({
        where: { userId: user.id, questionId },
      });
      return NextResponse.json({ note: "" });
    }

    const saved = await prisma.questionNote.upsert({
      where: { userId_questionId: { userId: user.id, questionId } },
      update: { note },
      create: { userId: user.id, questionId, note },
    });

    return NextResponse.json({ note: saved.note, updatedAt: saved.updatedAt });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to save note." }, { status: 500 });
  }
}
