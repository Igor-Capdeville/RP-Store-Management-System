import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import type { ZodIssue } from "zod";

// Flexible schema matching what the frontend sends
const createOrderSchema = z.object({
  customerName: z.string().min(1).max(100),
  items: z
    .array(
      z.object({
        productId: z.string(),
        productName: z.string(),
        unitPrice: z.number().positive(),
        quantity: z.number().int().positive(),
        lineTotal: z.number(),
        isRepair: z.boolean().optional(),
        laborFee: z.number().nullable().optional(),
      })
    )
    .min(1),
  subtotal: z.number(),
  discountType: z.string().nullable().optional(),
  discountPercent: z.number().nullable().optional(),
  discountAmount: z.number().nullable().optional(),
  total: z.number(),
  depositRequired: z.boolean().optional(),
  depositPaid: z.boolean().optional(),
  isByom: z.boolean().optional(),
  byomMaterialValue: z.number().nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role === "NONE") return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const skip = (page - 1) * limit;

  const validStatuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
  if (status && !validStatuses.includes(status)) {
    return Response.json({ error: "Invalid status value", code: "INVALID_STATUS" }, { status: 400 });
  }

  const where = status ? { status: status as "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" } : {};

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return Response.json({ orders, total, page });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role === "NONE") return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const order = await prisma.$transaction(async (tx) => {
    const newOrder = await tx.order.create({
      data: {
        customerName: data.customerName,
        status: "PENDING",
        subtotal: new Decimal(data.subtotal).toFixed(2),
        discountType: data.discountType ?? null,
        discountPercent: data.discountPercent != null ? new Decimal(data.discountPercent).toFixed(2) : null,
        discountAmount: data.discountAmount != null ? new Decimal(data.discountAmount).toFixed(2) : null,
        total: new Decimal(data.total).toFixed(2),
        depositRequired: data.depositRequired ?? false,
        depositPaid: data.depositPaid ?? false,
        isByom: data.isByom ?? false,
        byomMaterialValue: data.byomMaterialValue != null ? new Decimal(data.byomMaterialValue).toFixed(2) : null,
        notes: data.notes ?? null,
        userId: session.user.id,
        items: {
          create: data.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            unitPrice: new Decimal(item.unitPrice).toFixed(2),
            quantity: item.quantity,
            quantityReady: 0,
            lineTotal: new Decimal(item.lineTotal).toFixed(2),
            isRepair: item.isRepair ?? false,
            laborFee: item.laborFee != null ? new Decimal(item.laborFee).toFixed(2) : null,
          })),
        },
      },
      include: { items: true, createdBy: { select: { id: true, name: true, email: true } } },
    });

    return newOrder;
  });

  await createAuditLog({
    actor: session.user.email,
    action: "ORDER_CREATED",
    target: order.id,
    after: {
      customerName: order.customerName,
      total: order.total.toString(),
      discountType: order.discountType,
    },
  });

  return Response.json({ id: order.id, order }, { status: 201 });
}
