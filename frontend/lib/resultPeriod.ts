/** Período da simulação, montado no frontend.

A série do polo tem 365 dias e pode ser repetida. O pedido envia só o
trecho escolhido (com a repetição já montada) e a janela 1..duração.
O teto é o da API: 730 dias. Um ano de clima real levou cerca de 5 s no
solver e dois anos, 13 s (4 vCPU). No Cloud Run (2 vCPU, timeout de 900 s)
dois anos ficam folgados.
*/

export type TimeUnit = "days" | "hours" | "minutes";

export type CalendarPoint = { year: number; doy: number };

export type ResultPeriod = {
  duration: number;
  unit: TimeUnit;
  start: CalendarPoint | null;
  end: CalendarPoint | null;
  applicationDay: number | null;
};

export const DAYS_PER_YEAR = 365;
export const MAX_SERIES_DAYS = 730;
export const MAX_HUB_YEARS = MAX_SERIES_DAYS / DAYS_PER_YEAR;
export const MAX_LAMINA_SPAN = 730;

export const MONTH_NAMES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
export const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function normalizeTimeUnit(raw: string): TimeUnit {
  const unit = String(raw || "").trim().toLowerCase();
  if (unit === "hours" || unit === "hour" || unit === "horas" || unit === "hora" || unit === "h") return "hours";
  if (unit === "minutes" || unit === "minute" || unit === "minutos" || unit === "minuto" || unit === "min") return "minutes";
  return "days";
}

function formatCount(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace(".", ",");
}

export function durationPhrase(duration: number, unit: TimeUnit): string {
  const n = formatCount(duration);
  const one = Math.abs(duration - 1) < 1e-9;
  if (unit === "hours") return one ? "1 hora" : `${n} horas`;
  if (unit === "minutes") return one ? "1 minuto" : `${n} minutos`;
  return one ? "1 dia" : `${n} dias`;
}

export function dayOfYear(monthIndex: number, day: number): number {
  const month = Math.max(0, Math.min(11, monthIndex));
  const capped = Math.max(1, Math.min(MONTH_LENGTHS[month], day));
  let sum = capped;
  for (let i = 0; i < month; i += 1) sum += MONTH_LENGTHS[i];
  return sum;
}

export function splitDayOfYear(dayOfYearValue: number): { month: number; day: number } {
  let rest = Math.round(dayOfYearValue);
  if (!Number.isFinite(rest)) rest = 1;
  rest = Math.max(1, Math.min(DAYS_PER_YEAR, rest));
  for (let i = 0; i < MONTH_LENGTHS.length; i += 1) {
    if (rest <= MONTH_LENGTHS[i]) return { month: i, day: rest };
    rest -= MONTH_LENGTHS[i];
  }
  return { month: 11, day: 31 };
}

export function pointIndex(point: CalendarPoint): number {
  return (point.year - 1) * DAYS_PER_YEAR + point.doy;
}

export function periodDuration(start: CalendarPoint, end: CalendarPoint): number {
  return pointIndex(end) - pointIndex(start) + 1;
}

export function crossesYear(start: CalendarPoint, end: CalendarPoint): boolean {
  return start.year !== end.year || start.year > 1 || end.year > 1;
}

/** "1º de janeiro" ou, se withYear, "1º de julho do ano 1". */
export function formatPoint(point: CalendarPoint, withYear: boolean): string {
  const parts = splitDayOfYear(point.doy);
  const day = parts.day === 1 ? "1º" : String(parts.day);
  const base = `${day} de ${MONTH_NAMES[parts.month]}`;
  return withYear ? `${base} do ano ${point.year}` : base;
}

export function seriesPeriodSummary(start: CalendarPoint, end: CalendarPoint): string {
  const span = periodDuration(start, end);
  if (!Number.isFinite(span) || span < 1) return "";
  const withYear = crossesYear(start, end);
  return `${formatPoint(start, withYear)} a ${formatPoint(end, withYear)} · ${durationPhrase(span, "days")}`;
}

export function seriesLimitText(repeat: boolean, seriesLength: number): string {
  if (repeat) return `Máximo: ${MAX_HUB_YEARS} anos (${MAX_HUB_YEARS} × ${DAYS_PER_YEAR} dias)`;
  const n = Math.max(0, Math.floor(seriesLength));
  return `Máximo: ${n} dias`;
}

export function laminaLimitText(unit: TimeUnit): string {
  const word = unit === "hours" ? "horas" : unit === "minutes" ? "minutos" : "dias";
  return `Máximo: ${MAX_LAMINA_SPAN} ${word}`;
}

export function seriesWindowIssue(
  start: CalendarPoint,
  end: CalendarPoint,
  options: { maxDays: number; seriesLength: number; repeat: boolean },
): string | null {
  if (!Number.isFinite(start.doy) || !Number.isFinite(end.doy) || start.year < 1 || end.year < 1) {
    return "Informe o início e o fim do período.";
  }
  if (start.doy < 1 || end.doy < 1 || start.doy > DAYS_PER_YEAR || end.doy > DAYS_PER_YEAR) {
    return "Cada data fica entre 1º de janeiro e 31 de dezembro.";
  }
  const span = periodDuration(start, end);
  if (span < 1) return "O fim do período é anterior ao início.";
  if (!options.repeat && pointIndex(end) > options.seriesLength) {
    return `O período passa do fim da série (${Math.max(0, Math.floor(options.seriesLength))} dias).`;
  }
  if (span > options.maxDays) {
    if (options.repeat) {
      return `O período tem ${span} dias. O máximo é ${MAX_HUB_YEARS} anos (${MAX_SERIES_DAYS} dias).`;
    }
    return `O período tem ${span} dias. A série tem ${Math.max(0, Math.floor(options.seriesLength))} dias.`;
  }
  return null;
}

export function laminaWindowIssue(duration: number): string | null {
  if (!Number.isFinite(duration) || duration <= 0) return "Informe a duração.";
  if (duration > MAX_LAMINA_SPAN) return `A duração passa de ${MAX_LAMINA_SPAN}.`;
  return null;
}

/** Trecho da série, repetindo o ano do polo quando `repeat` é verdadeiro. */
export function sliceClimate(
  rain: number[],
  et0: number[],
  start: CalendarPoint,
  end: CalendarPoint,
  repeat: boolean,
): { rain: number[]; et0: number[] } | null {
  const from = pointIndex(start);
  const to = pointIndex(end);
  if (from < 1 || to < from || rain.length < 1) return null;
  const outRain: number[] = [];
  const outEt0: number[] = [];
  for (let abs = from; abs <= to; abs += 1) {
    const index = repeat ? (abs - 1) % rain.length : abs - 1;
    if (index < 0 || index >= rain.length) return null;
    outRain.push(rain[index]);
    const etIndex = repeat ? (abs - 1) % Math.max(et0.length, 1) : index;
    outEt0.push(et0[etIndex] ?? 0);
  }
  return { rain: outRain, et0: outEt0 };
}

/** Dia do ano climático → dia 1-based dentro do período. 0 permanece 0. */
export function offsetInPeriod(
  dayOfYearValue: number,
  start: CalendarPoint,
  end: CalendarPoint,
  repeat: boolean,
  seriesLength: number,
): number | null {
  if (!(dayOfYearValue > 0)) return 0;
  const target = Math.round(dayOfYearValue);
  const from = pointIndex(start);
  const to = pointIndex(end);
  const length = Math.max(seriesLength, 1);
  for (let abs = from; abs <= to; abs += 1) {
    const calendar = repeat ? ((abs - 1) % length) + 1 : abs;
    if (calendar === target) return abs - from + 1;
  }
  return null;
}

function pyRound(value: number): number {
  const base = Math.floor(value);
  const frac = value - base;
  if (Math.abs(frac - 0.5) < 1e-9) return base % 2 === 0 ? base : base + 1;
  return Math.round(value);
}

function fractionMarks(span: number, longSeason: boolean): number[] {
  const fracs = longSeason ? [0.15, 0.35, 0.65, 1] : [0.25, 0.5, 0.75, 1];
  const marks = fracs.map((frac) => Math.max(1, pyRound(span * frac)));
  return [...new Set(marks)].filter((day) => day > 0 && day <= span + 1e-9).sort((a, b) => a - b);
}

/** Marcos dos gráficos, em dias contados desde o início do período. */
export function autoSeriesPrintDays(span: number): string {
  const days = Math.round(span);
  if (!Number.isFinite(days) || days < 1) return "";
  return fractionMarks(days, days >= 180).map((day) => String(day)).join(", ");
}

export function autoLaminaPrintDays(duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return "";
  return fractionMarks(duration, false).map((day) => String(day)).join(", ");
}

export function buildResultPeriod(input: {
  series: boolean;
  laminaDuration: number;
  timeUnit: string;
  applicationDay: number | null;
  start: CalendarPoint | null;
  end: CalendarPoint | null;
}): ResultPeriod {
  const applicationDay = input.applicationDay != null && Number.isFinite(input.applicationDay)
    ? input.applicationDay
    : null;
  if (!input.series || !input.start || !input.end) {
    const duration = Number.isFinite(input.laminaDuration) ? input.laminaDuration : 0;
    return {
      duration,
      unit: normalizeTimeUnit(input.timeUnit),
      start: null,
      end: null,
      applicationDay,
    };
  }
  return {
    duration: Math.max(0, periodDuration(input.start, input.end)),
    unit: "days",
    start: input.start,
    end: input.end,
    applicationDay,
  };
}

function rangeLabel(period: ResultPeriod): string {
  if (!period.start || !period.end) return "";
  const withYear = crossesYear(period.start, period.end);
  return `${formatPoint(period.start, withYear)} a ${formatPoint(period.end, withYear)}`;
}

export function periodHeader(period: ResultPeriod): string {
  const span = durationPhrase(period.duration, period.unit);
  const dates = rangeLabel(period);
  return dates ? `Resultados de ${span} (${dates})` : `Resultados de ${span}`;
}

export function periodSentenceSpan(period: ResultPeriod): string {
  const span = `${durationPhrase(period.duration, period.unit)} de simulação`;
  const dates = rangeLabel(period);
  return dates ? `${span} (${dates})` : span;
}

export function applicationClause(period: ResultPeriod): string {
  const day = period.applicationDay;
  if (day == null || !(day > 0) || !period.start || !period.end) {
    if (day != null && day > 0) return ` no dia ${formatCount(day)}`;
    return "";
  }
  const offset = offsetInPeriod(day, period.start, period.end, true, DAYS_PER_YEAR);
  if (offset == null) return ` no dia ${formatCount(day)}`;
  const abs = pointIndex(period.start) + offset - 1;
  const year = Math.floor((abs - 1) / DAYS_PER_YEAR) + 1;
  const doy = ((abs - 1) % DAYS_PER_YEAR) + 1;
  const label = formatPoint({ year, doy }, crossesYear(period.start, period.end));
  return ` no dia ${formatCount(day)} (${label})`;
}
