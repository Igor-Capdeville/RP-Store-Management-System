import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateDiscount } from "@/lib/discount";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const createOrderSchema = z.object({
  customerName: z.string().min(1).max(100),
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  requestedDiscount: z.enum(["NONE", "BULK", "LOYALTY", "BYOM"]),
  loyaltyPercent: z.number().min(0).max(10).optional(),
  byomProductIds: z.array(z.string()).optional(),
  isRepairOrder: z.boolean().optional(),
  repairLaborTotal: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "NONE") {
    return Response.json({ error: "Forbidden", code: "NO_ROLE" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const skip = (page - 1) * limit;

  // Validate status if provided
  const validStatuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
  if (status && !validStatuses.includes(status)) {
    return Response.json(
      { error: "Invalid status value", code: "INVALID_STATUS" },
      { status: 400 }
    );
  }

  const where = status ? { status: status as "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" } : {};

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          include: {
            product: {
              select: { id: true, name: true, category: true },
            },
          },
        },
        createdBy: {
          select: { id: true, name: true, email: true },
        },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return Response.json({ orders, total, page });
}

export async function POST(req: NextRequest) {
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

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Fetch all products for the requested items
  const productIds = data.items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    select: { id: true, name: true, ourPrice: true, isKit: true },
  });

  if (products.length !== productIds.length) {
    const foundIds = new Set(products.map((p) => p.id));
    const missing = productIds.filter((id) => !foundIds.has(id));
    return Response.json(
      {
        error: "One or more products not found or inactive",
        code: "PRODUCT_NOT_FOUND",
        missing,
      },
      { status: 400 }
    );
  }

  // Build product map for quick lookup
  const productMap = new Map(products.map((p) => [p.id, p]));

  // Build line items for discount engine
  const lineItems = data.items.map((item) => {
    const product = productMap.get(item.productId)!;
    return {
      ourPrice: product.ourPrice.toString(),
      quantity: item.quantity,
      isKit: product.isKit,
    };
  });

  // Build BYOM line items if applicable
  let byomMaterials: { ourPrice: string; quantity: number }[] | undefined;
  let byomMaterialValue: string | undefined;

  if (data.requestedDiscount === "BYOM" && data.byomProductIds?.length) {
    const byomProducts = await prisma.product.findMany({
      where: { id: { in: data.byomProductIds }, isActive: true },
      select: { id: true, ourPrice: true },
    });

    byomMaterials = byomProducts.map((p) => ({
      ourPrice: p.ourPrice.toString(),
      quantity: 1,
    }));

    // Calculate total BYOM material value for audit trail
    const { default: Decimal } = await import("decimal.js");
    byomMaterialValue = byomProducts
      .reduce((sum, p) => sum.plus(new Decimal(p.ourPrice.toString())), new Decimal("0"))
      .toFixed(2);
  }

  // Call the discount engine
  const discountResult = calculateDiscount({
    lineItems,
    requestedDiscount: data.requestedDiscount,
    loyaltyPercent: data.loyaltyPercent,
    byomMaterials,
    actorRole: session.user.role as "EMPLOYEE" | "MANAGER" | "ADMIN",
    isRepairOrder: data.isRepairOrder,
    repairLaborTotal: data.repairLaborTotal,
  });

  // If manager approval is required and actor is EMPLOYEE, reject
  if (discountResult.requiresManagerApproval && session.user.role === "EMPLOYEE") {
    return Response.json(
      {
        error: "Discount above 15% requires manager approval",
        code: "MANAGER_APPROVAL_REQUIRED",
        warnings: discountResult.warnings,
      },
      { status: 422 }
    );
  }

  // Create order + order items in a transaction
  const order = await prisma.$transaction(async (tx) => {
    const newOrder = await tx.order.create({
      data: {
        customerName: data.customerName,
        status: "PENDING",
        subtotal: discountResult.subtotal,
        discountType: discountResult.discountType !== "NONE" ? discountResult.discountType : null,
        discountPercent: parseFloat(discountResult.discountPercent) > 0
          ? discountResult.discountPercent
          : null,
        discountAmount: parseFloat(discountResult.discountAmount) > 0
          ? discountResult.discountAmount
          : null,
        total: discountResult.total,
        depositRequired: discountResult.depositRequired,
        depositPaid: false,
        isByom: data.requestedDiscount === "BYOM",
        byomMaterialValue: byomMaterialValue ?? null,
        notes: data.notes ?? null,
        userId: session.user.id,
        items: {
          create: data.items.map((item) => {
            const product = productMap.get(item.productId)!;
            const { default: Decimal } = require("decimal.js");
            const lineTotal = new Decimal(product.ourPrice.toString())
              .mul(new Decimal(item.quantity.toString()))
              .toFixed(2);
            return {
              productId: item.productId,
              productName: product.name,
              unitPrice: product.ourPrice.toString(),
              quantity: item.quantity,
              lineTotal,
              isRepair: data.isRepairOrder ?? false,
              laborFee: data.repairLaborTotal ?? null,
            };
          }),
        },
      },
      include: {
        items: true,
        createdBy: {
          select: { id: true, name: true, email: true },
        },
      },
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

  return Response.json(
    {
      order,
      discountResult,
    },
    { status: 201 }
  );
}
