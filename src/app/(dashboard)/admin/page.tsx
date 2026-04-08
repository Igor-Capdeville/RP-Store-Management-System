import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import AdminPanel from "@/components/AdminPanel";

export default async function AdminPage() {
  const session = await auth();

  if (session?.user.role !== "MANAGER" && session?.user.role !== "ADMIN") {
    redirect("/orders");
  }

  const [users, products, recentOrders] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.product.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
    prisma.order.findMany({
      take: 20,
      orderBy: { createdAt: "desc" },
      include: { createdBy: { select: { name: true, email: true } }, items: true },
    }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-rye text-leather-dark border-b-2 border-leather-light pb-2">
          Manager&apos;s Office
        </h1>
        <p className="font-typewriter text-leather mt-1 text-sm">
          Manage users, roles, product prices and recent orders.
        </p>
      </div>
      <AdminPanel
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          disabled: u.disabled,
          createdAt: u.createdAt.toISOString(),
        }))}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          ourPrice: Number(p.ourPrice),
          defaultPrice: Number(p.defaultPrice),
          isActive: p.isActive,
        }))}
        orders={recentOrders.map((o) => ({
          id: o.id,
          customerName: o.customerName,
          status: o.status,
          total: Number(o.total),
          depositRequired: o.depositRequired,
          depositPaid: o.depositPaid,
          createdAt: o.createdAt.toISOString(),
          createdBy: o.createdBy.name ?? o.createdBy.email ?? "Unknown",
          itemCount: o.items.length,
        }))}
        currentUserRole={session.user.role}
      />
    </div>
  );
}
