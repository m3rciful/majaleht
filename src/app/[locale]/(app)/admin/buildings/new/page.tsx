import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSystemAdmin } from "@/server/authz";
import { BuildingWizard } from "./building-wizard";

// Building wizard. System admins only; for anyone else the page does not
// exist. The server action checks the role again.
export default function NewBuildingPage() {
  return (
    <Suspense>
      <AdminOnly />
    </Suspense>
  );
}

async function AdminOnly() {
  if (!(await getSystemAdmin())) notFound();
  return <BuildingWizard />;
}
