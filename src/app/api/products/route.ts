import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import type { ZodIssue } from "zod";

const createProductSchema = z.object({
  name: z.string().min(1).max(100),
  category: z.enum(["GENERAL", "TOOLS", "HARDWARE", "GUNSMITH", "KITS", "METAL_BARS"]),
  ourPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, "ourPrice must be a valid decimal"),
  defaultPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, "defaultPrice must be a valid decimal"),
  isKit: z.boolean().optional(),
  kitDiscount: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "kitDiscount must be a valid decimal")
    .optional(),
  isActive: z.boolean().optional(),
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
  const category = searchParams.get("category");
  const activeOnlyParam = searchParams.get("activeOnly");
  const includeInventoryParam = searchParams.get("includeInventory");

  const activeOnly = activeOnlyParam !== "false"; // defaults to true
  const includeInventory = includeInventoryParam === "true"; // defaults to false

  const validCategories = ["GENERAL", "TOOLS", "HARDWARE", "GUNSMITH", "KITS", "METAL_BARS"];
  if (category && !validCategories.includes(category)) {
    return Response.json(
      { error: "Invalid category value", code: "INVALID_CATEGORY" },
      { status: 400 }
    );
  }

  const where: Record<string, unknown> = {};
  if (activeOnly) where.isActive = true;
  if (category) where.category = category;

  const products = await prisma.product.findMany({
    where,
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: includeInventory ? { inventory: true } : undefined,
  });

  return Response.json({ products });
}

export async function POST(req: NextRequest) {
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

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Validation failed", issues: parsed.error.issues as ZodIssue[] },
      { status: 400 }
    );
  }

  const { default: Decimal } = await import("decimal.js");
  const ourPriceD = new Decimal(parsed.data.ourPrice);
  const defaultPriceD = new Decimal(parsed.data.defaultPrice);

  if (ourPriceD.lte(0)) {
    return Response.json(
      { error: "ourPrice must be greater than 0", code: "INVALID_PRICE" },
      { status: 400 }
    );
  }

  if (defaultPriceD.lt(ourPriceD)) {
    return Response.json(
      {
        error: "defaultPrice must be greater than or equal to ourPrice",
        code: "INVALID_PRICE",
      },
      { status: 400 }
    );
  }

  const product = await prisma.product.create({
    data: {
      name: parsed.data.name,
      category: parsed.data.category,
      ourPrice: parsed.data.ourPrice,
      defaultPrice: parsed.data.defaultPrice,
      isKit: parsed.data.isKit ?? false,
      kitDiscount: parsed.data.kitDiscount ?? "0.10",
      isActive: parsed.data.isActive ?? true,
      inventory: {
        create: {
          quantity: 0,
          lowStock: 5,
        },
      },
    },
    include: { inventory: true },
  });

  await createAuditLog({
    actor: session.user.email,
    action: "PRODUCT_CREATED",
    target: product.id,
    after: {
      name: product.name,
      category: product.category,
      ourPrice: product.ourPrice.toString(),
      defaultPrice: product.defaultPrice.toString(),
    },
  });

  return Response.json({ product }, { status: 201 });
}
