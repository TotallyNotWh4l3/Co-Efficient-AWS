// ===================================================
// ファイル名: AnimatedLayer.jsx
// 概要: 閉じる時にもアニメーションする div (オーバーレイ・ダイアログ用)
// ===================================================

import { useLayoutEffect, useRef } from "react";
import "./animated-layer.css";

// Keep in step with the leave animation in animated-layer.css.
const LEAVE_MS = 160;

/**
 * A div that plays a leave animation however it gets closed. After React removes
 * it, the same node is put back briefly (inert), animated out, then dropped.
 */
export default function AnimatedLayer({ children, ...props }) {
    const ref = useRef(null);

    useLayoutEffect(() => {
        const node = ref.current;
        const parent = node.parentNode;
        return () => {
            queueMicrotask(() => {
                // Still connected: not really removed (StrictMode's double run).
                if (node.isConnected || !parent?.isConnected) return;
                node.classList.add("is-leaving");
                node.inert = true;
                parent.prepend(node); // underneath whatever replaced it
                setTimeout(() => node.remove(), LEAVE_MS);
            });
        };
    }, []);

    return (
        <div ref={ref} {...props}>
            {children}
        </div>
    );
}
