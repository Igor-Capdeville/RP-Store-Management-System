import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const updateOrderSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  depositPaid: z.boolean().optional(),
  notes: z.string().max(500).optional(),
  // Fulfillment: map of { itemId: quantityReady }
  fulfillment: z.record(z.string(), z.number().int().min(0)).optional(),
});

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "PENDING", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role === "NONE") return Response.json({ error: "Forbidden" }, { status: 403 });

  const order = await prisma.order.findUnique({
    where: { id: params.id },
    include: {
      items: { include: { product: { select: { id: true, name: true, category: true, ourPrice: true } } } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  return Response.json({ order });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role === "NONE") return Response.json({ error: "Forbidden" }, { status: 403 });

  let body: unknown;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const parsed = updateOrderSchema.safeParse(body);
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
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });

  const { status: newStatus, depositPaid, notes, fulfillment } = parsed.data;

  // Status transitions — only managers/admins can change status
  if (newStatus && newStatus !== order.status) {
    if (!["MANAGER", "ADMIN"].includes(session.user.role)) {
      return Response.json({ error: "Insufficient permissions to change status" }, { status: 403 });
    }
    const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(newStatus)) {
      return Response.json(
        { error: `Invalid transition: ${order.status} → ${newStatus}`, allowed },
        { status: 400 }
      );
    }
  }

  const updatedOrder = await prisma.$transaction(async (tx) => {
    // On COMPLETED: decrement inventory by (quantity - quantityReady already removed)
    if (newStatus === "COMPLETED") {
      for (const item of order.items) {
        const alreadyFulfilled = item.quantityReady;
        const remaining = Math.max(0, item.quantity - alreadyFulfilled);

        if (remaining > 0) {
          const inv = await tx.inventory.findUnique({ where: { productId: item.productId } });
          if (inv) {
            const newQty = Math.max(0, inv.quantity - remaining);
            await tx.inventory.update({
              where: { productId: item.productId },
              data: { quantity: newQty },
            });
            await tx.auditLog.create({
              data: {
                actor: session.user.email,
                action: "INVENTORY_DECREMENTED",
                target: item.productId,
                before: JSON.stringify({ quantity: inv.quantity }),
                after: JSON.stringify({ quantity: newQty, reason: `Order ${order.id} completed` }),
              },
            });
          }
        }
      }
    }

    // Update fulfillment per item (quantityReady) — any employee can mark fulfillment
    if (fulfillment) {
      for (const [itemId, qty] of Object.entries(fulfillment)) {
        const item = order.items.find((i) => i.id === itemId);
        if (!item) continue;
        const clampedQty = Math.min(qty, item.quantity);
        const diff = clampedQty - item.quantityReady;

        await tx.orderItem.update({
          where: { id: itemId },
          data: { quantityReady: clampedQty },
        });

        // Deduct from inventory as items are confirmed ready
        if (diff > 0) {
          const inv = await tx.inventory.findUnique({ where: { productId: item.productId } });
          if (inv) {
            const newQty = Math.max(0, inv.quantity - diff);
            await tx.inventory.update({
              where: { productId: item.productId },
              data: { quantity: newQty },
            });
            await tx.auditLog.create({
              data: {
                actor: session.user.email,
                action: "INVENTORY_DECREMENTED",
                target: item.productId,
                before: JSON.stringify({ quantity: inv.quantity }),
                after: JSON.stringify({ quantity: newQty, reason: `Fulfillment for order ${order.id}` }),
              },
            });
          }
        } else if (diff < 0) {
          // Items marked "un-ready" — return to inventory
          const inv = await tx.inventory.findUnique({ where: { productId: item.productId } });
          if (inv) {
            await tx.inventory.update({
              where: { productId: item.productId },
              data: { quantity: inv.quantity + Math.abs(diff) },
            });
          }
        }
      }
    }

    const updateData: Record<string, unknown> = {};
    if (newStatus) updateData.status = newStatus;
    if (depositPaid !== undefined) updateData.depositPaid = depositPaid;
    if (notes !== undefined) updateData.notes = notes;

    return tx.order.update({
      where: { id: params.id },
      data: updateData,
      include: {
        items: { include: { product: { select: { id: true, name: true, category: true } } } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });
  });

  if (newStatus && newStatus !== order.status) {
    await createAuditLog({
      actor: session.user.email,
      action: "ORDER_STATUS_CHANGED",
      target: params.id,
      before: { status: order.status },
      after: { status: newStatus },
    });
  }

  return Response.json({ order: updatedOrder });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!["MANAGER", "ADMIN"].includes(session.user.role)) {
    return Response.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const order = await prisma.order.findUnique({ where: { id: params.id } });
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  if (order.status === "CANCELLED") {
    return Response.json({ error: "Already cancelled" }, { status: 400 });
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
