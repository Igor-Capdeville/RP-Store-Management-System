import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const updateProductSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  ourPrice: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "ourPrice must be a valid decimal")
    .optional(),
  defaultPrice: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "defaultPrice must be a valid decimal")
    .optional(),
  isKit: z.boolean().optional(),
  isActive: z.boolean().optional(),
  lowStock: z.number().int().min(0).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "NONE") {
    return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });
  }

  const product = await prisma.product.findUnique({
    where: { id: params.id },
    include: { inventory: true },
  });

  if (!product) {
    return Response.json({ error: "Product not found", code: "NOT_FOUND" }, { status: 404 });
  }

  return Response.json({ product });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  const existing = await prisma.product.findUnique({
    where: { id: params.id },
    include: { inventory: true },
  });

  if (!existing) {
    return Response.json({ error: "Product not found", code: "NOT_FOUND" }, { status: 404 });
  }

  const updateData = parsed.data;
  const priceChanged =
    (updateData.ourPrice !== undefined &&
      updateData.ourPrice !== existing.ourPrice.toString()) ||
    (updateData.defaultPrice !== undefined &&
      updateData.defaultPrice !== existing.defaultPrice.toString());

  // Build product update
  const productUpdate: Record<string, unknown> = {};
  if (updateData.name !== undefined) productUpdate.name = updateData.name;
  if (updateData.ourPrice !== undefined) productUpdate.ourPrice = updateData.ourPrice;
  if (updateData.defaultPrice !== undefined) productUpdate.defaultPrice = updateData.defaultPrice;
  if (updateData.isKit !== undefined) productUpdate.isKit = updateData.isKit;
  if (updateData.isActive !== undefined) productUpdate.isActive = updateData.isActive;

  const product = await prisma.$transaction(async (tx) => {
    const updated = await tx.product.update({
      where: { id: params.id },
      data: productUpdate,
      include: { inventory: true },
    });

    // Update lowStock on inventory record if provided
    if (updateData.lowStock !== undefined) {
      if (updated.inventory) {
        await tx.inventory.update({
          where: { productId: params.id },
          data: { lowStock: updateData.lowStock },
        });
      } else {
        await tx.inventory.create({
          data: {
            productId: params.id,
            quantity: 0,
            lowStock: updateData.lowStock,
          },
        });
      }
    }

    return updated;
  });

  if (priceChanged) {
    await createAuditLog({
      actor: session.user.email,
      action: "PRODUCT_PRICE_CHANGED",
      target: params.id,
      before: {
        ourPrice: existing.ourPrice.toString(),
        defaultPrice: existing.defaultPrice.toString(),
      },
      after: {
        ourPrice: updateData.ourPrice ?? existing.ourPrice.toString(),
        defaultPrice: updateData.defaultPrice ?? existing.defaultPrice.toString(),
      },
    });
  }

  return Response.json({ product });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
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

  const existing = await prisma.product.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, isActive: true },
  });

  if (!existing) {
    return Response.json({ error: "Product not found", code: "NOT_FOUND" }, { status: 404 });
  }

  if (!existing.isActive) {
    return Response.json(
      { error: "Product is already archived", code: "ALREADY_ARCHIVED" },
      { status: 400 }
    );
  }

  const product = await prisma.product.update({
    where: { id: params.id },
    data: { isActive: false },
  });

  await createAuditLog({
    actor: session.user.email,
    action: "PRODUCT_ARCHIVED",
    target: params.id,
    before: { isActive: true, name: existing.name },
    after: { isActive: false },
  });

  return Response.json({ product });
}
