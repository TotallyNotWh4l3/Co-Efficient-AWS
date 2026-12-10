// ===================================================
// ファイル名: AnnouncementFilters.jsx
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: お知らせフィルター コンポーネント
// ===================================================

import { useState } from "react";
import { Search, X } from "lucide-react";
import { useLanguage } from "../../settings/useLanguage";
import { CATEGORY_TABS } from "../../../shared/constants/modules/announcementConstants";

export default function AnnouncementFilters({
    searchQuery,
    onSearchChange,
    activeTab,
    onTabChange,
}) {
    const lang = useLanguage();
    const t = lang.modules.announcement;
    const [isSearchOpen, setIsSearchOpen] = useState(Boolean(searchQuery));

    const closeSearch = () => {
        onSearchChange("");
        setIsSearchOpen(false);
    };

    return (
        <div className="ann-filters">
            <button
                type="button"
                className="ann-search-toggle"
                onClick={() => (isSearchOpen ? closeSearch() : setIsSearchOpen(true))}
                title={t.filters.searchPlaceholder}
                aria-label={t.filters.searchPlaceholder}
                aria-expanded={isSearchOpen}
            >
                {isSearchOpen ? <X className="icon-xs" /> : <Search className="icon-xs" />}
            </button>

            {isSearchOpen ? (
                <div className="ann-search">
                    <Search className="ann-search-icon icon-xs" />
                    <input
                        type="text"
                        autoFocus
                        placeholder={t.filters.searchPlaceholder}
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                    />
                </div>
            ) : (
                <div className="ann-tabs">
                    {CATEGORY_TABS.map((tabKey) => (
                        <button
                            key={tabKey}
                            className={`ann-tab ${activeTab === tabKey ? "active" : ""}`}
                            onClick={() => onTabChange(tabKey)}
                        >
                            {t.categories[tabKey]}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
