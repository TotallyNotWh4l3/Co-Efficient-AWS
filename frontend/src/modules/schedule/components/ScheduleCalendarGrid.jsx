// ===================================================
// ファイル名: ScheduleCalendarGrid.jsx
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: スケジュールカレンダーグリッド コンポーネント
// ===================================================

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "../../settings/useLanguage";
import useHolidayName from "../utils/useHolidayName";
import {
    getMonthGridDays,
    getWeekDays,
    formatDateStr,
    hasConflict,
    getEventColor,
    getEventDays,
    isMultiDay,
    getRowLanes,
} from "../utils/scheduleHelpers";

/** Sunday red, Saturday blue (weekday labels). */
function weekendClass(dow) {
    if (dow === 0) return " sch-dow-sun";
    if (dow === 6) return " sch-dow-sat";
    return "";
}

/** Date-number color: holidays and Sundays red, Saturdays blue. A holiday on a Saturday stays red. */
function dayNumberTone(dow, holidayName) {
    if (holidayName) return " sch-day-number-holiday";
    return weekendClass(dow).replace("sch-dow", "sch-day-number");
}

export default function ScheduleCalendarGrid({
    anchorDate,
    layout,
    weekOrientation = "vertical",
    days: daysOverride,
    onPrev,
    onNext,
    onToday,
    eventsByDay,
    tagsById,
    onDayClick,
    hideNav = false,
}) {
    const lang = useLanguage();
    const getHoliday = useHolidayName();
    const t = lang.modules.schedule.calendar;
    const { monthsLong, weekdaysShort } = lang.dateNames;

    const todayStr = formatDateStr(new Date());
    const days =
        daysOverride ??
        (layout === "week" ? getWeekDays(anchorDate) : getMonthGridDays(anchorDate));
    const isWeekHorizontal = layout === "week" && weekOrientation === "horizontal";
    const gridClass = layout === "week" ? "sch-grid sch-grid-week" : "sch-grid";

    const navLabel =
        layout === "week"
            ? `${t.weekOf} ${monthsLong[anchorDate.getMonth()].slice(0, 3)} ${anchorDate.getDate()}, ${anchorDate.getFullYear()}`
            : `${monthsLong[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;

    // Multi-day events get a fixed lane per week row so their bars line up.
    const rowLanes = [];
    if (!isWeekHorizontal) {
        for (let i = 0; i < days.length; i += 7) {
            rowLanes.push(getRowLanes(days.slice(i, i + 7).map(formatDateStr), eventsByDay));
        }
    }

    // Horizontal week rows can't be joined sideways, so they show "(2/3)" instead.
    const titleFor = (ev, dayStr) => {
        if (!isWeekHorizontal || !isMultiDay(ev)) return ev.title;
        const span = getEventDays(ev);
        return `${ev.title} (${span.indexOf(dayStr) + 1}/${span.length})`;
    };

    // weekdaysShort is always the fixed Sun-Sat header row; daysOverride
    // (relative view) still walks actual dates but the header stays static.
    const weekdayLabels = daysOverride
        ? days.slice(0, 7).map((d) => ({ label: weekdaysShort[d.getDay()], dow: d.getDay() }))
        : weekdaysShort.map((label, dow) => ({ label, dow }));

    return (
        <>
            {!hideNav && (
                <div className="sch-nav">
                    <span className="sch-nav-label">{navLabel}</span>
                    <div className="sch-nav-controls">
                        <button className="sch-nav-btn" onClick={onPrev}>
                            <ChevronLeft className="icon-xs" />
                        </button>
                        <button className="sch-nav-btn sch-nav-today" onClick={onToday}>
                            {t.today}
                        </button>
                        <button className="sch-nav-btn" onClick={onNext}>
                            <ChevronRight className="icon-xs" />
                        </button>
                    </div>
                </div>
            )}

            <div className={`${gridClass}${isWeekHorizontal ? " sch-grid-week-horizontal" : ""}`}>
                {!isWeekHorizontal &&
                    weekdayLabels.map(({ label, dow }, i) => (
                        <div
                            key={`${label}-${i}`}
                            className={`sch-grid-weekday${weekendClass(dow)}`}
                        >
                            {label}
                        </div>
                    ))}

                {days.map((day, idx) => {
                    const dayStr = formatDateStr(day);
                    const isToday = dayStr === todayStr;
                    const isCurrentMonth =
                        layout === "week" ||
                        daysOverride ||
                        day.getMonth() === anchorDate.getMonth();
                    const dayEvents = eventsByDay[dayStr] || [];
                    const conflict = hasConflict(dayEvents.filter((ev) => ev.eventDate === dayStr));
                    // Multi-day events are drawn as bars, the rest as before.
                    const cellEvents = isWeekHorizontal
                        ? dayEvents
                        : dayEvents.filter((ev) => !isMultiDay(ev));
                    const lanes = isWeekHorizontal ? [] : rowLanes[Math.floor(idx / 7)];
                    const column = idx % 7;
                    const holidayName = getHoliday(dayStr);

                    // Horizontal week: one event fills the whole row with full
                    // detail; two or more collapse to thin title+subtitle lines
                    // that scroll inside the row instead of spilling into the
                    // next day.
                    const isSolo = isWeekHorizontal && dayEvents.length === 1;
                    const isCompact = isWeekHorizontal && dayEvents.length > 1;

                    // In horizontal week orientation each day is a full-width
                    // row instead of a narrow column, so the weekday name has
                    // to be shown inline on the row itself rather than in a
                    // shared header above the grid.
                    const weekdayInlineLabel = isWeekHorizontal
                        ? weekdaysShort[day.getDay()]
                        : null;

                    return (
                        <div
                            key={idx}
                            className={`sch-grid-day${layout === "week" ? " sch-grid-day-week" : ""}${
                                isWeekHorizontal ? " sch-grid-day-week-horizontal" : ""
                            }${isToday ? " sch-grid-day-today" : ""}${
                                isCurrentMonth ? "" : " sch-grid-day-outside"
                            }${holidayName ? " sch-grid-day-holiday" : ""}`}
                            title={holidayName ?? undefined}
                            onClick={() => onDayClick(dayStr)}
                        >
                            <div className="sch-grid-day-head">
                                {weekdayInlineLabel && (
                                    <span
                                        className={`sch-day-weekday-inline${weekendClass(day.getDay())}`}
                                    >
                                        {weekdayInlineLabel}
                                    </span>
                                )}
                                <span
                                    className={`sch-day-number${isToday ? " sch-day-number-today" : ""}${
                                        isToday ? "" : dayNumberTone(day.getDay(), holidayName)
                                    }`}
                                >
                                    {day.getDate()}
                                </span>
                                {conflict && (
                                    <span className="sch-conflict-badge" title={t.conflictTitle}>
                                        !
                                    </span>
                                )}
                            </div>

                            {lanes.map((lane, laneIndex) => {
                                const segment = lane.find(
                                    (s) => column >= s.from && column <= s.to,
                                );
                                if (!segment) {
                                    return <div key={laneIndex} className="sch-span" />;
                                }
                                const { ev, from, to } = segment;
                                const color = getEventColor(ev, tagsById);
                                const before = ev.eventDate < dayStr;
                                const after = ev.endDate > dayStr;
                                return (
                                    <div
                                        key={laneIndex}
                                        className={`sch-span sch-span--event${
                                            before ? " sch-span--before" : ""
                                        }${after ? " sch-span--after" : ""}${
                                            column === from ? " sch-span--label" : ""
                                        }`}
                                        style={{
                                            "--span-color": color ?? "var(--color-accent)",
                                            "--span-days": to - from + 1,
                                        }}
                                        title={`${ev.title} (${ev.eventDate} – ${ev.endDate})`}
                                    >
                                        {column === from && <span>{ev.title}</span>}
                                    </div>
                                );
                            })}

                            {layout === "week" ? (
                                <div
                                    className={`sch-day-events-week${
                                        isWeekHorizontal ? " sch-day-events-week-horizontal" : ""
                                    }${isSolo ? " sch-day-events-week-horizontal--solo" : ""}${
                                        isCompact ? " sch-day-events-week-horizontal--multi" : ""
                                    }`}
                                >
                                    {cellEvents.map((ev) => {
                                        const color = getEventColor(ev, tagsById);
                                        if (isCompact) {
                                            return (
                                                <div
                                                    key={ev.id}
                                                    className="sch-event-line sch-event-line--compact"
                                                    style={
                                                        color
                                                            ? {
                                                                  background: `${color}22`,
                                                                  borderColor: `${color}55`,
                                                                  color,
                                                              }
                                                            : undefined
                                                    }
                                                    title={
                                                        ev.subtitle
                                                            ? `${ev.title} — ${ev.subtitle}`
                                                            : ev.title
                                                    }
                                                >
                                                    <span className="sch-event-line-time">
                                                        {ev.eventTime}
                                                    </span>
                                                    <span className="sch-event-line-title">
                                                        {titleFor(ev, dayStr)}
                                                    </span>
                                                    {ev.subtitle && (
                                                        <span className="sch-event-line-subtitle">
                                                            {ev.subtitle}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        }
                                        return (
                                            <div
                                                key={ev.id}
                                                className="sch-event-line"
                                                style={
                                                    color
                                                        ? {
                                                              background: `${color}22`,
                                                              borderColor: `${color}55`,
                                                              color,
                                                          }
                                                        : undefined
                                                }
                                            >
                                                <span className="sch-event-line-title">
                                                    {/* Horizontal rows have far more width per
                                                        entry than a narrow weekday column, so the
                                                        time can be shown alongside the title
                                                        instead of being dropped for space. */}
                                                    {isWeekHorizontal && (
                                                        <span className="sch-event-line-time">
                                                            {ev.eventTime}
                                                        </span>
                                                    )}
                                                    {titleFor(ev, dayStr)}
                                                </span>
                                                {ev.subtitle && (
                                                    <span className="sch-event-line-subtitle">
                                                        {ev.subtitle}
                                                    </span>
                                                )}
                                                {isWeekHorizontal && ev.description && (
                                                    <span className="sch-event-line-description">
                                                        {ev.description}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : cellEvents.length === 1 ? (
                                // A single event fits comfortably on the cell,
                                // so show its content directly instead of a
                                // dot the user would have to open the day list
                                // to make sense of.
                                (() => {
                                    const ev = cellEvents[0];
                                    const color = getEventColor(ev, tagsById);
                                    return (
                                        <div
                                            className="sch-event-solo"
                                            style={
                                                color
                                                    ? {
                                                          background: `${color}22`,
                                                          borderColor: `${color}55`,
                                                          color,
                                                      }
                                                    : undefined
                                            }
                                            title={`${ev.eventTime} — ${ev.title}`}
                                        >
                                            <span className="sch-event-solo-title">{ev.title}</span>
                                        </div>
                                    );
                                })()
                            ) : (
                                <div className="sch-day-events">
                                    {cellEvents.slice(0, 6).map((ev) => {
                                        const color = getEventColor(ev, tagsById);
                                        return (
                                            <span
                                                key={ev.id}
                                                className="sch-event-dot"
                                                style={
                                                    color
                                                        ? {
                                                              background: color,
                                                              boxShadow: `0 0 calc(0.25 * var(--u)) ${color}88`,
                                                          }
                                                        : undefined
                                                }
                                                title={`${ev.eventTime} — ${ev.title}`}
                                            />
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </>
    );
}
