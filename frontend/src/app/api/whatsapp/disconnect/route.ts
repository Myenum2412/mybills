import { NextResponse } from "next/server";

import { disconnectWhatsApp, requireSession } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authed = await requireSession(request.headers.get("cookie"));
  if (!authed) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const status = await disconnectWhatsApp();
  return NextResponse.json(status);
}
