/** Período mostrado nos resultados e no passo da água.

A API não devolve duração nem dia da aplicação. Estes rótulos saem dos
mesmos campos enviados no pedido. A janela da série segue o recorte de
`_effective_window` no backend (dias do ano, 1-based). O calendário é o de
365 dias, sem ano: dia 1 = 1º jan, dia 365 = 31 dez.
*/

export type TimeUnit = "days" | "hours" | "minutes";

export type ResultPeriod = {
  duration: number;
  unit: TimeUnit;
  startDay: number | null;
  endDay: number | null;
  applicationDay: number | null;
};

export const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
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

/** Dia do ano (1–365) → "1º jan" / "31 dez". Fora da faixa, devolve "". */
export function dayOfYearLabel(day: number): string {
  if (!Number.isFinite(day)) return "";
  const rounded = Math.round(day);
  if (rounded < 1 || rounded > 365) return "";
  let rest = rounded;
  for (let i = 0; i < MONTH_LENGTHS.length; i += 1) {
    if (rest <= MONTH_LENGTHS[i]) {
      return rest === 1 ? `1º ${MONTHS[i]}` : `${rest} ${MONTHS[i]}`;
    }
    rest -= MONTH_LENGTHS[i];
  }
  return "";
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
  rest = Math.max(1, Math.min(365, rest));
  for (let i = 0; i < MONTH_LENGTHS.length; i += 1) {
    if (rest <= MONTH_LENGTHS[i]) return { month: i, day: rest };
    rest -= MONTH_LENGTHS[i];
  }
  return { month: 11, day: 31 };
}

function calendarRange(startDay: number, endDay: number): string {
  const start = dayOfYearLabel(startDay);
  const end = dayOfYearLabel(endDay);
  if (!start || !end) return "";
  return start === end ? start : `${start} – ${end}`;
}

export function seriesPeriodSummary(startDay: number, endDay: number): string {
  const dates = calendarRange(startDay, endDay);
  if (!dates || endDay < startDay) return "";
  return `${dates} · ${durationPhrase(endDay - startDay + 1, "days")}`;
}

/** Mensagem curta, ou null quando a janela cabe na série. */
export function seriesWindowIssue(startDay: number, endDay: number, seriesLength: number): string | null {
  if (!Number.isFinite(startDay) || !Number.isFinite(endDay)) return "Informe o início e o fim do período.";
  if (startDay < 1 || endDay < 1 || startDay > 365 || endDay > 365) return "O período fica entre 1º jan e 31 dez.";
  if (startDay > endDay) return "O fim do período é anterior ao início.";
  const length = Math.max(0, Math.floor(seriesLength));
  if (length > 0 && (startDay > length || endDay > length)) {
    const last = dayOfYearLabel(length) || String(length);
    return `O período passa do último dia da série (${last}).`;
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

/** Dias de calendário dos gráficos, iguais ao default do backend para a janela. */
export function autoSeriesPrintDays(startDay: number, endDay: number): string {
  const start = Math.round(startDay);
  const end = Math.round(endDay);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return "";
  const span = end - start + 1;
  return fractionMarks(span, span >= 180).map((day) => String(start + day - 1)).join(", ");
}

/** Marcos da lâmina, na unidade da duração (dias, horas ou minutos). */
export function autoLaminaPrintDays(duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return "";
  return fractionMarks(duration, false).map((day) => String(day)).join(", ");
}

export function buildResultPeriod(input: {
  series: boolean;
  seriesLength: number;
  analysisStart: number;
  analysisEnd: number;
  laminaDuration: number;
  timeUnit: string;
  applicationDay: number | null;
}): ResultPeriod {
  const applicationDay = input.applicationDay != null && Number.isFinite(input.applicationDay)
    ? input.applicationDay
    : null;
  if (!input.series) {
    const duration = Number.isFinite(input.laminaDuration) ? input.laminaDuration : 0;
    return {
      duration,
      unit: normalizeTimeUnit(input.timeUnit),
      startDay: null,
      endDay: null,
      applicationDay,
    };
  }
  const length = Math.max(0, Math.floor(input.seriesLength));
  const cap = Math.max(length, 1);
  let start = Math.round(input.analysisStart);
  let end = Math.round(input.analysisEnd);
  if (!Number.isFinite(start)) start = 1;
  if (!Number.isFinite(end)) end = 365;
  start = Math.max(1, Math.min(start, cap));
  end = Math.max(start, Math.min(end, cap));
  return {
    duration: length === 0 ? 0 : end - start + 1,
    unit: "days",
    startDay: start,
    endDay: end,
    applicationDay,
  };
}

export function periodHeader(period: ResultPeriod): string {
  const span = durationPhrase(period.duration, period.unit);
  if (period.startDay == null || period.endDay == null) return `Resultados de ${span}`;
  const dates = calendarRange(period.startDay, period.endDay);
  return dates ? `Resultados de ${span} (${dates})` : `Resultados de ${span}`;
}

/** Trecho da frase do cartão: "365 dias de simulação (1º jan – 31 dez)". */
export function periodSentenceSpan(period: ResultPeriod): string {
  const span = `${durationPhrase(period.duration, period.unit)} de simulação`;
  if (period.startDay == null || period.endDay == null) return span;
  const dates = calendarRange(period.startDay, period.endDay);
  return dates ? `${span} (${dates})` : span;
}

/** Sufixo do verbo de aplicação. Vazio quando a dose entra no início.
O campo do formulário é "Dia da aplicação" em qualquer unidade de tempo. */
export function applicationClause(period: ResultPeriod): string {
  const day = period.applicationDay;
  if (day == null || !(day > 0)) return "";
  const n = formatCount(day);
  if (period.startDay != null) {
    const whole = Math.abs(day - Math.round(day)) < 1e-6;
    const date = whole ? dayOfYearLabel(day) : "";
    return date ? ` no dia ${n} (${date})` : ` no dia ${n}`;
  }
  return ` no dia ${n}`;
}
