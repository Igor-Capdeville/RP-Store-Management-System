import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import OrderList from "@/components/OrderList";
import CollapsibleSection from "@/components/CollapsibleSection";
import RegisterOrderButton from "@/components/RegisterOrderButton";

export default async function OrdersPage() {
  const [products, activeOrders, session] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.order.findMany({
      where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
      orderBy: { createdAt: "desc" },
      include: {
        items: { include: { product: { select: { name: true, category: true } } } },
        createdBy: { select: { name: true, email: true } },
      },
    }),
    auth(),
  ]);

  const isManager = session?.user?.role === "MANAGER" || session?.user?.role === "ADMIN";

  const formattedProducts = products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    ourPrice: Number(p.ourPrice),
    defaultPrice: Number(p.defaultPrice),
    isKit: p.isKit,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-leather-light pb-2">
        <h1 className="font-rye text-leather-dark text-3xl">Active Orders</h1>
        <RegisterOrderButton 
          products={formattedProducts} 
          userRole={session?.user?.role ?? "EMPLOYEE"} 
          userId={session?.user?.id ?? ""} 
        />
      </div>

      <OrderList
        orders={activeOrders.map((o) => ({
          id: o.id,
          customerName: o.customerName,
          status: o.status,
          total: Number(o.total),
          depositRequired: o.depositRequired,
          depositPaid: o.depositPaid,
          notes: o.notes,
          createdAt: o.createdAt.toISOString(),
          createdBy: o.createdBy.name ?? o.createdBy.email ?? "Unknown",
          items: o.items.map((i) => ({
            id: i.id,
            productName: i.productName,
            category: i.product.category,
            quantity: i.quantity,
            quantityReady: i.quantityReady,
            unitPrice: Number(i.unitPrice),
            lineTotal: Number(i.lineTotal),
            isRepair: i.isRepair,
          })),
        }))}
        isManager={isManager}
      />
    </div>
  );
}
