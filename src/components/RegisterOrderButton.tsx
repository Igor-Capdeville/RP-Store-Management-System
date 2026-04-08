"use client";

import { useState } from "react";
import OrderCalculator from "./OrderCalculator";

interface Product {
  id: string;
  name: string;
  category: string;
  ourPrice: number;
  defaultPrice: number;
  isKit: boolean;
}

interface Props {
  products: Product[];
  userRole: string;
  userId: string;
}

export default function RegisterOrderButton({ products, userRole, userId }: Props) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="bg-leather text-parchment font-rye px-6 py-2 rounded shadow hover:bg-leather-dark transition-colors flex items-center gap-2"
      >
        <span className="text-xl">+</span>
        <span>Register New Order</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-parchment w-full max-w-6xl max-h-[90vh] overflow-y-auto border-2 border-leather rounded shadow-2xl relative animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="sticky top-0 bg-parchment border-b border-leather-light flex items-center justify-between px-6 py-4 z-10">
              <h2 className="font-rye text-leather-dark text-2xl">New Customer Docket</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-leather-dark hover:text-rust text-3xl font-bold leading-none"
              >
                &times;
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6">
              <OrderCalculator 
                products={products} 
                userRole={userRole} 
                userId={userId} 
                onSuccess={() => {
                  setIsOpen(false);
                  // router.refresh is handled internally by calculator or page
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
