import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { contentDisposition, opensInBrowser } from "@/lib/documents";
import {
  getDocument,
  getDocumentBuildingId,
  getDocumentReader,
  getVersionFile,
} from "@/server/documents";
import { openStoredFile } from "@/server/storage";

// The file of a document: the current version, or `?version=<id>` from the
// history. The building comes from the document, so a shared link works for
// everyone who may read it; 404 for others. PDFs open in the browser (their
// type is checked on upload), other files are downloaded.
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/[locale]/documents/[id]/file">,
) {
  const notFound = () => new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const version = request.nextUrl.searchParams.get("version");
  if (!z.uuid().safeParse(id).success) return notFound();
  if (version !== null && !z.uuid().safeParse(version).success)
    return notFound();

  const db = getDb();
  const buildingId = await getDocumentBuildingId(db, id);
  const reader = buildingId ? await getDocumentReader(db, buildingId) : null;
  // getDocument applies the reader's visibility
  if (!buildingId || !reader) return notFound();
  if (!(await getDocument(db, buildingId, id, reader.visibilities)))
    return notFound();

  const file = await getVersionFile(db, id, version);
  const body = file ? await openStoredFile(file.storageKey) : null;
  if (!file || !body) return notFound();

  return new Response(body, {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.sizeBytes),
      "Content-Disposition": contentDisposition(
        file.originalName,
        opensInBrowser(file.mime) ? "inline" : "attachment",
      ),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
