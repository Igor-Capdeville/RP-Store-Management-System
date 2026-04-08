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

  const products = await prisma.product.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      inventory: true,
    },
  });

  const items = products.map((product) => {
    const inventory = product.inventory;
    const isLowStock = inventory
      ? inventory.quantity <= inventory.lowStock
      : true; // no inventory record = treat as low stock

    return {
      product: {
        id: product.id,
        name: product.name,
        category: product.category,
        ourPrice: product.ourPrice,
        defaultPrice: product.defaultPrice,
        isKit: product.isKit,
        isActive: product.isActive,
      },
      inventory: inventory
        ? {
            id: inventory.id,
            quantity: inventory.quantity,
            lowStock: inventory.lowStock,
            updatedAt: inventory.updatedAt,
          }
        : null,
      isLowStock,
    };
  });

  return Response.json({ items });
}
