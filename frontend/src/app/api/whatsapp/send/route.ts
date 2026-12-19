import { NextResponse } from "next/server";

import {
  requireSession,
  sendWhatsAppMessage,
  WhatsAppSendError,
} from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authed = await requireSession(request.headers.get("cookie"));
  if (!authed) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  let body: { phone?: unknown; message?: unknown };
  try {
    body = (await request.json()) as { phone?: unknown; message?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const phone = typeof body.phone === "string" ? body.phone : "";
  const message = typeof body.message === "string" ? body.message : "";

  try {
    const result = await sendWhatsAppMessage(phone, message);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof WhatsAppSendError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to send WhatsApp message" },
      { status: 500 },
    );
  }
}
