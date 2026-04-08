"use client";

import { useState, useMemo } from "react";

interface Product {
  id: string;
  name: string;
  category: string;
  ourPrice: number;
  defaultPrice: number;
  isKit: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
  price: number;
  isRepair: boolean;
  isByom: boolean;
  byomValue: number;
}

interface Props {
  products: Product[];
  userRole: string;
  userId: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  GENERAL: "General Goods",
  TOOLS: "Tools",
  HARDWARE: "Hardware",
  GUNSMITH: "Gunsmith",
  KITS: "Weapon Kits",
  METAL_BARS: "Metal Bars",
};

const LABOR_FEES: Record<string, number> = {
  TOOLS: 0.5,
  HARDWARE: 0.25,
  GUNSMITH: 1.0,
  GENERAL: 0.5,
  KITS: 1.0,
  METAL_BARS: 0.25,
};

function calcBulkDiscount(subtotal: number): { pct: number; label: string } {
  if (subtotal >= 200) return { pct: 15, label: "Bulk (≥$200) −15%" };
  if (subtotal >= 100) return { pct: 10, label: "Bulk (≥$100) −10%" };
  if (subtotal >= 50)  return { pct: 5,  label: "Bulk (≥$50) −5%" };
  return { pct: 0, label: "" };
}

export default function OrderCalculator({ products, userRole }: Props) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [discountType, setDiscountType] = useState<"none" | "loyalty" | "bulk">("bulk");
  const [loyaltyPct, setLoyaltyPct] = useState(10);
  const [isByom, setIsByom] = useState(false);
  const [byomMaterialValue, setByomMaterialValue] = useState(0);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedOrderId, setSavedOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(products.map((p) => p.category)));
    return ["ALL", ...cats];
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategory === "ALL" || p.category === selectedCategory;
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [products, search, selectedCategory]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const base = item.price * item.quantity;
      const labor = item.isRepair ? LABOR_FEES[item.product.category] ?? 0.5 : 0;
      const byomDeduct = item.isByom ? item.byomValue : 0;
      return sum + base + labor - byomDeduct;
    }, 0);
  }, [cart]);

  const bulkDiscount = calcBulkDiscount(cartSubtotal);

  const activeDiscount = useMemo(() => {
    if (discountType === "loyalty") return loyaltyPct;
    if (discountType === "bulk") return bulkDiscount.pct;
    return 0;
  }, [discountType, loyaltyPct, bulkDiscount.pct]);

  const discountAmount = (cartSubtotal * activeDiscount) / 100;
  const byomDeductTotal = isByom ? byomMaterialValue : 0;
  const total = Math.max(0, cartSubtotal - discountAmount - byomDeductTotal);
  const needsDeposit = total >= 50;
  const deposit = needsDeposit ? total * 0.5 : 0;

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1, price: product.ourPrice, isRepair: false, isByom: false, byomValue: 0 }];
    });
  }

  function removeFromCart(productId: string) {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  }

  function updateCartItem(productId: string, field: keyof CartItem, value: number | boolean) {
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, [field]: value } : i))
    );
  }

  async function saveOrder() {
    if (!customerName.trim()) { setError("Customer name is required."); return; }
    if (cart.length === 0) { setError("Cart is empty."); return; }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          items: cart.map((i) => ({
            productId: i.product.id,
            productName: i.product.name,
            unitPrice: i.price,
            quantity: i.quantity,
            lineTotal: i.price * i.quantity,
            isRepair: i.isRepair,
            laborFee: i.isRepair ? LABOR_FEES[i.product.category] ?? 0.5 : null,
          })),
          subtotal: cartSubtotal,
          discountType: discountType !== "none" ? discountType : null,
          discountPercent: activeDiscount || null,
          discountAmount: discountAmount || null,
          total,
          depositRequired: needsDeposit,
          depositPaid: false,
          isByom,
          byomMaterialValue: isByom ? byomMaterialValue : null,
          notes,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save order");
      }
      const data = await res.json();
      setSavedOrderId(data.id);
      setCart([]);
      setCustomerName("");
      setNotes("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* LEFT: Product catalog */}
      <div className="lg:col-span-3 space-y-3">
        {/* Search & filter */}
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            placeholder="Search wares..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-western flex-1 min-w-[160px] bg-parchment border border-leather-light rounded px-3 py-2 font-typewriter text-sm"
          />
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2 py-1 text-xs font-typewriter rounded border transition-all ${
                  selectedCategory === cat
                    ? "bg-leather text-parchment border-leather-dark"
                    : "bg-parchment text-leather border-leather-light hover:bg-parchment-dark"
                }`}
              >
                {cat === "ALL" ? "All" : CATEGORY_LABELS[cat] ?? cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[55vh] overflow-y-auto pr-1">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => addToCart(p)}
              className="bg-parchment border border-leather-light hover:border-leather hover:bg-parchment-dark text-left p-3 rounded shadow-sm transition-all group"
            >
              <p className="font-typewriter text-leather-dark text-sm font-semibold leading-tight group-hover:text-rust">
                {p.name}
              </p>
              <p className="font-typewriter text-xs text-leather mt-1">
                Our: <span className="text-leather-dark font-bold">${p.ourPrice.toFixed(2)}</span>
              </p>
              <p className="font-typewriter text-xs text-leather/60">
                Default: ${p.defaultPrice.toFixed(2)}
              </p>
              {p.isKit && (
                <span className="inline-block mt-1 text-[10px] bg-rust/20 text-rust border border-rust/30 px-1 rounded">KIT</span>
              )}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="col-span-3 font-typewriter text-leather/60 italic text-center py-8">No items found.</p>
          )}
        </div>
      </div>

      {/* RIGHT: Docket */}
      <div className="lg:col-span-2 bg-parchment-dark border border-leather-light rounded p-4 space-y-4 flex flex-col">
        <h2 className="font-rye text-leather-dark text-xl border-b border-leather-light pb-2">Customer Docket</h2>

        {/* Customer name */}
        <div>
          <label className="font-typewriter text-leather text-xs block mb-1">Customer Name</label>
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Enter name..."
            className="w-full bg-parchment border border-leather-light rounded px-2 py-1 font-typewriter text-sm focus:border-leather outline-none"
          />
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto space-y-2 max-h-[35vh]">
          {cart.length === 0 && (
            <p className="font-typewriter italic text-leather/60 text-sm text-center py-4">
              No items added yet — click a product to add it.
            </p>
          )}
          {cart.map((item) => (
            <div key={item.product.id} className="bg-parchment border border-leather-light rounded p-2">
              <div className="flex items-center justify-between">
                <span className="font-typewriter text-sm text-leather-dark font-semibold">{item.product.name}</span>
                <button onClick={() => removeFromCart(item.product.id)} className="text-rust text-xs hover:text-rust/70">✕</button>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="number" min={1}
                  value={item.quantity}
                  onChange={(e) => updateCartItem(item.product.id, "quantity", Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-14 bg-parchment-dark border border-leather-light rounded px-1 py-0.5 font-typewriter text-sm text-center"
                />
                <span className="font-typewriter text-xs text-leather">×</span>
                <input
                  type="number" min={item.product.ourPrice} step={0.01}
                  value={item.price}
                  onChange={(e) => updateCartItem(item.product.id, "price", parseFloat(e.target.value) || item.product.ourPrice)}
                  className="w-20 bg-parchment-dark border border-leather-light rounded px-1 py-0.5 font-typewriter text-sm text-center"
                />
                <span className="font-typewriter text-xs text-leather ml-auto">
                  = ${(item.price * item.quantity).toFixed(2)}
                </span>
              </div>
              <div className="flex gap-3 mt-1">
                <label className="flex items-center gap-1 font-typewriter text-xs text-leather cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.isRepair}
                    onChange={(e) => updateCartItem(item.product.id, "isRepair", e.target.checked)}
                  />
                  Repair (+${LABOR_FEES[item.product.category]?.toFixed(2)} labor)
                </label>
                <label className="flex items-center gap-1 font-typewriter text-xs text-leather cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.isByom}
                    onChange={(e) => updateCartItem(item.product.id, "isByom", e.target.checked)}
                  />
                  BYOM
                </label>
              </div>
              {item.isByom && (
                <div className="mt-1 flex items-center gap-1">
                  <span className="font-typewriter text-xs text-leather">Materials value: $</span>
                  <input
                    type="number" min={0} step={0.01}
                    value={item.byomValue}
                    onChange={(e) => updateCartItem(item.product.id, "byomValue", parseFloat(e.target.value) || 0)}
                    className="w-20 bg-parchment-dark border border-leather-light rounded px-1 py-0.5 font-typewriter text-xs text-center"
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Discount */}
        <div className="border-t border-leather-light pt-3 space-y-2">
          <label className="font-typewriter text-leather text-xs block">Discount</label>
          <div className="flex gap-2 flex-wrap">
            {(["none", "bulk", "loyalty"] as const).map((dt) => (
              <button
                key={dt}
                onClick={() => setDiscountType(dt)}
                className={`px-2 py-1 text-xs font-typewriter rounded border transition-all ${
                  discountType === dt
                    ? "bg-leather text-parchment border-leather-dark"
                    : "bg-parchment text-leather border-leather-light hover:bg-parchment-dark"
                }`}
              >
                {dt === "none" ? "None" : dt === "bulk" ? `Bulk ${bulkDiscount.pct > 0 ? `(${bulkDiscount.pct}%)` : "(auto)"}` : "Loyalty"}
              </button>
            ))}
            {discountType === "loyalty" && (
              <div className="flex items-center gap-1">
                <input
                  type="number" min={1} max={userRole === "ADMIN" || userRole === "MANAGER" ? 100 : 15} step={1}
                  value={loyaltyPct}
                  onChange={(e) => setLoyaltyPct(Math.min(parseInt(e.target.value) || 0, userRole === "MANAGER" || userRole === "ADMIN" ? 100 : 15))}
                  className="w-16 bg-parchment border border-leather-light rounded px-1 py-0.5 font-typewriter text-sm text-center"
                />
                <span className="font-typewriter text-xs">%</span>
              </div>
            )}
          </div>

          {/* BYOM global */}
          <label className="flex items-center gap-2 font-typewriter text-xs text-leather cursor-pointer">
            <input type="checkbox" checked={isByom} onChange={(e) => setIsByom(e.target.checked)} />
            Customer brought own materials (global)
          </label>
          {isByom && (
            <div className="flex items-center gap-1">
              <span className="font-typewriter text-xs text-leather">Total materials value: $</span>
              <input
                type="number" min={0} step={0.01}
                value={byomMaterialValue}
                onChange={(e) => setByomMaterialValue(parseFloat(e.target.value) || 0)}
                className="w-20 bg-parchment border border-leather-light rounded px-1 py-0.5 font-typewriter text-xs text-center"
              />
            </div>
          )}

          {/* Notes */}
          <textarea
            placeholder="Order notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="w-full bg-parchment border border-leather-light rounded px-2 py-1 font-typewriter text-xs resize-none focus:border-leather outline-none"
          />
        </div>

        {/* Totals */}
        <div className="border-t border-leather-light pt-3 space-y-1 font-typewriter text-sm">
          <div className="flex justify-between text-leather">
            <span>Subtotal</span>
            <span>${cartSubtotal.toFixed(2)}</span>
          </div>
          {activeDiscount > 0 && (
            <div className="flex justify-between text-rust text-xs">
              <span>{discountType === "bulk" ? bulkDiscount.label : `Loyalty −${loyaltyPct}%`}</span>
              <span>−${discountAmount.toFixed(2)}</span>
            </div>
          )}
          {byomDeductTotal > 0 && (
            <div className="flex justify-between text-rust text-xs">
              <span>BYOM deduction</span>
              <span>−${byomDeductTotal.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-leather-dark font-bold text-base border-t border-leather-light pt-1 mt-1">
            <span>TOTAL</span>
            <span>${total.toFixed(2)}</span>
          </div>
          {needsDeposit && (
            <div className="flex justify-between text-rust text-xs">
              <span>50% deposit required</span>
              <span>${deposit.toFixed(2)}</span>
            </div>
          )}
        </div>

        {error && <p className="text-rust font-typewriter text-xs">{error}</p>}
        {savedOrderId && (
          <p className="text-leather-dark font-typewriter text-xs">
            ✓ Order saved! ID: {savedOrderId.slice(-8)}
          </p>
        )}

        <button
          onClick={saveOrder}
          disabled={saving || cart.length === 0}
          className="w-full btn-western text-base py-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? "Saving..." : "Register Order"}
        </button>
      </div>
    </div>
  );
}
