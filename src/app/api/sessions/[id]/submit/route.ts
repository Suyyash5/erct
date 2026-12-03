import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { finalizeSession } from "@/lib/session-engine";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const existing = await prisma.practiceSession.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    let timeSpentSeconds: number | undefined;
    try {
      const body = await req.json();
      if (typeof body?.timeSpentSeconds === "number") {
        timeSpentSeconds = Math.floor(body.timeSpentSeconds);
      }
    } catch {
      // empty body allowed
    }

    const finalized = await finalizeSession(id, timeSpentSeconds);
    return NextResponse.json({ session: finalized });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    console.error("Submit POST error:", err);
    return NextResponse.json({ error: "Failed to submit session." }, { status: 500 });
  }
}
