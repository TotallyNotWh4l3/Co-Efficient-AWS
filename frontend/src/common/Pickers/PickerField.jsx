// ===================================================
// ファイル名: PickerField.jsx
// 概要: ピッカー共通の開閉ボタンとパネル
// ===================================================

import { useEffect, useRef, useState } from "react";
import AnimatedLayer from "../AnimatedLayer/AnimatedLayer";
import "./pickers.css";

export default function PickerField({ icon: Icon, text, label, children }) {
    const [isOpen, setIsOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onPointerDown = (e) => !ref.current.contains(e.target) && setIsOpen(false);
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [isOpen]);

    return (
        <div
            className="picker"
            ref={ref}
            onKeyDown={(e) => e.key === "Escape" && setIsOpen(false)}
        >
            <button
                type="button"
                className="picker__trigger"
                onClick={() => setIsOpen((v) => !v)}
                aria-label={`${label}: ${text}`}
                aria-expanded={isOpen}
            >
                <span>{text}</span>
                <Icon className="icon-xs" />
            </button>
            {isOpen && (
                <AnimatedLayer className="picker__panel">
                    {children(() => setIsOpen(false))}
                </AnimatedLayer>
            )}
        </div>
    );
}
