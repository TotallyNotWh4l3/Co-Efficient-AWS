// ===================================================
// ファイル名: Sidebar.jsx
// 作成日: 2026/09/29
// 概要: サイドバー（ナビゲーション）コンポーネント
// ===================================================

import { useEffect, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { User, Settings, Lock, LockOpen, LogIn, LogOut } from "lucide-react";
import { useAuth } from "../auth/useAuth";
import { useLanguage } from "../settings/useLanguage";
import { getVisibleSections } from "./sections";
import "./sidebar.css";

// Grace period, so briefly slipping off the panel doesn't close it.
const CLOSE_DELAY_MS = 300;

export default function Sidebar({ sidebar, activeSection, onSelectSection, onOpenSettings }) {
    const { user, logout } = useAuth();
    const T = useLanguage().sidebar;
    const { isOpen, openSidebar, closeSidebar, isLocked, toggleLocked } = sidebar;

    const isLoggedIn = user !== null;
    const visibleSections = getVisibleSections(user);
    const displayName = isLoggedIn ? user.username : "Guest";

    // The account menu renders outside the panel, so moving onto it must not close the panel.
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const closeTimer = useRef(null);
    const cancelClose = () => clearTimeout(closeTimer.current);
    useEffect(() => cancelClose, []);

    // Mouse only: on touch screens, tap the left edge to open and tap outside to close.
    const handlePointerLeave = (e) => {
        if (e.pointerType !== "mouse" || isLocked || isMenuOpen) return;
        cancelClose();
        closeTimer.current = setTimeout(closeSidebar, CLOSE_DELAY_MS);
    };

    return (
        <>
            {/* Invisible strip along the left edge: hovering (or tapping) it opens the panel. */}
            {!isOpen && (
                <button
                    className="sidebar-edge"
                    onPointerEnter={(e) => e.pointerType === "mouse" && openSidebar()}
                    onClick={openSidebar}
                    aria-label={T.toggle}
                    aria-expanded={false}
                />
            )}

            {/* Unlocked + open = a floating overlay above the content, so
                clicking outside it should close it. Locked mode reserves
                its own space in the layout (see sidebar.css /
                --sidebar-locked), so there's no "outside" to click and no
                overlay/backdrop is rendered. */}
            {isOpen && !isLocked && <div className="sidebar-backdrop" onClick={closeSidebar} />}

            <aside
                className={`sidebar${isOpen ? " sidebar--open" : ""}${
                    isLocked ? " sidebar--locked" : ""
                }`}
                onPointerEnter={cancelClose}
                onPointerLeave={handlePointerLeave}
            >
                <div className="sidebar__top">
                    <DropdownMenu.Root onOpenChange={setIsMenuOpen}>
                        <DropdownMenu.Trigger asChild>
                            <button className="sidebar__identity">
                                <span className="sidebar__avatar">
                                    <User size={16} />
                                </span>
                                <span className="sidebar__username">{displayName}</span>
                            </button>
                        </DropdownMenu.Trigger>

                        <DropdownMenu.Portal>
                            <DropdownMenu.Content
                                className="sidebar__identity-menu"
                                sideOffset={8}
                                align="start"
                            >
                                {!isLoggedIn && (
                                    <DropdownMenu.Item className="sidebar__identity-menu-item">
                                        <LogIn size={16} />
                                        {T.login}
                                    </DropdownMenu.Item>
                                )}

                                {isLoggedIn && (
                                    <DropdownMenu.Item
                                        className="sidebar__identity-menu-item"
                                        onSelect={logout}
                                    >
                                        <LogOut size={16} />
                                        {T.logout}
                                    </DropdownMenu.Item>
                                )}
                            </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                    </DropdownMenu.Root>

                    <div className="sidebar__top-actions">
                        <button
                            className={`sidebar__icon-btn${isLocked ? " sidebar__icon-btn--active" : ""}`}
                            onClick={toggleLocked}
                            aria-label={isLocked ? T.unlock : T.lock}
                            title={isLocked ? T.unlock : T.lock}
                        >
                            {isLocked ? <Lock size={15} /> : <LockOpen size={15} />}
                        </button>
                        <button
                            className="sidebar__icon-btn"
                            onClick={onOpenSettings}
                            aria-label={T.settings}
                            title={T.settings}
                        >
                            <Settings size={15} />
                        </button>
                    </div>
                </div>

                <div className="sidebar__separator" />

                <nav className="sidebar__sections">
                    {visibleSections.map((section) => {
                        const Icon = section.icon;
                        const isActive = activeSection === section.id;
                        return (
                            <button
                                key={section.id}
                                className={`sidebar__section-btn${isActive ? " sidebar__section-btn--active" : ""}`}
                                onClick={() => onSelectSection(section.id)}
                            >
                                <Icon size={16} />
                                <span>{T.sections[section.id] ?? section.id}</span>
                                {section.comingSoon && (
                                    <span className="sidebar__soon-badge">{T.soon}</span>
                                )}
                            </button>
                        );
                    })}
                </nav>
            </aside>
        </>
    );
}
