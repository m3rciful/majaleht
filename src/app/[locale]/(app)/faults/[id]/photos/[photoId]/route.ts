import { z } from "zod";
import { getDb } from "@/db/client";
import { canSeeFault } from "@/lib/faults";
import {
  getFaultPhotoFile,
  getFaultRef,
  getFaultViewer,
} from "@/server/faults";
import { openStoredFile } from "@/server/storage";

// A photo of a fault report, for those who may see the report (404 for
// others). Photos were re-encoded as JPEG without metadata on upload.
export async function GET(
  _request: Request,
  ctx: RouteContext<"/[locale]/faults/[id]/photos/[photoId]">,
) {
  const notFound = () => new Response("Not found", { status: 404 });
  const { id, photoId } = await ctx.params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(photoId).success)
    return notFound();

  const db = getDb();
  const ref = await getFaultRef(db, id);
  const viewer = ref ? await getFaultViewer(db, ref.buildingId) : null;
  if (!ref || !viewer || !canSeeFault(viewer.access, viewer.userId, ref))
    return notFound();

  const file = await getFaultPhotoFile(db, id, photoId);
  const body = file ? await openStoredFile(file.storageKey) : null;
  if (!file || !body) return notFound();

  return new Response(body, {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.sizeBytes),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
