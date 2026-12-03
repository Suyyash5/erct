import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { COOKIE_NAME } from "@/lib/session-token";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    const res = NextResponse.json({ user: null });
    res.cookies.delete(COOKIE_NAME);
    return res;
  }
  return NextResponse.json({ user });
}

export async function POST() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
