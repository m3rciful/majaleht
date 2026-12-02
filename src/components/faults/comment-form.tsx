"use client";

import { Button, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { COMMENT_MAX } from "@/lib/faults";
import { addFaultCommentAction } from "@/server/actions/faults";

/** A comment on a report, by one of its participants. */
export function CommentForm({ reportId }: { reportId: string }) {
  const t = useTranslations("Faults");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await addFaultCommentAction(reportId, { body });
      if (result.status === "saved") {
        setBody("");
        setError(null);
      } else {
        setError(result.fields[0]?.message ?? "invalid");
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      aria-label={t("addComment")}
      className="flex flex-col gap-3"
      noValidate
    >
      <TextField
        value={body}
        onChange={setBody}
        isRequired
        isInvalid={error !== null}
      >
        <Label>{t("fieldComment")}</Label>
        <TextArea rows={3} maxLength={COMMENT_MAX} />
        <FieldError>
          {error === "tooLong"
            ? t("tooLong", { max: COMMENT_MAX })
            : t("required")}
        </FieldError>
      </TextField>
      <div>
        <Button type="submit" variant="secondary" isPending={pending}>
          {t("addComment")}
        </Button>
      </div>
    </form>
  );
}
