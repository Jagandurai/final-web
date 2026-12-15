import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Shell from "@/src/components/admin/Shell";
import { staffFromToken } from "@/src/server/auth/guards";
import { SESSION_COOKIE } from "@/src/server/auth/session";

export const dynamic = "force-dynamic";

/** Server-side gate: nothing in the panel renders without an active staff session. */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const staff = await staffFromToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (staff.status !== 200) redirect(staff.status === 403 ? "/admin/login?denied=1" : "/admin/login");
  return (
    <Shell email={staff.email} role={staff.role}>
      {children}
    </Shell>
  );
}
