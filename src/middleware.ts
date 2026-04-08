import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export default auth(function middleware(
  req: NextRequest & { auth: { user?: { role?: string } } | null }
) {
  const { pathname } = req.nextUrl;
  const session = req.auth;

  // API routes (except /api/auth) — return JSON errors
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth")) {
    if (!session) {
      return Response.json(
        { error: "Unauthorized", code: "UNAUTHENTICATED" },
        { status: 401 }
      );
    }
    if (session.user?.role === "NONE") {
      return Response.json(
        { error: "Forbidden", code: "NO_ROLE" },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  // Protected page routes — redirect to login or awaiting-access
  const protectedPaths = ["/orders", "/inventory", "/admin", "/dashboard"];
  const isProtected = protectedPaths.some((p) => pathname.startsWith(p));

  if (isProtected) {
    if (!session) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (session.user?.role === "NONE") {
      return NextResponse.redirect(new URL("/awaiting-access", req.url));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Match all API routes except /api/auth
    "/api/((?!auth).*)",
    // Match protected page routes
    "/orders/:path*",
    "/inventory/:path*",
    "/admin/:path*",
    "/dashboard/:path*",
  ],
};
