"use client";

import type { InputHTMLAttributes } from "react";
import { formatPriceInput } from "@/lib/format";

type PriceInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "inputMode"
> & {
  value: string;
  onChange: (formattedValue: string) => void;
};

/** Binlik ayraçlı (250.000) fiyat/tutar giriş kutusu. */
export function PriceInput({ value, onChange, ...props }: PriceInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(formatPriceInput(e.target.value))}
    />
  );
}
