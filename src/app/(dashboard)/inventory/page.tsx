import { prisma } from "@/lib/db";
import InventoryTable from "@/components/InventoryTable";
import { auth } from "@/lib/auth";

export default async function InventoryPage() {
  const [inventory, session] = await Promise.all([
    prisma.inventory.findMany({
      include: {
        product: true,
      },
      orderBy: { product: { category: "asc" } },
    }),
    auth(),
  ]);

  const isManager = session?.user?.role === "MANAGER" || session?.user?.role === "ADMIN";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-rye text-leather-dark border-b-2 border-leather-light pb-2">
          Stock & Inventory
        </h1>
        <p className="font-typewriter text-leather mt-1 text-sm">
          Manage store wares and raw materials.
        </p>
      </div>
      <InventoryTable
        items={inventory.map((inv) => ({
          id: inv.id,
          productId: inv.productId,
          productName: inv.product.name,
          category: inv.product.category,
          quantity: inv.quantity,
          lowStock: inv.lowStock,
          ourPrice: Number(inv.product.ourPrice),
          defaultPrice: Number(inv.product.defaultPrice),
          isActive: inv.product.isActive,
        }))}
        isManager={isManager}
      />
    </div>
  );
}
