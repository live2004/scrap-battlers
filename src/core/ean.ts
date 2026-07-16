import type { BarcodeFormat } from "../types";

export interface ValidEan {
  value: string;
  format: BarcodeFormat;
}

export function validateEan(input: string): ValidEan | null {
  const value = input.replace(/[\s-]/g, "");
  if (!/^\d{8}$|^\d{13}$/.test(value)) return null;
  const digits = [...value].map(Number);
  const checkDigit = digits.pop();
  if (checkDigit === undefined) return null;
  const sum = digits.reduce((total, digit, index) => {
    const weight = (digits.length - index) % 2 === 0 ? 1 : 3;
    return total + digit * weight;
  }, 0);
  const expected = (10 - (sum % 10)) % 10;
  if (checkDigit !== expected) return null;
  return { value, format: value.length === 8 ? "ean8" : "ean13" };
}
