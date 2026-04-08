"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";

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

const STATUS_THEMES = {
  STOCKED: { label: "Stocked", color: "bg-leather/20 text-leather-dark border-leather/30" },
  DWINDLING: { label: "Dwindling", color: "bg-rust/20 text-rust border-rust/30 font-bold animate-pulse" },
  DEPLETED: { label: "Depleted", color: "bg-ink/60 text-parchment border-ink font-bold" },
};

export default function InventoryTable({ items: initialItems, isManager }: Props) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("ALL");
  const [filterStock, setFilterStock] = useState<"all" | "low" | "out">("all");
  
  // Modals state
  const [ledgerItem, setLedgerItem] = useState<InventoryItem | null>(null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  
  // Ledger form state
  const [editQty, setEditQty] = useState(0);
  const [editLow, setEditLow] = useState(0);
  
  // Register form state
  const [newProduct, setNewProduct] = useState({
    name: "",
    category: "GENERAL",
    ourPrice: "",
    defaultPrice: "",
  });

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

  const lowCount = items.filter((i) => i.quantity <= i.lowStock && i.quantity > 0).length;
  const outCount = items.filter((i) => i.quantity === 0).length;

  function openLedger(item: InventoryItem) {
    setLedgerItem(item);
    setEditQty(item.quantity);
    setEditLow(item.lowStock);
  }

  async function saveLedger() {
    if (!ledgerItem) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/products/${ledgerItem.productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: editQty, lowStock: editLow }),
      });
      if (res.ok) {
        setItems(prev => prev.map(i => i.id === ledgerItem.id ? { ...i, quantity: editQty, lowStock: editLow } : i));
        setLedgerItem(null);
      }
    } finally {
      setSaving(false);
    }
  }

  async function registerMaterial() {
    setSaving(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newProduct),
      });
      if (res.ok) {
        const { product } = await res.json();
        const newItem: InventoryItem = {
          id: product.inventory[0].id,
          productId: product.id,
          productName: product.name,
          category: product.category,
          quantity: 0,
          lowStock: 5,
          ourPrice: Number(product.ourPrice),
          defaultPrice: Number(product.defaultPrice),
          isActive: product.isActive,
        };
        setItems(prev => [newItem, ...prev]);
        setIsRegisterModalOpen(false);
        setNewProduct({ name: "", category: "GENERAL", ourPrice: "", defaultPrice: "" });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => setFilterStock("all")}
          className={`bg-parchment p-6 rounded-lg border-2 text-left transition-all ${
            filterStock === "all" ? "border-leather shadow-lg scale-[1.02]" : "border-leather-light opacity-80 hover:opacity-100"
          }`}
        >
          <p className="font-rye text-3xl text-leather-dark">{items.length}</p>
          <p className="font-typewriter text-sm text-leather uppercase tracking-widest">Total Wares</p>
        </button>
        <button
          onClick={() => setFilterStock("low")}
          className={`bg-parchment p-6 rounded-lg border-2 text-left transition-all ${
            filterStock === "low" ? "border-rust shadow-lg scale-[1.02]" : "border-leather-light opacity-80 hover:opacity-100"
          }`}
        >
          <p className="font-rye text-3xl text-rust">{lowCount}</p>
          <p className="font-typewriter text-sm text-leather uppercase tracking-widest">Dwindling Stock</p>
        </button>
        <button
          onClick={() => setFilterStock("out")}
          className={`bg-parchment p-6 rounded-lg border-2 text-left transition-all ${
            filterStock === "out" ? "border-ink shadow-lg scale-[1.02]" : "border-leather-light opacity-80 hover:opacity-100"
          }`}
        >
          <p className="font-rye text-3xl text-ink">{outCount}</p>
          <p className="font-typewriter text-sm text-leather uppercase tracking-widest">Depleted Items</p>
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-col md:flex-row gap-3 items-end md:items-center">
        <div className="flex-1 w-full space-y-2">
          <input
            type="text"
            placeholder="Search stock ledger..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-parchment border-2 border-leather-light rounded-lg px-4 py-2 font-typewriter text-sm focus:border-leather outline-none transition-colors"
          />
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={`px-3 py-1 text-xs font-rye rounded border-2 transition-all ${
                  filterCat === cat
                    ? "bg-leather text-parchment border-leather-dark"
                    : "bg-parchment text-leather border-leather-light hover:border-leather"
                }`}
              >
                {cat === "ALL" ? "All Categories" : CATEGORY_LABELS[cat] ?? cat}
              </button>
            ))}
          </div>
        </div>
        {isManager && (
          <button
            onClick={() => setIsRegisterModalOpen(true)}
            className="whitespace-nowrap px-6 py-2 bg-leather text-parchment font-rye rounded shadow-md hover:bg-leather-dark transition-all transform hover:-translate-y-1 active:translate-y-0"
          >
            + Register Material
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border-4 border-leather-light bg-parchment">
        <table className="w-full font-typewriter text-sm">
          <thead className="bg-leather text-parchment text-left">
            <tr>
              <th className="px-4 py-3 font-rye font-normal">Item Description</th>
              <th className="px-4 py-3 font-rye font-normal">Category</th>
              <th className="px-4 py-3 font-rye font-normal text-right">Price</th>
              <th className="px-4 py-3 font-rye font-normal text-right">Stock</th>
              <th className="px-4 py-3 font-rye font-normal text-center">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, idx) => {
              const isOut = item.quantity === 0;
              const isLow = !isOut && item.quantity <= item.lowStock;
              const status = isOut ? "DEPLETED" : isLow ? "DWINDLING" : "STOCKED";
              const theme = STATUS_THEMES[status];

              return (
                <tr
                  key={item.id}
                  className={`border-t border-leather-light hover:bg-parchment-dark transition-colors group ${
                    idx % 2 === 0 ? "bg-parchment" : "bg-parchment/50"
                  }`}
                >
                  <td className="px-4 py-4 font-bold text-leather-dark">{item.productName}</td>
                  <td className="px-4 py-4">
                    <span className="text-xs uppercase tracking-tighter text-leather/60 group-hover:text-leather">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <div className="flex flex-col items-end">
                      <span className="text-leather-dark font-bold">${item.ourPrice.toFixed(2)}</span>
                      <span className="text-[10px] text-leather/40">Def: ${item.defaultPrice.toFixed(2)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <span className={`text-lg font-mono ${isOut ? "text-ink" : isLow ? "text-rust" : "text-leather"}`}>
                      {item.quantity}
                    </span>
                    <span className="text-[10px] ml-1 text-leather/40">/ {item.lowStock} min</span>
                  </td>
                  <td className="px-4 py-4 text-center">
                    <span className={`inline-block px-3 py-1 rounded-full text-[10px] uppercase tracking-widest border ${theme.color}`}>
                      {theme.label}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    {isManager && (
                      <button
                        onClick={() => openLedger(item)}
                        className="opacity-0 group-hover:opacity-100 px-3 py-1 text-xs bg-parchment border-2 border-leather text-leather font-rye rounded hover:bg-leather hover:text-parchment transition-all"
                      >
                        Ledger
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Supply Ledger Modal (Restock) */}
      {ledgerItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/70 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-parchment w-full max-w-md rounded-2xl shadow-2xl border-8 border-leather overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-leather px-8 py-6 flex justify-between items-center text-parchment">
              <div>
                <h3 className="font-rye text-2xl uppercase">Supply Ledger</h3>
                <p className="font-typewriter text-xs text-parchment/60">{ledgerItem.productName}</p>
              </div>
              <button onClick={() => setLedgerItem(null)} className="text-parchment hover:scale-125 transition-transform">✕</button>
            </div>
            
            <div className="p-8 space-y-6 font-typewriter text-leather-dark">
              <div className="bg-parchment-dark p-4 rounded-xl border-2 border-leather-light flex justify-between items-center">
                <span className="text-xs uppercase font-bold text-leather/60">Current Stock</span>
                <span className="text-3xl font-mono text-leather-dark">{editQty}</span>
              </div>

              <div className="space-y-3">
                <label className="block text-xs uppercase tracking-widest font-bold">Adjust Quantity</label>
                <div className="grid grid-cols-3 gap-2">
                  {[5, 10, 50].map(val => (
                    <button
                      key={val}
                      onClick={() => setEditQty(q => q + val)}
                      className="py-2 bg-parchment border-2 border-leather text-leather hover:bg-leather hover:text-parchment rounded-lg transition-all font-rye"
                    >
                      +{val}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  value={editQty}
                  onChange={(e) => setEditQty(parseInt(e.target.value) || 0)}
                  className="w-full bg-parchment border-2 border-leather rounded-xl px-4 py-3 text-2xl font-mono text-center outline-none focus:shadow-inner"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs uppercase tracking-widest font-bold text-rust">Low Stock Threshold</label>
                <div className="flex gap-4 items-center">
                   <input
                    type="range" min="0" max="50"
                    value={editLow}
                    onChange={(e) => setEditLow(parseInt(e.target.value))}
                    className="flex-1 accent-rust"
                  />
                  <span className="w-8 font-mono font-bold text-rust">{editLow}</span>
                </div>
                <p className="text-[10px] italic text-leather/60">An alert will trigger when stock hits this number.</p>
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  onClick={saveLedger}
                  disabled={saving}
                  className="flex-1 bg-leather text-parchment font-rye py-4 rounded-xl shadow-lg hover:bg-leather-dark disabled:opacity-50 transition-all active:scale-95"
                >
                  {saving ? "Signing Ledger..." : "Confirm Shipment"}
                </button>
                <button
                  onClick={() => setLedgerItem(null)}
                  className="px-6 border-2 border-leather-light text-leather font-rye rounded-xl hover:bg-parchment-dark transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register Material Modal */}
      {isRegisterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/70 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-parchment w-full max-w-lg rounded-2xl shadow-2xl border-8 border-leather-light overflow-hidden animate-in slide-in-from-bottom-8 duration-300">
            <div className="bg-leather-light px-8 py-6 flex justify-between items-center text-leather-dark">
              <h3 className="font-rye text-2xl uppercase">Register New Material</h3>
              <button onClick={() => setIsRegisterModalOpen(false)} className="hover:rotate-90 transition-transform">✕</button>
            </div>
            
            <div className="p-8 space-y-4 font-typewriter">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1 col-span-2">
                  <label className="text-xs uppercase font-bold text-leather/60">Material Name</label>
                  <input
                    type="text"
                    value={newProduct.name}
                    onChange={(e) => setNewProduct(p => ({ ...p, name: e.target.value }))}
                    className="w-full bg-parchment border-2 border-leather rounded px-4 py-2 outline-none focus:border-leather-dark"
                    placeholder="e.g. Damascus Steel Ingot"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs uppercase font-bold text-leather/60">Category</label>
                  <select
                    value={newProduct.category}
                    onChange={(e) => setNewProduct(p => ({ ...p, category: e.target.value }))}
                    className="w-full bg-parchment border-2 border-leather rounded px-4 py-2 outline-none"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>{label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs uppercase font-bold text-leather/60">Initial Qty</label>
                  <div className="bg-parchment border-2 border-leather-light rounded px-4 py-2 text-leather/40 italic">
                    Always starts at 0
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs uppercase font-bold text-leather/60">Our Crafting Price</label>
                  <input
                    type="text"
                    value={newProduct.ourPrice}
                    onChange={(e) => setNewProduct(p => ({ ...p, ourPrice: e.target.value }))}
                    className="w-full bg-parchment border-2 border-leather rounded px-4 py-2 outline-none"
                    placeholder="0.00"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs uppercase font-bold text-leather/60">Default Market Price</label>
                  <input
                    type="text"
                    value={newProduct.defaultPrice}
                    onChange={(e) => setNewProduct(p => ({ ...p, defaultPrice: e.target.value }))}
                    className="w-full bg-parchment border-2 border-leather rounded px-4 py-2 outline-none"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="pt-6 flex gap-3">
                <button
                  onClick={registerMaterial}
                  disabled={saving || !newProduct.name || !newProduct.ourPrice}
                  className="flex-1 bg-leather text-parchment font-rye py-4 rounded-xl shadow-lg hover:bg-leather-dark disabled:opacity-50 transition-all font-bold tracking-widest"
                >
                  {saving ? "Registering..." : "Add to Forge Ledger"}
                </button>
                <button
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="px-6 border-2 border-leather text-leather font-rye rounded-xl hover:bg-parchment-dark transition-all"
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
