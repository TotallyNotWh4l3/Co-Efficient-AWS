// ===================================================
// ファイル名: TimePicker.jsx
// 概要: 時刻ピッカー
// ===================================================

import { Clock } from "lucide-react";
import PickerField from "./PickerField";

const pad = (n) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

// Scrolls the column to the selected value when the panel opens.
const reveal = (el) => {
    if (el) el.parentElement.scrollTop = el.offsetTop - el.parentElement.clientHeight / 2;
};

function Column({ options, selected, onSelect }) {
    return (
        <div className="picker__column">
            {options.map((option) => (
                <button
                    type="button"
                    key={option}
                    ref={option === selected ? reveal : null}
                    className={`picker__option${option === selected ? " is-selected" : ""}`}
                    onClick={() => onSelect(option)}
                >
                    {option}
                </button>
            ))}
        </div>
    );
}

/** value: 'HH:MM' (24hr) */
export default function TimePicker({ value, label, onChange }) {
    const [hour, minute] = value.split(":");
    // Keep an existing off-step minute (e.g. 09:07) selectable.
    const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort();

    return (
        <PickerField icon={Clock} text={value} label={label}>
            {(close) => (
                <div className="picker__columns">
                    <Column
                        options={HOURS}
                        selected={hour}
                        onSelect={(h) => onChange(`${h}:${minute}`)}
                    />
                    <Column
                        options={minutes}
                        selected={minute}
                        onSelect={(m) => {
                            onChange(`${hour}:${m}`);
                            close();
                        }}
                    />
                </div>
            )}
        </PickerField>
    );
}
