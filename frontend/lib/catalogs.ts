/** Cópias estáticas dos catálogos da API. backend/tests/test_frontend_catalogs.py impede drift. */
import climateExampleJson from "./catalogs/climateExample.json";
import climateSeriesJson from "./catalogs/climateSeries.json";
import cropsJson from "./catalogs/crops.json";
import fertilizersJson from "./catalogs/fertilizers.json";
import hubsJson from "./catalogs/hubs.json";
import kdBySoilJson from "./catalogs/kdBySoil.json";
import scenariosJson from "./catalogs/scenarios.json";
import soilsJson from "./catalogs/soils.json";
import type { ClimateRow, Crop, FertilizerCatalog, HubInfo, Soil } from "./api";

export const SOILS: Soil[] = soilsJson;
export const CROPS: Crop[] = cropsJson;
export const HUBS: HubInfo[] = hubsJson;
export const FERTILIZERS: FertilizerCatalog = fertilizersJson;
export const SCENARIOS: { value: string; label: string }[] = scenariosJson;
export const CLIMATE_EXAMPLE_CSV = climateExampleJson.csv;
export const CLIMATE_EXAMPLE_FILENAME = climateExampleJson.filename;

export const DEFAULT_SOIL_KEY = "latossolo_medio";
export const DEFAULT_HUB_KEY = "piracicaba_sp";
export const DEFAULT_SCENARIO = "medio";

type KdFile = Record<string, { entries: { symbol: string; kd: number; citation: string }[] }>;
type SeriesPack = { year: number | null; total_rain_mm: number; rain: number[]; et0: number[] };
type SeriesFile = Record<string, Record<string, SeriesPack>>;

export function kdInfoFor(soilKey: string): Record<string, { kd: string; citation: string }> {
  const entries = (kdBySoilJson as KdFile)[soilKey]?.entries ?? [];
  const info: Record<string, { kd: string; citation: string }> = {};
  for (const entry of entries) info[entry.symbol] = { kd: String(entry.kd), citation: entry.citation };
  return info;
}

export type StaticSeries = {
  hub_key: string;
  hub_label: string;
  scenario: string;
  scenario_label: string;
  year: number | null;
  days: number;
  rows: ClimateRow[];
  total_rain_mm: number;
};

export function climateSeries(hubKey: string, scenario: string): StaticSeries | null {
  const pack = (climateSeriesJson as SeriesFile)[hubKey]?.[scenario];
  if (!pack) return null;
  const hub = HUBS.find((item) => item.key === hubKey);
  const scen = SCENARIOS.find((item) => item.value === scenario);
  return {
    hub_key: hubKey,
    hub_label: hub?.label ?? hubKey,
    scenario,
    scenario_label: scen?.label ?? scenario,
    year: pack.year,
    days: pack.rain.length,
    total_rain_mm: pack.total_rain_mm,
    rows: pack.rain.map((rain, index) => ({ day: index + 1, rain_mm: rain, et0_mm: pack.et0[index] })),
  };
}

export function seriesInfoText(series: StaticSeries): string {
  const year = series.year ? ` (ano observado ${series.year})` : "";
  return `${series.hub_label} — ${series.scenario_label}${year}: ${series.total_rain_mm.toFixed(1)} mm em ${series.days} dias.`;
}
