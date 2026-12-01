/** Período mostrado nos resultados.

A API não devolve duração, calendário nem dia da aplicação. Estes rótulos
saem dos mesmos campos enviados no pedido. A janela da série segue o recorte
de `_effective_window` no backend (dias do ano, 1-based, limitados ao
tamanho da série). As séries climáticas têm 365 dias mesmo em ano bissexto,
então o calendário é o de 365 dias: dia 1 = 1º jan, dia 365 = 31 dez.
*/

export type TimeUnit = "days" | "hours" | "minutes";

export type ResultPeriod = {
  duration: number;
  unit: TimeUnit;
  startDay: number | null;
  endDay: number | null;
  year: number | null;
  applicationDay: number | null;
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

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

function calendarRange(startDay: number, endDay: number, year: number | null): string {
  const start = dayOfYearLabel(startDay);
  const end = dayOfYearLabel(endDay);
  if (!start || !end) return "";
  const dates = start === end ? start : `${start} – ${end}`;
  return year ? `${dates} de ${year}` : dates;
}

export function buildResultPeriod(input: {
  series: boolean;
  seriesLength: number;
  analysisStart: number;
  analysisEnd: number;
  laminaDuration: number;
  timeUnit: string;
  year: number | null;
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
      year: null,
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
  const year = input.year != null && Number.isFinite(input.year) ? Math.round(input.year) : null;
  return {
    duration: length === 0 ? 0 : end - start + 1,
    unit: "days",
    startDay: start,
    endDay: end,
    year,
    applicationDay,
  };
}

export function periodHeader(period: ResultPeriod): string {
  const span = durationPhrase(period.duration, period.unit);
  if (period.startDay == null || period.endDay == null) return `Resultados de ${span}`;
  const dates = calendarRange(period.startDay, period.endDay, period.year);
  return dates ? `Resultados de ${span} (${dates})` : `Resultados de ${span}`;
}

/** Trecho da frase do cartão: "365 dias de simulação (1º jan – 31 dez)". */
export function periodSentenceSpan(period: ResultPeriod): string {
  const span = `${durationPhrase(period.duration, period.unit)} de simulação`;
  if (period.startDay == null || period.endDay == null) return span;
  const dates = calendarRange(period.startDay, period.endDay, period.year);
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
