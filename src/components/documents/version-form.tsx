"use client";

import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import type { VersionInput } from "@/lib/documents";
import { addDocumentVersionAction } from "@/server/actions/documents";
import { uploadFormData, VersionFields } from "./version-fields";

const EMPTY: VersionInput = { documentDate: "", note: "" };

/** Uploads a new edition of a document; the board only. */
export function VersionForm({ documentId }: { documentId: string }) {
  const t = useTranslations("Documents");
  const [values, setValues] = useState<VersionInput>(EMPTY);
  const fileRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [added, setAdded] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAdded(false);
    startTransition(async () => {
      const result = await addDocumentVersionAction(
        documentId,
        uploadFormData(values, fileRef),
      );
      if (result.status === "saved") {
        setErrors({});
        setValues(EMPTY);
        if (fileRef.current) fileRef.current.value = "";
        setAdded(true);
      } else {
        setErrors(
          Object.fromEntries(result.fields.map((f) => [f.field, f.message])),
        );
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4"
      aria-labelledby="new-version"
      noValidate
    >
      <div>
        <h2 id="new-version" className="text-lg font-semibold">
          {t("newVersion")}
        </h2>
        <p className="text-sm text-muted">{t("newVersionHint")}</p>
      </div>
      <VersionFields
        idPrefix="version"
        values={values}
        onChange={(v) => {
          setValues(v);
          setAdded(false);
        }}
        fileRef={fileRef}
        errors={errors}
      />
      {added && (
        <p
          role="status"
          className="rounded-lg bg-success-soft px-3 py-2 text-foreground"
        >
          {t("versionAdded")}
        </p>
      )}
      <div>
        <Button type="submit" variant="secondary" isPending={pending}>
          {t("addVersion")}
        </Button>
      </div>
    </form>
  );
}
