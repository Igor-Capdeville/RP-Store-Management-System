"use client";

import { useState, ReactNode } from "react";

interface Props {
  title: string;
  defaultOpen?: boolean;
  badge?: number;
  children: ReactNode;
}

export default function CollapsibleSection({ title, defaultOpen = true, badge, children }: Props) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="bg-parchment border border-leather-light rounded shadow-sm overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-parchment-dark transition-colors group"
      >
        <div className="flex items-center gap-2">
          <h2 className="font-rye text-leather-dark text-xl">{title}</h2>
          {badge !== undefined && badge > 0 && (
            <span className="bg-rust text-parchment text-xs font-typewriter font-bold px-2 py-0.5 rounded-full">
              {badge}
            </span>
          )}
        </div>
        <span
          className={`text-leather-dark transition-transform duration-200 ${isOpen ? "rotate-180" : "rotate-0"}`}
          aria-hidden
        >
          ▼
        </span>
      </button>

      {/* Content */}
      {isOpen && (
        <div className="border-t border-leather-light p-4">
          {children}
        </div>
      )}
    </div>
  );
}
