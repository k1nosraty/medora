import { createPortal } from "react-dom";
import {
  localDigits,
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { sleepDuration } from "../../../product-assets/public/medication/features/sleep/presentation.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { formatNumber } from "../health/format";
import type { CareState } from "../productState";
import {
  collapseDayRanges,
  type ClinicalReportModel,
  type VitalKindSummary,
} from "./clinicalReportModel";

const numberFmt = new Intl.NumberFormat(locale);
const percentFmt = new Intl.NumberFormat(locale, {
  style: "percent",
  maximumFractionDigits: 0,
});
const fmtNum = (n: number) => numberFmt.format(n);
const fmtPct = (r: number) => percentFmt.format(Math.max(0, Math.min(1, r)));

function PrintLineChart({
  title,
  points,
  unit,
  decimals,
  dates,
}: {
  title: string;
  points: { value: number; day: number }[];
  unit: string;
  decimals: number;
  dates: ReturnType<typeof calendarFormat>;
}) {
  if (points.length < 2) return null;
  const w = 340;
  const h = 104;
  const padL = 50;
  const padR = 16;
  const padT = 16;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const mid = (min + max) / 2;
  const span = Math.max(0.01, max - min);
  const coords = points.map((p, i) => {
    const x = padL + (i / (points.length - 1)) * plotW;
    const y = padT + (1 - (p.value - min) / span) * plotH;
    return { x, y, p };
  });
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const showLabels = coords.length <= 7;

  return (
    <figure className="dp-chart">
      <figcaption>
        <strong>{title}</strong>
        <span>
          {formatNumber(min, decimals)}–{formatNumber(max, decimals)} {unit}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title}>
        {[
          { val: max, y: padT },
          { val: mid, y: padT + plotH / 2 },
          { val: min, y: padT + plotH },
        ].map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padL}
              y1={tick.y}
              x2={w - padR}
              y2={tick.y}
              stroke={idx === 2 ? "#333" : "#d4d4d4"}
              strokeWidth="0.9"
              strokeDasharray={idx === 2 ? undefined : "2.5 2.5"}
            />
            <text
              x={padL - 7}
              y={tick.y + 3}
              textAnchor="end"
              fontSize="8"
              fill="#222"
            >
              {formatNumber(tick.val, decimals)}
            </text>
          </g>
        ))}
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#333" strokeWidth="0.9" />
        <polyline
          fill="none"
          stroke="#111"
          strokeWidth="1.6"
          strokeLinejoin="round"
          points={line}
        />
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="2.4" fill="#111" />
            {showLabels && (
              <text
                x={c.x}
                y={c.y - 6}
                textAnchor="middle"
                fontSize="7.2"
                fill="#111"
              >
                {formatNumber(c.p.value, decimals)}
              </text>
            )}
          </g>
        ))}
        <text x={padL} y={h - 4} textAnchor="start" fontSize="7.6" fill="#444">
          {dates.shortDate(points[0]!.day)}
        </text>
        <text x={w - padR} y={h - 4} textAnchor="end" fontSize="7.6" fill="#444">
          {dates.shortDate(points[points.length - 1]!.day)}
        </text>
      </svg>
    </figure>
  );
}

function PrintBarChart({
  title,
  values,
  goal,
  goalLabel,
  formatTick,
  dates,
  summary,
}: {
  title: string;
  values: { day: number; value: number }[];
  goal: number;
  goalLabel: string;
  formatTick: (v: number) => string;
  dates: ReturnType<typeof calendarFormat>;
  summary: string;
}) {
  if (!values.length) return null;
  const recent = values.slice(-28);
  const w = 340;
  const h = 104;
  const padL = 50;
  const padR = 16;
  const padT = 12;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(goal, ...recent.map((v) => v.value), 1);
  const barStep = plotW / recent.length;
  const barW = Math.max(2.5, barStep - 2.5);
  const goalY = padT + (1 - goal / maxVal) * plotH;

  return (
    <figure className="dp-chart">
      <figcaption>
        <strong>{title}</strong>
        <span>{summary}</span>
      </figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title}>
        {[
          { val: maxVal, y: padT, skip: Math.abs(goalY - padT) < 12 },
          { val: goal, y: goalY, dashed: true, label: goalLabel, skip: false },
          { val: 0, y: padT + plotH, skip: Math.abs(goalY - (padT + plotH)) < 12 },
        ].map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padL}
              y1={tick.y}
              x2={w - padR}
              y2={tick.y}
              stroke={tick.dashed ? "#111" : idx === 2 ? "#333" : "#d4d4d4"}
              strokeWidth={tick.dashed ? "0.9" : "0.8"}
              strokeDasharray={tick.dashed ? "3 2.5" : undefined}
            />
            {!tick.skip && (
              <text
                x={padL - 7}
                y={tick.y + 3}
                textAnchor="end"
                fontSize="8"
                fill="#111"
                fontWeight={tick.dashed ? "700" : "400"}
              >
                {tick.label ?? formatTick(tick.val)}
              </text>
            )}
          </g>
        ))}
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#333" strokeWidth="0.9" />
        {recent.map((item, i) => {
          const barH = Math.max(1.2, (item.value / maxVal) * plotH);
          const x = padL + i * barStep + 1.25;
          const y = padT + plotH - barH;
          return (
            <rect
              key={item.day}
              x={x.toFixed(1)}
              y={y.toFixed(1)}
              width={barW.toFixed(1)}
              height={barH.toFixed(1)}
              fill={item.value >= goal ? "#222" : "#999"}
            />
          );
        })}
        <text x={padL} y={h - 4} textAnchor="start" fontSize="7.6" fill="#444">
          {dates.shortDate(recent[0]!.day)}
        </text>
        <text x={w - padR} y={h - 4} textAnchor="end" fontSize="7.6" fill="#444">
          {dates.shortDate(recent[recent.length - 1]!.day)}
        </text>
      </svg>
    </figure>
  );
}

function PrintCycleStrip({
  first,
  last,
  cycles,
  dates,
  fullWidth,
}: {
  first: number;
  last: number;
  cycles: { start: number; end: number | null; periodDays: number; flow?: string | undefined }[];
  dates: ReturnType<typeof calendarFormat>;
  fullWidth?: boolean;
}) {
  if (!cycles.length) return null;
  const span = Math.max(1, last - first + 1);
  const w = fullWidth ? 680 : 340;
  const h = 58;
  const padX = 12;
  const plotW = w - padX * 2;
  return (
    <figure className={`dp-chart${fullWidth ? " is-wide" : ""}`}>
      <figcaption>
        <strong>{t("ui.report-track-cycle")}</strong>
        <span>
          {fmtNum(cycles.length)} {t("ui.cycles")}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t("ui.report-track-cycle")}>
        <rect x={padX} y="20" width={plotW} height="16" fill="#f2f2f2" />
        <line x1={padX} y1="40" x2={w - padX} y2="40" stroke="#555" strokeWidth="0.9" />
        {cycles.map((c) => {
          const s = Math.max(first, c.start);
          const e = Math.min(last, c.end ?? c.start);
          if (e < s) return null;
          const x = padX + ((s - first) / span) * plotW;
          const rw = Math.max(10, ((e - s + 1) / span) * plotW);
          const fill =
            c.flow === "heavy"
              ? "#111"
              : c.flow === "medium"
                ? "#555"
                : "#999";
          return (
            <g key={c.start}>
              <rect x={x.toFixed(1)} y="20" width={rw.toFixed(1)} height="16" fill={fill} />
              <text
                x={(x + rw / 2).toFixed(1)}
                y="15"
                textAnchor="middle"
                fontSize="7.6"
                fill="#111"
              >
                {fmtNum(c.periodDays)} {t("ui.days")}
              </text>
            </g>
          );
        })}
        <text x={padX} y="52" textAnchor="start" fontSize="7.6" fill="#444">
          {dates.shortDate(first)}
        </text>
        <text x={w - padX} y="52" textAnchor="end" fontSize="7.6" fill="#444">
          {dates.shortDate(last)}
        </text>
      </svg>
    </figure>
  );
}

export function DoctorPrintView({
  model,
  state,
  dates,
}: {
  model: ClinicalReportModel;
  state: CareState;
  dates: ReturnType<typeof calendarFormat>;
}) {
  const profile = state.personalProfile;
  const fullName = [profile?.firstName, profile?.lastName]
    .filter(Boolean)
    .join(" ");
  const generatedAt = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());

  const latestWeight = model.vitals?.weight.latest;
  const latestBp = model.vitals?.bp.latest;

  const vitalSummaries: { summary: VitalKindSummary; label: string; unit: string; decimals: number }[] = model.vitals
    ? [
        { summary: model.vitals.weight, label: t("ui.health-kind-weight"), unit: t("ui.health-unit-kg"), decimals: 2 },
        { summary: model.vitals.bp, label: t("ui.health-kind-bp"), unit: t("ui.health-unit-mmhg"), decimals: 0 },
        { summary: model.vitals.glucose, label: t("ui.health-kind-glucose"), unit: t("ui.health-unit-mgdl"), decimals: 0 },
        { summary: model.vitals.temp, label: t("ui.health-kind-temp"), unit: "°C", decimals: 1 },
      ].filter((v) => v.summary.count > 0 && v.summary.latest)
    : [];

  const fmtVital = (kind: string, val: number, decimals: number, sec?: number | null) =>
    kind === "bp" && sec != null
      ? localDigits(`${Math.round(val)}/${Math.round(sec)}`)
      : formatNumber(val, decimals);

  const hasWeightChart = (model.vitals?.weight.points.length ?? 0) >= 2;
  const hasBpChart = (model.vitals?.bp.points.length ?? 0) >= 2;
  const hasSleepChart = (model.sleep?.daily.length ?? 0) > 0;
  const hasWaterChart = model.water?.hasData ?? false;
  const hasCycleChart = model.cycle?.hasData ?? false;
  const nonCycleChartCount =
    Number(hasWeightChart) + Number(hasBpChart) + Number(hasSleepChart) + Number(hasWaterChart);
  const hasCharts = nonCycleChartCount > 0 || hasCycleChart;

  const summaryItems: { label: string; value: string }[] = [
    { label: t("ui.report-period"), value: `${fmtNum(model.daysCount)} ${t("ui.days")}` },
  ];
  if (model.adherence !== null) {
    summaryItems.push({ label: t("ui.report-adherence"), value: fmtPct(model.adherence) });
  }
  if (latestWeight) {
    summaryItems.push({
      label: t("ui.health-kind-weight"),
      value: `${formatNumber(latestWeight.value, 2)} ${t("ui.health-unit-kg")}`,
    });
  }
  if (latestBp) {
    summaryItems.push({
      label: t("ui.health-kind-bp"),
      value: `${fmtVital("bp", latestBp.value, 0, latestBp.secondary)} ${t("ui.health-unit-mmhg")}`,
    });
  }
  if (model.sleep && model.sleep.avgMinutes !== null) {
    summaryItems.push({
      label: t("ui.report-track-sleep"),
      value: sleepDuration(model.sleep.avgMinutes),
    });
  }
  if (model.water && model.water.hasData) {
    summaryItems.push({
      label: t("ui.report-track-water"),
      value: t("ui.value-ml", fmtNum(model.water.avgMl)),
    });
  }
  summaryItems.push({ label: t("ui.visits"), value: fmtNum(model.visits.total) });

  const sheet = (
    <section id="doctor-print-view" aria-hidden="true">
      <header className="dp-header">
        <div className="dp-brand-block">
          <img
            src="/medora-icon-192.png"
            alt=""
            className="dp-logo"
            width={34}
            height={34}
          />
          <div>
            <h1>{t("ui.doctor-report-print")}</h1>
            <p className="dp-range">
              {t("ui.medora")} ·{" "}
              {t(
                "ui.from-value-to-value",
                dates.formatDay(model.first),
                dates.formatDay(model.last),
              )}
            </p>
          </div>
        </div>
        <div className="dp-meta">
          {fullName && <p className="dp-patient-name">{fullName}</p>}
          <p className="dp-meta-line">
            {profile?.heightCm && (
              <span>
                {t("ui.health-kind-height")}:{" "}
                <span dir="ltr">{formatNumber(profile.heightCm, 0)} cm</span>
              </span>
            )}
            {profile?.heightCm && (model.vitals?.bmi || state.healthProfile?.bloodGroup) && " | "}
            {model.vitals?.bmi && (
              <span dir="ltr">BMI: {localDigits(model.vitals.bmi.rounded)}</span>
            )}
            {model.vitals?.bmi && state.healthProfile?.bloodGroup && " | "}
            {state.healthProfile?.bloodGroup && (
              <span>
                {t("ui.health-blood-group")}:{" "}
                <span dir="ltr">{state.healthProfile.bloodGroup}</span>
              </span>
            )}
          </p>
          <p className="dp-generated">{generatedAt}</p>
        </div>
      </header>

      <table className="dp-table dp-summary-table">
        <thead>
          <tr>
            {summaryItems.map((item) => (
              <th key={item.label} className="dp-center">
                {item.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {summaryItems.map((item) => (
              <td key={item.label} className="dp-center dp-strong">
                <bdi>{item.value}</bdi>
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {model.doses.medicines.length > 0 && (
        <section className="dp-section">
          <h2>{t("ui.report-track-medicine")}</h2>
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "32%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "28%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t("ui.medicine")}</th>
                <th className="dp-center">{t("ui.taken")}</th>
                <th className="dp-center">{t("ui.skipped")}</th>
                <th className="dp-center">{t("ui.unrecorded")}</th>
                <th className="dp-center">%</th>
                <th>{t("ui.report-missed-days")}</th>
              </tr>
            </thead>
            <tbody>
              {model.doses.medicines.map((m) => {
                const gaps = collapseDayRanges([
                  ...m.skippedDays,
                  ...m.missedDays,
                ]).map(([s, e]) =>
                  s === e
                    ? dates.shortDate(s)
                    : `${dates.shortDate(s)}–${dates.shortDate(e)}`,
                );
                return (
                  <tr key={m.id}>
                    <td className="dp-clip">
                      <bdi>{m.name}</bdi>
                    </td>
                    <td className="dp-center">{fmtNum(m.taken)}</td>
                    <td className="dp-center">{fmtNum(m.skipped)}</td>
                    <td className="dp-center">{fmtNum(m.unrecorded)}</td>
                    <td className="dp-center dp-strong">{fmtPct(m.ratio)}</td>
                    <td className="dp-clip">
                      {gaps.length ? gaps.join("، ") : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {vitalSummaries.length > 0 && (
        <section className="dp-section">
          <h2>{t("ui.report-track-health")}</h2>
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "22%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "28%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t("ui.health-metric")}</th>
                <th className="dp-center">{t("ui.entries")}</th>
                <th className="dp-center">{t("ui.value")}</th>
                <th className="dp-center">{t("ui.average")}</th>
                <th className="dp-center">{t("ui.report-range")}</th>
              </tr>
            </thead>
            <tbody>
              {vitalSummaries.map(({ summary, label, unit, decimals }) => (
                <tr key={summary.kind}>
                  <td>{label}</td>
                  <td className="dp-center">{fmtNum(summary.count)}</td>
                  <td className="dp-center dp-strong">
                    <bdi>
                      {fmtVital(summary.kind, summary.latest!.value, decimals, summary.latest!.secondary)}{" "}
                      {unit}
                    </bdi>
                  </td>
                  <td className="dp-center">
                    {summary.avg !== null ? (
                      <bdi>
                        {fmtVital(summary.kind, summary.avg, decimals, summary.avgSecondary)} {unit}
                      </bdi>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="dp-center">
                    {summary.min !== null && summary.max !== null ? (
                      <bdi>
                        {fmtVital(summary.kind, summary.min, decimals, summary.minSecondary)}–{fmtVital(summary.kind, summary.max, decimals, summary.maxSecondary)} {unit}
                      </bdi>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {model.vitals && model.vitals.recent.length > 0 && (
        <section className="dp-section dp-subsection">
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "16%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "18%" }} />
              <col style={{ width: "22%" }} />
              <col style={{ width: "34%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t("ui.date")}</th>
                <th className="dp-center">{t("ui.time")}</th>
                <th>{t("ui.health-metric")}</th>
                <th className="dp-center">{t("ui.value")}</th>
                <th>{t("ui.notes")}</th>
              </tr>
            </thead>
            <tbody>
              {model.vitals.recent.slice(0, 15).map((row) => (
                <tr key={row.id}>
                  <td className="dp-nowrap">{dates.shortDate(row.day)}</td>
                  <td className="dp-center">{localDigits(row.time)}</td>
                  <td className="dp-clip">{t(`ui.health-kind-${row.kind}`)}</td>
                  <td className="dp-center">
                    <bdi>
                      {row.kind === "bp"
                        ? `${localDigits(`${Math.round(row.value)}/${Math.round(row.secondary ?? 0)}`)} ${t("ui.health-unit-mmhg")}`
                        : row.kind === "weight"
                          ? `${formatNumber(row.value, 2)} ${t("ui.health-unit-kg")}`
                          : row.kind === "glucose"
                            ? `${formatNumber(row.value, 0)} ${t("ui.health-unit-mgdl")}${row.context ? ` · ${t(`ui.health-context-${row.context}`)}` : ""}`
                            : `${formatNumber(row.value, 1)} °C`}
                    </bdi>
                  </td>
                  <td className="dp-clip">{row.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {model.sleep && model.sleep.daily.length > 0 && (
        <section className="dp-section">
          <h2>{t("ui.report-track-sleep")}</h2>
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "34%" }} />
              <col style={{ width: "33%" }} />
              <col style={{ width: "33%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="dp-center">{t("ui.average")}</th>
                <th className="dp-center">{t("ui.sleep-short-count", "")}</th>
                <th className="dp-center">{t("ui.sleep-nap")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="dp-center dp-strong">
                  {model.sleep.avgMinutes !== null ? sleepDuration(model.sleep.avgMinutes) : "—"}
                </td>
                <td className="dp-center">{fmtNum(model.sleep.shortNights)}</td>
                <td className="dp-center">{fmtNum(model.sleep.napCount)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {model.cycle && model.cycle.cycles.length > 0 && (
        <section className="dp-section">
          <h2>{t("ui.report-track-cycle")}</h2>
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "11%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "7%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: "23%" }} />
              <col style={{ width: "23%" }} />
              <col style={{ width: "16%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="dp-center">{t("ui.start")}</th>
                <th className="dp-center">{t("ui.end")}</th>
                <th className="dp-center">{t("ui.days")}</th>
                <th className="dp-center">{t("ui.flow-optional")}</th>
                <th>{t("ui.cycle-symptoms")}</th>
                <th>{t("ui.report-track-medicine")}</th>
                <th>{t("ui.notes")}</th>
              </tr>
            </thead>
            <tbody>
              {model.cycle.cycles.map((c) => (
                <tr key={c.start}>
                  <td className="dp-center dp-nowrap">{dates.shortDate(c.start)}</td>
                  <td className="dp-center dp-nowrap">{c.end ? dates.shortDate(c.end) : "—"}</td>
                  <td className="dp-center">{fmtNum(c.periodDays)}</td>
                  <td className="dp-center">{c.flow ? t(`ui.cycle-flow-${c.flow}`) : "—"}</td>
                  <td>
                    {c.symptoms.length ? (
                      <ul className="dp-cell-list">
                        {c.symptoms.map((s) => (
                          <li key={s.key}>
                            <bdi>{t(`ui.cycle-${s.key}`)}</bdi>
                            {" — "}
                            <bdi>
                              {s.maxSeverity >= 2
                                ? t(`ui.cycle-strength-${s.maxSeverity}`)
                                : `${fmtNum(s.days)} ${t("ui.days")}`}
                            </bdi>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {c.medicines.length ? (
                      <ul className="dp-cell-list">
                        {c.medicines.map((m) => (
                          <li key={m.id}>
                            <bdi>{m.name}</bdi>{" "}
                            <bdi dir="ltr">×{fmtNum(m.taken)}</bdi>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{c.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {model.routines.items.length > 0 && (
        <section className="dp-section">
          <h2>{t("ui.report-track-routine")}</h2>
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "58%" }} />
              <col style={{ width: "22%" }} />
              <col style={{ width: "20%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t("ui.routine")}</th>
                <th className="dp-center">{t("ui.completed")}</th>
                <th className="dp-center">%</th>
              </tr>
            </thead>
            <tbody>
              {model.routines.items.map((r) => (
                <tr key={r.id}>
                  <td className="dp-clip">
                    <bdi>{r.name}</bdi>
                  </td>
                  <td className="dp-center">
                    {t("ui.value-of-value", fmtNum(r.completed), fmtNum(r.total))}
                  </td>
                  <td className="dp-center dp-strong">{fmtPct(r.ratio)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {model.visits.items.length > 0 && (
        <section className="dp-section">
          <h2>{t("ui.visits")}</h2>
          <table className="dp-table">
            <colgroup>
              <col style={{ width: "16%" }} />
              <col style={{ width: "26%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "24%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="dp-center">{t("ui.date")}</th>
                <th>{t("ui.appointment")}</th>
                <th>{t("ui.place")}</th>
                <th className="dp-center">{t("ui.status")}</th>
                <th>{t("ui.notes")}</th>
              </tr>
            </thead>
            <tbody>
              {model.visits.items.map((v) => (
                <tr key={v.id}>
                  <td className="dp-center dp-nowrap">{dates.shortDate(v.day)}</td>
                  <td className="dp-clip">
                    <bdi>{v.name}</bdi>
                  </td>
                  <td className="dp-clip">{v.place || "—"}</td>
                  <td className="dp-center">
                    {t(
                      v.status === "attended"
                        ? "ui.attended"
                        : v.status === "cancelled"
                          ? "ui.cancelled"
                          : v.status === "upcoming"
                            ? "ui.upcoming"
                            : "ui.unrecorded",
                    )}
                  </td>
                  <td className="dp-clip">{v.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {hasCharts && (
        <section className="dp-section">
          <div className="dp-charts-grid">
            {hasWeightChart && model.vitals && (
              <PrintLineChart
                title={t("ui.health-kind-weight")}
                points={model.vitals.weight.points}
                unit={t("ui.health-unit-kg")}
                decimals={2}
                dates={dates}
              />
            )}
            {hasBpChart && model.vitals && (
              <PrintLineChart
                title={t("ui.health-kind-bp")}
                points={model.vitals.bp.points}
                unit={t("ui.health-unit-mmhg")}
                decimals={0}
                dates={dates}
              />
            )}
            {hasSleepChart && model.sleep && (
              <PrintBarChart
                title={t("ui.report-track-sleep")}
                values={model.sleep.daily.map((d) => ({
                  day: d.day,
                  value: d.mainMinutes,
                }))}
                goal={model.sleep.goalMinutes}
                goalLabel={`${fmtNum(Math.round(model.sleep.goalMinutes / 60))} ${t("ui.hour-short")}`}
                formatTick={(v) => `${fmtNum(Math.round(v / 60))} ${t("ui.hour-short")}`}
                dates={dates}
                summary={
                  model.sleep.avgMinutes !== null
                    ? sleepDuration(model.sleep.avgMinutes)
                    : ""
                }
              />
            )}
            {hasWaterChart && model.water && (
              <PrintBarChart
                title={t("ui.report-track-water")}
                values={model.water.daily.map((d) => ({
                  day: d.day,
                  value: d.amount,
                }))}
                goal={model.water.goal}
                goalLabel={fmtNum(model.water.goal)}
                formatTick={(v) => fmtNum(Math.round(v))}
                dates={dates}
                summary={t("ui.value-ml", fmtNum(model.water.avgMl))}
              />
            )}
            {hasCycleChart && model.cycle && (
              <PrintCycleStrip
                first={model.first}
                last={model.last}
                cycles={model.cycle.cycles}
                dates={dates}
                fullWidth={nonCycleChartCount % 2 === 0}
              />
            )}
          </div>
        </section>
      )}

      <footer className="dp-footer">
        <p>{t("ui.report-disclaimer")}</p>
      </footer>
    </section>
  );

  return createPortal(sheet, document.body);
}
