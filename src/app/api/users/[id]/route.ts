import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const updateUserSchema = z.object({
  role: z.enum(["NONE", "EMPLOYEE", "MANAGER", "ADMIN"]).optional(),
  disabled: z.boolean().optional(),
  name: z.string().min(1).max(100).optional(),
});

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  role: true,
  disabled: true,
  createdAt: true,
  // passwordHash is intentionally excluded
} as const;

function requireAdmin(session: { user: { role: string } } | null) {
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
  return null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  const authError = requireAdmin(session);
  if (authError) return authError;

  const user = await prisma.user.findUnique({
    where: { id: params.id },
    select: USER_SELECT,
  });

  if (!user) {
    return Response.json({ error: "User not found", code: "NOT_FOUND" }, { status: 404 });
  }

  return Response.json({ user });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  const authError = requireAdmin(session);
  if (authError) return authError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: params.id },
    select: USER_SELECT,
  });

  if (!existing) {
    return Response.json({ error: "User not found", code: "NOT_FOUND" }, { status: 404 });
  }

  const { role, disabled, name } = parsed.data;

  // Guard: admin cannot remove their own admin role
  if (
    params.id === session!.user.id &&
    role !== undefined &&
    role !== "ADMIN"
  ) {
    return Response.json(
      {
        error: "Cannot remove your own admin role",
        code: "SELF_DEMOTION",
      },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = {};
  if (role !== undefined) updateData.role = role;
  if (disabled !== undefined) updateData.disabled = disabled;
  if (name !== undefined) updateData.name = name;

  const user = await prisma.user.update({
    where: { id: params.id },
    data: updateData,
    select: USER_SELECT,
  });

  if (role !== undefined && role !== existing.role) {
    await createAuditLog({
      actor: session!.user.email,
      action: "USER_ROLE_CHANGED",
      target: params.id,
      before: { role: existing.role, email: existing.email },
      after: { role, email: existing.email },
    });
  }

  return Response.json({ user });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  const authError = requireAdmin(session);
  if (authError) return authError;

  const existing = await prisma.user.findUnique({
    where: { id: params.id },
    select: USER_SELECT,
  });

  if (!existing) {
    return Response.json({ error: "User not found", code: "NOT_FOUND" }, { status: 404 });
  }

  // Prevent admin from disabling themselves
  if (params.id === session!.user.id) {
    return Response.json(
      {
        error: "Cannot disable your own account",
        code: "SELF_DISABLE",
      },
      { status: 400 }
    );
  }

  const user = await prisma.user.update({
    where: { id: params.id },
    data: { disabled: true },
    select: USER_SELECT,
  });

  await createAuditLog({
    actor: session!.user.email,
    action: "USER_DISABLED",
    target: params.id,
    before: { disabled: false, email: existing.email },
    after: { disabled: true, email: existing.email },
  });

  return Response.json({ user });
}
