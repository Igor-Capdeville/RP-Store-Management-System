import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(_req: NextRequest) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "NONE") {
    return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });
  }
  if (session.user.role !== "ADMIN") {
    return Response.json(
      { error: "Insufficient permissions — ADMIN role required", code: "INSUFFICIENT_ROLE" },
      { status: 403 }
    );
  }

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      role: true,
      disabled: true,
      createdAt: true,
      // passwordHash is intentionally excluded
    },
  });

  return Response.json({ users });
}
