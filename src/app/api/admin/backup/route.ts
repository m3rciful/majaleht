// Download of a backup (src/server/backup/create.ts), system admins only.
import path from "node:path";
import { Readable } from "node:stream";
import { buildInfo } from "@/lib/about";
import { getSystemAdmin } from "@/server/authz";
import { backupFileName, createBackup } from "@/server/backup/create";

export async function GET(): Promise<Response> {
  const admin = await getSystemAdmin();
  if (!admin) return new Response("Not found", { status: 404 });

  const stream = await createBackup({
    databaseUrl: process.env.DATABASE_URL ?? "",
    storageDir: path.resolve(
      /*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "storage",
    ),
    app: buildInfo(),
  });
  console.info(`Backup downloaded by user ${admin.id}`);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${backupFileName()}"`,
      "Cache-Control": "no-store",
    },
  });
}
