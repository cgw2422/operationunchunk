// Unit conversion helpers. Canonical storage: grams (weight), cm (length), ml (volume), m (distance).
export type WeightUnit = "LB" | "KG";
export type LengthUnit = "IN" | "CM";
export type VolumeUnit = "OZ" | "ML";

export const GRAMS_PER_LB = 453.59237;
export const ML_PER_OZ = 29.5735295625;
export const CM_PER_IN = 2.54;

export function toGrams(value: number, unit: WeightUnit): number {
  return Math.round(unit === "LB" ? value * GRAMS_PER_LB : value * 1000);
}
export function fromGrams(grams: number, unit: WeightUnit): number {
  return unit === "LB" ? grams / GRAMS_PER_LB : grams / 1000;
}
export function round(n: number, dp = 1): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
export function formatWeight(grams: number | null | undefined, unit: WeightUnit, dp = 1): string {
  if (grams == null) return "—";
  return `${round(fromGrams(grams, unit), dp).toFixed(dp)} ${unit === "LB" ? "lb" : "kg"}`;
}
export function weightLabel(unit: WeightUnit) {
  return unit === "LB" ? "lb" : "kg";
}
export function toMl(value: number, unit: VolumeUnit): number {
  return Math.round(unit === "OZ" ? value * ML_PER_OZ : value);
}
export function fromMl(ml: number, unit: VolumeUnit): number {
  return unit === "OZ" ? ml / ML_PER_OZ : ml;
}
export function formatVolume(ml: number | null | undefined, unit: VolumeUnit): string {
  if (ml == null) return "—";
  return unit === "OZ" ? `${Math.round(fromMl(ml, unit))} oz` : `${ml} ml`;
}
export function toCm(value: number, unit: LengthUnit): number {
  return unit === "IN" ? value * CM_PER_IN : value;
}
export function fromCm(cm: number, unit: LengthUnit): number {
  return unit === "IN" ? cm / CM_PER_IN : cm;
}
export function formatLength(cm: number | null | undefined, unit: LengthUnit): string {
  if (cm == null) return "—";
  return `${round(fromCm(cm, unit), 1)} ${unit === "IN" ? "in" : "cm"}`;
}
export function formatMinutes(min: number | null | undefined): string {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
export function metersToMiles(m: number) {
  return m / 1609.344;
}
export function bmi(weightGrams: number, heightCm: number): number | null {
  if (!heightCm || heightCm <= 0) return null;
  const m = heightCm / 100;
  return round(weightGrams / 1000 / (m * m), 1);
}
