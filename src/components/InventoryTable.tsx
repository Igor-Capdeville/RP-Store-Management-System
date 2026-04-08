"use client";

import { useState, useMemo } from "react";

interface InventoryItem {
  id: string;
  productId: string;
  productName: string;
  category: string;
  quantity: number;
  lowStock: number;
  ourPrice: number;
  defaultPrice: number;
  isActive: boolean;
}

interface Props {
  items: InventoryItem[];
  isManager: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  GENERAL: "General",
  TOOLS: "Tools",
  HARDWARE: "Hardware",
  GUNSMITH: "Gunsmith",
  KITS: "Kits",
  METAL_BARS: "Metal Bars",
};

export default function InventoryTable({ items, isManager }: Props) {
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("ALL");
  const [filterStock, setFilterStock] = useState<"all" | "low" | "out">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState(0);
  const [editLow, setEditLow] = useState(0);
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(items.map((i) => i.category)));
    return ["ALL", ...cats];
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchCat = filterCat === "ALL" || item.category === filterCat;
      const matchSearch = item.productName.toLowerCase().includes(search.toLowerCase());
      const matchStock =
        filterStock === "all" ||
        (filterStock === "low" && item.quantity <= item.lowStock && item.quantity > 0) ||
        (filterStock === "out" && item.quantity === 0);
      return matchCat && matchSearch && matchStock;
    });
  }, [items, search, filterCat, filterStock]);

  function startEdit(item: InventoryItem) {
    setEditingId(item.id);
    setEditQty(item.quantity);
    setEditLow(item.lowStock);
  }

  async function saveEdit(item: InventoryItem) {
    setSaving(true);
    try {
      await fetch(`/api/products/${item.productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: editQty, lowStock: editLow }),
      });
      // optimistic update; page will refresh on next navigation
      item.quantity = editQty;
      item.lowStock = editLow;
      setEditingId(null);
    } catch {
      // silent fail
    } finally {
      setSaving(false);
    }
  }

  const lowCount = items.filter((i) => i.quantity <= i.lowStock && i.quantity > 0).length;
  const outCount = items.filter((i) => i.quantity === 0).length;

  return (
    <div className="space-y-3">
      {/* Stats */}
      <div className="flex gap-3 flex-wrap">
        <div
          className={`bg-parchment border rounded px-4 py-2 text-center cursor-pointer transition-colors ${filterStock === "all" ? "border-leather" : "border-leather-light"}`}
          onClick={() => setFilterStock("all")}
        >
          <p className="font-rye text-leather-dark text-xl">{items.length}</p>
          <p className="font-typewriter text-xs text-leather">Total Products</p>
        </div>
        <div
          className={`bg-parchment border rounded px-4 py-2 text-center cursor-pointer ${filterStock === "low" ? "border-rust" : "border-leather-light"}`}
          onClick={() => setFilterStock(filterStock === "low" ? "all" : "low")}
        >
          <p className="font-rye text-rust text-xl">{lowCount}</p>
          <p className="font-typewriter text-xs text-leather">Low Stock</p>
        </div>
        <div
          className={`bg-parchment border rounded px-4 py-2 text-center cursor-pointer ${filterStock === "out" ? "border-rust" : "border-leather-light"}`}
          onClick={() => setFilterStock(filterStock === "out" ? "all" : "out")}
        >
          <p className="font-rye text-ink text-xl">{outCount}</p>
          <p className="font-typewriter text-xs text-leather">Out of Stock</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <input
          type="text"
          placeholder="Search stock..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[160px] bg-parchment border border-leather-light rounded px-3 py-1.5 font-typewriter text-sm focus:border-leather outline-none"
        />
        <div className="flex flex-wrap gap-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCat(cat)}
              className={`px-2 py-1 text-xs font-typewriter rounded border transition-all ${
                filterCat === cat
                  ? "bg-leather text-parchment border-leather-dark"
                  : "bg-parchment text-leather border-leather-light hover:bg-parchment-dark"
              }`}
            >
              {cat === "ALL" ? "All" : CATEGORY_LABELS[cat] ?? cat}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded border border-leather-light">
        <table className="w-full font-typewriter text-sm">
          <thead className="bg-leather text-parchment">
            <tr>
              <th className="text-left px-3 py-2 font-rye font-normal">Item</th>
              <th className="text-left px-3 py-2 font-rye font-normal">Category</th>
              <th className="text-right px-3 py-2 font-rye font-normal">Our Price</th>
              <th className="text-right px-3 py-2 font-rye font-normal">Default</th>
              <th className="text-right px-3 py-2 font-rye font-normal">Qty</th>
              <th className="text-right px-3 py-2 font-rye font-normal">Low At</th>
              <th className="text-center px-3 py-2 font-rye font-normal">Status</th>
              {isManager && <th className="px-3 py-2"></th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, idx) => {
              const isOut = item.quantity === 0;
              const isLow = !isOut && item.quantity <= item.lowStock;
              const isEditing = editingId === item.id;

              return (
                <tr
                  key={item.id}
                  className={`border-t border-leather-light transition-colors ${
                    idx % 2 === 0 ? "bg-parchment" : "bg-parchment-dark"
                  } ${isOut ? "opacity-60" : ""}`}
                >
                  <td className="px-3 py-2 text-leather-dark font-semibold">{item.productName}</td>
                  <td className="px-3 py-2 text-leather text-xs">{CATEGORY_LABELS[item.category] ?? item.category}</td>
                  <td className="px-3 py-2 text-right text-leather-dark">${item.ourPrice.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right text-leather/60">${item.defaultPrice.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">
                    {isEditing ? (
                      <input
                        type="number" min={0}
                        value={editQty}
                        onChange={(e) => setEditQty(parseInt(e.target.value) || 0)}
                        className="w-16 bg-parchment border border-leather rounded px-1 py-0.5 text-center outline-none"
                      />
                    ) : (
                      <span className={isOut ? "text-ink font-bold" : isLow ? "text-rust font-bold" : "text-leather-dark"}>
                        {item.quantity}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isEditing ? (
                      <input
                        type="number" min={0}
                        value={editLow}
                        onChange={(e) => setEditLow(parseInt(e.target.value) || 0)}
                        className="w-16 bg-parchment border border-leather rounded px-1 py-0.5 text-center outline-none"
                      />
                    ) : (
                      <span className="text-leather/60">{item.lowStock}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {isOut ? (
                      <span className="bg-ink/20 text-ink text-xs px-2 py-0.5 rounded">Out</span>
                    ) : isLow ? (
                      <span className="bg-rust/20 text-rust text-xs px-2 py-0.5 rounded">Low</span>
                    ) : (
                      <span className="bg-leather/20 text-leather-dark text-xs px-2 py-0.5 rounded">OK</span>
                    )}
                  </td>
                  {isManager && (
                    <td className="px-3 py-2 text-center">
                      {isEditing ? (
                        <div className="flex gap-1 justify-center">
                          <button
                            onClick={() => saveEdit(item)}
                            disabled={saving}
                            className="text-xs bg-leather text-parchment px-2 py-0.5 rounded hover:bg-leather-dark disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="text-xs bg-parchment-dark text-leather border border-leather-light px-2 py-0.5 rounded"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(item)}
                          className="text-xs text-leather hover:text-leather-dark underline"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center font-typewriter italic text-leather/60">
                  No items found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
