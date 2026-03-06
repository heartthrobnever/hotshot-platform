const commands = [
  ["npm run dev", "Start development server"],
  ["npm run db:reset", "Wipe all database data (users, loads, etc.)"],
  ["npm run db:seed", "Seed database with mock users, loads, fuel prices"],
  ["npm run db:fresh", "Reset + seed in one command"],
  ["npm run kill-port", "Kill process on port 3000"],
  ["npm run build", "Build for production"],
  ["npm run lint", "Run ESLint"],
];

const maxCmd = Math.max(...commands.map(([cmd]) => cmd.length));

console.log("");
console.log("\x1b[1m\x1b[34m  ╔══════════════════════════════════════════════╗\x1b[0m");
console.log("\x1b[1m\x1b[34m  ║         🚛  Hotshot Platform  🚛             ║\x1b[0m");
console.log("\x1b[1m\x1b[34m  ╚══════════════════════════════════════════════╝\x1b[0m");
console.log("");
console.log("\x1b[1m  Available commands:\x1b[0m");
console.log("");
for (const [cmd, desc] of commands) {
  const padded = cmd.padEnd(maxCmd + 2);
  console.log(`  \x1b[36m${padded}\x1b[0m ${desc}`);
}
console.log("");
console.log("\x1b[2m  Starting dev server...\x1b[0m");
console.log("");
