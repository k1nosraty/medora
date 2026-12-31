import { useState, type ReactNode } from "react";
import {
  localDigits,
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { sleepDuration } from "../../../product-assets/public/medication/features/sleep/presentation.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { PlanArtwork } from "../PlanCard";
import { MedicineArt, medicineColor } from "../medication/MedicineArt";
import { RoutineArtwork } from "../routines/RoutineEditor";
import { formatNumber } from "../health/format";
import {
  collapseDayRanges,
  type ClinicalCycleSummary,
  type ClinicalReportModel,
  type ClinicalSectionId,
  type ClinicalSleepSummary,
  type ClinicalVitalsSummary,
  type ClinicalWaterSummary,
  type MedicineReportRow,
  type RoutineReportRow,
  type VitalKindSummary,
  type VisitReportRow,
} from "./clinicalReportModel";

const numberFmt = new Intl.NumberFormat(locale);
const percentFmt = new Intl.NumberFormat(locale, {
  style: "percent",
  maximumFractionDigits: 0,
});
const fmtNum = (value: number) => numberFmt.format(value);
const fmtPct = (ratio: number) =>
  percentFmt.format(Math.max(0, Math.min(1, ratio)));

function SectionHeader({
  id,
  title,
  art,
  isSleep,
  actionLabel,
  destination,
}: {
  id: string;
  title: string;
  art: string;
  isSleep?: boolean;
  actionLabel: string;
  destination: string;
}) {
  return (
    <div className="cr-section-head">
      <div className="cr-head-identity">
        {isSleep ? (
          <img
            src="/medication/assets/illustrations/sleep.webp"
            alt=""
            width={28}
            height={28}
            className="cr-head-art"
          />
        ) : (
          <PlanArtwork id={art} className="cr-head-art" eager={false} />
        )}
        <h2 id={id}>{title}</h2>
      </div>
      <button
        type="button"
        className="text-button cr-link"
        data-destination={destination}
      >
        {actionLabel}
      </button>
    </div>
  );
}

function InteractiveVitalChart({
  summary,
  unit,
  decimals,
  dates,
}: {
  summary: VitalKindSummary;
  unit: string;
  decimals: number;
  dates: ReturnType<typeof calendarFormat>;
}) {
  const [selected, setSelected] = useState<number>(summary.points.length - 1);
  const pts = summary.points;
  if (!pts.length) return null;

  const activeIdx = Math.min(selected, pts.length - 1);
  const active = pts[activeIdx]!;

  const formatVal = (val: number, sec?: number | null) =>
    summary.kind === "bp" && sec != null
      ? localDigits(`${Math.round(val)}/${Math.round(sec)}`)
      : formatNumber(val, decimals);

  const w = 300;
  const h = 104;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 18;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const vals = pts.map((p) => p.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const padRange = Math.max(
    summary.kind === "weight" ? 0.5 : summary.kind === "temp" ? 0.3 : 5,
    (rawMax - rawMin) * 0.25,
  );
  const min = rawMin - padRange;
  const max = rawMax + padRange;
  const span = Math.max(0.01, max - min);

  const coords = pts.map((p, i) => {
    const x =
      pts.length === 1
        ? padL + plotW / 2
        : padL + (i / (pts.length - 1)) * plotW;
    const y = padT + (1 - (p.value - min) / span) * plotH;
    return { x, y, point: p, i };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area =
    coords.length >= 2
      ? `${polyline} ${coords[coords.length - 1]!.x.toFixed(1)},${(padT + plotH).toFixed(1)} ${coords[0]!.x.toFixed(1)},${(padT + plotH).toFixed(1)}`
      : null;

  return (
    <div className="cr-chart-box">
      <div className="cr-chart-readout" role="status" aria-live="polite">
        <strong>
          {formatVal(active.value, active.secondary)} <small>{unit}</small>
        </strong>
        <span>
          {dates.formatDay(active.day)}
          {active.time ? ` · ${localDigits(active.time)}` : ""}
        </span>
      </div>
      <div className="cr-chart-canvas">
        <div className="cr-y-axis" aria-hidden="true">
          <span>{formatVal(rawMax, summary.maxSecondary)}</span>
          <span>{formatVal(rawMin, summary.minSecondary)}</span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="cr-svg-chart">
          <line
            x1={padL}
            y1={padT}
            x2={w - padR}
            y2={padT}
            className="cr-grid-line"
          />
          <line
            x1={padL}
            y1={padT + plotH / 2}
            x2={w - padR}
            y2={padT + plotH / 2}
            className="cr-grid-line"
          />
          <line
            x1={padL}
            y1={padT + plotH}
            x2={w - padR}
            y2={padT + plotH}
            className="cr-axis-line"
          />
          {area && <polygon points={area} className="cr-area-fill" />}
          {coords.length >= 2 && (
            <polyline
              points={polyline}
              className="cr-line-stroke"
              fill="none"
            />
          )}
          {coords.map((c) => {
            const isSel = c.i === activeIdx;
            return (
              <g key={c.point.id}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={12}
                  fill="transparent"
                  className="cr-hit-target"
                  tabIndex={0}
                  role="button"
                  aria-label={`${dates.formatDay(c.point.day)}: ${formatVal(c.point.value, c.point.secondary)} ${unit}`}
                  onClick={() => setSelected(c.i)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(c.i);
                    }
                  }}
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSel ? 5.2 : 3.4}
                  className={`cr-dot${isSel ? " is-active" : ""}`}
                  pointerEvents="none"
                />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="cr-x-axis" aria-hidden="true">
        <span>{dates.shortDate(pts[0]!.day)}</span>
        {pts.length > 1 && (
          <span>{dates.shortDate(pts[pts.length - 1]!.day)}</span>
        )}
      </div>
    </div>
  );
}

function MedicineSection({
  medicines,
  dates,
}: {
  medicines: MedicineReportRow[];
  dates: ReturnType<typeof calendarFormat>;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  return (
    <section
      id="report-section-doses"
      className="cr-card program-medicine"
      aria-labelledby="cr-doses-title"
    >
      <SectionHeader
        id="cr-doses-title"
        title={t("ui.report-track-medicine")}
        art="bottle"
        actionLabel={t("ui.view-all")}
        destination="medications"
      />
      <ul className="cr-med-list">
        {medicines.map((med) => {
          const isOpen = Boolean(expanded[med.id]);
          const hasGaps = med.missedDays.length > 0 || med.skippedDays.length > 0;
          const color = medicineColor(med.color);
          return (
            <li key={med.id} className="cr-med-row">
              <div className="cr-med-main">
                <span className="report-plan-art" aria-hidden="true">
                  <MedicineArt shape={med.icon} color={color} />
                </span>
                <div className="cr-med-body">
                  <div className="cr-med-head">
                    <strong dir="auto">{med.name}</strong>
                    <span className="cr-metric">
                      <span>{t("ui.value-of-value", fmtNum(med.taken), fmtNum(med.total))}</span>
                      <strong>{fmtPct(med.ratio)}</strong>
                    </span>
                  </div>
                  <progress
                    className="report-progress cr-progress"
                    max={1}
                    value={med.ratio}
                    aria-label={med.name}
                  />
                  <div className="cr-med-meta">
                    {med.skipped > 0 && (
                      <span className="cr-pill is-warn">
                        {t("ui.skipped")}: {fmtNum(med.skipped)}
                      </span>
                    )}
                    {med.unrecorded > 0 && (
                      <span className="cr-pill is-muted">
                        {t("ui.unrecorded")}: {fmtNum(med.unrecorded)}
                      </span>
                    )}
                    {hasGaps && (
                      <button
                        type="button"
                        className="cr-chevron-btn"
                        aria-expanded={isOpen}
                        aria-label={isOpen ? t("ui.hide") : t("ui.details")}
                        title={isOpen ? t("ui.hide") : t("ui.details")}
                        onClick={() =>
                          setExpanded((prev) => ({
                            ...prev,
                            [med.id]: !prev[med.id],
                          }))
                        }
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="cr-chevron"
                          aria-hidden="true"
                        >
                          <path
                            d="M6 9l6 6 6-6"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {isOpen && hasGaps && (
                <div className="cr-med-gaps">
                  {med.skippedDays.length > 0 && (
                    <div className="cr-gap-group">
                      <span className="cr-gap-label">{t("ui.skipped")}:</span>
                      {collapseDayRanges(med.skippedDays).map(([s, e]) => (
                        <span key={`s-${s}`} className="cr-gap-chip is-warn">
                          {s === e
                            ? dates.shortDate(s)
                            : `${dates.shortDate(s)} – ${dates.shortDate(e)}`}
                        </span>
                      ))}
                    </div>
                  )}
                  {med.missedDays.length > 0 && (
                    <div className="cr-gap-group">
                      <span className="cr-gap-label">{t("ui.unrecorded")}:</span>
                      {collapseDayRanges(med.missedDays).map(([s, e]) => (
                        <span key={`m-${s}`} className="cr-gap-chip">
                          {s === e
                            ? dates.shortDate(s)
                            : `${dates.shortDate(s)} – ${dates.shortDate(e)}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function VitalMiniSpark({
  summary,
  unit,
  decimals,
}: {
  summary: VitalKindSummary;
  unit: string;
  decimals: number;
}) {
  const pts = summary.points;
  if (!pts.length) return null;
  const w = 140;
  const h = 36;
  const pad = 4;
  const vals = pts.map((p) => p.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const padRange = Math.max(
    summary.kind === "weight" ? 0.4 : summary.kind === "temp" ? 0.2 : 4,
    (rawMax - rawMin) * 0.2,
  );
  const min = rawMin - padRange;
  const max = rawMax + padRange;
  const span = Math.max(0.01, max - min);
  const coords = pts.map((p, i) => {
    const x = pts.length === 1 ? w / 2 : pad + (i / (pts.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (p.value - min) / span) * (h - pad * 2);
    return { x, y };
  });
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area =
    coords.length >= 2
      ? `${line} ${coords[coords.length - 1]!.x.toFixed(1)},${h - pad} ${coords[0]!.x.toFixed(1)},${h - pad}`
      : null;
  const last = coords[coords.length - 1]!;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="cr-mini-svg"
      role="img"
      aria-label={`${formatNumber(rawMin, decimals)}–${formatNumber(rawMax, decimals)} ${unit}`}
    >
      {area && <polygon points={area} className="cr-area-fill" />}
      {coords.length >= 2 && (
        <polyline points={line} className="cr-line-stroke" fill="none" />
      )}
      <circle cx={last.x} cy={last.y} r="3.2" className="cr-dot is-active" />
    </svg>
  );
}

function VitalsSection({
  vitals,
  dates,
}: {
  vitals: ClinicalVitalsSummary;
  dates: ReturnType<typeof calendarFormat>;
}) {
  const [openKind, setOpenKind] = useState<string | null>(null);
  const items: {
    summary: VitalKindSummary;
    unit: string;
    label: string;
    decimals: number;
  }[] = [
    { summary: vitals.weight, unit: t("ui.health-unit-kg"), label: t("ui.health-kind-weight"), decimals: 2 },
    { summary: vitals.bp, unit: t("ui.health-unit-mmhg"), label: t("ui.health-kind-bp"), decimals: 0 },
    { summary: vitals.glucose, unit: t("ui.health-unit-mgdl"), label: t("ui.health-kind-glucose"), decimals: 0 },
    { summary: vitals.temp, unit: "°C", label: t("ui.health-kind-temp"), decimals: 1 },
  ].filter((item) => item.summary.count > 0 && item.summary.latest);

  const formatVal = (kind: string, val: number, decimals: number, sec?: number | null) =>
    kind === "bp" && sec != null
      ? localDigits(`${Math.round(val)}/${Math.round(sec)}`)
      : formatNumber(val, decimals);

  const activeItem = items.find((i) => i.summary.kind === openKind) ?? null;

  return (
    <section
      id="report-section-health"
      className="cr-card program-health"
      aria-labelledby="cr-health-title"
    >
      <SectionHeader
        id="cr-health-title"
        title={t("ui.report-track-health")}
        art="health-main"
        actionLabel={t("ui.view-all")}
        destination="health"
      />
      <div className="cr-vitals-grid">
        {items.map((item) => {
          const isOpen = openKind === item.summary.kind;
          return (
            <button
              key={item.summary.kind}
              type="button"
              className={`cr-vital-tile${isOpen ? " is-open" : ""}`}
              aria-expanded={isOpen}
              onClick={() =>
                setOpenKind((prev) =>
                  prev === item.summary.kind ? null : item.summary.kind,
                )
              }
            >
              <div className="cr-vital-top">
                <span className="cr-vital-label">{item.label}</span>
                <span className="cr-vital-count">
                  {fmtNum(item.summary.count)} {t("ui.entries")}
                </span>
              </div>
              <strong className="cr-vital-value">
                {formatVal(
                  item.summary.kind,
                  item.summary.latest!.value,
                  item.decimals,
                  item.summary.latest!.secondary,
                )}{" "}
                <small>{item.unit}</small>
              </strong>
              <VitalMiniSpark
                summary={item.summary}
                unit={item.unit}
                decimals={item.decimals}
              />
              {item.summary.avg !== null && (
                <span className="cr-vital-avg">
                  {t("ui.average")}:{" "}
                  {formatVal(
                    item.summary.kind,
                    item.summary.avg,
                    item.decimals,
                    item.summary.avgSecondary,
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {activeItem && (
        <InteractiveVitalChart
          summary={activeItem.summary}
          unit={activeItem.unit}
          decimals={activeItem.decimals}
          dates={dates}
        />
      )}
      {vitals.bmi && (
        <p className="cr-inline-note">
          BMI: <strong>{localDigits(vitals.bmi.rounded)}</strong>
        </p>
      )}
    </section>
  );
}

function SleepSection({
  sleep,
  dates,
}: {
  sleep: ClinicalSleepSummary;
  dates: ReturnType<typeof calendarFormat>;
}) {
  const recent = sleep.daily.slice(-14);
  const [selected, setSelected] = useState<number>(Math.max(0, recent.length - 1));
  const active = recent[Math.min(selected, Math.max(0, recent.length - 1))];
  const maxMins = Math.max(
    sleep.goalMinutes,
    ...recent.map((d) => d.mainMinutes),
    60,
  );
  const goalPct = Math.min(100, (sleep.goalMinutes / maxMins) * 100);

  return (
    <section
      id="report-section-sleep"
      className="cr-card program-sleep"
      aria-labelledby="cr-sleep-title"
    >
      <SectionHeader
        id="cr-sleep-title"
        title={t("ui.report-track-sleep")}
        art="sleep"
        isSleep
        actionLabel={t("ui.view-all")}
        destination="sleep"
      />
      <div className="cr-stats-row">
        {sleep.avgMinutes !== null && (
          <span>
            {t("ui.average")}: <strong>{sleepDuration(sleep.avgMinutes)}</strong>
          </span>
        )}
        {sleep.shortNights > 0 && (
          <span className="cr-pill is-warn">
            {t("ui.sleep-short-count", fmtNum(sleep.shortNights))}
          </span>
        )}
        {sleep.napCount > 0 && (
          <span className="cr-pill is-muted">
            {t("ui.sleep-nap")}: {fmtNum(sleep.napCount)}
          </span>
        )}
      </div>
      {recent.length > 0 && (
        <div className="cr-chart-box">
          {active && (
            <div className="cr-chart-readout" role="status" aria-live="polite">
              <strong>{sleepDuration(active.mainMinutes)}</strong>
              <span>{dates.formatDay(active.day)}</span>
            </div>
          )}
          <div className="cr-bar-chart-wrap">
            <div className="cr-y-axis" aria-hidden="true">
              <span>
                {fmtNum(Math.round(maxMins / 60))} {t("ui.hour-short")}
              </span>
              <span>{fmtNum(0)}</span>
            </div>
            <div className="cr-bars-plot">
              <div
                className="cr-goal-line"
                style={{ bottom: `${goalPct.toFixed(1)}%` }}
                aria-hidden="true"
              />
              {recent.map((day, i) => {
                const pct = Math.max(6, Math.min(100, (day.mainMinutes / maxMins) * 100));
                const isSel = i === Math.min(selected, recent.length - 1);
                return (
                  <button
                    key={day.day}
                    type="button"
                    className={`cr-bar-btn${day.mainMinutes < 360 ? " is-short" : ""}${isSel ? " is-active" : ""}`}
                    style={{ height: `${pct.toFixed(1)}%` }}
                    aria-label={`${dates.formatDay(day.day)}: ${sleepDuration(day.mainMinutes)}`}
                    aria-pressed={isSel}
                    onClick={() => setSelected(i)}
                  />
                );
              })}
            </div>
          </div>
          <div className="cr-x-axis" aria-hidden="true">
            <span>{dates.shortDate(recent[0]!.day)}</span>
            {recent.length > 1 && (
              <span>{dates.shortDate(recent[recent.length - 1]!.day)}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function CycleSection({
  cycle,
  dates,
}: {
  cycle: ClinicalCycleSummary;
  dates: ReturnType<typeof calendarFormat>;
}) {
  const avgPeriod = cycle.cycles.length
    ? Math.round(
        cycle.cycles.reduce((acc, row) => acc + row.periodDays, 0) /
          cycle.cycles.length,
      )
    : null;
  const maxPeriod = Math.max(...cycle.cycles.map((c) => c.periodDays), 1);

  return (
    <section
      id="report-section-cycle"
      className="cr-card program-cycle"
      aria-labelledby="cr-cycle-title"
    >
      <SectionHeader
        id="cr-cycle-title"
        title={t("ui.report-track-cycle")}
        art="cycle"
        actionLabel={t("ui.view-all")}
        destination="cycle"
      />
      <div className="cr-cycle-kpis">
        <div className="cr-cycle-kpi">
          <span>{t("ui.cycles")}</span>
          <strong>{fmtNum(cycle.cycles.length)}</strong>
        </div>
        {avgPeriod !== null && (
          <div className="cr-cycle-kpi">
            <span>{t("ui.report-period-duration")}</span>
            <strong>
              {fmtNum(avgPeriod)} {t("ui.days")}
            </strong>
          </div>
        )}
        {cycle.avgLength !== null && (
          <div className="cr-cycle-kpi">
            <span>{t("ui.report-cycle-length")}</span>
            <strong>
              {fmtNum(cycle.avgLength)} {t("ui.days")}
            </strong>
          </div>
        )}
      </div>
      <ul className="cr-simple-list">
        {cycle.cycles.slice(0, 6).map((row) => (
          <li key={row.start} className="cr-cycle-row">
            <div className="cr-cycle-row-head">
              <strong>
                {dates.formatDay(row.start)}
                {row.end && row.end !== row.start
                  ? ` – ${dates.formatDay(row.end)}`
                  : ""}
              </strong>
              <span className="cr-pill is-muted">
                {fmtNum(row.periodDays)} {t("ui.days")}
                {row.flow ? ` · ${t(`ui.cycle-flow-${row.flow}`)}` : ""}
              </span>
            </div>
            <div className="cr-cycle-bar-track" aria-hidden="true">
              <span
                className={`cr-cycle-bar-fill${row.flow ? ` is-${row.flow}` : ""}`}
                style={{ width: `${Math.max(12, (row.periodDays / maxPeriod) * 100)}%` }}
              />
            </div>
            {(row.lengthDays !== null ||
              row.symptoms.length > 0 ||
              row.medicines.length > 0 ||
              row.note) && (
              <div className="cr-cycle-details">
                {row.lengthDays !== null && (
                  <p className="cr-cycle-detail-line">
                    <span>{t("ui.report-cycle-length")}:</span>{" "}
                    <strong>
                      {fmtNum(row.lengthDays)} {t("ui.days")}
                    </strong>
                  </p>
                )}
                {row.symptoms.length > 0 && (
                  <p className="cr-cycle-detail-line">
                    <span>{t("ui.cycle-symptoms")}:</span>{" "}
                    <strong>
                      {row.symptoms
                        .map(
                          (sym) =>
                            `${t(`ui.cycle-${sym.key}`)}${sym.maxSeverity >= 2 ? ` (${t(`ui.cycle-strength-${sym.maxSeverity}`)})` : ""}`,
                        )
                        .join("، ")}
                    </strong>
                  </p>
                )}
                {row.medicines.length > 0 && (
                  <p className="cr-cycle-detail-line">
                    <span>{t("ui.report-track-medicine")}:</span>{" "}
                    <strong>
                      {row.medicines
                        .map((med) => `${med.name} ×${fmtNum(med.taken)}`)
                        .join("، ")}
                    </strong>
                  </p>
                )}
                {row.note && <p className="cr-cycle-note">{row.note}</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function VisitsSection({
  visits,
  dates,
}: {
  visits: VisitReportRow[];
  dates: ReturnType<typeof calendarFormat>;
}) {
  return (
    <section
      id="report-section-visits"
      className="cr-card program-visit"
      aria-labelledby="cr-visits-title"
    >
      <SectionHeader
        id="cr-visits-title"
        title={t("ui.visits")}
        art="visit-main"
        actionLabel={t("ui.view-all")}
        destination="appointments"
      />
      <ul className="cr-simple-list">
        {visits.slice(0, 6).map((visit) => (
          <li key={visit.id} className="cr-simple-row">
            <div>
              <strong dir="auto">{visit.name}</strong>
              <p className="quiet">
                {dates.formatDay(visit.day)}
                {visit.time ? ` · ${localDigits(visit.time)}` : ""}
                {visit.place ? ` · ${visit.place}` : ""}
              </p>
              {visit.note && <p className="quiet">{visit.note}</p>}
            </div>
            <span
              className={`cr-pill${visit.status === "attended" ? " is-done" : visit.status === "cancelled" ? " is-warn" : " is-muted"}`}
            >
              {t(
                visit.status === "attended"
                  ? "ui.attended"
                  : visit.status === "cancelled"
                    ? "ui.cancelled"
                    : visit.status === "upcoming"
                      ? "ui.upcoming"
                      : "ui.unrecorded",
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function WaterSection({
  water,
  dates,
}: {
  water: ClinicalWaterSummary;
  dates: ReturnType<typeof calendarFormat>;
}) {
  const recent = water.daily.slice(-14);
  const [selected, setSelected] = useState<number>(Math.max(0, recent.length - 1));
  const active = recent[Math.min(selected, Math.max(0, recent.length - 1))];
  const maxVal = Math.max(water.goal, ...recent.map((d) => d.amount), 250);
  const goalPct = Math.min(100, (water.goal / maxVal) * 100);

  return (
    <section
      id="report-section-water"
      className="cr-card program-water"
      aria-labelledby="cr-water-title"
    >
      <SectionHeader
        id="cr-water-title"
        title={t("ui.report-track-water")}
        art="water"
        actionLabel={t("ui.view-all")}
        destination="water"
      />
      <div className="cr-stats-row">
        <span>
          {t("ui.average")}: <strong>{t("ui.value-ml", fmtNum(water.avgMl))}</strong>
        </span>
        <span>
          {t(
            "ui.value-of-value-days-at-goal",
            fmtNum(water.daysAtGoal),
            fmtNum(water.daysTotal),
          )}
        </span>
      </div>
      {recent.length > 0 && (
        <div className="cr-chart-box">
          {active && (
            <div className="cr-chart-readout" role="status" aria-live="polite">
              <strong>{t("ui.value-ml", fmtNum(active.amount))}</strong>
              <span>{dates.formatDay(active.day)}</span>
            </div>
          )}
          <div className="cr-bar-chart-wrap">
            <div className="cr-y-axis" aria-hidden="true">
              <span>{fmtNum(maxVal)}</span>
              <span>{fmtNum(0)}</span>
            </div>
            <div className="cr-bars-plot">
              <div
                className="cr-goal-line"
                style={{ bottom: `${goalPct.toFixed(1)}%` }}
                aria-hidden="true"
              />
              {recent.map((day, i) => {
                const pct = day.amount
                  ? Math.max(6, Math.min(100, (day.amount / maxVal) * 100))
                  : 2;
                const isSel = i === Math.min(selected, recent.length - 1);
                return (
                  <button
                    key={day.day}
                    type="button"
                    className={`cr-bar-btn${day.amount === 0 ? " is-empty" : ""}${day.amount >= water.goal ? " is-goal" : ""}${isSel ? " is-active" : ""}`}
                    style={{ height: `${pct.toFixed(1)}%` }}
                    aria-label={`${dates.formatDay(day.day)}: ${t("ui.value-ml", fmtNum(day.amount))}`}
                    aria-pressed={isSel}
                    onClick={() => setSelected(i)}
                  />
                );
              })}
            </div>
          </div>
          <div className="cr-x-axis" aria-hidden="true">
            <span>{dates.shortDate(recent[0]!.day)}</span>
            {recent.length > 1 && (
              <span>{dates.shortDate(recent[recent.length - 1]!.day)}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function RoutinesSection({
  routines,
}: {
  routines: {
    completed: number;
    partial?: number;
    unrecorded?: number;
    total: number;
    items: RoutineReportRow[];
  };
}) {
  const ratio = routines.total ? routines.completed / routines.total : 0;
  return (
    <section
      id="report-section-routines"
      className="cr-card program-routine"
      aria-labelledby="cr-routines-title"
    >
      <SectionHeader
        id="cr-routines-title"
        title={t("ui.report-track-routine")}
        art="routine-main"
        actionLabel={t("ui.view-all")}
        destination="routines"
      />
      <div className="cr-stats-row">
        <span>
          {t("ui.completed")}:{" "}
          <strong>
            {t("ui.value-of-value", fmtNum(routines.completed), fmtNum(routines.total))}
          </strong>
        </span>
        <span>
          <strong>{fmtPct(ratio)}</strong>
        </span>
        {routines.partial ? (
          <span>
            {t("ui.in-progress")}: <strong>{fmtNum(routines.partial)}</strong>
          </span>
        ) : null}
      </div>
      <ul className="cr-routine-list">
        {routines.items.map((rt) => (
          <li key={rt.id} className="cr-routine-row">
            <span className="cr-routine-art" aria-hidden="true">
              <RoutineArtwork category={rt.category ?? "custom"} color={rt.color} />
            </span>
            <div className="cr-routine-body">
              <div className="cr-routine-head">
                <strong dir="auto">{rt.name}</strong>
                <span className="cr-metric">
                  <span>
                    {t("ui.value-of-value", fmtNum(rt.completed), fmtNum(rt.total))}
                  </span>
                  <strong>{fmtPct(rt.ratio)}</strong>
                </span>
              </div>
              <div className="cr-routine-bar-track" aria-hidden="true">
                <span
                  className="cr-routine-bar-fill"
                  style={{ width: `${Math.max(rt.completed ? 6 : 0, rt.ratio * 100)}%` }}
                />
              </div>
              {rt.partial > 0 && (
                <p className="cr-routine-meta">
                  {t("ui.in-progress")}: {fmtNum(rt.partial)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ReportClinicalSections({
  model,
  dates,
  isCareGroup,
  patientLabel,
}: {
  model: ClinicalReportModel;
  dates: ReturnType<typeof calendarFormat>;
  isCareGroup: boolean;
  patientLabel?: string | undefined;
}) {
  const activeSections = model.sections
    .filter((s) => s.hasData)
    .sort((a, b) => a.order - b.order);

  // Declarative section registry — adding future categories (e.g. nutrition, steps)
  // only requires adding an entry here and in clinicalReportModel.ts.
  const renderers: Record<ClinicalSectionId, () => ReactNode> = {
    doses: () => (
      <MedicineSection medicines={model.doses.medicines} dates={dates} />
    ),
    health: () =>
      model.vitals ? <VitalsSection vitals={model.vitals} dates={dates} /> : null,
    sleep: () =>
      model.sleep ? <SleepSection sleep={model.sleep} dates={dates} /> : null,
    cycle: () =>
      model.cycle ? <CycleSection cycle={model.cycle} dates={dates} /> : null,
    visits: () => <VisitsSection visits={model.visits.items} dates={dates} />,
    water: () =>
      model.water ? <WaterSection water={model.water} dates={dates} /> : null,
    routines: () => <RoutinesSection routines={model.routines} />,
  };

  if (!activeSections.length) return null;

  const sectionLabels: Record<ClinicalSectionId, string> = {
    doses: "ui.report-track-medicine",
    health: "ui.report-track-health",
    sleep: "ui.report-track-sleep",
    cycle: "ui.report-track-cycle",
    visits: "ui.visits",
    water: "ui.report-track-water",
    routines: "ui.report-track-routine",
  };

  return (
    <div className="cr-root">
      {isCareGroup && (
        <div className="cr-care-banner" role="status">
          <strong>{patientLabel || t("ui.family-care")}</strong>
          <span>
            {t(
              "ui.from-value-to-value",
              dates.formatDay(model.first),
              dates.formatDay(model.last),
            )}
          </span>
        </div>
      )}

      {isCareGroup && activeSections.length >= 2 && (
        <nav className="cr-jump-bar" aria-label={t("ui.report-overview")}>
          {activeSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className="secondary cr-jump-chip"
              onClick={() =>
                document
                  .getElementById(`report-section-${sec.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            >
              {t(sectionLabels[sec.id])}
            </button>
          ))}
        </nav>
      )}

      {model.adherence !== null && (
        <section
          className="cr-card cr-adherence"
          aria-label={t("ui.report-adherence")}
        >
          <div className="cr-adherence-head">
            <span>{t("ui.report-adherence")}</span>
            <strong>{fmtPct(model.adherence)}</strong>
          </div>
          {model.doses.total > 0 ? (
            <>
              <div
                className="cr-segmented-bar"
                role="img"
                aria-label={`${t("ui.taken")}: ${fmtNum(model.doses.taken)}, ${t("ui.skipped")}: ${fmtNum(model.doses.skipped)}, ${t("ui.unrecorded")}: ${fmtNum(model.doses.unrecorded)}`}
              >
                {model.doses.taken > 0 && (
                  <span
                    className="cr-seg is-taken"
                    style={{
                      width: `${(model.doses.taken / model.doses.total) * 100}%`,
                    }}
                  />
                )}
                {model.doses.skipped > 0 && (
                  <span
                    className="cr-seg is-skipped"
                    style={{
                      width: `${(model.doses.skipped / model.doses.total) * 100}%`,
                    }}
                  />
                )}
                {model.doses.unrecorded > 0 && (
                  <span
                    className="cr-seg is-missed"
                    style={{
                      width: `${(model.doses.unrecorded / model.doses.total) * 100}%`,
                    }}
                  />
                )}
              </div>
              <div className="cr-adherence-breakdown">
                <span className="cr-legend-item">
                  <i className="is-taken" aria-hidden="true" />
                  {t("ui.taken")}: <strong>{fmtNum(model.doses.taken)}</strong>
                </span>
                <span className="cr-legend-item">
                  <i className="is-skipped" aria-hidden="true" />
                  {t("ui.skipped")}: <strong>{fmtNum(model.doses.skipped)}</strong>
                </span>
                <span className="cr-legend-item">
                  <i className="is-missed" aria-hidden="true" />
                  {t("ui.unrecorded")}:{" "}
                  <strong>{fmtNum(model.doses.unrecorded)}</strong>
                </span>
              </div>
            </>
          ) : (
            <progress
              className="report-progress cr-progress"
              max={1}
              value={model.adherence}
              aria-label={t("ui.report-adherence")}
            />
          )}
        </section>
      )}

      {activeSections.map((sec) => (
        <div key={sec.id} className="cr-slot">
          {renderers[sec.id]()}
        </div>
      ))}
    </div>
  );
}
