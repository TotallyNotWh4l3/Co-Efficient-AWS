// ===================================================
// ファイル名: DateField.jsx
// 概要: DatePicker (YYYY/MM/DD・入力中の文字列) をアプリの YYYY-MM-DD に合わせるアダプター
// ===================================================

import { useState } from "react";
import DatePicker from "./DatePicker.jsx";
import { isRealDate } from "./date.js";

const toSlash = (value) => (value ? value.replaceAll("-", "/") : "");

/** value / min: 'YYYY-MM-DD'. onChange only receives complete, in-range dates. */
export default function DateField({ value, min, onChange }) {
    const [text, setText] = useState(toSlash(value));
    const [prevValue, setPrevValue] = useState(value);

    // Follow outside changes (e.g. the end date moving with the start date).
    if (value !== prevValue) {
        setPrevValue(value);
        setText(toSlash(value));
    }

    const handleChange = (next) => {
        setText(next);
        if (isRealDate(next) && (!min || next >= toSlash(min))) {
            onChange(next.replaceAll("/", "-"));
        }
    };

    return (
        // Leaving the field with unfinished or out-of-range text restores the saved date.
        <div
            onBlur={(e) => {
                if (e.currentTarget.contains(e.relatedTarget)) return;
                setText(toSlash(value));
            }}
        >
            <DatePicker value={text} min={toSlash(min) || undefined} onChange={handleChange} />
        </div>
    );
}
