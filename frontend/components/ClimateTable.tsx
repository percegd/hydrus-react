"use client";

import { useState } from "react";
import type { ClimateRow } from "../lib/api";

type Props = {
  rows: ClimateRow[];
  setRows: (rows: ClimateRow[]) => void;
  appDay: string;
  setAppDay: (v: string) => void;
  hideAppDay?: boolean;
};

export const APP_DAY_LABEL = "Dia da aplicação do fertilizante [1 - 365]";
export const APP_DAY_DEFAULT = "30";

function toNum(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (t === "") return null;
  const v = Number(t);
  if (!Number.isFinite(v) || v < 0) return NaN as unknown as null;
  return v;
}

export default function ClimateTable({ rows, setRows, appDay, setAppDay, hideAppDay }: Props) {
  const [draft, setDraft] = useState<{ key: string; value: string } | null>(null);

  function setCell(i: number, field: "rain_mm" | "et0_mm", raw: string) {
    setDraft({ key: `${i}:${field}`, value: raw });
    const v = toNum(raw);
    setRows(rows.map((r, j) => (j === i ? { ...r, [field]: v === null || Number.isNaN(v) ? NaN : v } : r)));
  }

  function handlePaste(i: number, field: "rain_mm" | "et0_mm", e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    if (!text || (!text.includes("\n") && !text.includes("\t"))) return;
    e.preventDefault();
    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim() !== "");
    if (!lines.length) return;
    const next = rows.map((r) => ({ ...r }));
    for (let k = 0; k < lines.length && i + k < next.length; k++) {
      const cols = lines[k].split("\t");
      const v0 = toNum(cols[0] ?? "");
      next[i + k][field] = v0 === null || Number.isNaN(v0) ? NaN : v0;
      if (field === "rain_mm" && cols.length > 1) {
        const v1 = toNum(cols[1] ?? "");
        next[i + k].et0_mm = v1 === null || Number.isNaN(v1) ? NaN : v1;
      }
    }
    setDraft(null);
    setRows(next);
  }

  function cellVal(i: number, field: "rain_mm" | "et0_mm", numVal: number): string {
    if (draft && draft.key === `${i}:${field}`) return draft.value;
    return Number.isNaN(numVal) ? "" : String(numVal);
  }

  const totalRain = rows.reduce((a, r) => a + (Number.isFinite(r.rain_mm) ? r.rain_mm : 0), 0);

  return (
    <>
      {!hideAppDay && (
        <div className="form-row">
          <label className="field">
            <span className="field-label">{APP_DAY_LABEL}</span>
            <input value={appDay} onChange={(e) => setAppDay(e.target.value)} placeholder={APP_DAY_DEFAULT} inputMode="decimal" />
          </label>
          <span className="hint-text" style={{ alignSelf: "end" }}>
            Chuva total na tabela: {totalRain.toFixed(1)} mm ({rows.length} dias)
          </span>
        </div>
      )}
      {hideAppDay && (
        <p className="hint-text">
          Chuva total na tabela: {totalRain.toFixed(1)} mm ({rows.length} dias)
        </p>
      )}
      <div className="climate-table-wrap">
        <table className="climate-table">
          <thead>
            <tr>
              <th>Dia</th>
              <th>Chuva (mm)</th>
              <th>ET0 (mm/dia)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.day}>
                <td className="day-cell">{r.day}</td>
                <td>
                  <input
                    aria-label={`Chuva dia ${r.day}`}
                    value={cellVal(i, "rain_mm", r.rain_mm)}
                    onChange={(e) => setCell(i, "rain_mm", e.target.value)}
                    onBlur={() => setDraft(null)}
                    onPaste={(e) => handlePaste(i, "rain_mm", e)}
                    inputMode="decimal"
                  />
                </td>
                <td>
                  <input
                    aria-label={`ET0 dia ${r.day}`}
                    value={cellVal(i, "et0_mm", r.et0_mm)}
                    onChange={(e) => setCell(i, "et0_mm", e.target.value)}
                    onBlur={() => setDraft(null)}
                    onPaste={(e) => handlePaste(i, "et0_mm", e)}
                    inputMode="decimal"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
