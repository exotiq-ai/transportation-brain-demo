import { NextResponse, type NextRequest } from "next/server";
import { GATE_COOKIE, gateToken } from "@/lib/gate";

export function middleware(req: NextRequest) {
  const passcode = process.env.DEMO_PASSCODE;
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/gate")) return NextResponse.next();
  // Deliberate opt-out for a shareable preview link. The simulated-data banner still shows on every page.
  if (process.env.DEMO_OPEN === "true") return NextResponse.next();
  // No passcode set: open in local development, closed everywhere else.
  if (!passcode) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return NextResponse.redirect(new URL("/gate?unset=1", req.url));
  }
  if (req.cookies.get(GATE_COOKIE)?.value === gateToken(passcode)) return NextResponse.next();
  return NextResponse.redirect(new URL("/gate", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"] };
