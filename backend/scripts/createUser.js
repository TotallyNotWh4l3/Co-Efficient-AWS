// Create the first account. Usage (needs AWS CLI credentials):
//   node scripts/createUser.js <username> <password> [role]
import User from "../modules/auth/User.js";
import Password from "../shared/utils/password.js";

const [username, password, role = "admin"] = process.argv.slice(2);

if (!username || !password || password.length < 8 || !["user", "manager", "admin"].includes(role)) {
    console.error("Usage: node scripts/createUser.js <username> <password 8+ chars> [user|manager|admin]");
    process.exit(1);
}

const id = await User.create(username, await Password.hashPassword(password), role);
console.log(`Created ${role} "${username}" (id ${id}).`);
