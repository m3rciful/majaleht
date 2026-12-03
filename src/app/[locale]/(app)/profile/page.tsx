import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { ProfileDetails } from "./profile-details";
import { SignOutButton } from "./sign-out-button";

export default function ProfilePage() {
  const t = useTranslations("Profile");
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {/* Per-user data streams in; the switchers are static */}
      <Suspense fallback={<DetailsSkeleton />}>
        <ProfileDetails />
      </Suspense>
      <LanguageSwitcher />
      <ThemeSwitcher />
      <div>
        <SignOutButton />
      </div>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      <Skeleton className="h-5 w-48 rounded-md" />
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="mt-4 h-16 w-full rounded-xl" />
    </div>
  );
}
