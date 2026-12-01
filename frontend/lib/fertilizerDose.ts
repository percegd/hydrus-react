import { FERTILIZERS } from "./catalogs";

const NUTRIENT_ORDER = ["N", "K", "P", "S", "Ca", "Mg"] as const;

export type FertilizerDoseResult = {
  fert_key: string;
  fert_name: string;
  gross_dose: number;
  elemental_doses: Record<string, number>;
  message: string;
};

/** format(n, f".{digits}f") do Python: o valor binário, meio para o par. */
function pythonFormatFixed(num: number, digits: number): string {
  if (!Number.isFinite(num)) return String(num);
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs === 0) return sign + (digits > 0 ? `0.${"0".repeat(digits)}` : "0");
  const buf = new ArrayBuffer(8);
  const f64 = new Float64Array(buf);
  const u64 = new BigUint64Array(buf);
  f64[0] = abs;
  const bits = u64[0];
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  let mant: bigint;
  let pow2: number;
  if (expBits === 0) {
    mant = frac;
    pow2 = -1022 - 52;
  } else {
    mant = frac | (1n << 52n);
    pow2 = expBits - 1023 - 52;
  }
  let nume = mant * (5n ** BigInt(digits));
  const e2 = pow2 + digits;
  let den = 1n;
  if (e2 >= 0) nume <<= BigInt(e2);
  else den = 1n << BigInt(-e2);
  const quot = nume / den;
  const rem = nume % den;
  let rounded = quot;
  if (rem * 2n > den || (rem * 2n === den && (rounded & 1n) === 1n)) rounded += 1n;
  let text = rounded.toString();
  if (digits > 0) {
    if (text.length <= digits) text = `${"0".repeat(digits - text.length + 1)}${text}`;
    text = `${text.slice(0, -digits)}.${text.slice(-digits)}`;
  }
  return sign + text;
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

export function fertilizerDose(fertKey: string, gross: number): FertilizerDoseResult | { error: string } {
  if (!Number.isFinite(gross) || gross < 0) return { error: "Dose bruta deve ser um número ≥ 0." };
  if (gross > 10000) {
    return { error: `Dose bruta (${pythonFormatFixed(gross, 0)}) acima de 10000: provável erro de digitação.` };
  }
  const fert = FERTILIZERS.commercial.find((item) => item.key === fertKey);
  if (!fert) return { error: `fertilizante desconhecido: ${fertKey}` };
  const elemental: Record<string, number> = {};
  for (const sym of NUTRIENT_ORDER) {
    elemental[sym] = round4(gross * (Number(fert.nutrient_pcts[sym] ?? 0) / 100));
  }
  const actives = NUTRIENT_ORDER
    .filter((sym) => elemental[sym] > 0)
    .map((sym) => `${pythonFormatFixed(elemental[sym], 1)} kg/ha de ${sym}`);
  const head = `Dose bruta de ${pythonFormatFixed(gross, 0)} kg/ha de ${fert.name}`;
  return {
    fert_key: fert.key,
    fert_name: fert.name,
    gross_dose: gross,
    elemental_doses: elemental,
    message: actives.length ? `${head} contém ${actives.join(", ")}.` : `${head}.`,
  };
}
