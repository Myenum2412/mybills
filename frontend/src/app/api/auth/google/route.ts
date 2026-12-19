import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string;
  name?: string;
  exp?: string;
  error_description?: string;
}

export async function POST(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return NextResponse.json(
      {
        error:
          "Google Sign-In is not configured on this server. Set GOOGLE_CLIENT_ID to enable it.",
      },
      { status: 503 },
    );
  }

  let body: { credential?: unknown; rememberMe?: unknown };
  try {
    body = (await request.json()) as {
      credential?: unknown;
      rememberMe?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const credential =
    typeof body.credential === "string" ? body.credential.trim() : "";
  if (!credential) {
    return NextResponse.json(
      { error: "Missing Google ID token credential" },
      { status: 400 },
    );
  }

  let info: GoogleTokenInfo;
  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { cache: "no-store" },
    );
    info = (await verifyRes.json()) as GoogleTokenInfo;
    if (!verifyRes.ok) {
      return NextResponse.json(
        {
          error:
            info.error_description || "Google token verification failed",
        },
        { status: 401 },
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Could not verify Google token right now" },
      { status: 502 },
    );
  }

  if (info.aud !== clientId) {
    return NextResponse.json(
      { error: "Google token audience mismatch" },
      { status: 401 },
    );
  }
  if (info.email_verified !== "true" || !info.email || !info.sub) {
    return NextResponse.json(
      { error: "A verified Google email address is required" },
      { status: 401 },
    );
  }
  const exp = Number(info.exp ?? 0);
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) {
    return NextResponse.json(
      { error: "Google token has expired" },
      { status: 401 },
    );
  }

  const backendUrl = (
    process.env.BACKEND_URL ?? "http://localhost:8080"
  ).replace(/\/$/, "");
  const internalSecret =
    process.env.INTERNAL_AUTH_SECRET?.trim() || "mybills-local-internal-secret";

  const backendRes = await fetch(`${backendUrl}/api/auth/google/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Auth": internalSecret,
      "User-Agent": request.headers.get("user-agent") ?? "",
    },
    body: JSON.stringify({
      email: info.email,
      name: info.name ?? "",
      sub: info.sub,
      rememberMe: body.rememberMe !== false,
    }),
    cache: "no-store",
  });

  const data = await backendRes.text();
  const nextRes = new NextResponse(data, {
    status: backendRes.status,
    headers: { "Content-Type": "application/json" },
  });

  const setCookies =
    typeof backendRes.headers.getSetCookie === "function"
      ? backendRes.headers.getSetCookie()
      : [];
  if (setCookies.length > 0) {
    for (const cookie of setCookies) {
      nextRes.headers.append("Set-Cookie", cookie);
    }
  } else {
    const fallbackCookie = backendRes.headers.get("set-cookie");
    if (fallbackCookie) {
      nextRes.headers.set("Set-Cookie", fallbackCookie);
    }
  }

  return nextRes;
}
