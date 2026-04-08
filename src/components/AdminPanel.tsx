"use client";

import { useState } from "react";

type Role = "NONE" | "EMPLOYEE" | "MANAGER" | "ADMIN";

interface User {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
  disabled: boolean;
  createdAt: string;
}

interface Product {
  id: string;
  name: string;
  category: string;
  ourPrice: number;
  defaultPrice: number;
  isActive: boolean;
}

interface Order {
  id: string;
  customerName: string;
  status: string;
  total: number;
  depositRequired: boolean;
  depositPaid: boolean;
  createdAt: string;
  createdBy: string;
  itemCount: number;
}

interface Props {
  users: User[];
  products: Product[];
  orders: Order[];
  currentUserRole: string;
}

const ROLE_LABELS: Record<Role, string> = {
  NONE: "Awaiting",
  EMPLOYEE: "Employee",
  MANAGER: "Manager",
  ADMIN: "Admin",
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-rust/20 text-rust",
  IN_PROGRESS: "bg-leather/30 text-leather-dark",
  COMPLETED: "bg-leather/20 text-leather-dark",
  CANCELLED: "bg-ink/20 text-ink",
};

type Tab = "users" | "products" | "orders";

export default function AdminPanel({ users: initialUsers, products: initialProducts, orders: initialOrders, currentUserRole }: Props) {
  const [tab, setTab] = useState<Tab>("users");
  const [users, setUsers] = useState(initialUsers);
  const [products, setProducts] = useState(initialProducts);
  const [orders, setOrders] = useState(initialOrders);
  const [saving, setSaving] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [editPrices, setEditPrices] = useState<{ ourPrice: string; defaultPrice: string }>({ ourPrice: "", defaultPrice: "" });

  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userFormData, setUserFormData] = useState({ name: "", email: "", password: "", role: "EMPLOYEE" as Role });

  async function saveUser() {
    setSaving("modal");
    try {
      const isEdit = !!editingUser;
      const url = isEdit ? `/api/users/${editingUser.id}` : "/api/users";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userFormData),
      });

      if (res.ok) {
        const { user } = await res.json();
        if (isEdit) {
          setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
        } else {
          setUsers((prev) => [...prev, user]);
        }
        closeUserModal();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to save user");
      }
    } finally {
      setSaving(null);
    }
  }

  async function deleteUser(userId: string) {
    if (!confirm("Are you sure you want to PERMANENTLY delete this user? This cannot be undone.")) return;
    setSaving(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, { method: "DELETE" });
      if (res.ok) {
        setUsers((prev) => prev.filter((u) => u.id !== userId));
      }
    } finally {
      setSaving(null);
    }
  }

  function openAddUser() {
    setEditingUser(null);
    setUserFormData({ name: "", email: "", password: "", role: "EMPLOYEE" });
    setIsUserModalOpen(true);
  }

  function openEditUser(user: User) {
    setEditingUser(user);
    setUserFormData({ name: user.name || "", email: user.email || "", password: "", role: user.role });
    setIsUserModalOpen(true);
  }

  function closeUserModal() {
    setIsUserModalOpen(false);
    setEditingUser(null);
  }

  async function updateUserRole(userId: string, role: Role) {
    setSaving(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      }
    } finally {
      setSaving(null);
    }
  }

  async function toggleUserDisabled(userId: string, disabled: boolean) {
    setSaving(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabled }),
      });
      if (res.ok) {
        setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, disabled } : u)));
      }
    } finally {
      setSaving(null);
    }
  }

  function startEditProduct(product: Product) {
    setEditingProduct(product.id);
    setEditPrices({ ourPrice: product.ourPrice.toFixed(2), defaultPrice: product.defaultPrice.toFixed(2) });
  }

  async function saveProduct(productId: string) {
    setSaving(productId);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ourPrice: parseFloat(editPrices.ourPrice).toFixed(2),
          defaultPrice: parseFloat(editPrices.defaultPrice).toFixed(2),
        }),
      });
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === productId
              ? { ...p, ourPrice: parseFloat(editPrices.ourPrice), defaultPrice: parseFloat(editPrices.defaultPrice) }
              : p
          )
        );
        setEditingProduct(null);
      }
    } finally {
      setSaving(null);
    }
  }

  async function updateOrderStatus(orderId: string, status: string) {
    setSaving(orderId);
    try {
      await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    } finally {
      setSaving(null);
    }
  }

  async function deleteOrder(orderId: string) {
    if (!confirm("Are you sure you want to PERMANENTLY delete this order? This cannot be undone.")) return;
    setSaving(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setOrders((prev) => prev.filter((o) => o.id !== orderId));
      }
    } finally {
      setSaving(null);
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "users", label: "Staff Roster" },
    { key: "products", label: "Price Ledger" },
    { key: "orders", label: "Order Registry" },
  ];

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="flex gap-1 border-b border-leather-light">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 font-rye text-sm transition-all border-b-2 -mb-px ${
              tab === t.key
                ? "border-leather-dark text-leather-dark"
                : "border-transparent text-leather hover:text-leather-dark"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* USERS TAB */}
      {tab === "users" && (
        <div className="space-y-3">
          <div className="flex justify-end pr-1">
            <button
              onClick={openAddUser}
              className="px-3 py-1.5 bg-leather text-parchment font-rye text-xs rounded shadow-sm hover:bg-leather-dark transition-all transform hover:-translate-y-0.5"
            >
              + Register Staff
            </button>
          </div>
          <div className="overflow-x-auto rounded border border-leather-light">
            <table className="w-full font-typewriter text-sm">
              <thead className="bg-leather text-parchment">
                <tr>
                  <th className="text-left px-3 py-2 font-rye font-normal">Name</th>
                  <th className="text-left px-3 py-2 font-rye font-normal">Email</th>
                  <th className="text-center px-3 py-2 font-rye font-normal">Role</th>
                  <th className="text-center px-3 py-2 font-rye font-normal">Status</th>
                  <th className="text-center px-3 py-2 font-rye font-normal">Joined</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {users.map((user, idx) => (
                  <tr key={user.id} className={`border-t border-leather-light ${idx % 2 === 0 ? "bg-parchment" : "bg-parchment-dark"}`}>
                    <td className="px-3 py-2 text-leather-dark font-semibold">{user.name ?? "—"}</td>
                    <td className="px-3 py-2 text-leather text-xs">{user.email}</td>
                    <td className="px-3 py-2 text-center text-xs">
                      {ROLE_LABELS[user.role]}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`text-xs px-2 py-0.5 rounded ${user.disabled ? "bg-rust/20 text-rust" : "bg-leather/20 text-leather-dark"}`}>
                        {user.disabled ? "Suspended" : "Active"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center text-leather/60 text-xs">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => openEditUser(user)}
                          className="text-xs text-leather hover:text-leather-dark underline"
                        >
                          Edit
                        </button>
                        {currentUserRole === "ADMIN" && user.id !== users.find(u => u.email === "admin@blacksmith.com")?.id && (
                          <button
                            onClick={() => deleteUser(user.id)}
                            disabled={saving === user.id}
                            className="text-xs text-rust hover:text-ink underline disabled:opacity-50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRODUCTS TAB */}
      {tab === "products" && (
        <div className="overflow-x-auto rounded border border-leather-light">
          <table className="w-full font-typewriter text-sm">
            <thead className="bg-leather text-parchment">
              <tr>
                <th className="text-left px-3 py-2 font-rye font-normal">Item</th>
                <th className="text-left px-3 py-2 font-rye font-normal">Category</th>
                <th className="text-right px-3 py-2 font-rye font-normal">Our Price</th>
                <th className="text-right px-3 py-2 font-rye font-normal">Default Price</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {products.map((p, idx) => {
                const isEditing = editingProduct === p.id;
                return (
                  <tr key={p.id} className={`border-t border-leather-light ${idx % 2 === 0 ? "bg-parchment" : "bg-parchment-dark"}`}>
                    <td className="px-3 py-2 text-leather-dark font-semibold">{p.name}</td>
                    <td className="px-3 py-2 text-leather text-xs">{p.category}</td>
                    <td className="px-3 py-2 text-right">
                      {isEditing ? (
                        <input
                          type="number" step={0.01} min={0}
                          value={editPrices.ourPrice}
                          onChange={(e) => setEditPrices((prev) => ({ ...prev, ourPrice: e.target.value }))}
                          className="w-20 bg-parchment border border-leather rounded px-1 py-0.5 text-right outline-none"
                        />
                      ) : (
                        <span>${p.ourPrice.toFixed(2)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-leather/60">
                      {isEditing ? (
                        <input
                          type="number" step={0.01} min={0}
                          value={editPrices.defaultPrice}
                          onChange={(e) => setEditPrices((prev) => ({ ...prev, defaultPrice: e.target.value }))}
                          className="w-20 bg-parchment border border-leather rounded px-1 py-0.5 text-right outline-none"
                        />
                      ) : (
                        <span>${p.defaultPrice.toFixed(2)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {isEditing ? (
                        <div className="flex gap-1 justify-center">
                          <button
                            onClick={() => saveProduct(p.id)}
                            disabled={saving === p.id}
                            className="text-xs bg-leather text-parchment px-2 py-0.5 rounded hover:bg-leather-dark disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button onClick={() => setEditingProduct(null)} className="text-xs bg-parchment-dark text-leather border border-leather-light px-2 py-0.5 rounded">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => startEditProduct(p)} className="text-xs text-leather hover:text-leather-dark underline">
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ORDERS TAB */}
      {tab === "orders" && (
        <div className="overflow-x-auto rounded border border-leather-light">
          <table className="w-full font-typewriter text-sm">
            <thead className="bg-leather text-parchment">
              <tr>
                <th className="text-left px-3 py-2 font-rye font-normal">ID</th>
                <th className="text-left px-3 py-2 font-rye font-normal">Customer</th>
                <th className="text-left px-3 py-2 font-rye font-normal">By</th>
                <th className="text-center px-3 py-2 font-rye font-normal">Items</th>
                <th className="text-right px-3 py-2 font-rye font-normal">Total</th>
                <th className="text-center px-3 py-2 font-rye font-normal">Deposit</th>
                <th className="text-center px-3 py-2 font-rye font-normal">Status</th>
                <th className="text-center px-3 py-2 font-rye font-normal">Date</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order, idx) => (
                <tr key={order.id} className={`border-t border-leather-light ${idx % 2 === 0 ? "bg-parchment" : "bg-parchment-dark"}`}>
                  <td className="px-3 py-2 text-leather/60 text-xs font-mono">#{order.id.slice(-6)}</td>
                  <td className="px-3 py-2 text-leather-dark font-semibold">{order.customerName}</td>
                  <td className="px-3 py-2 text-leather text-xs">{order.createdBy}</td>
                  <td className="px-3 py-2 text-center text-leather">{order.itemCount}</td>
                  <td className="px-3 py-2 text-right text-leather-dark font-bold">${order.total.toFixed(2)}</td>
                  <td className="px-3 py-2 text-center">
                    {order.depositRequired ? (
                      <span className={`text-xs px-1 rounded ${order.depositPaid ? "text-leather-dark" : "text-rust"}`}>
                        {order.depositPaid ? "Paid" : "Due"}
                      </span>
                    ) : (
                      <span className="text-xs text-leather/40">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <select
                      defaultValue={order.status}
                      onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                      className={`text-xs px-2 py-0.5 rounded border-0 outline-none ${STATUS_COLORS[order.status] ?? ""}`}
                    >
                      {["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map((s) => (
                        <option key={s} value={s}>{s.replace("_", " ")}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-center text-leather/60 text-xs">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => deleteOrder(order.id)}
                      disabled={saving === order.id}
                      className="text-xs text-rust hover:text-ink transition-colors disabled:opacity-50"
                      title="Delete Order Permanently"
                    >
                      🗑️
                    </button>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center font-typewriter italic text-leather/60">No orders yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* User Modal */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-sm">
          <div className="bg-parchment w-full max-w-md rounded-lg shadow-2xl border-4 border-leather overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-leather px-6 py-4 flex justify-between items-center">
              <h3 className="font-rye text-parchment text-xl">
                {editingUser ? "Edit Personnel" : "New Staff Registration"}
              </h3>
              <button onClick={closeUserModal} className="text-parchment/60 hover:text-parchment">✕</button>
            </div>
            
            <div className="p-6 space-y-4 font-typewriter">
              <div>
                <label className="block text-xs uppercase tracking-widest text-leather/60 mb-1">Full Name</label>
                <input
                  type="text"
                  value={userFormData.name}
                  onChange={(e) => setUserFormData(p => ({ ...p, name: e.target.value }))}
                  className="w-full bg-parchment border-2 border-leather-light rounded px-3 py-2 text-leather-dark outline-none focus:border-leather"
                  placeholder="e.g. Arthur Morgan"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-widest text-leather/60 mb-1">Email Address</label>
                <input
                  type="email"
                  value={userFormData.email}
                  onChange={(e) => setUserFormData(p => ({ ...p, email: e.target.value }))}
                  className="w-full bg-parchment border-2 border-leather-light rounded px-3 py-2 text-leather-dark outline-none focus:border-leather"
                  placeholder="staff@blacksmith.com"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-widest text-leather/60 mb-1">
                  {editingUser ? "New Password (Optional)" : "Password"}
                </label>
                <input
                  type="password"
                  value={userFormData.password}
                  onChange={(e) => setUserFormData(p => ({ ...p, password: e.target.value }))}
                  className="w-full bg-parchment border-2 border-leather-light rounded px-3 py-2 text-leather-dark outline-none focus:border-leather"
                  placeholder={editingUser ? "Leave blank to keep current" : "Min. 6 characters"}
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-widest text-leather/60 mb-1">Role & Rank</label>
                <select
                  value={userFormData.role}
                  onChange={(e) => setUserFormData(p => ({ ...p, role: e.target.value as Role }))}
                  className="w-full bg-parchment border-2 border-leather-light rounded px-3 py-2 text-leather-dark outline-none focus:border-leather"
                >
                  {(["NONE", "EMPLOYEE", "MANAGER", "ADMIN"] as Role[]).map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  onClick={saveUser}
                  disabled={saving === "modal"}
                  className="flex-1 bg-leather text-parchment font-rye py-3 rounded shadow hover:bg-leather-dark disabled:opacity-50 transition-all active:transform active:scale-95"
                >
                  {saving === "modal" ? "Writing to Ledger..." : editingUser ? "Update Record" : "Enlist Personnel"}
                </button>
                <button
                  onClick={closeUserModal}
                  className="px-6 border-2 border-leather-light text-leather font-rye rounded hover:bg-parchment-dark transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
