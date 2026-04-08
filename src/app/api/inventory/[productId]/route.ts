import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const adjustSchema = z.object({
  adjustment: z.number().int().refine((n) => n !== 0, {
    message: "Adjustment must be non-zero",
  }),
  reason: z.string().min(1).max(200),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { productId: string } }
) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "NONE") {
    return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = adjustSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  // Verify product exists
  const product = await prisma.product.findUnique({
    where: { id: params.productId },
    select: { id: true, name: true },
  });

  if (!product) {
    return Response.json(
      { error: "Product not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  const { adjustment, reason } = parsed.data;

  // Find or create inventory record
  let inventory = await prisma.inventory.findUnique({
    where: { productId: params.productId },
  });

  const beforeQty = inventory?.quantity ?? 0;
  const newQty = beforeQty + adjustment;

  if (newQty < 0) {
    return Response.json(
      {
        error: "Quantity cannot go below 0",
        code: "NEGATIVE_QUANTITY",
        current: beforeQty,
        requested: adjustment,
      },
      { status: 400 }
    );
  }

  if (inventory) {
    inventory = await prisma.inventory.update({
      where: { productId: params.productId },
      data: { quantity: newQty },
    });
  } else {
    inventory = await prisma.inventory.create({
      data: {
        productId: params.productId,
        quantity: newQty,
        lowStock: 5,
      },
    });
  }

  await createAuditLog({
    actor: session.user.email,
    action: "INVENTORY_ADJUSTED",
    target: params.productId,
    before: { quantity: beforeQty },
    after: { quantity: newQty, reason },
  });

  return Response.json({
    inventory,
    before: beforeQty,
    after: newQty,
    adjustment,
  });
}
