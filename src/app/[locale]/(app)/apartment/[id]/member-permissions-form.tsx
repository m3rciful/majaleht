"use client";

import { Button, Checkbox, CheckboxGroup, Label } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import type { MemberPermission } from "@/db/schema/enums";
import { permissionKey } from "@/lib/permissions";
import { updateMemberPermissionsAction } from "@/server/actions/apartment-members";

/**
 * A resident's permissions: checkboxes for what the user may give; building
 * defaults and grants the user cannot change are listed as text.
 */
export function MemberPermissionsForm({
  member,
  defaults,
  grantable,
}: {
  member: { id: string; name: string; permissions: MemberPermission[] };
  defaults: MemberPermission[];
  grantable: MemberPermission[];
}) {
  const t = useTranslations("Apartment");
  const permissionName = useTranslations("Permissions");
  const name = (p: MemberPermission) => permissionName(permissionKey(p));
  const editable = grantable.filter((p) => !defaults.includes(p));
  const kept = member.permissions.filter(
    (p) => !editable.includes(p) && !defaults.includes(p),
  );
  const [selected, setSelected] = useState<string[]>(
    member.permissions.filter((p) => editable.includes(p)),
  );
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function save() {
    setSaved(false);
    startTransition(async () => {
      // The action keeps what this user cannot change
      await updateMemberPermissionsAction(member.id, selected);
      setSaved(true);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {defaults.length > 0 && (
        <p className="text-sm text-muted">
          {t("defaults", { list: defaults.map(name).join(", ") })}
        </p>
      )}
      {kept.length > 0 && (
        <p className="text-sm text-muted">
          {t("kept", { list: kept.map(name).join(", ") })}
        </p>
      )}
      {editable.length > 0 && (
        <>
          <CheckboxGroup
            value={selected}
            onChange={(v) => {
              setSelected(v);
              setSaved(false);
            }}
          >
            <Label>{t("permissionsLabel", { name: member.name })}</Label>
            {editable.map((p) => (
              <Checkbox key={p} value={p}>
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  <Label>{name(p)}</Label>
                </Checkbox.Content>
              </Checkbox>
            ))}
          </CheckboxGroup>
          <div className="flex items-center gap-3">
            <Button variant="secondary" isPending={pending} onPress={save}>
              {t("savePermissions")}
            </Button>
            {saved && (
              <p role="status" className="text-sm">
                {t("saved")}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
