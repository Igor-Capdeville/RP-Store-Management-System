import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import bcrypt from "bcryptjs";

const updateUserSchema = z.object({
  role: z.enum(["NONE", "EMPLOYEE", "MANAGER", "ADMIN"]).optional(),
  disabled: z.boolean().optional(),
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).max(100).optional(),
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
} as const;

function requireAdmin(session: any) {
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "ADMIN") return Response.json({ error: "Forbidden" }, { status: 403 });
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

  if (!user) return Response.json({ error: "User not found" }, { status: 404 });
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
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({
    where: { id: params.id },
  });

  if (!existing) {
    return Response.json({ error: "User not found" }, { status: 404 });
  }

  const { role, disabled, name, email, password } = parsed.data;

  // Guard: admin cannot remove their own admin role
  if (params.id === session!.user.id && role !== undefined && role !== "ADMIN") {
    return Response.json({ error: "Cannot remove your own admin role" }, { status: 400 });
  }

  const updateData: any = {};
  if (role !== undefined) updateData.role = role;
  if (disabled !== undefined) updateData.disabled = disabled;
  if (name !== undefined) updateData.name = name;
  if (email !== undefined) {
    const emailCheck = await prisma.user.findUnique({ where: { email } });
    if (emailCheck && emailCheck.id !== params.id) {
       return Response.json({ error: "Email already in use" }, { status: 400 });
    }
    updateData.email = email;
  }
  if (password !== undefined) {
    updateData.passwordHash = await bcrypt.hash(password, 10);
  }

  const user = await prisma.user.update({
    where: { id: params.id },
    data: updateData,
    select: USER_SELECT,
  });

  await createAuditLog({
    actor: session!.user.email,
    action: "USER_UPDATED",
    target: params.id,
    before: { role: existing.role, email: existing.email, name: existing.name },
    after: { role: user.role, email: user.email, name: user.name },
  });

  return Response.json({ user });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  const authError = requireAdmin(session);
  if (authError) return authError;

  if (params.id === session!.user.id) {
    return Response.json({ error: "Cannot delete your own account" }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { id: params.id } });
  if (!existing) return Response.json({ error: "User not found" }, { status: 404 });

  await prisma.user.delete({ where: { id: params.id } });

  await createAuditLog({
    actor: session!.user.email,
    action: "USER_DELETED",
    target: params.id,
    before: { email: existing.email, role: existing.role },
  });

  return Response.json({ success: true });
}
