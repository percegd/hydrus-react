"use client";

import { useEffect, useState } from "react";
import ClimateTable, { APP_DAY_DEFAULT } from "./ClimateTable";
import HelpIcon from "./HelpIcon";
import { CLIMATE_EXAMPLE_CSV, CLIMATE_EXAMPLE_FILENAME, HUBS, SCENARIOS, climateSeries, seriesInfoText } from "../lib/catalogs";
import {
  DAYS_PER_YEAR,
  MAX_HUB_YEARS,
  MONTH_LENGTHS,
  MONTH_NAMES,
  dayOfYear,
  durationPhrase,
  laminaWindowIssue,
  normalizeTimeUnit,
  seriesPeriodSummary,
  seriesWindowIssue,
  splitDayOfYear,
  type CalendarPoint,
} from "../lib/resultPeriod";
import {
  ApiError,
  parseClimateFile,
  type ClimateRow,
} from "../lib/api";

export type RainMode = "uniform" | "hub" | "upload";

// Rótulos iguais aos do Gradio (app_gradio.py).
export const WATER_SOURCE_OPTIONS = [
  "Série climática",
  "Upload de série diária",
  "Lâmina de chuva/irrigação",
] as const;

export function rainModeToWaterSource(mode: RainMode): string {
  if (mode === "hub") return "Série climática";
  if (mode === "upload") return "Upload de série diária";
  return "Lâmina de chuva/irrigação";
}

export function waterSourceToRainMode(source: string): RainMode {
  if (source === "Série climática") return "hub";
  if (source === "Upload de série diária") return "upload";
  return "uniform";
}

type Props = {
  days: string;
  setDays: (v: string) => void;
  rainMode: RainMode;
  setRainMode: (v: RainMode) => void;
  rainMm: string;
  setRainMm: (v: string) => void;
  moisture: string;
  setMoisture: (v: string) => void;
  et0: string;
  setEt0: (v: string) => void;
  hasCrop: boolean;
  cropKc: string;
  cropHeightM: string;
  seasonalMoisture: string;
  setSeasonalMoisture: (v: string) => void;
  advEt: boolean;
  setAdvEt: (v: boolean) => void;
  evap: string;
  setEvap: (v: string) => void;
  transp: string;
  setTransp: (v: string) => void;
  climateRows: ClimateRow[];
  setClimateRows: (rows: ClimateRow[]) => void;
  hubKey: string;
  setHubKey: (v: string) => void;
  hubLabel: string;
  setHubLabel: (v: string) => void;
  hubScenario: string;
  setHubScenario: (v: string) => void;
  appDay: string;
  setAppDay: (v: string) => void;
  printDaysLamina: string;
  setPrintDaysLamina: (v: string) => void;
  printDaysLaminaEdited: boolean;
  restorePrintDaysLamina: () => void;
  obsDepths: string;
  setObsDepths: (v: string) => void;
  useDualKc: boolean;
  activeDay1: boolean;
  kcbDay1: number | null;
  keDay1: number | null;
  etVaries: boolean;
  analysisStart: string;
  setAnalysisStart: (v: string) => void;
  analysisEnd: string;
  setAnalysisEnd: (v: string) => void;
  startYear: string;
  setStartYear: (v: string) => void;
  endYear: string;
  setEndYear: (v: string) => void;
  printDays: string;
  setPrintDays: (v: string) => void;
  printDaysEdited: boolean;
  restorePrintDays: () => void;
  timeUnit: string;
  setTimeUnit: (v: string) => void;
  topBc: string;
  setTopBc: (v: string) => void;
  hTop: string;
  setHTop: (v: string) => void;
  fluxTop: string;
  setFluxTop: (v: string) => void;
  icMode: string;
  setIcMode: (v: string) => void;
  hInit: string;
  setHInit: (v: string) => void;
  icTable: string;
  setIcTable: (v: string) => void;
  icKind: string;
  setIcKind: (v: string) => void;
};

const PRINT_DAYS_NOTE = "Instantes da simulação em que os perfis de umidade e concentração são desenhados nos gráficos. Preenchido automaticamente conforme o período.";

function PrintDaysField({
  label,
  value,
  onChange,
  edited,
  onRestore,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  edited: boolean;
  onRestore: () => void;
}) {
  const inputId = label.includes("[") ? "print-days-lamina" : "print-days-series";
  const noteId = `${inputId}-note`;
  return (
    <div className="field">
      <label className="field-label" htmlFor={inputId}>
        <span className="field-label-row">
          {label}
          <HelpIcon helpKey="print_days" />
        </span>
      </label>
      <input id={inputId} aria-describedby={noteId} value={value} onChange={(e) => onChange(e.target.value)} />
      <p id={noteId} className="print-days-note">{PRINT_DAYS_NOTE}</p>
      {edited && (
        <button type="button" className="text-action" onClick={onRestore}>Restaurar padrão</button>
      )}
    </div>
  );
}

function Field({ label, children, helpKey }: { label: string; children: React.ReactNode; helpKey?: string }) {
  return (
    <label className="field">
      <span className="field-label">
        <span className="field-label-row">
          {label}
          {helpKey && <HelpIcon helpKey={helpKey} />}
        </span>
      </span>
      {children}
    </label>
  );
}

function DatePoint({
  which,
  doy,
  year,
  showYear,
  onDoy,
  onYear,
}: {
  which: string;
  doy: string;
  year: string;
  showYear: boolean;
  onDoy: (value: string) => void;
  onYear: (value: string) => void;
}) {
  const parsed = parseFloat(String(doy).replace(",", "."));
  const parts = splitDayOfYear(Number.isFinite(parsed) ? parsed : 1);
  const years = Array.from({ length: MAX_HUB_YEARS }, (_, i) => i + 1);
  return (
    <div className="period-point">
      <select
        className="day"
        aria-label={`Dia de ${which}`}
        value={String(parts.day)}
        onChange={(e) => onDoy(String(dayOfYear(parts.month, Number(e.target.value))))}
      >
        {Array.from({ length: MONTH_LENGTHS[parts.month] }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
      <span className="period-of">de</span>
      <select
        className="month"
        aria-label={`Mês de ${which}`}
        value={String(parts.month)}
        onChange={(e) => {
          const month = Number(e.target.value);
          const day = Math.min(parts.day, MONTH_LENGTHS[month]);
          onDoy(String(dayOfYear(month, day)));
        }}
      >
        {MONTH_NAMES.map((name, i) => (
          <option key={name} value={i}>{name}</option>
        ))}
      </select>
      {showYear && (
        <select className="year" aria-label={`Ano de ${which}`} value={year} onChange={(e) => onYear(e.target.value)}>
          {years.map((y) => (
            <option key={y} value={y}>{`ano ${y}`}</option>
          ))}
        </select>
      )}
    </div>
  );
}

function SimulationPeriod({
  series,
  repeat,
  analysisStart,
  setAnalysisStart,
  analysisEnd,
  setAnalysisEnd,
  startYear,
  setStartYear,
  endYear,
  setEndYear,
  seriesLength,
  days,
  setDays,
  timeUnit,
  setTimeUnit,
}: {
  series: boolean;
  repeat: boolean;
  analysisStart: string;
  setAnalysisStart: (v: string) => void;
  analysisEnd: string;
  setAnalysisEnd: (v: string) => void;
  startYear: string;
  setStartYear: (v: string) => void;
  endYear: string;
  setEndYear: (v: string) => void;
  seriesLength: number;
  days: string;
  setDays: (v: string) => void;
  timeUnit: string;
  setTimeUnit: (v: string) => void;
}) {
  const startDoy = parseFloat(String(analysisStart).replace(",", "."));
  const endDoy = parseFloat(String(analysisEnd).replace(",", "."));
  const start: CalendarPoint = {
    year: Math.max(1, Math.round(parseFloat(startYear) || 1)),
    doy: Number.isFinite(startDoy) ? startDoy : 1,
  };
  const end: CalendarPoint = {
    year: Math.max(1, Math.round(parseFloat(endYear) || 1)),
    doy: Number.isFinite(endDoy) ? endDoy : DAYS_PER_YEAR,
  };
  const maxDays = repeat ? MAX_HUB_YEARS * DAYS_PER_YEAR : seriesLength;
  const issue = series ? seriesWindowIssue(start, end, { maxDays, seriesLength, repeat }) : null;
  const summary = series && !issue ? seriesPeriodSummary(start, end) : "";
  const duration = parseFloat(String(days).replace(",", "."));
  const unit = normalizeTimeUnit(timeUnit);
  const laminaIssue = series ? null : laminaWindowIssue(duration);
  const laminaSummary = !series && !laminaIssue && Number.isFinite(duration) && duration > 0
    ? durationPhrase(duration, unit)
    : "";
  return (
    <section className="sim-period" aria-label="Período da simulação">
      <h3 className="sim-period-title">
        Período da simulação
        <HelpIcon helpKey="sim_period" />
      </h3>
      {series ? (
        <>
          <div className="period-range">
            <div className="period-group">
              <span className="period-label">Início</span>
              <DatePoint
                which="início"
                doy={analysisStart}
                year={startYear}
                showYear={repeat}
                onDoy={setAnalysisStart}
                onYear={setStartYear}
              />
            </div>
            <span className="period-sep" aria-hidden="true">→</span>
            <div className="period-group">
              <span className="period-label">Fim</span>
              <DatePoint
                which="fim"
                doy={analysisEnd}
                year={endYear}
                showYear={repeat}
                onDoy={setAnalysisEnd}
                onYear={setEndYear}
              />
            </div>
          </div>
          {issue ? <p className="error-text">{issue}</p> : summary && <p className="sim-period-summary">{summary}</p>}
        </>
      ) : (
        <>
          <div className="form-row">
            <Field label="Duração" helpKey="total_days">
              <input value={days} onChange={(e) => setDays(e.target.value)} inputMode="decimal" />
            </Field>
            <Field label="Unidade de tempo" helpKey="time_unit">
              <select value={timeUnit} onChange={(e) => setTimeUnit(e.target.value)}>
                <option value="days">Dias</option>
                <option value="hours">Horas</option>
                <option value="minutes">Minutos</option>
              </select>
            </Field>
          </div>
          {laminaIssue ? <p className="error-text">{laminaIssue}</p> : laminaSummary && <p className="sim-period-summary">{laminaSummary}</p>}
        </>
      )}
    </section>
  );
}

function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path d="M2 12h20" />
    </svg>
  );
}

function UploadSheetIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M12 12v6" />
      <path d="m15 15-3-3-3 3" />
    </svg>
  );
}

function DropIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function SunCloudIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="M20 12h2" />
      <path d="m19.07 4.93-1.41 1.41" />
      <path d="M15.947 12.65a4 4 0 0 0-5.925-4.128" />
      <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" />
    </svg>
  );
}

function CloudRainIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
      <path d="M16 14v6" />
      <path d="M8 14v6" />
      <path d="M12 16v6" />
    </svg>
  );
}

const WATER_SOURCES: { value: RainMode; label: string; icon: React.ReactNode }[] = [
  { value: "hub", label: "Série climática", icon: <GlobeIcon /> },
  { value: "upload", label: "Upload de série diária", icon: <UploadSheetIcon /> },
  { value: "uniform", label: "Lâmina de chuva/irrigação", icon: <DropIcon /> },
];

const SCENARIO_ICONS: Record<string, React.ReactNode> = {
  seco: <SunIcon />,
  medio: <SunCloudIcon />,
  chuvoso: <CloudRainIcon />,
};

export default function StepWater(props: Props) {
  const {
    days, setDays, rainMode, setRainMode, rainMm, setRainMm, moisture, setMoisture, et0, setEt0,
    hasCrop, cropKc, cropHeightM, seasonalMoisture, setSeasonalMoisture, advEt, setAdvEt, evap, setEvap, transp, setTransp,
    climateRows, setClimateRows, hubKey, setHubKey, setHubLabel, hubScenario, setHubScenario,
    appDay, setAppDay, printDaysLamina, setPrintDaysLamina, printDaysLaminaEdited, restorePrintDaysLamina, obsDepths, setObsDepths,
    useDualKc, activeDay1, kcbDay1, keDay1, etVaries,
    analysisStart, setAnalysisStart, analysisEnd, setAnalysisEnd,
    startYear, setStartYear, endYear, setEndYear, printDays, setPrintDays, printDaysEdited, restorePrintDays,
    timeUnit, setTimeUnit, topBc, setTopBc, hTop, setHTop, fluxTop, setFluxTop,
    icMode, setIcMode, hInit, setHInit, icTable, setIcTable, icKind, setIcKind,
  } = props;
  const timeWord = timeUnit === "hours" ? "horas" : timeUnit === "minutes" ? "minutos" : "dias";
  const fluxUnit = timeUnit === "hours" ? "cm/h" : timeUnit === "minutes" ? "cm/min" : "cm/dia";
  const [hubError, setHubError] = useState("");
  const [seriesInfo, setSeriesInfo] = useState(() => {
    const opened = climateSeries(hubKey, hubScenario);
    return opened ? seriesInfoText(opened) : "";
  });
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [mapOk, setMapOk] = useState(true);

  function showHubSeries(key: string, scenario: string) {
    const series = climateSeries(key, scenario);
    if (!series) {
      setHubError("Série climática indisponível para este polo.");
      return;
    }
    setHubError("");
    setClimateRows(series.rows.map((r) => ({ ...r })));
    setHubLabel(series.hub_label);
    setSeriesInfo(seriesInfoText(series));
  }

  function chooseRainMode(mode: RainMode) {
    setRainMode(mode);
    if (mode === "hub") showHubSeries(hubKey, hubScenario);
  }

  useEffect(() => {
    setMapOk(true);
  }, [hubKey]);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    setUploadError("");
    setUploadStatus("");
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const parsed = await parseClimateFile(f);
      setClimateRows(parsed.rows.map((r) => ({ ...r })));
      setUploadStatus(parsed.message);
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : String(err instanceof Error ? err.message : err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function downloadExample() {
    const blob = new Blob([CLIMATE_EXAMPLE_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = CLIMATE_EXAMPLE_FILENAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const isUniform = rainMode === "uniform";
  const isHub = rainMode === "hub";

  // Mesma partição que o solver vai usar no dia 1.
  const et0Num = parseFloat(String(et0).replace(",", ".")) || 0;
  const kcNum = hasCrop ? (parseFloat(String(cropKc).replace(",", ".")) || 0) : 0;
  let transpCalc = 0;
  let evapCalc = et0Num;
  let etNote = "";
  if (!hasCrop) {
    transpCalc = 0;
    evapCalc = et0Num;
  } else if (!useDualKc || !activeDay1) {
    if (useDualKc && !activeDay1) {
      transpCalc = 0;
      evapCalc = et0Num;
      etNote = " (dia 1 fora do ciclo: solo nu)";
    } else {
      transpCalc = Math.max(0, kcNum * et0Num);
      evapCalc = 0;
    }
  } else {
    const kcb = kcbDay1 != null && Number.isFinite(kcbDay1) ? kcbDay1 : Math.max(0.15, kcNum - 0.05);
    const ke = keDay1 != null && Number.isFinite(keDay1) ? keDay1 : 0;
    transpCalc = Math.max(0, kcb * et0Num);
    evapCalc = Math.max(0, Math.min(1, ke) * et0Num);
    etNote = etVaries ? " (potenciais no dia 1; variam com o estádio)" : "";
  }
  if (advEt) {
    const eManual = parseFloat(String(evap).replace(",", "."));
    const tManual = parseFloat(String(transp).replace(",", "."));
    if (Number.isFinite(eManual) && eManual > 0) evapCalc = eManual;
    if (hasCrop && Number.isFinite(tManual) && tManual > 0) transpCalc = tManual;
    etNote = " (valores informados substituem a partição)";
  }
  void cropHeightM;

  return (
    <>
      <div className="choice-cards-3" role="radiogroup" aria-label="Fonte de água">
        {WATER_SOURCES.map((o) => (
          <label key={o.value} className={`choice-card${rainMode === o.value ? " selected" : ""}`}>
            <input
              type="radio"
              name="water-source"
              value={o.value}
              checked={rainMode === o.value}
              onChange={() => chooseRainMode(o.value)}
            />
            <span className="choice-icon">{o.icon}</span>
            {o.label}
          </label>
        ))}
      </div>

      <SimulationPeriod
        series={!isUniform}
        repeat={rainMode === "hub"}
        analysisStart={analysisStart}
        setAnalysisStart={setAnalysisStart}
        analysisEnd={analysisEnd}
        setAnalysisEnd={setAnalysisEnd}
        startYear={startYear}
        setStartYear={setStartYear}
        endYear={endYear}
        setEndYear={setEndYear}
        seriesLength={climateRows.length}
        days={days}
        setDays={setDays}
        timeUnit={timeUnit}
        setTimeUnit={setTimeUnit}
      />

      {isUniform && (
        <>
          {(topBc === "atmospheric" || icMode === "moisture") && (
            <div className="form-row" style={{ marginTop: 16 }}>
              {topBc === "atmospheric" && (
                <Field label="Lâmina de Chuva / Irrigação [mm]" helpKey="rain_mm">
                  <input value={rainMm} onChange={(e) => setRainMm(e.target.value)} inputMode="decimal" />
                </Field>
              )}
              {icMode === "moisture" && (
                <Field label="Umidade Prévia do Solo [% do intervalo residual→CC]" helpKey="moisture">
                  <input value={moisture} onChange={(e) => setMoisture(e.target.value)} inputMode="decimal" />
                </Field>
              )}
            </div>
          )}
          <div className="step-section-title">Evapotranspiração</div>
          <div className="form-row">
            <Field label="ET0 - Evapotranspiração de referência [mm/dia]" helpKey="et0">
              <input value={et0} onChange={(e) => setEt0(e.target.value)} inputMode="decimal" />
            </Field>
          </div>
          <div className="custom-toggle-chk et-adv-toggle">
            <label>
              <input
                type="checkbox"
                className="switch"
                checked={advEt}
                onChange={(e) => setAdvEt(e.target.checked)}
              />
              Avançado: informar evaporação/transpiração manualmente
            </label>
          </div>
          {!advEt && (
            <div className="et-split-info">
              {hasCrop ? (
                <>Tp = {transpCalc.toFixed(2)} mm/dia · Ep = {evapCalc.toFixed(2)} mm/dia{etNote}</>
              ) : (
                <>Ep = {evapCalc.toFixed(2)} mm/dia (solo nu)</>
              )}
            </div>
          )}
          {advEt && (
            <div className="form-row et-adv-inputs">
              <Field label="Evaporação do solo [mm/dia] (0 = automático via ET0)" helpKey="evap">
                <input value={evap} onChange={(e) => setEvap(e.target.value)} inputMode="decimal" />
              </Field>
              {hasCrop && (
                <Field label="Transpiração [mm/dia] (0 = automático via ET0)" helpKey="transp">
                  <input value={transp} onChange={(e) => setTransp(e.target.value)} inputMode="decimal" />
                </Field>
              )}
            </div>
          )}
          <details className="advanced-block">
            <summary>Avançado</summary>
            <div className="form-row">
              <Field label="Contorno no topo" helpKey="top_bc">
                <select value={topBc} onChange={(e) => setTopBc(e.target.value)}>
                  <option value="atmospheric">Atmosférica (chuva/irrigação)</option>
                  <option value="head">Carga de pressão prescrita</option>
                  <option value="flux">Fluxo constante prescrito</option>
                </select>
              </Field>
            </div>
            <div className="form-row">
              {topBc === "head" && (
                <Field label="Carga h no topo [cm]" helpKey="h_top">
                  <input value={hTop} onChange={(e) => setHTop(e.target.value)} inputMode="decimal" />
                </Field>
              )}
              {topBc === "flux" && (
                <Field label={`Fluxo prescrito [${fluxUnit}]`} helpKey="flux_top">
                  <input value={fluxTop} onChange={(e) => setFluxTop(e.target.value)} inputMode="decimal" />
                </Field>
              )}
              <Field label="Condição inicial" helpKey="ic_mode">
                <select value={icMode} onChange={(e) => setIcMode(e.target.value)}>
                  <option value="moisture">Umidade (% residual→CC)</option>
                  <option value="head">Pressão h uniforme</option>
                  <option value="table">Tabela profundidade</option>
                </select>
              </Field>
              {icMode === "head" && (
                <Field label="h inicial [cm]" helpKey="ic_head">
                  <input value={hInit} onChange={(e) => setHInit(e.target.value)} inputMode="decimal" />
                </Field>
              )}
            </div>
            {icMode === "table" && (
              <div className="form-row">
                <Field label="Tabela (profundidade, valor)" helpKey="ic_head">
                  <textarea value={icTable} onChange={(e) => setIcTable(e.target.value)} rows={4} placeholder={"0, -100\n70, -100"} />
                </Field>
                <Field label="Valor da tabela" helpKey="ic_head">
                  <select value={icKind} onChange={(e) => setIcKind(e.target.value)}>
                    <option value="h">h [cm]</option>
                    <option value="theta">θ [cm³/cm³]</option>
                  </select>
                </Field>
              </div>
            )}
          </details>
          <details className="advanced-block">
            <summary>Opções dos gráficos</summary>
            <div className="form-row" style={{ alignItems: "flex-start" }}>
              <PrintDaysField
                label={timeUnit === "days" ? "Dias de leitura [dias]" : `Tempos de leitura [${timeWord}]`}
                value={printDaysLamina}
                onChange={setPrintDaysLamina}
                edited={printDaysLaminaEdited}
                onRestore={restorePrintDaysLamina}
              />
              <Field label="Profundidades acompanhadas nos gráficos (cm)" helpKey="obs_depths">
                <input value={obsDepths} onChange={(e) => setObsDepths(e.target.value)} placeholder="10, 20, 30, 50" />
              </Field>
            </div>
          </details>
        </>
      )}

      {isHub && (
        <div style={{ marginTop: 16 }}>
          <div className="polo-layout-row">
            <div className="polo-map-col">
              {mapOk && hubKey ? (
                <div className="polo-map">
                  <img
                    src={`/maps/${hubKey}.png`}
                    alt={`Mapa do polo ${hubKey}`}
                    onError={() => setMapOk(false)}
                  />
                </div>
              ) : null}
            </div>
            <div className="polo-controls-col">
              <Field label="Polo agrícola">
                <select value={hubKey} onChange={(e) => { setHubKey(e.target.value); showHubSeries(e.target.value, hubScenario); }}>
                  {HUBS.map((h) => (
                    <option key={h.key} value={h.key}>{h.label}</option>
                  ))}
                </select>
              </Field>
              <div className="choice-cards-3" role="radiogroup" aria-label="Regime de chuva" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                {SCENARIOS.map((o) => (
                  <label key={o.value} className={`choice-card${hubScenario === o.value ? " selected" : ""}`} style={{ padding: "16px 10px 14px 10px" }}>
                    <input
                      type="radio"
                      name="scenario"
                      value={o.value}
                      checked={hubScenario === o.value}
                      onChange={() => { setHubScenario(o.value); showHubSeries(hubKey, o.value); }}
                    />
                    <span className="choice-icon sm">{SCENARIO_ICONS[o.value]}</span>
                    <span style={{ fontSize: 13.5 }}>{o.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          {hubError && <p className="error-text">{hubError}</p>}
          {seriesInfo && <p className="hint-text">{seriesInfo}</p>}
          <div className="upload-note">
            <div><b>Tabela editável (365 dias):</b> edite células diretamente ou cole dados do Excel (Ctrl+V). <HelpIcon helpKey="water_series" /></div>
          </div>
          <ClimateTable rows={climateRows} setRows={setClimateRows} appDay={appDay} setAppDay={setAppDay} hideAppDay />
        </div>
      )}

      {rainMode === "upload" && (
        <div style={{ marginTop: 16 }}>
          <div className="form-row">
            <Field label="Carregar planilha (.xlsx, .xls, .csv)">
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} disabled={uploading} style={{ height: "auto", paddingTop: 10 }} />
            </Field>
            <span style={{ alignSelf: "end" }}>
              <button type="button" className="btn" onClick={downloadExample}>
                Baixar tabela-exemplo (.csv)
              </button>
            </span>
          </div>
          <div className="upload-note">
            <div><b>Série diária (365 dias):</b> a planilha importada preenche a tabela abaixo. São esperadas uma coluna de chuva (mm) e, opcionalmente, de ET0 (mm/dia). <HelpIcon helpKey="water_upload" /></div>
          </div>
          {uploadError && <p className="error-text">{uploadError}</p>}
          {uploadStatus && <p className="hint-text">{uploadStatus}</p>}
          <ClimateTable rows={climateRows} setRows={setClimateRows} appDay={appDay} setAppDay={setAppDay} hideAppDay />
        </div>
      )}

      {!isUniform && (
        <>
          <div className="form-row" style={{ marginTop: 12 }}>
            <Field label="Umidade inicial do perfil [% do intervalo residual→CC]" helpKey="seasonal_moisture">
              <input value={seasonalMoisture} onChange={(e) => setSeasonalMoisture(e.target.value)} inputMode="decimal" />
            </Field>
          </div>
          <details className="advanced-block">
            <summary>Opções dos gráficos</summary>
            <div className="form-row" style={{ alignItems: "flex-start" }}>
              <PrintDaysField
                label="Dias de leitura"
                value={printDays}
                onChange={setPrintDays}
                edited={printDaysEdited}
                onRestore={restorePrintDays}
              />
              <Field label="Profundidades acompanhadas nos gráficos (cm)" helpKey="obs_depths">
                <input value={obsDepths} onChange={(e) => setObsDepths(e.target.value)} placeholder="10, 20, 30, 50" />
              </Field>
            </div>
          </details>
        </>
      )}

    </>
  );
}

export { APP_DAY_DEFAULT };
