"use client";

import { AlertDialog, Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

/**
 * A button that asks before it runs `action` (a server action that refreshes
 * the page). `label` names the button for screen readers, e.g. with a name.
 */
export function ConfirmButton({
  children,
  label,
  heading,
  body,
  confirm,
  action,
}: {
  children: React.ReactNode;
  label?: string;
  heading: string;
  body: string;
  confirm: string;
  action: () => Promise<void>;
}) {
  const t = useTranslations("Common");
  const [isOpen, setIsOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        // Not isPending: the row usually goes away, and React Aria's pending
        // announcement would point at a removed element
        isDisabled={pending}
        aria-label={label}
        onPress={() => setIsOpen(true)}
      >
        {children}
      </Button>
      <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={setIsOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[400px]">
            <AlertDialog.Header>
              <AlertDialog.Heading>{heading}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>{body}</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary">
                {t("cancel")}
              </Button>
              {/* Not slot="close": on touch the dialog would close before the press */}
              <Button
                variant="danger"
                onPress={() => {
                  setIsOpen(false);
                  startTransition(action);
                }}
              >
                {confirm}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
