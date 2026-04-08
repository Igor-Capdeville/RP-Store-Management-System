"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";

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
  onSuccess?: () => void;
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

export default function OrderCalculator({ products, userRole, onSuccess }: Props) {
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
  const router = useRouter();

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
          subtotal: Number(cartSubtotal.toFixed(2)),
          discountType: discountType !== "none" ? discountType.toUpperCase() : null,
          discountPercent: activeDiscount || null,
          discountAmount: Number(discountAmount.toFixed(2)) || null,
          total: Number(total.toFixed(2)),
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
      
      router.refresh();
      if (onSuccess) {
        onSuccess();
      } else {
        setSavedOrderId("SAVED");
        setCart([]);
        setCustomerName("");
        setNotes("");
      }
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
            className="input-western flex-1 min-w-[160px] bg-parchment border border-leather-light rounded px-3 py-2 font-typewriter text-sm outline-none focus:border-leather"
          />
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2 py-1 text-xs font-typewriter rounded border transition-all ${
                  selectedCategory === cat
                    ? "bg-leather text-parchment border-leather-dark shadow-inner"
                    : "bg-parchment text-leather border-leather-light hover:bg-parchment-dark"
                }`}
              >
                {cat === "ALL" ? "All" : CATEGORY_LABELS[cat] ?? cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[60vh] overflow-y-auto pr-1">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => addToCart(p)}
              className="bg-parchment border border-leather-light hover:border-leather hover:bg-leather/5 text-left p-3 rounded shadow-sm transition-all group active:translate-y-0.5"
            >
              <p className="font-typewriter text-leather-dark text-sm font-semibold leading-tight group-hover:text-rust">
                {p.name}
              </p>
              <p className="font-typewriter text-xs text-leather mt-1">
                Our: <span className="text-leather-dark font-bold">${p.ourPrice.toFixed(2)}</span>
              </p>
              <p className="font-typewriter text-xs text-leather/60 italic">
                Default: ${p.defaultPrice.toFixed(2)}
              </p>
              {p.isKit && (
                <span className="inline-block mt-1 text-[10px] bg-rust/20 text-rust border border-rust/30 px-1 rounded font-bold">KIT</span>
              )}
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-3 font-typewriter text-leather/60 italic text-center py-12 border-2 border-dashed border-leather-light rounded">
              No items found in this section.
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Docket */}
      <div className="lg:col-span-2 bg-parchment-dark border border-leather-light rounded p-4 space-y-4 flex flex-col shadow-inner">
        <h2 className="font-rye text-leather-dark text-xl border-b border-leather-light pb-2">Customer Docket</h2>

        {/* Customer name */}
        <div>
          <label className="font-typewriter text-leather text-xs font-bold block mb-1 uppercase tracking-wider text-opacity-70">Customer Name</label>
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Enter name..."
            className="w-full bg-parchment border border-leather-light rounded px-2 py-1.5 font-typewriter text-sm focus:border-leather outline-none shadow-sm"
          />
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto space-y-2 min-h-[200px] max-h-[40vh] pr-1">
          {cart.length === 0 && (
            <div className="font-typewriter italic text-leather/60 text-sm text-center py-10 opacity-60">
              Your ledger is empty.
              <br/>
              Pick some wares to begin.
            </div>
          )}
          {cart.map((item) => (
            <div key={item.product.id} className="bg-parchment border border-leather-light rounded p-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="font-typewriter text-sm text-leather-dark font-bold underline decoration-rust/30">{item.product.name}</span>
                <button onClick={() => removeFromCart(item.product.id)} className="text-rust hover:bg-rust/10 w-5 h-5 rounded flex items-center justify-center transition-colors">✕</button>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="number" min={1}
                  value={item.quantity}
                  onChange={(e) => updateCartItem(item.product.id, "quantity", Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-14 bg-parchment-dark border border-leather-light rounded px-1 py-0.5 font-typewriter text-sm text-center outline-none focus:border-leather"
                />
                <span className="font-typewriter text-xs text-leather">×</span>
                <div className="relative">
                   <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-leather/60">$</span>
                   <input
                    type="number" min={item.product.ourPrice} step={0.01}
                    value={item.price}
                    onChange={(e) => updateCartItem(item.product.id, "price", parseFloat(e.target.value) || item.product.ourPrice)}
                    className="w-20 bg-parchment-dark border border-leather-light rounded pl-3 pr-1 py-0.5 font-typewriter text-sm text-center outline-none focus:border-leather"
                  />
                </div>
                <span className="font-typewriter text-xs text-leather-dark font-bold ml-auto">
                  = ${(item.price * item.quantity).toFixed(2)}
                </span>
              </div>
              <div className="flex gap-4 mt-2 border-t border-leather-light/50 pt-1">
                <label className="flex items-center gap-1.5 font-typewriter text-[11px] text-leather cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={item.isRepair}
                    onChange={(e) => updateCartItem(item.product.id, "isRepair", e.target.checked)}
                    className="accent-leather"
                  />
                  <span className="group-hover:text-leather-dark">Repair Fee</span>
                </label>
                <label className="flex items-center gap-1.5 font-typewriter text-[11px] text-leather cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={item.isByom}
                    onChange={(e) => updateCartItem(item.product.id, "isByom", e.target.checked)}
                    className="accent-leather"
                  />
                  <span className="group-hover:text-leather-dark">BYOM</span>
                </label>
              </div>
              {item.isByom && (
                <div className="mt-2 flex items-center justify-between bg-leather/5 p-1.5 rounded">
                  <span className="font-typewriter text-[10px] text-leather uppercase">Material Deduction:</span>
                  <div className="relative">
                    <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-leather/60">$</span>
                    <input
                      type="number" min={0} step={0.01}
                      value={item.byomValue}
                      onChange={(e) => updateCartItem(item.product.id, "byomValue", parseFloat(e.target.value) || 0)}
                      className="w-20 bg-parchment border border-leather-light rounded pl-3 pr-1 py-0.5 font-typewriter text-xs text-center outline-none focus:border-leather"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Discount */}
        <div className="border-t-2 border-leather-light pt-3 space-y-3">
          <div>
            <label className="font-typewriter text-leather text-[11px] font-bold block mb-1 uppercase tracking-tight">Applied Discount</label>
            <div className="flex gap-1.5 flex-wrap">
              {(["none", "bulk", "loyalty"] as const).map((dt) => (
                <button
                  key={dt}
                  onClick={() => setDiscountType(dt)}
                  className={`px-3 py-1 text-xs font-typewriter rounded border transition-all shadow-sm ${
                    discountType === dt
                      ? "bg-leather text-parchment border-leather-dark"
                      : "bg-parchment text-leather border-leather-light hover:bg-parchment-dark"
                  }`}
                >
                  {dt === "none" ? "None" : dt === "bulk" ? `Bulk ${bulkDiscount.pct > 0 ? `(${bulkDiscount.pct}%)` : "(auto)"}` : "Loyalty"}
                </button>
              ))}
            </div>
          </div>

          {discountType === "loyalty" && (
            <div className="flex items-center gap-2 bg-parchment border border-leather-light p-2 rounded animate-in slide-in-from-top-1 duration-200">
               <span className="font-typewriter text-[11px] text-leather">Loyalty Rate:</span>
               <div className="flex items-center">
                  <input
                    type="number" min={1} max={userRole === "ADMIN" || userRole === "MANAGER" ? 100 : 15} step={1}
                    value={loyaltyPct}
                    onChange={(e) => setLoyaltyPct(Math.min(parseInt(e.target.value) || 0, userRole === "MANAGER" || userRole === "ADMIN" ? 100 : 15))}
                    className="w-14 bg-parchment-dark border border-leather-light rounded-l px-1 py-1 font-typewriter text-sm text-center outline-none focus:border-leather"
                  />
                  <span className="bg-leather-light/20 border-y border-r border-leather-light px-2 py-1 text-xs font-bold rounded-r">%</span>
               </div>
            </div>
          )}

          {/* BYOM global */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 font-typewriter text-xs text-leather cursor-pointer group">
              <input type="checkbox" checked={isByom} onChange={(e) => setIsByom(e.target.checked)} className="accent-leather" />
              <span className="group-hover:text-leather-dark">Customer brought ALL materials (Override)</span>
            </label>
            {isByom && (
              <div className="flex items-center justify-between bg-rust/5 border border-rust/20 p-2 rounded animate-in slide-in-from-top-1 duration-200">
                <span className="font-typewriter text-[11px] text-rust font-bold">Total Deduction:</span>
                <div className="relative">
                  <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-rust/60">$</span>
                  <input
                    type="number" min={0} step={0.01}
                    value={byomMaterialValue}
                    onChange={(e) => setByomMaterialValue(parseFloat(e.target.value) || 0)}
                    className="w-24 bg-parchment border border-rust/30 rounded pl-3 pr-1 py-1 font-typewriter text-sm text-center outline-none focus:border-rust text-rust font-bold shadow-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Notes */}
          <textarea
            placeholder="Special instructions or customer notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="w-full bg-parchment border border-leather-light rounded px-3 py-2 font-typewriter text-xs resize-none focus:border-leather outline-none shadow-inner"
          />
        </div>

        {/* Totals */}
        <div className="bg-leather/5 border border-leather/20 rounded-lg p-3 space-y-2.5 font-typewriter shadow-inner mt-auto">
          <div className="flex justify-between text-leather items-center">
            <span className="text-xs uppercase tracking-tighter">Running Subtotal</span>
            <span className="font-bold">${cartSubtotal.toFixed(2)}</span>
          </div>
          {activeDiscount > 0 && (
            <div className="flex justify-between text-rust text-xs items-center bg-rust/5 px-2 py-1 rounded">
              <span className="italic">{discountType === "bulk" ? bulkDiscount.label : `Loyalty −${loyaltyPct}%`}</span>
              <span className="font-bold">−${discountAmount.toFixed(2)}</span>
            </div>
          )}
          {byomDeductTotal > 0 && (
            <div className="flex justify-between text-rust text-xs items-center bg-rust/5 px-2 py-1 rounded">
              <span className="italic font-bold">BYOM DISCOUNT</span>
              <span className="font-bold">−${byomDeductTotal.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-leather-dark font-rye text-xl border-t-2 border-leather/20 pt-2 mt-1">
            <span>DUE TOTAL</span>
            <span className="text-2xl">${total.toFixed(2)}</span>
          </div>
          {needsDeposit && (
            <div className="flex justify-between text-rust text-[10px] items-center border-t border-rust/20 pt-1 uppercase font-bold tracking-widest bg-rust/10 p-1.5 rounded-b -mx-3 -mb-3">
              <span>Required Deposit (50%)</span>
              <span className="text-sm">${deposit.toFixed(2)}</span>
            </div>
          )}
        </div>

        {error && <div className="bg-rust/10 border border-rust/30 text-rust font-typewriter text-xs p-2 rounded text-center">{error}</div>}
        
        <button
          onClick={saveOrder}
          disabled={saving || cart.length === 0}
          className="w-full bg-leather text-parchment font-rye text-2xl py-3 rounded-lg shadow-lg hover:bg-leather-dark disabled:opacity-50 disabled:cursor-not-allowed transform transition-all active:scale-[0.98] mt-2 relative overflow-hidden"
        >
          {saving ? (
             <div className="flex items-center justify-center gap-2">
                <span className="w-5 h-5 border-2 border-parchment border-t-transparent rounded-full animate-spin"></span>
                <span>Saving Ledger...</span>
             </div>
          ) : "Seal the Docket"}
        </button>
      </div>
    </div>
  );
}
