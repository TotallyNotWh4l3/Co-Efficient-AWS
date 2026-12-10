// ===================================================
// ファイル名: Dialog.jsx
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: ダイアログ コンポーネント
// ===================================================

import AnimatedLayer from "../AnimatedLayer/AnimatedLayer";
import "./dialog.css";

export default function Dialog({ children, onClose, zIndex = 1100, className = "" }) {
    return (
        <>
            <AnimatedLayer className="dialog__overlay" style={{ zIndex }} onClick={onClose} />

            <AnimatedLayer
                className={`dialog${className ? ` ${className}` : ""}`}
                style={{ zIndex: zIndex + 1 }}
                onClick={(e) => e.stopPropagation()}
            >
                {children}
            </AnimatedLayer>
        </>
    );
}
