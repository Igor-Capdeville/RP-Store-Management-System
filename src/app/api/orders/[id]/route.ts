import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const updateStatusSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
  depositPaid: z.boolean().optional(),
});

// Allowed order status transitions
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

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

  const order = await prisma.order.findUnique({
    where: { id: params.id },
    include: {
      items: {
        include: {
          product: {
            select: { id: true, name: true, category: true, ourPrice: true },
          },
        },
      },
      createdBy: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  if (!order) {
    return Response.json({ error: "Order not found", code: "NOT_FOUND" }, { status: 404 });
  }

  return Response.json({ order });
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
  if (!["MANAGER", "ADMIN"].includes(session.user.role)) {
    return Response.json(
      { error: "Insufficient permissions", code: "INSUFFICIENT_ROLE" },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateStatusSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { id: params.id },
    include: { items: true },
  });

  if (!order) {
    return Response.json({ error: "Order not found", code: "NOT_FOUND" }, { status: 404 });
  }

  const { status: newStatus, depositPaid } = parsed.data;
  const allowedNext = ALLOWED_TRANSITIONS[order.status];

  if (!allowedNext.includes(newStatus)) {
    return Response.json(
      {
        error: `Invalid status transition from ${order.status} to ${newStatus}`,
        code: "INVALID_TRANSITION",
        allowed: allowedNext,
      },
      { status: 400 }
    );
  }

  const updatedOrder = await prisma.$transaction(async (tx) => {
    // On COMPLETED: decrement inventory for each order item
    if (newStatus === "COMPLETED") {
      for (const item of order.items) {
        const inventory = await tx.inventory.findUnique({
          where: { productId: item.productId },
        });

        if (inventory) {
          const beforeQty = inventory.quantity;
          const newQty = Math.max(0, inventory.quantity - item.quantity);

          await tx.inventory.update({
            where: { productId: item.productId },
            data: { quantity: newQty },
          });

          await tx.auditLog.create({
            data: {
              actor: session.user.email,
              action: "INVENTORY_DECREMENTED",
              target: item.productId,
              before: JSON.stringify({ quantity: beforeQty }),
              after: JSON.stringify({ quantity: newQty, reason: `Order ${order.id} completed` }),
            },
          });
        } else {
          // Create inventory record at 0 then decrement (guard against negative)
          const newQty = Math.max(0, 0 - item.quantity);
          await tx.inventory.create({
            data: {
              productId: item.productId,
              quantity: newQty,
              lowStock: 5,
            },
          });

          await tx.auditLog.create({
            data: {
              actor: session.user.email,
              action: "INVENTORY_DECREMENTED",
              target: item.productId,
              before: JSON.stringify({ quantity: 0 }),
              after: JSON.stringify({ quantity: newQty, reason: `Order ${order.id} completed` }),
            },
          });
        }
      }
    }

    const updated = await tx.order.update({
      where: { id: params.id },
      data: {
        status: newStatus,
        ...(depositPaid !== undefined && { depositPaid }),
      },
      include: {
        items: true,
        createdBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return updated;
  });

  await createAuditLog({
    actor: session.user.email,
    action: "ORDER_STATUS_CHANGED",
    target: params.id,
    before: { status: order.status },
    after: { status: newStatus },
  });

  return Response.json({ order: updatedOrder });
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
  if (!["MANAGER", "ADMIN"].includes(session.user.role)) {
    return Response.json(
      { error: "Insufficient permissions", code: "INSUFFICIENT_ROLE" },
      { status: 403 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { id: params.id },
  });

  if (!order) {
    return Response.json({ error: "Order not found", code: "NOT_FOUND" }, { status: 404 });
  }

  if (order.status === "CANCELLED") {
    return Response.json(
      { error: "Order is already cancelled", code: "ALREADY_CANCELLED" },
      { status: 400 }
    );
  }

  const updated = await prisma.order.update({
    where: { id: params.id },
    data: { status: "CANCELLED" },
  });

  await createAuditLog({
    actor: session.user.email,
    action: "ORDER_CANCELLED",
    target: params.id,
    before: { status: order.status },
    after: { status: "CANCELLED" },
  });

  return Response.json({ order: updated });
}
