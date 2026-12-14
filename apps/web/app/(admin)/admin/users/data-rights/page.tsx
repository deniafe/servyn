import "server-only";
import { redirect } from "next/navigation";

// /admin/users/data-rights → canonical is /admin/data-rights
export default function AdminUsersDataRightsRedirect() {
  redirect("/admin/data-rights");
}
