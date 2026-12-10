// ===================================================
// ファイル名: SettingsSidebar.jsx
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: 設定サイドバー コンポーネント
// ===================================================

import "./settings-sidebar.css";
import { useLanguage } from "./useLanguage";

import { SETTINGS_PAGES } from "../../shared/constants/interface/options";

export default function SettingsSidebar({ currentPage, onPageChange, isAdmin }) {
    const lang = useLanguage();
    const visiblePages = SETTINGS_PAGES.filter((page) => !page.adminOnly || isAdmin);

    return (
        <aside className="settings-sidebar">
            <h2 className="settings-sidebar__heading">{lang.sidebar.settings}</h2>

            <nav className="settings-sidebar__navigation">
                {visiblePages.map((page) => {
                    const Icon = page.icon;

                    return (
                        <button
                            key={page.id}
                            type="button"
                            className={
                                currentPage === page.id
                                    ? "settings-sidebar__button settings-sidebar__button--active"
                                    : "settings-sidebar__button"
                            }
                            title={lang.settings.sidebar[page.id]}
                            onClick={() => onPageChange(page.id)}
                        >
                            <Icon className="settings-sidebar__icon" size={18} />
                            <span className="settings-sidebar__label">
                                {lang.settings.sidebar[page.id]}
                            </span>
                        </button>
                    );
                })}
            </nav>
        </aside>
    );
}
