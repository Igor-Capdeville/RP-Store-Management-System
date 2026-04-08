import Decimal from "decimal.js";

// Configure Decimal.js for financial precision
Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export type DiscountType = "NONE" | "BULK" | "LOYALTY" | "BYOM";

export interface LineItem {
  ourPrice: string; // string to preserve decimal precision, converted to Decimal internally
  quantity: number;
  isKit?: boolean;
}

export interface DiscountInput {
  lineItems: LineItem[];
  requestedDiscount: DiscountType;
  loyaltyPercent?: number; // 0–10 (employee max), validated before calling
  byomMaterials?: LineItem[];
  actorRole: "EMPLOYEE" | "MANAGER" | "ADMIN";
  isRepairOrder?: boolean;
  repairLaborTotal?: string; // pre-calculated labor total for repair orders
}

export interface DiscountResult {
  subtotal: string;
  discountType: DiscountType;
  discountPercent: string;
  discountAmount: string;
  laborTotal: string;
  total: string;
  depositRequired: boolean;
  depositAmount: string;
  requiresManagerApproval: boolean;
  warnings: string[];
}

/**
 * Calculate the bulk discount percentage for a given subtotal.
 * Brackets per BS - Rules.md section 3.2:
 *   $50–$99    → 5%
 *   $100–$199  → 10%
 *   $200+      → 15%
 */
function getBulkDiscountPercent(subtotal: Decimal): Decimal {
  if (subtotal.gte(new Decimal("200"))) {
    return new Decimal("15");
  } else if (subtotal.gte(new Decimal("100"))) {
    return new Decimal("10");
  } else if (subtotal.gte(new Decimal("50"))) {
    return new Decimal("5");
  }
  return new Decimal("0");
}

/**
 * Calculate line items subtotal.
 */
function calcSubtotal(items: LineItem[]): Decimal {
  return items.reduce((sum, item) => {
    const price = new Decimal(item.ourPrice);
    const qty = new Decimal(item.quantity);
    return sum.plus(price.mul(qty));
  }, new Decimal("0"));
}

/**
 * Pure discount calculation engine.
 * No side effects. No DB calls.
 * All monetary arithmetic uses decimal.js.
 */
export function calculateDiscount(input: DiscountInput): DiscountResult {
  const warnings: string[] = [];
  let requiresManagerApproval = false;

  const ZERO = new Decimal("0");
  const ONE_HUNDRED = new Decimal("100");
  const DEPOSIT_THRESHOLD = new Decimal("50");
  const MAX_EMPLOYEE_DISCOUNT = new Decimal("15");

  // Calculate materials subtotal from lineItems
  const materialsSubtotal = calcSubtotal(input.lineItems);

  // Labor total (only non-zero for repair orders)
  const laborTotal = input.isRepairOrder && input.repairLaborTotal
    ? new Decimal(input.repairLaborTotal)
    : ZERO;

  // ─── BYOM PATH ────────────────────────────────────────────────────────────
  if (input.requestedDiscount === "BYOM") {
    const byomMaterialValue = input.byomMaterials
      ? calcSubtotal(input.byomMaterials)
      : ZERO;

    // Labor floor: $1.00 × number of crafted items (lineItems.length)
    const laborFloor = new Decimal(input.lineItems.length.toString());

    let byomTotal: Decimal;

    if (input.isRepairOrder) {
      // BYOM on repair: only labor applies (materials deducted entirely)
      byomTotal = laborTotal.gt(ZERO) ? laborTotal : laborFloor;
    } else {
      // Deduct BYOM material value from subtotal, add labor floor
      const afterDeduction = materialsSubtotal.minus(byomMaterialValue);
      // Result must not go below labor floor
      byomTotal = afterDeduction.lt(laborFloor) ? laborFloor : afterDeduction.plus(ZERO);
      // If afterDeduction + laborFloor would be the floor, use the floor
      // Actually: total = max(afterDeduction, laborFloor)
      // but docs say "add $1.00 × crafted items as labor floor" then "ensure result never goes below labor floor"
      // So: total = max(materialsSubtotal - byomMaterialValue, laborFloor)
      byomTotal = afterDeduction.lt(laborFloor) ? laborFloor : afterDeduction;
    }

    const discountAmount = materialsSubtotal.minus(byomTotal).lt(ZERO)
      ? ZERO
      : materialsSubtotal.minus(byomTotal);

    const finalTotal = byomTotal.plus(laborTotal);

    // Deposit rule: strict greater-than $50
    const depositRequired = finalTotal.gt(DEPOSIT_THRESHOLD);
    const depositAmount = depositRequired
      ? finalTotal.mul(new Decimal("0.5"))
      : ZERO;

    return {
      subtotal: materialsSubtotal.toFixed(2),
      discountType: "BYOM",
      discountPercent: ZERO.toFixed(2),
      discountAmount: discountAmount.toFixed(2),
      laborTotal: laborTotal.toFixed(2),
      total: finalTotal.toFixed(2),
      depositRequired,
      depositAmount: depositAmount.toFixed(2),
      requiresManagerApproval: false,
      warnings,
    };
  }

  // ─── STANDARD PATH (NONE / BULK / LOYALTY) ────────────────────────────────

  // For repair orders, discounts apply ONLY to the materials portion (not labor)
  const discountableSubtotal = materialsSubtotal;

  let discountPercent = ZERO;
  let appliedDiscountType: DiscountType = "NONE";

  if (input.requestedDiscount === "BULK" || input.requestedDiscount === "NONE") {
    // Auto-apply bulk discount based on subtotal
    const bulkPercent = getBulkDiscountPercent(discountableSubtotal);
    if (bulkPercent.gt(ZERO)) {
      discountPercent = bulkPercent;
      appliedDiscountType = "BULK";
    }
  } else if (input.requestedDiscount === "LOYALTY") {
    // Cap loyalty at 10% for employees (per pre-resolved design decision #1)
    let requestedLoyalty = new Decimal(
      input.loyaltyPercent !== undefined ? input.loyaltyPercent.toString() : "0"
    );

    if (input.actorRole === "EMPLOYEE" && requestedLoyalty.gt(new Decimal("10"))) {
      requestedLoyalty = new Decimal("10");
      warnings.push("Loyalty discount capped at 10% (employee maximum).");
    }

    // Calculate bulk discount too, apply whichever is higher (per rules 3.2)
    const bulkPercent = getBulkDiscountPercent(discountableSubtotal);

    if (requestedLoyalty.gte(bulkPercent)) {
      discountPercent = requestedLoyalty;
      appliedDiscountType = requestedLoyalty.gt(ZERO) ? "LOYALTY" : "NONE";
    } else {
      discountPercent = bulkPercent;
      appliedDiscountType = bulkPercent.gt(ZERO) ? "BULK" : "NONE";
    }
  }

  // ─── DISCOUNT CAP: >15% requires MANAGER or ADMIN ─────────────────────────
  if (discountPercent.gt(MAX_EMPLOYEE_DISCOUNT)) {
    if (input.actorRole === "EMPLOYEE") {
      requiresManagerApproval = true;
      discountPercent = MAX_EMPLOYEE_DISCOUNT;
      warnings.push(
        `Discount above 15% requires manager approval. Capped at 15% for this calculation.`
      );
    }
    // MANAGER and ADMIN: allow any percentage
  }

  // ─── APPLY DISCOUNT ───────────────────────────────────────────────────────
  const discountAmount = discountableSubtotal
    .mul(discountPercent)
    .div(ONE_HUNDRED)
    .toDecimalPlaces(2);

  const discountedMaterials = discountableSubtotal.minus(discountAmount);
  const finalTotal = discountedMaterials.plus(laborTotal);

  // ─── DEPOSIT RULE: strict > $50 ───────────────────────────────────────────
  const depositRequired = finalTotal.gt(DEPOSIT_THRESHOLD);
  const depositAmount = depositRequired
    ? finalTotal.mul(new Decimal("0.5")).toDecimalPlaces(2)
    : ZERO;

  return {
    subtotal: materialsSubtotal.toFixed(2),
    discountType: discountPercent.gt(ZERO) ? appliedDiscountType : "NONE",
    discountPercent: discountPercent.toFixed(2),
    discountAmount: discountAmount.toFixed(2),
    laborTotal: laborTotal.toFixed(2),
    total: finalTotal.toFixed(2),
    depositRequired,
    depositAmount: depositAmount.toFixed(2),
    requiresManagerApproval,
    warnings,
  };
}
