"use client";

import { useEffect, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import type { SimulateResponse } from "../lib/api";

/* Paleta por nutriente — porte de NUTRIENT_ACCENTS (app_gradio.py). */
const ACCENTS: Record<string, [string, string]> = {
  N: ["#fff7ed", "#c2410c"],
  K: ["#f5f3ff", "#6d28d9"],
  P: ["#f7fee7", "#4d7c0f"],
  S: ["#fefce8", "#a16207"],
  Ca: ["#ecfdf5", "#047857"],
  Mg: ["#fdf2f8", "#be185d"],
};

export type SoluteMeta = { kd: string; residual: string };

type Props = {
  jobState: string;
  elapsed: number;
  jobId: string;
  result: SimulateResponse | null;
  report: string;
  steps: string;
  cropName: string;
  rootDepth: number;
  appliedMm: number | null;
  hasCrop: boolean;
  useDualKc: boolean;
  soluteMeta?: Record<string, SoluteMeta>;
  onDownloadExcel: () => void;
  onDownloadGraphs: () => void;
  onDownloadHydrus: () => void;
  onLoadReport: () => void;
  onLoadSteps: () => void;
};

function RainIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  );
}

function DrainIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="4" x2="12" y2="20" />
      <polyline points="18 14 12 20 6 14" />
    </svg>
  );
}

function LayersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h18" />
      <path d="M3 6h18" />
      <path d="M3 18h18" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function LeafIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  );
}

function fmtPeak(v: number | null | undefined): string {
  if (v === null || v === undefined || (typeof v === "number" && Number.isNaN(v))) return "indefinido";
  return `${v.toFixed(1)} cm`;
}

function br(n: number, digits: number): string {
  return n.toFixed(digits).replace(".", ",");
}

function brFlex(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace(".", ",");
}

const MOLAR_G_MOL: Record<string, number> = {
  N: 14.007,
  K: 39.0983,
  P: 30.973761,
  S: 32.065,
  CA: 40.078,
  MG: 24.305,
};

function molarOf(symbol: string, explicit: number | null | undefined): number {
  const known = MOLAR_G_MOL[symbol.trim().toUpperCase()];
  if (known) return known;
  return explicit && explicit > 0 ? explicit : 0;
}

/* URLs de tela são relativas ("/jobs/{id}/tela/<nome>.png"); o rewrite /api -> backend serve. */
function screenSrc(u: string | null | undefined): string | null {
  if (!u) return null;
  if (u.startsWith("/api")) return u;
  return `/api${u.startsWith("/") ? u : `/${u}`}`;
}

export default function Results(props: Props) {
  const { jobState, elapsed, result, report, steps, rootDepth, appliedMm, soluteMeta, hasCrop, useDualKc, onDownloadExcel, onDownloadGraphs, onDownloadHydrus, onLoadReport, onLoadSteps } = props;

  /* Laudo + passo a passo carregados automaticamente quando o resultado chega
     (o Gradio concatena os dois no mesmo card: report = f"{laudo}\n\n---\n\n{passo}"). */
  useEffect(() => {
    if (!result) return;
    if (!report) onLoadReport();
    if (!steps) onLoadSteps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  /* z máx = profundidade do domínio (do vetor z dos perfis); D = raiz se há
     cultura, senão o próprio domínio (page.tsx já passa rootDepth assim). */
  const zmax = useMemo(() => {
    const z = result?.profiles?.z;
    if (z && z.length > 0) return Math.max(...z);
    return rootDepth;
  }, [result, rootDepth]);

  const done = jobState === "done";
  const wb = result?.water_balance ?? null;
  const appliedLabel = wb?.applied_label ?? "Lâmina Aplicada";
  const drainageLabel = wb?.drainage_label ?? "Drenagem no Fundo";
  const appliedVal = wb ? wb.applied_mm : appliedMm;
  const drainageVal = wb ? wb.drainage_mm : result?.drainage_mm;
  const waterOnly = !result?.solutes?.length;

  const perfilSrc = screenSrc(result?.screen?.perfil);
  const btcSrc = screenSrc(result?.screen?.btc);
  const evolucaoSrc = screenSrc(result?.screen?.evolucao);
  const hydrusPerfisSrc = screenSrc(result?.screen?.hydrus_perfis);
  const hydrusObsSrc = screenSrc(result?.screen?.hydrus_obs);
  const hydrusFluxSrc = screenSrc(result?.screen?.hydrus_fluxos);
  const galeria = useMemo(
    () =>
      (result?.screen?.galeria ?? [])
        .map((g) => ({ ...g, src: screenSrc(g.url) }))
        .filter((g) => g.src),
    [result]
  );

  const combined = [report, steps].filter((t) => t && t.trim()).join("\n\n---\n\n");

  return (
    <>
      {(jobState === "running" || jobState === "queued") && (
        <p className="results-status">
          <strong>{jobState === "queued" ? "Na fila" : "Calculando"}</strong> ({elapsed}s) — a página atualiza
          automaticamente ao concluir.
        </p>
      )}
      {jobState === "failed" && (
        <p className="error-text">Falha na simulação. Os detalhes foram exibidos no aviso.</p>
      )}
      {result && (
        <>
          {/* Água numa faixa de cartões iguais. Cada soluto fica fora dela,
              na largura toda, para o detalhe não esticar a linha. */}
          {wb && wb.balance_error_pct != null && wb.balance_error_pct > 1 && (
            <p className="ext-warn">Erro de balanço de {br(wb.balance_error_pct, 2)}% (acima de 1%).</p>
          )}
          <div className="metrics-card-grid">
            <div className="metric-card">
              <div className="metric-icon"><RainIcon /></div>
              <div className="metric-value">{appliedVal != null ? `${appliedVal.toFixed(1)} mm` : "—"}</div>
              <div className="metric-label">{appliedLabel}</div>
            </div>
            {wb && wb.runoff_mm > 0.05 && (
              <div className="metric-card">
                <div className="metric-icon"><RainIcon /></div>
                <div className="metric-value">{`${(wb.infiltration_mm ?? wb.applied_mm - wb.runoff_mm).toFixed(1)} mm`}</div>
                <div className="metric-label">Infiltração real</div>
                <div className="metric-sub">Escoamento {wb.runoff_mm.toFixed(1)} mm</div>
              </div>
            )}
            <div className="metric-card">
              <div className="metric-icon"><LayersIcon /></div>
              <div className="metric-value">{wb ? `${wb.storage_mm >= 0 ? "+" : ""}${wb.storage_mm.toFixed(1)} mm` : "—"}</div>
              <div className="metric-label">Δ armazenamento</div>
            </div>
            {hasCrop && !useDualKc ? (
              <div className="metric-card">
                <div className="metric-icon"><LeafIcon /></div>
                <div className="metric-value">{wb ? `${((wb.evap_mm ?? 0) + (wb.transp_mm ?? 0)).toFixed(1)} mm` : "—"}</div>
                <div className="metric-label">Evapotranspiração da cultura</div>
              </div>
            ) : (
              <>
                <div className="metric-card">
                  <div className="metric-icon"><SunIcon /></div>
                  <div className="metric-value">{wb?.evap_mm != null ? `${wb.evap_mm.toFixed(1)} mm` : "—"}</div>
                  <div className="metric-label">Evaporação</div>
                </div>
                {hasCrop && (
                  <div className="metric-card">
                    <div className="metric-icon"><LeafIcon /></div>
                    <div className="metric-value">{wb?.transp_mm != null ? `${wb.transp_mm.toFixed(1)} mm` : "—"}</div>
                    <div className="metric-label">Transpiração</div>
                  </div>
                )}
              </>
            )}
            <div className="metric-card">
              <div className="metric-icon"><DrainIcon /></div>
              <div className="metric-value">{drainageVal != null ? `${drainageVal.toFixed(1)} mm` : "—"}</div>
              <div className="metric-label">{drainageLabel}</div>
            </div>
          </div>
          {wb && wb.balance_error_pct != null && (
            <details className="advanced-block">
              <summary>Detalhes técnicos</summary>
              <p className="hint-text">
                Precisão do cálculo: {br(wb.balance_error_pct, 2)}%{wb.balance_error_pct < 1 ? " (bom, abaixo de 1%)" : ""}.
                {wb.balance_error_mm != null ? ` Resíduo ${wb.balance_error_mm >= 0 ? "+" : ""}${br(wb.balance_error_mm, 2)} mm.` : ""}
              </p>
            </details>
          )}
          {result.level_rows && result.level_rows.length > 0 && (result.time_unit !== "days" || result.top_bc !== "atmospheric") && (
            <div className="climate-table-wrap" style={{ marginTop: 16 }}>
              <table className="climate-table">
                <thead>
                  <tr>
                    <th>t ({result.time_unit === "hours" ? "h" : result.time_unit === "minutes" ? "min" : "d"})</th>
                    <th>Volume (cm)</th>
                    <th>Fluxo topo ({result.time_unit === "hours" ? "cm/h" : result.time_unit === "minutes" ? "cm/min" : "cm/d"})</th>
                    <th>Fluxo fundo</th>
                    <th>h médio (cm)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.level_rows.map((row) => (
                    <tr key={row.t}>
                      <td>{row.t.toFixed(3)}</td>
                      <td>{row.volume_cm.toFixed(3)}</td>
                      <td>{row.q_top == null ? "—" : row.q_top.toFixed(3)}</td>
                      <td>{row.q_bottom == null ? "—" : row.q_bottom.toExponential(3)}</td>
                      <td>{row.h_mean_cm.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="hint-text">Fluxo negativo = para baixo. Volume com meia célula nas extremidades.</p>
            </div>
          )}
          {result.solutes.length > 0 && (
            <div className="solute-balance-list">
              {result.solutes.map((s) => {
                const [bg, fg] = ACCENTS[s.symbol] ?? ["#f1f5f9", "#334155"];
                const dose = s.dose_kg_ha;
                const meta = soluteMeta?.[s.symbol];
                const kdNum = meta?.kd != null && meta.kd !== "" ? parseFloat(String(meta.kd).replace(",", ".")) : NaN;
                const resNum = meta?.residual != null && meta.residual !== "" ? parseFloat(String(meta.residual).replace(",", ".")) : 0;
                // kg/ha vindos do backend (sobre dose+residual); fallback pct×dose.
                const kgOf = (v: number | null | undefined, pct: number) =>
                  v !== null && v !== undefined && Number.isFinite(v) ? v : (dose * pct) / 100;
                const retainedKg = kgOf(s.retained_kg_ha, s.retained_root_pct);
                const belowKg = kgOf(s.below_kg_ha, s.below_profile_pct);
                const bottomKg = kgOf(s.bottom_kg_ha, s.bottom_pct);
                const uptKg = kgOf(s.uptaken_kg_ha, s.uptaken_pct);
                const capKg = kgOf(s.capsule_kg_ha, s.capsule_pct ?? 0);
                const inputKg = s.input_kg_ha ?? ((s.dose_input_kg_ha ?? dose) + (s.residual_kg_ha ?? 0));
                const pctKg = (pct: number, kg: number) => `${pct.toFixed(1)}% · ${kg.toFixed(1)} kg/ha`;
                const profilePct = s.profile_pct ?? (s.retained_root_pct + s.below_profile_pct);
                const profileKg = s.profile_kg_ha ?? (retainedKg + belowKg);
                const rows: { label: string; value: string }[] = [];
                const tech: { label: string; value: string }[] = [];
                if (hasCrop) {
                  rows.push({ label: `Zona radicular (0–${rootDepth.toFixed(0)} cm)`, value: pctKg(s.retained_root_pct, retainedKg) });
                  rows.push({ label: "Abaixo da raiz, no perfil", value: pctKg(s.below_profile_pct, belowKg) });
                }
                rows.push({ label: `Lixiviado (${zmax.toFixed(0)} cm)`, value: pctKg(s.bottom_pct, bottomKg) });
                if (hasCrop) {
                  const capNote = s.uptake_capped ? " (teto da demanda)" : "";
                  const capKgNote = s.uptake_capped && s.uptake_cap_kg_ha != null ? ` · teto ${Number(s.uptake_cap_kg_ha).toFixed(1)} kg/ha` : "";
                  rows.push({ label: `Absorvido pela cultura${capNote}${capKgNote}`, value: pctKg(s.uptaken_pct, uptKg) });
                }
                if ((s.capsule_pct ?? 0) > 0.05) {
                  rows.push({ label: "Ainda no grânulo (não liberado)", value: pctKg(s.capsule_pct ?? 0, capKg) });
                }
                rows.push({ label: "Pico no perfil", value: fmtPeak(s.peak_depth_cm) });
                const closure = s.mass_closure_pct ?? 0;
                tech.push({ label: "Erro de massa", value: `${closure >= 0 ? "+" : ""}${br(closure, 2)}%` });
                if (s.fertigation_c0_mg_l != null && s.fertigation_c0_mg_l > 0) {
                  const cMg = s.fertigation_c0_mg_l;
                  const M = molarOf(s.symbol, result.molar_mass_g_mol);
                  const showMmol = result.conc_unit === "mmol_l" && M > 0;
                  tech.push({
                    label: s.is_fertigation ? "C₀ calculado (= dose ÷ lâmina na injeção)" : "C₀ na água de entrada",
                    value: showMmol ? `${br(cMg, 3)} mg/L · ${br(cMg / M, 4)} mmol/L` : `${br(cMg, 1)} mg/L`,
                  });
                }
                if (Number.isFinite(kdNum)) tech.push({ label: "Kd", value: `${kdNum.toFixed(3)} cm³/g` });
                if (resNum > 0) tech.push({ label: "Residual inicial", value: `${resNum.toFixed(2)} mg/dm³` });
                const stillTxt = `${br(profilePct, 1)}% do ${s.symbol} que entrou (${brFlex(profileKg)} de ${brFlex(inputKg)} kg/ha) continua entre 0 e ${zmax.toFixed(0)} cm`;
                return (
                  <article className="solute-balance-card" key={s.symbol}>
                    <div className="solute-balance-head">
                      <span className="metric-nutr-sym" style={{ background: bg, color: fg }}>{s.symbol}</span>
                      <div>
                        <div className="metric-nutr-name">{s.name}</div>
                        <div className="metric-label">Ainda no solo ao final</div>
                        <div className="metric-sub">{stillTxt}</div>
                      </div>
                      <div className="solute-balance-headline">
                        <div className="metric-value">{br(profilePct, 1)}%</div>
                      </div>
                    </div>
                    <dl className="solute-balance-grid">
                      {rows.map((row) => (
                        <div key={row.label}>
                          <dt>{row.label}</dt>
                          <dd>{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                    <details className="advanced-block">
                      <summary>Detalhes técnicos</summary>
                      <dl className="solute-balance-grid">
                        {tech.map((row) => (
                          <div key={row.label}>
                            <dt>{row.label}</dt>
                            <dd>{row.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  </article>
                );
              })}
            </div>
          )}

          {perfilSrc && (
            <>
              <p className="graph-scroll-hint">Arraste os gráficos para o lado para ver tudo; use o gesto de pinça para ampliar.</p>
              <h3 className="results-section-title">{waterOnly ? "Perfil de Umidade θ(z)" : "Distribuição em Profundidade C(z)"}</h3>
              <div className="graph-white-card">
                <img src={perfilSrc} alt={waterOnly ? "Perfil de Umidade θ(z)" : "Distribuição em Profundidade C(z)"} loading="lazy" />
              </div>
            </>
          )}

          {btcSrc && (
            <>
              <h3 className="results-section-title">{waterOnly ? "Umidade no Tempo θ(t) nos Nós de Observação" : "Séries Temporais nos Nós de Observação"}</h3>
              <div className="graph-white-card">
                <img src={btcSrc} alt="Séries Temporais nos Nós de Observação" loading="lazy" />
              </div>
            </>
          )}

          {evolucaoSrc && (
            <>
              <h3 className="results-section-title">Evolução Temporal do Perfil</h3>
              <div className="graph-white-card">
                <img src={evolucaoSrc} alt="Evolução Temporal do Perfil" loading="lazy" />
              </div>
            </>
          )}

          {(hydrusPerfisSrc || hydrusObsSrc || hydrusFluxSrc) && (
            <>
              <h3 className="results-section-title">Estilo HYDRUS-1D</h3>
              {hydrusPerfisSrc && (
                <div className="graph-white-card">
                  <img src={hydrusPerfisSrc} alt="Perfis θ, h e concentração nos dias de leitura" loading="lazy" />
                </div>
              )}
              {hydrusObsSrc && (
                <div className="graph-white-card">
                  <img src={hydrusObsSrc} alt="Séries nos nós de observação" loading="lazy" />
                </div>
              )}
              {hydrusFluxSrc && (
                <div className="graph-white-card">
                  <img src={hydrusFluxSrc} alt="Fluxos acumulados" loading="lazy" />
                </div>
              )}
            </>
          )}

          {galeria.length > 0 && (
            <>
              <h3 className="results-section-title">Por Soluto</h3>
              <div className="graph-white-card">
                <div className="solute-gallery-grid">
                  {galeria.map((g) => (
                    <div className="solute-gallery-frame" key={g.symbol}>
                      <img src={g.src as string} alt={`${g.name} (${g.symbol})`} loading="lazy" />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {done && (
            <div className="graph-download-actions-row">
              <button className="btn-download-action" onClick={onDownloadGraphs}>Baixar Gráficos (PNG) ⤓</button>
              <button className="btn-download-action" onClick={onDownloadExcel}>Baixar Dados do Perfil (.XLSX) ⤓</button>
              <button className="btn-download-action" onClick={onDownloadHydrus}>Baixar projeto HYDRUS-1D ⤓</button>
            </div>
          )}

          <div className="report-display-card">
            {combined ? (
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {combined}
              </ReactMarkdown>
            ) : (
              <p className="muted">Carregando laudo…</p>
            )}
          </div>
        </>
      )}
    </>
  );
}
