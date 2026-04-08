"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface OrderItem {
  id: string;
  productName: string;
  category: string;
  quantity: number;
  quantityReady: number;
  unitPrice: number;
  lineTotal: number;
  isRepair: boolean;
}

interface Order {
  id: string;
  customerName: string;
  status: string;
  total: number;
  depositRequired: boolean;
  depositPaid: boolean;
  notes: string | null;
  createdAt: string;
  createdBy: string;
  items: OrderItem[];
}

interface Props {
  orders: Order[];
  isManager: boolean;
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-rust/20 text-rust border border-rust/30",
  IN_PROGRESS: "bg-leather/30 text-leather-dark border border-leather/40",
  COMPLETED: "bg-leather/20 text-leather-dark border border-leather/30",
  CANCELLED: "bg-ink/20 text-ink border border-ink/30",
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export default function OrderList({ orders: initialOrders, isManager }: Props) {
  const [orders, setOrders] = useState(initialOrders);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const router = useRouter();

  // Sync state with props when server refetches (e.g. after adding an order)
  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    router.refresh();
    // Simulate a bit of delay for UX feedback
    setTimeout(() => setIsRefreshing(false), 800);
  };

  function toggleExpand(orderId: string) {
    setExpanded((prev) => (prev === orderId ? null : orderId));
  }

  async function updateFulfillment(orderId: string, itemId: string, quantity: number) {
    // Optimistically update the state first so the UI is responsive
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              items: o.items.map((item) =>
                item.id === itemId ? { ...item, quantityReady: quantity } : item
              ),
            }
          : o
      )
    );

    setSaving(itemId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fulfillment: { [itemId]: quantity } }),
      });
      if (!res.ok) {
        // Revert on error? For now just alert if failed
        const data = await res.json();
        console.error("Fulfillment update failed:", data.error);
        router.refresh(); // Refresh to get correct state from server
      }
    } catch (err) {
      console.error("Fulfillment update error:", err);
      router.refresh();
    } finally {
      setSaving(null);
    }
  }

  async function updateStatus(orderId: string, status: string, extraData?: Record<string, unknown>) {
    setSaving(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...extraData }),
      });
      if (res.ok) {
        // Only remove from list if it's no longer an "active" status
        const activeStatuses = ["PENDING", "IN_PROGRESS"];
        if (activeStatuses.includes(status)) {
          setOrders((prev) =>
            prev.map((o) => (o.id === orderId ? { ...o, status } : o))
          );
        } else {
          setOrders((prev) => prev.filter((o) => o.id !== orderId));
        }
        router.refresh();
      } else {
        const data = await res.json();
        alert(data.error ?? "Failed to update status");
      }
    } finally {
      setSaving(null);
    }
  }

  async function toggleDeposit(orderId: string, paid: boolean) {
    setSaving(orderId + "-deposit");
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ depositPaid: paid }),
      });
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, depositPaid: paid } : o))
        );
      }
    } finally {
      setSaving(null);
    }
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 bg-parchment/50 border border-dashed border-leather-light rounded">
        <p className="font-typewriter italic text-leather/60 text-sm mb-4">
          No active orders in the ledger.
        </p>
        <button
          onClick={handleRefresh}
          className="text-xs font-typewriter underline text-leather hover:text-leather-dark flex items-center gap-1"
        >
          <span className={isRefreshing ? "animate-spin" : ""}>↻</span>
          Check for updates
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Manual Refresh Bar */}
      <div className="flex justify-end pr-1">
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="text-[10px] font-typewriter uppercase tracking-widest text-leather/40 hover:text-leather-dark flex items-center gap-1 transition-colors"
        >
          <span className={isRefreshing ? "animate-spin" : ""}>↻</span>
          {isRefreshing ? "Checking..." : "Sync Ledger"}
        </button>
      </div>
      {orders.map((order) => {
        const isOpen = expanded === order.id;
        const totalItems = order.items.reduce((s, i) => s + i.quantity, 0);
        const readyItems = order.items.reduce((s, i) => s + i.quantityReady, 0);
        const fullyReady = readyItems >= totalItems;
        const progress = totalItems > 0 ? Math.round((readyItems / totalItems) * 100) : 0;

        return (
          <div
            key={order.id}
            className="bg-parchment border border-leather-light rounded shadow-sm overflow-hidden"
          >
            {/* Header row */}
            <div
              className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-parchment-dark transition-colors"
              onClick={() => toggleExpand(order.id)}
            >
              {/* Status badge */}
              <span className={`text-xs px-2 py-0.5 rounded font-typewriter whitespace-nowrap ${STATUS_STYLES[order.status]}`}>
                {STATUS_LABELS[order.status]}
              </span>

              {/* Customer */}
              <div className="flex-1 min-w-0">
                <p className="font-rye text-leather-dark text-base leading-tight truncate">{order.customerName}</p>
                <p className="font-typewriter text-xs text-leather/60">
                  {order.items.length} item type{order.items.length !== 1 ? "s" : ""} — by {order.createdBy} — {new Date(order.createdAt).toLocaleDateString()}
                </p>
              </div>

              {/* Progress */}
              <div className="hidden sm:flex flex-col items-end gap-1 min-w-[100px]">
                <div className="w-24 h-1.5 bg-leather/20 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${fullyReady ? "bg-leather-dark" : "bg-rust"}`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className="font-typewriter text-xs text-leather/60">{readyItems}/{totalItems} ready</span>
              </div>

              {/* Total */}
              <div className="text-right">
                <p className="font-rye text-leather-dark">${order.total.toFixed(2)}</p>
                {order.depositRequired && (
                  <p className={`font-typewriter text-xs ${order.depositPaid ? "text-leather/60" : "text-rust"}`}>
                    {order.depositPaid ? "Deposit paid" : "Deposit due"}
                  </p>
                )}
              </div>

              <span className="text-leather/50 text-sm">{isOpen ? "▲" : "▼"}</span>
            </div>

            {/* Expanded detail */}
            {isOpen && (
              <div className="border-t border-leather-light px-4 py-3 space-y-4">
                {/* Items fulfillment */}
                <div className="space-y-2">
                  <p className="font-rye text-leather-dark text-sm">Item Fulfillment</p>
                  {order.items.map((item) => {
                    const itemDone = item.quantityReady >= item.quantity;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 p-2 rounded border transition-colors ${
                          itemDone ? "bg-leather/10 border-leather/30" : "bg-parchment-dark border-leather-light"
                        }`}
                      >
                        <div className="flex-1">
                          <p className={`font-typewriter text-sm font-semibold ${itemDone ? "line-through text-leather/50" : "text-leather-dark"}`}>
                            {item.productName}
                            {item.isRepair && <span className="ml-1 text-xs text-rust">[Repair]</span>}
                          </p>
                          <p className="font-typewriter text-xs text-leather/60">
                            {item.quantity}× @ ${item.unitPrice.toFixed(2)}
                          </p>
                        </div>

                        {/* Ready counter */}
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => updateFulfillment(order.id, item.id, Math.max(0, item.quantityReady - 1))}
                            disabled={item.quantityReady <= 0 || saving === item.id}
                            className="w-7 h-7 flex items-center justify-center bg-parchment border border-leather-light rounded hover:bg-parchment-dark disabled:opacity-40 font-bold text-leather-dark"
                          >
                            −
                          </button>
                          <div className="flex items-center gap-0.5">
                            <input
                              type="number"
                              min={0}
                              max={item.quantity}
                              value={item.quantityReady}
                              onChange={(e) => {
                                const val = Math.min(item.quantity, Math.max(0, parseInt(e.target.value) || 0));
                                updateFulfillment(order.id, item.id, val);
                              }}
                              className={`w-14 text-center font-rye text-base bg-parchment border rounded px-1 py-0.5 outline-none focus:border-leather [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                item.quantityReady >= item.quantity
                                  ? "border-leather/30 text-leather-dark"
                                  : "border-rust/40 text-rust"
                              }`}
                            />
                            <span className="font-typewriter text-leather/60 text-sm">/{item.quantity}</span>
                          </div>
                          <button
                            onClick={() => updateFulfillment(order.id, item.id, Math.min(item.quantity, item.quantityReady + 1))}
                            disabled={item.quantityReady >= item.quantity || saving === item.id}
                            className="w-7 h-7 flex items-center justify-center bg-leather text-parchment rounded hover:bg-leather-dark disabled:opacity-40 font-bold"
                          >
                            +
                          </button>
                          {!itemDone && (
                            <button
                              onClick={() => updateFulfillment(order.id, item.id, item.quantity)}
                              disabled={saving === item.id}
                              className="text-xs font-typewriter text-leather/60 hover:text-leather-dark underline ml-1 disabled:opacity-40"
                            >
                              All
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Notes */}
                {order.notes && (
                  <div className="bg-parchment-dark border border-leather-light rounded p-2">
                    <p className="font-typewriter text-xs text-leather italic">"{order.notes}"</p>
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-1 border-t border-leather-light">
                  {/* Deposit toggle */}
                  {order.depositRequired && (
                    <button
                      onClick={() => toggleDeposit(order.id, !order.depositPaid)}
                      disabled={saving === order.id + "-deposit"}
                      className={`font-typewriter text-sm px-3 py-1 rounded border transition-all disabled:opacity-50 ${
                        order.depositPaid
                          ? "bg-leather/20 border-leather/30 text-leather-dark"
                          : "bg-rust/20 border-rust/30 text-rust hover:bg-rust/30"
                      }`}
                    >
                      {order.depositPaid ? "✓ Deposit Paid" : "Mark Deposit Paid"}
                    </button>
                  )}

                  {/* Status transitions — manager only */}
                  {isManager && order.status === "PENDING" && (
                    <button
                      onClick={() => updateStatus(order.id, "IN_PROGRESS")}
                      disabled={saving === order.id}
                      className="font-typewriter text-sm px-3 py-1 rounded border bg-leather/20 border-leather/40 text-leather-dark hover:bg-leather/30 disabled:opacity-50"
                    >
                      → Mark In Progress
                    </button>
                  )}
                  {isManager && order.status === "IN_PROGRESS" && (
                    <>
                      <button
                        onClick={() => updateStatus(order.id, "COMPLETED")}
                        disabled={saving === order.id || !fullyReady}
                        title={!fullyReady ? "Mark all items ready first" : ""}
                        className="font-typewriter text-sm px-3 py-1 rounded border bg-leather text-parchment border-leather-dark hover:bg-leather-dark disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ✓ Complete Order
                      </button>
                      <button
                        onClick={() => updateStatus(order.id, "PENDING")}
                        disabled={saving === order.id}
                        className="font-typewriter text-sm px-3 py-1 rounded border bg-parchment-dark border-leather-light text-leather hover:bg-parchment disabled:opacity-50"
                      >
                        ← Back to Pending
                      </button>
                    </>
                  )}
                  {isManager && (
                    <button
                      onClick={() => {
                        if (confirm("Cancel this order?")) updateStatus(order.id, "CANCELLED");
                      }}
                      disabled={saving === order.id}
                      className="font-typewriter text-sm px-3 py-1 rounded border bg-rust/10 border-rust/30 text-rust hover:bg-rust/20 disabled:opacity-50 ml-auto"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
