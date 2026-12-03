// npm run backup:restore -- <backup.tar.gz> [--keep-personal-data]
// REPLACES the local dev database (DATABASE_URL) and the uploaded files
// (STORAGE_DIR) with a backup downloaded from the System page. Names, e-mail
// addresses and phones are replaced unless --keep-personal-data is given.
// Refuses in production and on non-local hosts. docs/backup.md
import path from "node:path";
import { restoreBackup } from "@/server/backup/restore";

const args = process.argv.slice(2);
const keepPersonalData = args.includes("--keep-personal-data");
const archive = args.find((a) => !a.startsWith("--"));
if (!archive) {
  console.error(
    "Usage: npm run backup:restore -- <backup.tar.gz> [--keep-personal-data]",
  );
  process.exit(1);
}
const databaseUrl = process.env.DATABASE_URL ?? "";
const storageDir = path.resolve(process.env.STORAGE_DIR ?? "storage");

console.log(
  `Replacing database ${new URL(databaseUrl).pathname.slice(1)} and the files in ${storageDir} ...`,
);
const { manifest, logins } = await restoreBackup({
  archive: path.resolve(archive),
  databaseUrl,
  storageDir,
  keepPersonalData,
});
console.log(
  `Restored the backup of ${manifest.createdAt} (Majaleht ${manifest.app.version}${manifest.app.commit ? `, ${manifest.app.commit}` : ""}).`,
);
console.log(
  keepPersonalData
    ? "Personal data kept: this database now holds real residents' data."
    : "Names, e-mail addresses and phones are replaced; accounts at outside services removed.",
);
console.log("Sign in (links arrive in Mailpit, http://localhost:8025):");
for (const l of logins) console.log(`  ${l.role.padEnd(14)} ${l.email}`);
