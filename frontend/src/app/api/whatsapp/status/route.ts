import { NextResponse } from "next/server";

import { getWhatsAppStatus, requireSession } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authed = await requireSession(request.headers.get("cookie"));
  if (!authed) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  return NextResponse.json(getWhatsAppStatus());
}
