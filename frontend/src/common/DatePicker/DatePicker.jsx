import { useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import Calendar from './Calendar.jsx';
import { useAnchoredPosition } from './useAnchoredPosition.js';
import { useClickOutside } from './useClickOutside.js';
import { usePresence } from './usePresence.js';
import { classNames } from './classNames.js';
import './popover.css';
import { useLanguage } from '../../modules/settings/useLanguage';
import './DatePicker.css';

// Turn typed input into YYYY/MM/DD when it clearly is a date (full-width digits, - or . separators,
// missing zero padding). Anything else is returned unchanged so validation can report it.
function normalizeDateText(text) {
    const half = text.normalize('NFKC').trim().replace(/[-.]/g, '/');
    const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(half);
    if (!match) return half;
    return `${match[1]}/${match[2].padStart(2, '0')}/${match[3].padStart(2, '0')}`;
}

// Ported from another project.
// Date input: type YYYY/MM/DD or pick from the calendar popup.
// The popup never closes by itself: not when a date is picked, not while typing (the calendar
// follows the typed date). It closes only with 完了, Esc, a click outside, or when focus moves
// to another control.
// value: 'YYYY/MM/DD' or ''. onChange(valueString): a string, NOT an event (unlike TextInput).
// min / max: 'YYYY/MM/DD' limits for the calendar. Inside a FormField it is wired up for you.
function DatePicker({
    value,
    onChange,
    min,
    max,
    placeholder = 'YYYY/MM/DD',
    disabled = false,
    className,
}) {
    const lang = useLanguage();
    const wrapperRef = useRef(null);
    const popoverRef = useRef(null);
    const inputRef = useRef(null);
    const composingRef = useRef(false);
    const [open, setOpen] = useState(false);
    const [focusCalendar, setFocusCalendar] = useState(false);

    const { mounted, state } = usePresence(open);

    useAnchoredPosition(wrapperRef, popoverRef, mounted);

    useClickOutside(wrapperRef, () => setOpen(false), open);

    function openCalendar() {
        setFocusCalendar(true);
        setOpen(true);
    }

    function closeCalendar() {
        setOpen(false);
        inputRef.current?.focus();
    }

    function handleBlur() {
        // Never rewrite the text while an IME conversion is in progress.
        if (composingRef.current) return;
        const normalized = normalizeDateText(value ?? '');
        if (normalized !== value) onChange(normalized);
    }

    return (
        <div
            ref={wrapperRef}
            className={classNames('date-picker', className)}
            onBlur={(event) => {
                // Focus moved to another control (for example Tab). A null target is a click on
                // a non-focusable spot; useClickOutside covers that.
                if (
                    open &&
                    event.relatedTarget &&
                    !wrapperRef.current.contains(event.relatedTarget)
                ) {
                    setOpen(false);
                }
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape' && open) {
                    // Close the popup only; do not close a surrounding dialog.
                    event.preventDefault();
                    event.stopPropagation();
                    closeCalendar();
                }
            }}
        >
            <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className="form-control date-picker__input"
                value={value ?? ''}
                placeholder={placeholder}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                onBlur={handleBlur}
                onCompositionStart={() => {
                    composingRef.current = true;
                }}
                onCompositionEnd={() => {
                    composingRef.current = false;
                }}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' && !open) {
                        event.preventDefault();
                        openCalendar();
                    }
                }}
            />
            <button
                type="button"
                className="date-picker__toggle"
                aria-label={lang.picker.openCalendar}
                aria-haspopup="dialog"
                aria-expanded={open}
                disabled={disabled}
                onClick={() => (open ? setOpen(false) : openCalendar())}
            >
                <CalendarDays size={18} aria-hidden="true" />
            </button>

            {mounted && (
                <div
                    ref={popoverRef}
                    className="popover date-picker__popover"
                    data-state={state}
                    role="dialog"
                    aria-label={lang.picker.chooseDate}
                >
                    <Calendar
                        value={value}
                        min={min}
                        max={max}
                        autoFocus={focusCalendar}
                        showToday
                        onDone={closeCalendar}
                        onSelect={onChange}
                    />
                </div>
            )}
        </div>
    );
}

export default DatePicker;
