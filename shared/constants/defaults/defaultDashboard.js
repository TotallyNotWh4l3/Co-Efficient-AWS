// ===================================================
// ファイル名: defaultDashboard.js
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: デフォルトのダッシュボード設定
// ===================================================

export const DEFAULT_DASHBOARD = {
    "id": "default-dashboard",
    "name": "Main Dashboard",
    "layout": {
        "columns": 11,
        "rows": 20,
        "gap": 16,
        "padding": 16
    },
    "modules": [
        {
            "type": "weather",
            "settings": {
                "headerCollapsed": true,
                "location": "11d0e920-a4c3-40f2-a782-3e5b92950d79",
                "title": "Weather",
                "view": "current"
            },
            "layout": {
                "h": 3,
                "hc": 3,
                "hr": 10,
                "w": 3
            },
            "cellIndex": 113
        },
        {
            "type": "schedule",
            "settings": {
                "headerCollapsed": false,
                "title": "Schedule"
            },
            "layout": {
                "h": 10,
                "hc": 8,
                "hr": 10,
                "w": 3
            },
            "cellIndex": 118
        },
        {
            "type": "todaySchedule",
            "settings": {},
            "layout": {
                "h": 10,
                "hc": 6,
                "hr": 10,
                "w": 2
            },
            "cellIndex": 116
        },
        {
            "type": "transit",
            "settings": {
                "headerCollapsed": true,
                "stopId": "hisai"
            },
            "layout": {
                "h": 5,
                "hc": 6,
                "hr": 0,
                "w": 2
            },
            "cellIndex": 6
        },
        {
            "type": "transit",
            "settings": {
                "headerCollapsed": true,
                "orientation": "vertical",
                "stopId": "hisai",
                "timer": "minutes",
                "view": "line"
            },
            "layout": {
                "h": 8,
                "hc": 4,
                "hr": 2,
                "w": 2
            },
            "cellIndex": 26
        },
        {
            "type": "transit",
            "settings": {
                "directionId": "kashikojima",
                "headerCollapsed": true,
                "stopId": "hisai"
            },
            "layout": {
                "h": 5,
                "hc": 6,
                "hr": 5,
                "w": 2
            },
            "cellIndex": 61
        },
        {
            "type": "transit",
            "settings": {
                "directionId": "toba-shingu",
                "headerCollapsed": true,
                "stopId": "takachaya"
            },
            "layout": {
                "h": 5,
                "hc": 0,
                "hr": 5,
                "w": 2
            },
            "cellIndex": 55
        },
        {
            "type": "transit",
            "settings": {
                "headerCollapsed": true,
                "stopId": "takachaya",
                "view": "board"
            },
            "layout": {
                "h": 5,
                "hc": 0,
                "hr": 0,
                "w": 2
            },
            "cellIndex": 0
        },
        {
            "type": "transit",
            "settings": {
                "headerCollapsed": true,
                "orientation": "vertical",
                "stopId": "takachaya",
                "timer": "minutes",
                "view": "line"
            },
            "layout": {
                "h": 8,
                "hc": 2,
                "hr": 2,
                "w": 2
            },
            "cellIndex": 24
        },
        {
            "type": "announcement",
            "settings": {
                "title": "Announcements"
            },
            "layout": {
                "h": 10,
                "hc": 8,
                "hr": 0,
                "w": 3
            },
            "cellIndex": 8
        },
        {
            "type": "clock",
            "settings": {},
            "layout": {
                "h": 2,
                "hc": 2,
                "hr": 0,
                "w": 4
            },
            "cellIndex": 2
        },
        {
            "type": "weather",
            "settings": {
                "city": "Tokyo",
                "headerCollapsed": true,
                "location": "11d0e920-a4c3-40f2-a782-3e5b92950d79",
                "title": "Weather",
                "view": "forecast"
            },
            "layout": {
                "h": 7,
                "hc": 3,
                "hr": 13,
                "w": 3
            },
            "cellIndex": 146
        }
    ]
}