// ===================================================
// ファイル名: seedUsers.config.js
// 概要: 初期ユーザーの定義ファイル (ここを編集して使う)。
//       `npm run setup:db` または `node shared/db/seed.js` で
//       データベースに登録される。
// ===================================================
//
// HOW TO USE
// ----------
// 1. Replace the placeholder below with your own user(s).
// 2. Run `npm run setup:db` (first install) or `node shared/db/seed.js`
//    (to add users to an existing database).
//
// RULES
// -----
// - role must be one of: "admin", "manager", "user"
//     admin    full access, including user management
//     manager  manage shared content (announcements, locations, themes, ...)
//     user     view the dashboard and post announcements
// - At least ONE user with role "admin" must exist (here or already in the
//   database). The built-in locations and themes are owned by the first
//   admin account, whatever its username is.
// - username must be unique. password must be at least 8 characters.
// - The seed refuses to run while a password is still "CHANGE_ME".
// - Users that already exist (same username) are skipped: their password
//   and role are never overwritten. To change a password later, use
//   `node shared/db/resetPassword.js <username> <newPassword>` or the
//   in-app user management page.
//
// SECURITY
// --------
// Passwords here are plaintext. Don't commit real passwords to a shared
// repository. Either keep this file out of version control after editing
// (e.g. `git update-index --skip-worktree backend/shared/db/seedUsers.config.js`)
// or change the passwords right after the first login.

export default [
    { username: "admin", password: "adminpassword", role: "admin" },
    { username: "Iida", password: "Tsutech*101", role: "user" },
    { username: "Kataoka", password: "Tsutech*102", role: "user" },
    { username: "Shutou", password: "Tsutech*103", role: "user" },
    { username: "Tatematsu", password: "Tsutech*104", role: "user" },
    { username: "Miyazaki", password: "Tsutech*105", role: "user" },
    { username: "Yanase", password: "Tsutech*106", role: "user" },
    { username: "Yoshimura", password: "Tsutech*107", role: "user" },
    { username: "Wakita", password: "Tsutech*108", role: "user" },
    { username: "Okada", password: "Tsutech*201", role: "user" },
    { username: "Kitagawa", password: "Tsutech*202", role: "user" },
    { username: "Kengyouya", password: "Tsutech*203", role: "user" },
    { username: "Gonzaga", password: "Tsutech*204", role: "user" },
    { username: "Hayashi", password: "Tsutech*205", role: "user" },
    { username: "Fukuoka", password: "Tsutech*206", role: "user" },
    { username: "Murakami", password: "Tsutech*207", role: "user" },
    { username: "Yamaoka", password: "Tsutech*208", role: "user" },
    { username: "Miyamoto", password: "Instructor_Miyamoto", role: "manager" },
    { username: "Obata", password: "Instructor_Obata", role: "manager" },
    { username: "Sakurai", password: "Instructor_Sakurai", role: "manager" },
    { username: "Kasajima", password: "Instructor_Kasajima", role: "manager" },
];
