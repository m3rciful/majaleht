"use client";

import {
  Button,
  Description,
  FieldError,
  Label,
  Radio,
  RadioGroup,
  TextArea,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FAULT_STATUSES, type FaultStatus } from "@/db/schema/enums";
import { COMMENT_MAX } from "@/lib/faults";
import { setFaultStatusAction } from "@/server/actions/faults";

/** The board sets the status of a report, with an optional note. */
export function StatusForm({
  reportId,
  status,
}: {
  reportId: string;
  status: FaultStatus;
}) {
  const t = useTranslations("Faults");
  const [value, setValue] = useState<FaultStatus>(status);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setFaultStatusAction(reportId, {
        status: value,
        note,
      });
      setError(result.status !== "saved");
      if (result.status === "saved") setNote("");
    });
  }

  return (
    <form
      onSubmit={submit}
      aria-label={t("changeStatus")}
      className="flex flex-col gap-4"
      noValidate
    >
      <RadioGroup
        value={value}
        onChange={(v) => setValue(v as FaultStatus)}
        orientation="horizontal"
      >
        <Label>{t("fieldStatus")}</Label>
        {FAULT_STATUSES.map((s) => (
          <Radio key={s} value={s}>
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>{t(`status.${s}`)}</Label>
            </Radio.Content>
          </Radio>
        ))}
      </RadioGroup>
      <TextField value={note} onChange={setNote} isInvalid={error}>
        <Label>{t("fieldNote")}</Label>
        <TextArea rows={2} maxLength={COMMENT_MAX} />
        <Description>{t("noteHint")}</Description>
        <FieldError>{t("tooLong", { max: COMMENT_MAX })}</FieldError>
      </TextField>
      <div>
        <Button type="submit" isPending={pending}>
          {t("saveStatus")}
        </Button>
      </div>
    </form>
  );
}
