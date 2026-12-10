// ===================================================
// ファイル名: DashboardSettings.jsx
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: ダッシュボード設定ページ コンポーネント
// ===================================================

import "./dashboard-settings.css";

import { LayoutGrid } from "lucide-react";

import { useDashboard } from "../../dashboard/useDashboard";
import { useLanguage } from "../useLanguage";

import Settings from "../components/SettingsComponents";

const FIELDS = [
    { key: "columns", min: 1, max: 12, unit: "" },
    { key: "rows", min: 1, max: 16, unit: "" },
    { key: "gap", min: 0, max: 48, unit: "px" },
    { key: "padding", min: 0, max: 48, unit: "px" },
];

export default function DashboardSettings() {
    const { dashboard, updateLayout } = useDashboard();

    const T = useLanguage();
    const copy = T?.settings?.dashboard ?? {};

    const layout = dashboard?.layout ?? { columns: 3, rows: 4, gap: 16, padding: 16 };

    return (
        <div className="dashboard-settings">
            <Settings.Title Icon={LayoutGrid}>{copy.title}</Settings.Title>

            <Settings.Description>{copy.description}</Settings.Description>

            <Settings.Section>
                <Settings.SectionTitle>{copy.layout?.title}</Settings.SectionTitle>

                <Settings.Description>{copy.layout?.description}</Settings.Description>

                {/* Miniature of the grid; gap and padding are scaled down. */}
                <div
                    className="dashboard-settings__preview"
                    aria-hidden="true"
                    style={{
                        gridTemplateColumns: `repeat(${layout.columns}, 1fr)`,
                        gridTemplateRows: `repeat(${layout.rows}, 1fr)`,
                        gap: layout.gap / 4,
                        padding: layout.padding / 4,
                    }}
                >
                    {Array.from({ length: layout.columns * layout.rows }, (_, i) => (
                        <span key={i} />
                    ))}
                </div>

                {FIELDS.map(({ key, min, max, unit }) => (
                    <Settings.Row key={key}>
                        <span className="dashboard-settings__name">{copy.layout?.[key]}</span>
                        <Settings.Slider
                            min={min}
                            max={max}
                            value={layout[key]}
                            aria-label={copy.layout?.[key]}
                            onChange={(e) => updateLayout(key, Number(e.target.value))}
                        />
                        <output className="dashboard-settings__value">
                            {layout[key]}
                            {unit}
                        </output>
                    </Settings.Row>
                ))}
            </Settings.Section>
        </div>
    );
}
