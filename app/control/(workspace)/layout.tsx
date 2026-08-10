import AdminShell from "../admin-shell";
import { requireControlAdmin } from "../control-access";

export const dynamic = "force-dynamic";

export default async function ControlWorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const admin = await requireControlAdmin();
  return <AdminShell admin={admin}>{children}</AdminShell>;
}
