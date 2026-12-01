"use client";

import { useEffect, useRef, useState } from "react";
import LoadingOverlay from "../components/LoadingOverlay";
import Results from "../components/Results";
import StepIntro from "../components/StepIntro";
import StepNutrients, { DEFAULT_ROWS, NUTRIENT_SYMBOLS, blankCustomRow, defaultDispForDepth, type NutrientRow } from "../components/StepNutrients";
import StepSoil from "../components/StepSoil";
import StepWater, { type RainMode } from "../components/StepWater";
import WizardProgress from "../components/WizardProgress";
import { ApiError, getExcelBlob, getGraphsBlob, getHydrusBlob, getJob, getReport, getSteps, postJob, type ClimateRow, type Crop, type SimulateResponse, type Soil } from "../lib/api";
import { CROPS, DEFAULT_HUB_KEY, DEFAULT_SCENARIO, DEFAULT_SOIL_KEY, HUBS, SOILS, climateSeries, kdInfoFor } from "../lib/catalogs";
import {
  autoLaminaPrintDays,
  autoSeriesPrintDays,
  buildResultPeriod,
  laminaWindowIssue,
  offsetInPeriod,
  periodDuration,
  MAX_SERIES_DAYS,
  seriesWindowIssue,
  sliceClimate,
  type CalendarPoint,
  type ResultPeriod,
} from "../lib/resultPeriod";
import { formatCatalog, soilHydraulicIssues, valueDiffers } from "../lib/soilForm";

const STEP_TITLES = [
  { title: "Apresentação", sub: "Visão geral da plataforma de simulação." },
  { title: "Passo 1 de 3: Qual o solo e as propriedades do perfil?", sub: "" },
  { title: "Passo 2 de 3: Quais nutrientes e como serão aplicados?", sub: "" },
  { title: "Passo 3 de 3: Qual o regime hídrico aplicado?", sub: "" },
  { title: "Resultados da Modelagem Física 1D", sub: "Balanço de água e nutrientes consolidado com base na Equação de Richards e Advecção-Dispersão." },
];

const defaultSoil = SOILS.find((s) => s.key === DEFAULT_SOIL_KEY) ?? SOILS[0];
const defaultCrop = CROPS.find((c) => c.key === "soja") ?? CROPS[0];
const defaultHub = HUBS.find((h) => h.key === DEFAULT_HUB_KEY) ?? HUBS[0];
const defaultSeries = climateSeries(defaultHub.key, DEFAULT_SCENARIO);

function withLiteratureKd(rows: NutrientRow[], soilKey: string): NutrientRow[] {
  const info = kdInfoFor(soilKey);
  return rows.map((row) => {
    if (row.custom) return row;
    const lit = info[row.symbol];
    if (!lit) return row;
    return { ...row, kd: lit.kd, kdSource: lit.citation, kdEdited: false };
  });
}

const DEFAULTS = {
  soil: defaultSoil.key,
  thetaR: formatCatalog(defaultSoil.theta_r, 4),
  thetaS: formatCatalog(defaultSoil.theta_s, 4),
  vgAlpha: formatCatalog(defaultSoil.alpha, 4),
  vgN: formatCatalog(defaultSoil.n, 3),
  ks: formatCatalog(defaultSoil.ks, 2),
  bulk: formatCatalog(defaultSoil.bulk_density, 2),
  vgL: formatCatalog(defaultSoil.l ?? 0.5, 2),
  cropMode: "sem",
  crop: defaultCrop.key,
  cropName: defaultCrop.name,
  cropKc: String(defaultCrop.kc),
  cropHeight: defaultCrop.height_m != null ? String(defaultCrop.height_m) : "1",
  cropH1: String(defaultCrop.h1),
  cropH2: String(defaultCrop.h2),
  cropH3: String(defaultCrop.h3),
  cropH4: String(defaultCrop.h4),
  depthCm: "200",
  rootDepthCm: String(defaultCrop.root_depth_cm),
  days: "7",
  rainMode: "hub" as RainMode,
  rainMm: "60",
  moisture: "80",
  seasonalMoisture: "100",
  et0: "4.0",
  advEt: false,
  evap: "0",
  transp: "0",
  hubKey: defaultHub.key,
  hubScenario: DEFAULT_SCENARIO,
  hubAppDay: "30",
  uploadAppDay: "30",
  waterOnly: false,
  analysisStart: "1",
  analysisEnd: "365",
  rows: DEFAULT_ROWS,
  placement: "surface",
  releaseType: "immediate",
  releaseDays: "60",
  appDay: "0",
  zTop: "5",
  zBottom: "10",
  c0: "20",
  pulse: "7",
  fertContinuous: false,
};

function RestartIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

function ValidationModal({ issues, onClose }: { issues: string[]; onClose: () => void }) {
  return (
    <div className="modal-overlay" role="alertdialog" aria-modal="true" aria-labelledby="validation-title">
      <div className="modal-card validation-modal-card">
        <div className="validation-modal-head">
          <div className="validation-modal-icon">⚠</div>
          <div>
            <h3 className="validation-modal-title" id="validation-title">Verifique os campos destacados</h3>
            <p className="validation-modal-sub">
              {issues.length} campo(s) com formato inválido ou valor fisicamente impossível.
            </p>
          </div>
        </div>
        <div className="validation-issue-list">
          {issues.map((m, i) => {
            const sep = m.indexOf(":");
            const head = sep > 0 ? m.slice(0, sep).trim() : "Campo";
            const body = sep > 0 ? m.slice(sep + 1).trim() : m;
            return (
              <div className="validation-issue" key={i}>
                <span className="validation-issue-num">{i + 1}</span>
                <div className="validation-issue-body">
                  <b>{head}</b>
                  <p>{body}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="modal-actions">
          <button className="btn-modal-confirm" style={{ width: "100%" }} onClick={onClose} autoFocus>
            Entendi, vou corrigir
          </button>
        </div>
      </div>
    </div>
  );
}

function RestartModal({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="modal-overlay" role="alertdialog" aria-modal="true" aria-labelledby="restart-title">
      <div className="modal-card">
        <div className="modal-head">
          <div className="modal-icon-refresh"><RestartIcon /></div>
          <div style={{ flex: 1 }}>
            <h3 className="modal-title" id="restart-title">Iniciar Nova Simulação?</h3>
            <p className="modal-sub">
              Você retornará à tela de apresentação. Os dados da última simulação continuarão preenchidos para você ajustar; os resultados atuais serão substituídos ao calcular de novo.
            </p>
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn-modal-cancel" onClick={onCancel}>Cancelar</button>
          <button className="btn-modal-confirm" onClick={onConfirm} autoFocus>Confirmar e Reiniciar</button>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [step, setStep] = useState(0);
  const soils = SOILS;
  const crops = CROPS;
  const [soil, setSoil] = useState(DEFAULTS.soil);
  const [thetaR, setThetaR] = useState(DEFAULTS.thetaR);
  const [thetaS, setThetaS] = useState(DEFAULTS.thetaS);
  const [vgAlpha, setVgAlpha] = useState(DEFAULTS.vgAlpha);
  const [vgN, setVgN] = useState(DEFAULTS.vgN);
  const [ks, setKs] = useState(DEFAULTS.ks);
  const [bulk, setBulk] = useState(DEFAULTS.bulk);
  const [vgL, setVgL] = useState(DEFAULTS.vgL);
  const [kdInfo, setKdInfo] = useState(() => kdInfoFor(DEFAULTS.soil));
  const [cropMode, setCropModeState] = useState(DEFAULTS.cropMode);
  const [crop, setCrop] = useState(DEFAULTS.crop);
  const [cropName, setCropName] = useState(DEFAULTS.cropName);
  const [cropKc, setCropKc] = useState(DEFAULTS.cropKc);
  const [cropHeight, setCropHeight] = useState(DEFAULTS.cropHeight);
  const [cropH1, setCropH1] = useState(DEFAULTS.cropH1);
  const [cropH2, setCropH2] = useState(DEFAULTS.cropH2);
  const [cropH3, setCropH3] = useState(DEFAULTS.cropH3);
  const [cropH4, setCropH4] = useState(DEFAULTS.cropH4);
  const [cropStartMode, setCropStartMode] = useState("planting");
  const [, setCropStartTouched] = useState(false);
  const [cropAgeDap, setCropAgeDap] = useState("");
  const [plantingDay, setPlantingDay] = useState("");
  const [afterHarvest, setAfterHarvest] = useState("bare");
  const [rootGrowth, setRootGrowth] = useState("linear");
  const [measuredRoot, setMeasuredRoot] = useState("");
  const [stageLengths, setStageLengths] = useState<string[]>(["", "", "", ""]);
  const [kcbIni, setKcbIni] = useState("");
  const [kcbMid, setKcbMid] = useState("");
  const [kcbEnd, setKcbEnd] = useState("");
  const [uptakeCap, setUptakeCap] = useState(false);
  const [useDualKc, setUseDualKc] = useState(false);
  const [growingRoot, setGrowingRoot] = useState(false);
  const [bareAfterHarvest, setBareAfterHarvest] = useState(false);
  const [obsDepths, setObsDepths] = useState("10, 20, 30, 50");
  const [printDaysLamina, setPrintDaysLamina] = useState(() => autoLaminaPrintDays(7));
  const [cropPreview, setCropPreview] = useState<{ active_day1?: boolean; kcb_day1?: number | null; ke_day1?: number | null; et_varies?: boolean } | null>(null);
  const [depthCm, setDepthCm] = useState(DEFAULTS.depthCm);
  const [rootDepthCm, setRootDepthCm] = useState(DEFAULTS.rootDepthCm);
  const [days, setDays] = useState(DEFAULTS.days);
  const [dzCm, setDzCm] = useState("1");
  const [timeUnit, setTimeUnit] = useState("days");
  const [topBc, setTopBc] = useState("atmospheric");
  const [hTop, setHTop] = useState("0");
  const [fluxTop, setFluxTop] = useState("1");
  const [icMode, setIcMode] = useState("moisture");
  const [hInit, setHInit] = useState("-100");
  const [icTable, setIcTable] = useState("");
  const [icKind, setIcKind] = useState("h");
  const [inletConc, setInletConc] = useState("");
  const [concUnit, setConcUnit] = useState("mg_l");
  const [molarMass, setMolarMass] = useState("");
  const [rainMode, setRainMode] = useState<RainMode>(DEFAULTS.rainMode);
  const [rainMm, setRainMm] = useState(DEFAULTS.rainMm);
  const [moisture, setMoisture] = useState(DEFAULTS.moisture);
  const [seasonalMoisture, setSeasonalMoisture] = useState(DEFAULTS.seasonalMoisture);
  const [et0, setEt0] = useState(DEFAULTS.et0);
  const [advEt, setAdvEt] = useState(DEFAULTS.advEt);
  const [evap, setEvap] = useState(DEFAULTS.evap);
  const [transp, setTransp] = useState(DEFAULTS.transp);
  const [climateRows, setClimateRows] = useState<ClimateRow[]>(() => (defaultSeries ? defaultSeries.rows.map((r) => ({ ...r })) : []));
  const [hubKey, setHubKey] = useState(DEFAULTS.hubKey);
  const [hubLabel, setHubLabel] = useState(defaultHub.label);
  const [hubScenario, setHubScenario] = useState(DEFAULTS.hubScenario);
  const [waterOnly, setWaterOnly] = useState(DEFAULTS.waterOnly);
  const [analysisStart, setAnalysisStart] = useState(DEFAULTS.analysisStart);
  const [analysisEnd, setAnalysisEnd] = useState(DEFAULTS.analysisEnd);
  const [periodStartYear, setPeriodStartYear] = useState("1");
  const [periodEndYear, setPeriodEndYear] = useState("1");
  const [printDays, setPrintDays] = useState(() =>
    autoSeriesPrintDays(periodDuration({ year: 1, doy: 1 }, { year: 1, doy: 365 })),
  );
  const [seriesPrintEdited, setSeriesPrintEdited] = useState(false);
  const [laminaPrintEdited, setLaminaPrintEdited] = useState(false);
  const [rows, setRows] = useState<NutrientRow[]>(() => withLiteratureKd(DEFAULTS.rows.map((r) => ({ ...r })), DEFAULTS.soil));
  const [releaseType, setReleaseType] = useState(DEFAULTS.releaseType);
  const [releaseDays, setReleaseDays] = useState(DEFAULTS.releaseDays);
  const [placement, setPlacement] = useState(DEFAULTS.placement);
  const [appDay, setAppDay] = useState(DEFAULTS.appDay);
  const [zTop, setZTop] = useState(DEFAULTS.zTop);
  const [zBottom, setZBottom] = useState(DEFAULTS.zBottom);
  const [c0, setC0] = useState(DEFAULTS.c0);
  const [pulse, setPulse] = useState(DEFAULTS.pulse);
  const [fertContinuous, setFertContinuous] = useState(DEFAULTS.fertContinuous);
  const [lastFert, setLastFert] = useState<{ fert_key: string; gross_dose: number; doses: Record<string, number> } | null>(null);
  const [jobId, setJobId] = useState("");
  const [jobState, setJobState] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [validationIssues, setValidationIssues] = useState<string[] | null>(null);
  const [restartOpen, setRestartOpen] = useState(false);
  const [result, setResult] = useState<SimulateResponse | null>(null);
  const [report, setReport] = useState("");
  const [steps, setSteps] = useState("");
  const [appliedMm, setAppliedMm] = useState<number | null>(null);
  const [resultPeriod, setResultPeriod] = useState<ResultPeriod | null>(null);
  const pollAbort = useRef<AbortController | null>(null);
  const pollCancelled = useRef(false);
  const elapsedTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const safetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [overlayTimedOut, setOverlayTimedOut] = useState(false);

  function stopPolling() {
    pollCancelled.current = true;
    if (pollAbort.current) {
      try { pollAbort.current.abort(); } catch { /* ignore */ }
      pollAbort.current = null;
    }
    if (elapsedTimer.current) {
      clearInterval(elapsedTimer.current);
      elapsedTimer.current = null;
    }
    if (safetyTimer.current) {
      clearTimeout(safetyTimer.current);
      safetyTimer.current = null;
    }
  }

  const seriesAutoPrint = autoSeriesPrintDays(periodDuration(
    { year: Math.round(Number(periodStartYear) || 1), doy: Math.round(Number(analysisStart) || 1) },
    { year: Math.round(Number(periodEndYear) || 1), doy: Math.round(Number(analysisEnd) || 365) },
  ));
  const laminaDuration = Number(String(days).replace(",", "."));
  const laminaAutoPrint = autoLaminaPrintDays(Number.isFinite(laminaDuration) && laminaDuration > 0 ? laminaDuration : 0);
  useEffect(() => {
    if (!seriesPrintEdited) setPrintDays(seriesAutoPrint);
  }, [seriesAutoPrint, seriesPrintEdited]);
  useEffect(() => {
    if (!laminaPrintEdited) setPrintDaysLamina(laminaAutoPrint);
  }, [laminaAutoPrint, laminaPrintEdited]);

  function editSeriesPrintDays(value: string) {
    setSeriesPrintEdited(true);
    setPrintDays(value);
  }
  function restoreSeriesPrintDays() {
    setSeriesPrintEdited(false);
    setPrintDays(seriesAutoPrint);
  }
  function editLaminaPrintDays(value: string) {
    setLaminaPrintEdited(true);
    setPrintDaysLamina(value);
  }
  function restoreLaminaPrintDays() {
    setLaminaPrintEdited(false);
    setPrintDaysLamina(laminaAutoPrint);
  }

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [step]);

  useEffect(() => {
    return () => { stopPolling(); };
  }, []);

  function fillCropParams(c: Crop) {
    setCropName(c.name);
    setRootDepthCm(String(c.root_depth_cm));
    setCropKc(String(c.kc));
    setCropHeight(c.height_m !== null && c.height_m !== undefined ? String(c.height_m) : "1");
    setCropH1(String(c.h1));
    setCropH2(String(c.h2));
    setCropH3(String(c.h3));
    setCropH4(String(c.h4));
  }

  const DAP_DEFAULTS: Record<string, string> = { milho: "50", soja: "60", hortalicas: "60", cana_de_acucar: "150", milho_inicial: "12", milho_desenvolvimento: "50", soja_inicial: "15", soja_desenvolvimento: "70" };
  function allowsAdultPerennial(key: string) {
    return crops.some((c) => c.key === key && c.adult_perennial === true);
  }
  function defaultStartMode(key: string, series: boolean) {
    if (key === "cafe") return "perennial";
    return series ? "planting" : "established";
  }

  function setCropMode(mode: string) {
    setCropModeState(mode);
    if (mode === "com") {
      const found = crops.find((c) => c.key === crop);
      if (found) fillCropParams(found);
    }
  }

  function handleCropStartModeSelect(mode: string) {
    setCropStartTouched(true);
    if (mode === "perennial" && !allowsAdultPerennial(crop)) {
      const series = rainMode === "hub" || rainMode === "upload";
      setCropStartMode(series ? "planting" : "established");
      return;
    }
    setCropStartMode(mode);
  }

  function handleCropAgeDapChange(v: string) {
    setCropStartTouched(true);
    setCropAgeDap(v);
  }

  function handlePlantingDayChange(v: string) {
    setCropStartTouched(true);
    setPlantingDay(v);
  }

  useEffect(() => {
    if (!crops.length) return;
    if (cropStartMode === "perennial" && !allowsAdultPerennial(crop)) {
      const series = rainMode === "hub" || rainMode === "upload";
      setCropStartMode(series ? "planting" : "established");
    }
  }, [rainMode, crop, cropStartMode, crops]);

  function fillHydraulics(found: Soil) {
    setThetaR(formatCatalog(found.theta_r, 4));
    setThetaS(formatCatalog(found.theta_s, 4));
    setVgAlpha(formatCatalog(found.alpha, 4));
    setVgN(formatCatalog(found.n, 3));
    setKs(formatCatalog(found.ks, 2));
    setBulk(formatCatalog(found.bulk_density, 2));
    setVgL(formatCatalog(found.l ?? 0.5, 2));
  }

  function handleDepthChange(nextDepth: string) {
    const prevDefault = defaultDispForDepth(depthCm);
    const nextDefault = defaultDispForDepth(nextDepth);
    setDepthCm(nextDepth);
    if (nextDefault !== prevDefault) {
      setRows((rs) => rs.map((r) => (r.disp === prevDefault ? { ...r, disp: nextDefault } : r)));
    }
  }

  function pickSoil(key: string) {
    setSoil(key);
    const found = soils.find((s) => s.key === key);
    if (found) fillHydraulics(found);
    // Ao trocar o solo, o Kd volta ao valor de literatura. Linhas "Outro soluto" ficam.
    setKdInfo(kdInfoFor(key));
    setRows((rs) => withLiteratureKd(rs, key));
  }

  function applyFertilizer(doses: Record<string, number>, fertKey?: string, grossDose?: number) {
    // Paridade Gradio (apply_commercial_fertilizer): 6 linhas fixas recebem
    // dose = round(bruta × teor%/100, 1), ativa se > 0; Kd de literatura do
    // solo atual, dispersividade padrão (0,1 × profundidade), residual "0".
    // Linhas "Outro soluto" (custom) não mudam.
    const dispDefault = defaultDispForDepth(depthCm);
    setRows((rs) => rs.map((r) => {
      if (r.custom) return r;
      const dose = doses[r.symbol] ?? 0;
      const rounded = String(Math.round(dose * 10) / 10);
      const lit = kdInfo[r.symbol];
      return {
        ...r,
        active: dose > 0,
        dose: rounded,
        kd: lit?.kd ?? r.kd,
        kdEdited: false,
        kdSource: lit?.citation ?? "",
        disp: dispDefault,
        res: "0",
      };
    }));
    // D) guarda origem comercial p/ a Etapa 1 do passo a passo (só vale se a
    // tabela não for editada depois — verificado em run()).
    if (fertKey && grossDose !== undefined && Number.isFinite(grossDose)) {
      const rounded: Record<string, number> = {};
      for (const sym of NUTRIENT_SYMBOLS) {
        rounded[sym] = Math.round(((doses as Record<string, number>)[sym] ?? 0) * 10) / 10;
      }
      setLastFert({ fert_key: fertKey, gross_dose: grossDose, doses: rounded });
    } else {
      setLastFert(null);
    }
  }

  function handleCropSelect(key: string) {
    setCrop(key);
    const found = crops.find((c) => c.key === key);
    if (found) fillCropParams(found);
    const series = rainMode === "hub" || rainMode === "upload";
    setCropStartMode(defaultStartMode(key, series));
    setCropStartTouched(false);
    setCropAgeDap(DAP_DEFAULTS[key] || "");
    setPlantingDay("");
    setAfterHarvest(key === "cana_de_acucar" ? "repeat" : "bare");
    setMeasuredRoot("");
    setStageLengths(["", "", "", ""]);
    setKcbIni(""); setKcbMid(""); setKcbEnd("");
  }

  function openValidation(issues: string[]) {
    setValidationIssues(issues.length > 0 ? issues : ["Erro desconhecido."]);
  }

  function showApiError(e: unknown) {
    if (e instanceof ApiError && e.details.length > 0) {
      openValidation(e.details);
    } else {
      openValidation([String(e instanceof Error ? e.message : e)]);
    }
  }
  function setRow(i: number, patch: Partial<NutrientRow>) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }
  function addRow() {
    // Só adiciona linhas "Outro soluto" (as 6 fixas sempre existem).
    setRows((rs) => [...rs, blankCustomRow(defaultDispForDepth(depthCm))]);
  }
  function removeRow(i: number) {
    setRows((rs) => {
      if (!rs[i]?.custom) return rs;
      if (rs.filter((r) => r.custom).length <= 1) return rs;
      return rs.filter((_, j) => j !== i);
    });
  }

  function num(x: string, def: number): number {
    const v = parseFloat(String(x).replace(",", "."));
    return Number.isNaN(v) ? def : v;
  }

  function numOrNull(x: string): number | null {
    const t = String(x ?? "").trim().replace(",", ".");
    if (!t) return null;
    const v = parseFloat(t);
    return Number.isNaN(v) ? null : v;
  }

  function startNewSimulation() {
    stopPolling();
    setJobId("");
    setJobState("");
    setElapsed(0);
    setOverlayTimedOut(false);
    setValidationIssues(null);
    setResult(null);
    setReport("");
    setSteps("");
    setAppliedMm(null);
    setResultPeriod(null);
    setRestartOpen(false);
    setStep(0);
  }

  async function run() {
    stopPolling();
    setValidationIssues(null);
    setResult(null);
    setReport("");
    setSteps("");
    setAppliedMm(null);
    setResultPeriod(null);
    let rain_series: number[] | undefined;
    let total_days = num(days, 7);
    let et0_series: number[] | undefined;
    const appDayEff = appDay;
    let periodPointStart: CalendarPoint | null = null;
    let periodPointEnd: CalendarPoint | null = null;
    let seriesRepeat = false;
    let fullSeriesLen = 0;
    try {
      if (rainMode === "hub" || rainMode === "upload") {
        if (!climateRows.length) { openValidation(["Tabela de série diária: a tabela de série diária está vazia. Preencha a coluna de chuva (mm)."]); return; }
        rain_series = climateRows.map((r) => {
          if (!Number.isFinite(r.rain_mm) || r.rain_mm < 0) throw new Error("Série inválida (só números ≥ 0).");
          return r.rain_mm;
        });
        et0_series = climateRows.map((r) => {
          if (!Number.isFinite(r.et0_mm) || r.et0_mm < 0) throw new Error("Série inválida (só números ≥ 0).");
          return r.et0_mm;
        });
        if (!rain_series.some((v) => v > 0)) { openValidation(["Tabela de série diária: a tabela de série diária está vazia. Preencha a coluna de chuva (mm)."]); return; }
        const start: CalendarPoint = { year: Math.round(num(periodStartYear, 1)), doy: Math.round(num(analysisStart, 1)) };
        const end: CalendarPoint = { year: Math.round(num(periodEndYear, 1)), doy: Math.round(num(analysisEnd, 365)) };
        periodPointStart = start;
        periodPointEnd = end;
        seriesRepeat = rainMode === "hub";
        fullSeriesLen = rain_series.length;
        const repeat = seriesRepeat;
        const periodIssue = seriesWindowIssue(start, end, {
          maxDays: repeat ? MAX_SERIES_DAYS : rain_series.length,
          seriesLength: rain_series.length,
          repeat,
        });
        if (periodIssue) { openValidation([`Período da simulação: ${periodIssue}`]); return; }
        const sliced = sliceClimate(rain_series, et0_series, start, end, repeat);
        if (!sliced) { openValidation(["Período da simulação: o período não cabe na série."]); return; }
        rain_series = sliced.rain;
        et0_series = sliced.et0;
        total_days = sliced.rain.length;
      } else {
        const laminaIssue = laminaWindowIssue(total_days);
        if (laminaIssue) { openValidation([`Período da simulação: ${laminaIssue}`]); return; }
      }
    } catch (e) { openValidation([String((e as Error).message || e)]); return; }
    const depthVal = num(depthCm, 200);
    const dispDefault = depthVal / 10;
    const relType = placement === "fertigation" ? "immediate" : (releaseType === "controlled" ? "controlled" : "immediate");
    const relDays = num(releaseDays, 60);
    const unnamedCustom = !waterOnly && rows.some((r) => r.custom && r.active && !String(r.name).trim());
    if (unnamedCustom) { openValidation(["Outro soluto: informe o nome/símbolo da espécie (ex: Br⁻, Cl⁻, Atrazina) ou desmarque a linha."]); return; }
    const inletNum = parseFloat(String(inletConc).replace(",", "."));
    const hasInlet = Number.isFinite(inletNum) && inletNum >= 0 && String(inletConc).trim() !== "";
    const customNeedsMolar = !waterOnly && concUnit === "mmol_l" && hasInlet && rows.some((r) => r.custom && r.active);
    if (customNeedsMolar) {
      const molarNum = parseFloat(String(molarMass).replace(",", "."));
      if (!Number.isFinite(molarNum) || molarNum <= 0) {
        openValidation(["Outro soluto: informe a massa molar (g/mol) para converter mmol/L."]);
        return;
      }
    }
    const solutes = waterOnly ? [] : rows
      .filter((r) => r.active)
      .map((r) => {
        const sym = r.custom ? String(r.name).trim() : r.symbol;
        const nm = r.custom ? String(r.name).trim() : r.name;
        const dispNum = num(r.disp, dispDefault);
        return {
          symbol: sym, name: nm, dose_kg_ha: parseFloat(String(r.dose).replace(",", ".")), kd: num(r.kd, 0),
          dispersivity_cm: dispNum > 0 ? dispNum : dispDefault,
          initial_residual_mg_dm3: r.res === "" ? 0 : num(r.res, 0),
          release_type: relType, release_days: relDays,
          ...(hasInlet ? { inlet_conc: inletNum } : {}),
        };
      })
      .filter((s) => s.symbol && (s.dose_kg_ha > 0 || hasInlet));
    if (!waterOnly && !solutes.length) { openValidation(["Modo de simulação: modo 'Água + nutrientes' exige ao menos um soluto com dose > 0 ou concentração na água de entrada. Marque um nutriente ou troque para 'Somente água'."]); return; }
    let print_days: number[] | undefined;
    let obs_depths_cm: number[] | undefined;
    let analysis_start_day = 1;
    let analysis_end_day = 365;
    try {
      const obsRaw = String(obsDepths).trim();
      if (obsRaw) {
        obs_depths_cm = obsRaw.split(/[\s;,]+/).filter(Boolean).map((t) => Number(t.replace(",", ".")));
        if (obs_depths_cm.some((v) => !Number.isFinite(v) || v <= 0)) throw new Error("Nós de observação inválidos (profundidades em cm, > 0).");
      }
      const dayRaw = rainMode === "uniform" ? String(printDaysLamina).trim() : String(printDays).trim();
      if (rainMode === "hub" || rainMode === "upload") {
        analysis_start_day = 1;
        analysis_end_day = Math.round(total_days);
      }
      if (!dayRaw) {
        print_days = undefined;
      } else {
        print_days = dayRaw.split(/[\s;,]+/).filter(Boolean).map((t) => Number(t.replace(",", ".")));
        if (print_days.some((v) => !Number.isFinite(v) || v < 0)) throw new Error("Dias de leitura inválidos (só números ≥ 0).");
      }
    } catch (e) { openValidation([String((e as Error).message || e)]); return; }
    const appliedTotal = rain_series ? rain_series.reduce((a, b) => a + b, 0) : num(rainMm, 0);
    setAppliedMm(appliedTotal);
    const seriesMode = rainMode === "hub" || rainMode === "upload";
    let appForRequest = num(appDayEff, 0);
    if (periodPointStart && periodPointEnd && appForRequest > 0) {
      const off = offsetInPeriod(appForRequest, periodPointStart, periodPointEnd, seriesRepeat, fullSeriesLen);
      if (off == null) { openValidation(["Dia da aplicação: não cai dentro do período."]); return; }
      appForRequest = off;
    }
    setResultPeriod(buildResultPeriod({
      series: seriesMode,
      laminaDuration: total_days,
      timeUnit: seriesMode ? "days" : timeUnit,
      applicationDay: waterOnly ? null : num(appDayEff, 0),
      start: periodPointStart,
      end: periodPointEnd,
    }));
    // Permanece no Passo 3 com overlay de tela cheia até o job concluir.
    setOverlayTimedOut(false);
    setJobState("queued");
    // Timeout de segurança (paridade Gradio): após 300 s remove o overlay;
    // o polling continua e o resultado aparece normalmente se concluir depois.
    if (safetyTimer.current) clearTimeout(safetyTimer.current);
    safetyTimer.current = setTimeout(() => {
      setOverlayTimedOut(true);
      safetyTimer.current = null;
    }, 300000);
    // Posicionamento: faixas do Gradio (superfície 0–2, sulco 5–10, personalizada, fertirrigação).
    let z_top = 0;
    let z_bottom = 2;
    if (placement === "furrow") {
      z_top = 5;
      z_bottom = 10;
    } else if (placement === "custom") {
      z_top = num(zTop, 5);
      z_bottom = num(zBottom, 10);
    } else if (placement === "fertigation") {
      z_top = 0;
      z_bottom = 0;
    }
    const isCom = cropMode === "com";
    let plantForRequest: number | null = isCom && plantingDay.trim() !== "" ? Math.round(num(plantingDay, 0)) : null;
    if (plantForRequest != null && periodPointStart && periodPointEnd) {
      const off = offsetInPeriod(plantForRequest, periodPointStart, periodPointEnd, seriesRepeat, fullSeriesLen);
      if (off == null || off < 1) { openValidation(["Dia do plantio: não cai dentro do período."]); return; }
      plantForRequest = off;
    }
    const cropEntry = crops.find((c) => c.key === crop);
    const rootFallback = cropEntry ? cropEntry.root_depth_cm : 35;
    // D) só envia a origem comercial se a tabela fixa não foi editada depois
    // do modal: p/ cada linha fixa, (ativa e dose == doses[sym]) ou
    // (inativa e doses[sym] == 0).
    let fertilizer: { fert_key: string; gross_dose: number } | undefined;
    if (lastFert) {
      const ok = NUTRIENT_SYMBOLS.every((sym) => {
        const row = rows.find((r) => !r.custom && r.symbol === sym);
        const expected = lastFert.doses[sym] ?? 0;
        if (!row) return expected === 0;
        const cur = parseFloat(String(row.dose).replace(",", "."));
        const curNum = Number.isFinite(cur) ? cur : NaN;
        if (row.active) {
          return Number.isFinite(curNum) && Math.abs(curNum - expected) < 1e-9;
        }
        return Math.abs(expected) < 1e-9;
      });
      if (ok) fertilizer = { fert_key: lastFert.fert_key, gross_dose: lastFert.gross_dose };
    }
    try {
      const stageArr = isCom ? stageLengths.map((s) => numOrNull(s)).filter((v): v is number => v !== null) : [];
      if (isCom && stageArr.length > 0 && stageArr.length < 4) {
        stopPolling();
        setJobState("");
        openValidation(["Durações dos estádios: preencha os 4 valores (Lini, Ldev, Lmid, Lfim) ou deixe todos em branco para usar o banco."]);
        return;
      }
      const catalog = soils.find((s) => s.key === soil);
      const soilOverridePayload = (() => {
        if (!catalog) return null;
        const pairs: [string, string, number | undefined, number][] = [
          ["theta_r", thetaR, catalog.theta_r, 4],
          ["theta_s", thetaS, catalog.theta_s, 4],
          ["alpha", vgAlpha, catalog.alpha, 4],
          ["n", vgN, catalog.n, 3],
          ["ks", ks, catalog.ks, 2],
          ["bulk_density", bulk, catalog.bulk_density, 2],
          ["l", vgL, catalog.l ?? 0.5, 2],
        ];
        const out: Record<string, number> = {};
        for (const [key, raw, base, digits] of pairs) {
          if (!valueDiffers(raw, base, digits)) continue;
          const v = parseFloat(String(raw).replace(",", "."));
          if (Number.isFinite(v)) out[key] = v;
        }
        return Object.keys(out).length ? out : null;
      })();
      const body = {
        soil_key: soil,
        ...(soilOverridePayload ? { soil_overrides: soilOverridePayload } : {}),
        crop_key: isCom ? crop : null,
        crop_name: isCom ? (cropName.trim() || null) : null,
        kc: isCom ? numOrNull(cropKc) : null,
        h1: isCom ? numOrNull(cropH1) : null,
        h2: isCom ? numOrNull(cropH2) : null,
        h3: isCom ? numOrNull(cropH3) : null,
        h4: isCom ? numOrNull(cropH4) : null,
        ...(isCom ? {
          crop_start_mode: cropStartMode || null,
          crop_age_dap: cropAgeDap.trim() === "" ? null : num(cropAgeDap, 0),
          planting_day: plantForRequest,
          after_harvest: afterHarvest || null,
          root_growth_model: rootGrowth || "linear",
          measured_root_depth_cm: measuredRoot.trim() === "" ? null : num(measuredRoot, 0),
          stage_lengths_days: stageArr.length === 4 ? stageArr : null,
          kcb_ini: kcbIni.trim() === "" ? null : num(kcbIni, 0),
          kcb_mid: kcbMid.trim() === "" ? null : num(kcbMid, 0),
          kcb_end: kcbEnd.trim() === "" ? null : num(kcbEnd, 0),
          uptake_cap: uptakeCap,
          use_dual_kc: useDualKc,
          growing_root: growingRoot,
          bare_after_harvest: bareAfterHarvest,
        } : {
          uptake_cap: false,
          use_dual_kc: false,
          growing_root: false,
          bare_after_harvest: false,
        }),
        depth_cm: depthVal,
        dz_cm: num(dzCm, 1),
        root_depth_cm: isCom ? num(rootDepthCm, rootFallback) : null,
        total_days,
        time_unit: rainMode === "uniform" ? timeUnit : "days",
        top_bc: rainMode === "uniform" ? topBc : "atmospheric",
        ...(rainMode === "uniform" && topBc === "head" ? { h_top_cm: num(hTop, 0) } : {}),
        ...(rainMode === "uniform" && topBc === "flux" ? { flux_top: num(fluxTop, 0) } : {}),
        ic_mode: rainMode === "uniform" ? icMode : "moisture",
        ...(rainMode === "uniform" && icMode === "head" ? { initial_head_cm: num(hInit, -100) } : {}),
        ...(rainMode === "uniform" && icMode === "table" ? {
          initial_profile_kind: icKind,
          initial_profile: icTable.split(/\n+/).map((line) => {
            const bits = line.split(/[\s,;]+/).filter(Boolean);
            if (bits.length < 2) return null;
            const depth_cm = Number(bits[0].replace(",", "."));
            const value = Number(bits[1].replace(",", "."));
            if (!Number.isFinite(depth_cm) || !Number.isFinite(value)) return null;
            return { depth_cm, value };
          }).filter((p): p is { depth_cm: number; value: number } => p !== null),
        } : {}),
        conc_unit: concUnit,
        ...(String(molarMass).trim() ? { molar_mass_g_mol: num(molarMass, 0) } : {}),
        rain_mm: num(rainMm, 0), rain_series,
        initial_moisture_pct: num(moisture, 80),
        seasonal_initial_moisture_pct: num(seasonalMoisture, 100),
        et0_mm_day: num(et0, 0), et0_series,
        evap_mm_day: rainMode === "uniform" && advEt ? num(evap, 0) : 0,
        transp_mm_day: rainMode === "uniform" && advEt && isCom ? num(transp, 0) : 0,
        solutes,
        water_only: waterOnly,
        analysis_start_day,
        analysis_end_day,
        print_days,
        obs_depths_cm,
        // Paridade Gradio (laudo sazonal): fonte da série p/ o laudo.
        // hub -> rótulo exato do seletor + " (NASA POWER)"; upload -> planilha
        // do usuário; lâmina -> não envia (backend usa o default do polo).
        ...(rainMode === "hub"
          ? { series_source_label: `Série climática do polo — ${hubLabel || hubKey} (NASA POWER)` }
          : rainMode === "upload"
            ? { series_source_label: "Planilha climática importada pelo usuário (série diária)" }
            : {}),
        placement: {
          mode: placement, z_top_cm: z_top, z_bottom_cm: z_bottom,
          fertigation_c0_mg_l: num(c0, 20),
          fertigation_pulse_days: fertContinuous ? 0 : num(pulse, 7),
          application_day: appForRequest,
        },
        ...(fertilizer ? { fertilizer } : {}),
      };
      const { job_id } = await postJob(body);
      setJobId(job_id);
      setJobState("running");
      // Long-poll sequencial: próxima chamada (wait=25) logo após a anterior
      // retornar — sem sobreposição (sem setInterval). Mantém 1 requisição
      // aberta para o Cloud Run alocar CPU enquanto o job roda.
      pollCancelled.current = false;
      const ctrl = new AbortController();
      pollAbort.current = ctrl;
      const t0 = Date.now();
      setElapsed(0);
      if (elapsedTimer.current) clearInterval(elapsedTimer.current);
      elapsedTimer.current = setInterval(() => {
        if (pollCancelled.current) return;
        setElapsed(Math.round(((Date.now() - t0) / 1000) * 10) / 10);
      }, 500);
      let pollErrors = 0;
      try {
        for (;;) {
          if (pollCancelled.current) return;
          let st;
          try {
            st = await getJob(job_id, 25, ctrl.signal);
          } catch (e) {
            if (pollCancelled.current) return;
            if (e instanceof DOMException && e.name === "AbortError") return;
            if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
              stopPolling();
              setJobState("expired");
              openValidation(["A simulação expirou; rode novamente."]);
              return;
            }
            pollErrors += 1;
            if (pollErrors >= 5) {
              stopPolling();
              setJobState("failed");
              openValidation([e instanceof Error ? e.message : String(e)]);
              return;
            }
            continue;
          }
          if (pollCancelled.current) return;
          pollErrors = 0;
          setElapsed(st.elapsed_s);
          if (st.status === "done") {
            stopPolling();
            setElapsed(st.elapsed_s);
            setJobState("done");
            setResult(st.result);
            setStep(4);
            return;
          } else if (st.status === "failed") {
            stopPolling();
            setJobState("failed");
            openValidation([st.error || "Falha na simulação."]);
            return;
          } else {
            setJobState(st.status);
          }
        }
      } catch (e) {
        if (!pollCancelled.current) {
          stopPolling();
          setJobState("failed");
          showApiError(e);
        }
      }
    } catch (e) {
      stopPolling();
      setJobState("failed");
      showApiError(e);
    }
  }

  async function loadReport() {
    try {
      const markdown = await getReport(jobId);
      setReport(markdown);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
        openValidation(["Job expirado; rode a simulação novamente."]);
        return;
      }
      showApiError(e);
    }
  }

  async function loadSteps() {
    try {
      const markdown = await getSteps(jobId);
      setSteps(markdown);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
        openValidation(["Job expirado; rode a simulação novamente."]);
        return;
      }
      showApiError(e);
    }
  }

  async function downloadExcel() {
    try {
      const blob = await getExcelBlob(jobId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `perfil_${jobId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
        openValidation(["Job expirado; rode a simulação novamente."]);
        return;
      }
      showApiError(e);
    }
  }

  async function downloadHydrus() {
    try {
      const blob = await getHydrusBlob(jobId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hydrus1d_${jobId}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
        openValidation(["Projeto HYDRUS-1D indisponível; rode a simulação novamente."]);
        return;
      }
      showApiError(e);
    }
  }

  async function downloadGraphs() {
    try {
      const blob = await getGraphsBlob(jobId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `graficos_${jobId}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
        openValidation(["Job expirado; rode a simulação novamente."]);
        return;
      }
      showApiError(e);
    }
  }

  const isCom = cropMode === "com";
  const cropEntry = crops.find((c) => c.key === crop);
  const rootDepth = isCom ? num(rootDepthCm, cropEntry?.root_depth_cm ?? 35) : num(depthCm, 200);
  const cropLabel = isCom ? (cropName.trim() || cropEntry?.name || crop) : "Sem cultura";
  const catalogSoil = soils.find((s) => s.key === soil);
  const soilEdited = !!catalogSoil && (
    valueDiffers(thetaR, catalogSoil.theta_r, 4)
    || valueDiffers(thetaS, catalogSoil.theta_s, 4)
    || valueDiffers(vgAlpha, catalogSoil.alpha, 4)
    || valueDiffers(vgN, catalogSoil.n, 3)
    || valueDiffers(ks, catalogSoil.ks, 2)
    || valueDiffers(bulk, catalogSoil.bulk_density, 2)
    || valueDiffers(vgL, catalogSoil.l ?? 0.5, 2)
  );
  const soilIssues = soilHydraulicIssues({ thetaR, thetaS, alpha: vgAlpha, n: vgN, ks, bulk, l: vgL });
  const resultsWaterOnly = result ? (result.water_only || !result.solutes?.length) : waterOnly;
  const headerTitle = step === 4 && resultsWaterOnly
    ? "Resultados da Modelagem Física 1D — Fluxo de Água"
    : STEP_TITLES[step].title;
  const headerSub = step === 4 && resultsWaterOnly
    ? "Balanço hídrico do perfil resolvido pela Equação de Richards acoplada à evaporação do solo e à absorção radicular (Feddes, quando há cultura)."
    : STEP_TITLES[step].sub;
  const running = jobState === "queued" || jobState === "running";
  const showOverlay = running && !overlayTimedOut;

  // Bloqueia o scroll do body enquanto o overlay de tela cheia está aberto.
  useEffect(() => {
    if (!showOverlay) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showOverlay]);
  const soluteMeta = Object.fromEntries(rows.map((r) => {
    const sym = r.custom ? String(r.name).trim() : r.symbol;
    return [sym, { kd: r.kd, residual: r.res }];
  }));
  const previewStageArr = stageLengths.map((s) => { const v = parseFloat(String(s).replace(",", ".")); return Number.isFinite(v) ? v : null; }).filter((v): v is number => v !== null);
  const previewTotalDays = (rainMode === "hub" || rainMode === "upload")
    ? Math.max(1, periodDuration(
      { year: Math.round(num(periodStartYear, 1)), doy: Math.round(num(analysisStart, 1)) },
      { year: Math.round(num(periodEndYear, 1)), doy: Math.round(num(analysisEnd, 365)) },
    ))
    : num(days, 7);
  const previewBody: Record<string, unknown> = {
    soil_key: soil, crop_key: isCom ? crop : null, crop_name: isCom ? (cropName.trim() || null) : null,
    kc: isCom ? numOrNull(cropKc) : null, root_depth_cm: isCom ? num(rootDepthCm, cropEntry?.root_depth_cm ?? 35) : null,
    depth_cm: num(depthCm, 200), total_days: previewTotalDays,
    crop_start_mode: isCom ? cropStartMode || null : null,
    crop_age_dap: isCom && cropAgeDap.trim() !== "" ? num(cropAgeDap, 0) : null,
    planting_day: isCom && plantingDay.trim() !== "" ? Math.round(num(plantingDay, 0)) : null,
    after_harvest: isCom ? afterHarvest || null : null,
    root_growth_model: rootGrowth || "linear",
    measured_root_depth_cm: isCom && measuredRoot.trim() !== "" ? num(measuredRoot, 0) : null,
    stage_lengths_days: previewStageArr.length === 4 ? previewStageArr : null,
    kcb_ini: kcbIni.trim() !== "" ? num(kcbIni, 0) : null,
    kcb_mid: kcbMid.trim() !== "" ? num(kcbMid, 0) : null,
    kcb_end: kcbEnd.trim() !== "" ? num(kcbEnd, 0) : null,
    uptake_cap: uptakeCap,
    use_dual_kc: useDualKc,
    growing_root: growingRoot,
    bare_after_harvest: bareAfterHarvest,
    et0_mm_day: num(et0, 4),
  };

  return (
    <div className="hydrus-container">
      <header className="app-header">
        <div className="header-logos">
          <img src="/ppg_header.png" alt="PPG Engenharia de Sistemas Agrícolas" className="header-logo-img" />
        </div>
        <p className="app-subtitle">Simulação de transporte de água e nutrientes no perfil do solo</p>
      </header>

      <WizardProgress current={step} />

      <div className="wizard-step-box">
        {step === 0 ? (
          <StepIntro />
        ) : (
          <>
            <div className="wizard-question-header">
              <h2 className="wizard-question-title">{headerTitle}</h2>
              {headerSub && (
                <p className="wizard-question-subtitle">{headerSub}</p>
              )}
            </div>

            {step === 1 && (
              <StepSoil
                soils={soils}
                crops={crops}
                soil={soil}
                setSoil={pickSoil}
                cropMode={cropMode}
                setCropMode={setCropMode}
                crop={crop}
                setCrop={handleCropSelect}
                cropName={cropName}
                setCropName={setCropName}
                cropKc={cropKc}
                setCropKc={setCropKc}
                cropH1={cropH1}
                setCropH1={setCropH1}
                cropH2={cropH2}
                setCropH2={setCropH2}
                cropH3={cropH3}
                setCropH3={setCropH3}
                cropH4={cropH4}
                setCropH4={setCropH4}
                depthCm={depthCm}
                setDepthCm={handleDepthChange}
                dzCm={dzCm}
                setDzCm={setDzCm}
                rootDepthCm={rootDepthCm}
                setRootDepthCm={setRootDepthCm}
                thetaR={thetaR}
                setThetaR={setThetaR}
                thetaS={thetaS}
                setThetaS={setThetaS}
                vgAlpha={vgAlpha}
                setVgAlpha={setVgAlpha}
                vgN={vgN}
                setVgN={setVgN}
                ks={ks}
                setKs={setKs}
                bulk={bulk}
                setBulk={setBulk}
                vgL={vgL}
                setVgL={setVgL}
                soilEdited={soilEdited}
                onRestoreSoil={() => {
                  const found = soils.find((s) => s.key === soil);
                  if (found) fillHydraulics(found);
                }}
                soilIssues={soilIssues}
                cropStartMode={cropStartMode}
                setCropStartMode={handleCropStartModeSelect}
                cropAgeDap={cropAgeDap}
                setCropAgeDap={handleCropAgeDapChange}
                plantingDay={plantingDay}
                setPlantingDay={handlePlantingDayChange}
                rootGrowth={rootGrowth}
                setRootGrowth={setRootGrowth}
                measuredRoot={measuredRoot}
                setMeasuredRoot={setMeasuredRoot}
                stageLengths={stageLengths}
                setStageLengths={setStageLengths}
                kcbIni={kcbIni}
                setKcbIni={setKcbIni}
                kcbMid={kcbMid}
                setKcbMid={setKcbMid}
                kcbEnd={kcbEnd}
                setKcbEnd={setKcbEnd}
                uptakeCap={uptakeCap}
                setUptakeCap={setUptakeCap}
                useDualKc={useDualKc}
                setUseDualKc={setUseDualKc}
                growingRoot={growingRoot}
                setGrowingRoot={setGrowingRoot}
                bareAfterHarvest={bareAfterHarvest}
                setBareAfterHarvest={setBareAfterHarvest}
                rainIsSeries={rainMode === "hub" || rainMode === "upload"}
                previewBody={previewBody}
                onPreview={setCropPreview}
              />
            )}

            {step === 2 && (
              <StepNutrients
                waterOnly={waterOnly}
                setWaterOnly={setWaterOnly}
                rows={rows}
                setRow={setRow}
                addRow={addRow}
                removeRow={removeRow}
                kdInfo={kdInfo}
                onApplyFertilizer={applyFertilizer}
                placement={placement}
                setPlacement={setPlacement}
                appDay={appDay}
                setAppDay={setAppDay}
                zTop={zTop}
                setZTop={setZTop}
                zBottom={zBottom}
                setZBottom={setZBottom}
                pulse={pulse}
                setPulse={setPulse}
                fertContinuous={fertContinuous}
                setFertContinuous={setFertContinuous}
                releaseType={releaseType}
                setReleaseType={setReleaseType}
                releaseDays={releaseDays}
                setReleaseDays={setReleaseDays}
                inletConc={inletConc}
                setInletConc={setInletConc}
                concUnit={concUnit}
                setConcUnit={setConcUnit}
                molarMass={molarMass}
                setMolarMass={setMolarMass}
              />
            )}

            {step === 3 && (
              <StepWater
                days={days}
                setDays={setDays}
                rainMode={rainMode}
                setRainMode={setRainMode}
                rainMm={rainMm}
                setRainMm={setRainMm}
                moisture={moisture}
                setMoisture={setMoisture}
                seasonalMoisture={seasonalMoisture}
                setSeasonalMoisture={setSeasonalMoisture}
                et0={et0}
                setEt0={setEt0}
                hasCrop={isCom}
                cropKc={cropKc}
                cropHeightM={cropHeight}
                advEt={advEt}
                setAdvEt={setAdvEt}
                evap={evap}
                setEvap={setEvap}
                transp={transp}
                setTransp={setTransp}
                climateRows={climateRows}
                setClimateRows={setClimateRows}
                hubKey={hubKey}
                setHubKey={setHubKey}
                hubLabel={hubLabel}
                setHubLabel={setHubLabel}
                hubScenario={hubScenario}
                setHubScenario={setHubScenario}
                appDay={appDay}
                setAppDay={setAppDay}
                analysisStart={analysisStart}
                setAnalysisStart={setAnalysisStart}
                analysisEnd={analysisEnd}
                setAnalysisEnd={setAnalysisEnd}
                startYear={periodStartYear}
                setStartYear={setPeriodStartYear}
                endYear={periodEndYear}
                setEndYear={setPeriodEndYear}
                printDays={printDays}
                setPrintDays={editSeriesPrintDays}
                printDaysEdited={seriesPrintEdited}
                restorePrintDays={restoreSeriesPrintDays}
                printDaysLamina={printDaysLamina}
                setPrintDaysLamina={editLaminaPrintDays}
                printDaysLaminaEdited={laminaPrintEdited}
                restorePrintDaysLamina={restoreLaminaPrintDays}
                obsDepths={obsDepths}
                setObsDepths={setObsDepths}
                timeUnit={timeUnit}
                setTimeUnit={setTimeUnit}
                topBc={topBc}
                setTopBc={setTopBc}
                hTop={hTop}
                setHTop={setHTop}
                fluxTop={fluxTop}
                setFluxTop={setFluxTop}
                icMode={icMode}
                setIcMode={setIcMode}
                hInit={hInit}
                setHInit={setHInit}
                icTable={icTable}
                setIcTable={setIcTable}
                icKind={icKind}
                setIcKind={setIcKind}
                useDualKc={useDualKc}
                activeDay1={cropPreview?.active_day1 !== false}
                kcbDay1={cropPreview?.kcb_day1 ?? null}
                keDay1={cropPreview?.ke_day1 ?? null}
                etVaries={Boolean(cropPreview?.et_varies)}
              />
            )}

            {step === 4 && (
              <Results
                jobState={jobState}
                elapsed={elapsed}
                jobId={jobId}
                result={result}
                report={report}
                steps={steps}
                cropName={cropLabel}
                rootDepth={rootDepth}
                appliedMm={appliedMm}
                hasCrop={isCom}
                useDualKc={useDualKc}
                period={resultPeriod}
                soluteMeta={soluteMeta}
                onDownloadExcel={downloadExcel}
                onDownloadGraphs={downloadGraphs}
                onDownloadHydrus={downloadHydrus}
                onLoadReport={loadReport}
                onLoadSteps={loadSteps}
              />
            )}
          </>
        )}
      </div>

      <div className="wizard-nav-row">
        {step === 0 && (
          <button className="btn-wizard-next" onClick={() => setStep(1)}>
            Iniciar simulação
          </button>
        )}
        {(step === 1 || step === 2) && (
          <>
            <button className="btn-wizard-back" onClick={() => setStep(step - 1)}>
              Voltar
            </button>
            <button className="btn-wizard-next" onClick={() => setStep(step + 1)} disabled={step === 1 && soilIssues.length > 0}>
              Avançar
            </button>
          </>
        )}
        {step === 3 && (
          <>
            <button className="btn-wizard-back" onClick={() => setStep(2)}>
              Voltar
            </button>
            <button className={`btn-wizard-next${running ? " is-loading" : ""}`} onClick={run} disabled={running}>
              Calcular Resultados
            </button>
          </>
        )}
        {step === 4 && (
          <button className="btn-wizard-next" onClick={() => setRestartOpen(true)}>
            Nova Simulação
          </button>
        )}
      </div>

      {validationIssues && (
        <ValidationModal issues={validationIssues} onClose={() => setValidationIssues(null)} />
      )}
      {restartOpen && (
        <RestartModal onCancel={() => setRestartOpen(false)} onConfirm={startNewSimulation} />
      )}
      {showOverlay && <LoadingOverlay />}
    </div>
  );
}
