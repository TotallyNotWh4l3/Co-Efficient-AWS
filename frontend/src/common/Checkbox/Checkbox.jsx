// ===================================================
// ファイル名: Checkbox.jsx
// 概要: カスタムチェックボックス (他プロジェクトから移植)
// ===================================================

import "./Checkbox.css";

/** Native checkbox props pass through; className goes on the wrapping label. */
export default function Checkbox({ label, className = "", ...rest }) {
    return (
        <label className={`checkbox${rest.disabled ? " checkbox--disabled" : ""} ${className}`}>
            <input {...rest} type="checkbox" className="checkbox__input" />
            <span className="checkbox__mark" aria-hidden="true">
                <svg className="checkbox__tick" viewBox="0 0 16 16">
                    <path d="M3.5 8.5 L6.5 11.5 L12.5 4.5" pathLength="1" />
                </svg>
            </span>
            {label && <span className="checkbox__label">{label}</span>}
        </label>
    );
}
