import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  
  const token = await getToken({ 
    req, 
    secret: process.env.NEXTAUTH_SECRET || "default_secret_for_build" // Need a fallback so build doesn't crash if env missing
  });
  
  const session = token ? { user: { role: token.role as string } } : null;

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
}

export const config = {
  matcher: [
    "/api/((?!auth).*)",
    "/orders/:path*",
    "/inventory/:path*",
    "/admin/:path*",
    "/dashboard/:path*",
  ],
};
