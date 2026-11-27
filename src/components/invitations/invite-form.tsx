"use client";

import {
  Button,
  Checkbox,
  FieldError,
  Input,
  Label,
  ListBox,
  Radio,
  RadioGroup,
  Select,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import type { BuildingRole, MemberRelation } from "@/db/schema/enums";
import type { AppLocale } from "@/i18n/routing";
import type { InvitationTarget, InviteOptions } from "@/lib/invitations";
import { sendInvitation } from "@/server/actions/invitations";

type Who = BuildingRole | MemberRelation;
type Result = "sent" | "already_member" | "error";

const looksLikeEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** Invite by e-mail; offers only the roles and apartments in `options`. */
export function InviteForm({
  locale,
  buildingId,
  options,
}: {
  locale: AppLocale;
  buildingId: string;
  options: InviteOptions;
}) {
  const t = useTranslations("Invitations");
  const profile = useTranslations("Profile");

  const choices: Who[] = [
    ...options.roles,
    ...(options.ownerApartments.length > 0 ? (["owner"] as const) : []),
    ...(options.residentApartments.length > 0 ? (["resident"] as const) : []),
  ];
  const [who, setWho] = useState<Who>(choices[0]!);
  const [email, setEmail] = useState("");
  const [apartmentId, setApartmentId] = useState<string | null>(null);
  const [makeRepresentative, setMakeRepresentative] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [result, setResult] = useState<{ status: Result; email: string }>();
  const [pending, startTransition] = useTransition();

  const isMember = who === "owner" || who === "resident";
  const apartments =
    who === "owner"
      ? options.ownerApartments
      : who === "resident"
        ? options.residentApartments
        : [];
  // A single apartment (e.g. an owner inviting a resident) is preselected
  const selectedApartment =
    apartments.length === 1
      ? apartments[0]!.id
      : apartments.some((a) => a.id === apartmentId)
        ? apartmentId
        : null;

  const emailInvalid = !looksLikeEmail(email.trim());
  const apartmentMissing = isMember && !selectedApartment;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    setResult(undefined);
    if (emailInvalid || apartmentMissing) return;

    const target: InvitationTarget = isMember
      ? {
          kind: "apartment_member",
          relation: who,
          apartmentId: selectedApartment!,
          makeRepresentative: who === "owner" && makeRepresentative,
        }
      : { kind: "building_role", role: who };
    const to = email.trim();
    startTransition(async () => {
      try {
        const sent = await sendInvitation(locale, {
          buildingId,
          email: to,
          target,
        });
        if (sent.status === "invalid") {
          setResult({ status: "error", email: to });
        } else {
          setResult({ status: sent.status, email: to });
        }
        if (sent.status === "sent") {
          setEmail("");
          setShowErrors(false);
        }
      } catch {
        setResult({ status: "error", email: to });
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField
        type="email"
        autoComplete="off"
        isRequired
        value={email}
        onChange={setEmail}
        isInvalid={showErrors && emailInvalid}
      >
        <Label>{t("email")}</Label>
        <Input />
        <FieldError>{t("emailInvalid")}</FieldError>
      </TextField>

      <RadioGroup value={who} onChange={(v) => setWho(v as Who)}>
        <Label>{t("as")}</Label>
        {choices.map((c) => (
          <Radio key={c} value={c}>
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>
                {c === "owner" || c === "resident"
                  ? profile(`relations.${c}`)
                  : profile(`roles.${c}`)}
              </Label>
            </Radio.Content>
          </Radio>
        ))}
      </RadioGroup>

      {isMember && (
        <Select
          value={selectedApartment}
          onChange={(key) => setApartmentId(key === null ? null : String(key))}
          isRequired
          isInvalid={showErrors && apartmentMissing}
        >
          <Label>{t("apartment")}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {apartments.map((a) => (
                <ListBox.Item key={a.id} id={a.id} textValue={a.number}>
                  {a.number}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
          <FieldError>{t("apartmentRequired")}</FieldError>
        </Select>
      )}

      {who === "owner" && (
        <Checkbox
          isSelected={makeRepresentative}
          onChange={setMakeRepresentative}
        >
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <Label>{t("makeRepresentative")}</Label>
          </Checkbox.Content>
        </Checkbox>
      )}

      {result && (
        <p
          role={result.status === "sent" ? "status" : "alert"}
          className={
            result.status === "sent"
              ? "rounded-lg bg-success-soft px-3 py-2 text-foreground"
              : "rounded-lg bg-warning-soft px-3 py-2 text-warning-soft-foreground"
          }
        >
          {result.status === "sent"
            ? t("sent", { email: result.email })
            : result.status === "already_member"
              ? t("alreadyMember")
              : t("error")}
        </p>
      )}

      <div>
        <Button type="submit" isPending={pending}>
          {t("send")}
        </Button>
      </div>
    </form>
  );
}
