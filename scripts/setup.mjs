import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const uid = process.env.SUPABASE_ADMIN_UID?.trim();
if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(uid)) {
  throw Error("Set SUPABASE_ADMIN_UID in .env.local to the User UID from Supabase Authentication.");
}
const folder = "supabase/migrations";
const files = readdirSync(folder).filter(name => /^\d{3}_.*\.sql$/.test(name)).sort();
if (files.length !== 17) throw Error("Expected the complete starter migration set 001–017.");

// Fresh installations only. An error rolls back all steps, including admin registration.
const chunks = files.map((file, i) => {
  const sql = readFileSync(join(folder, file), "utf8");
  if (Number(file.slice(0,3)) !== i+1 || !/^begin;$/m.test(sql) || !/commit;\s*$/.test(sql)) {
    throw Error("Check the migration order and transaction boundaries in " + file);
  }
  return "-- " + file + "\n" + sql.replace(/^begin;$/m, "").replace(/commit;\s*$/, "")
    .replaceAll("__ADMIN_UID__", uid) + "\nreset role;\n";
});
mkdirSync(".setup", { recursive: true });
writeFileSync(".setup/install.sql", [
  "-- Fresh Supabase project only. Run the whole file in the SQL Editor.",
  "begin;",
  ...chunks,
  "commit;",
].join("\n"), { mode: 0o600 });
console.log("Generated .setup/install.sql locally. Create the three private buckets, then run the entire file once in Supabase SQL Editor.");
