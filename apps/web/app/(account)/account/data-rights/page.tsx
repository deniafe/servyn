import { redirect } from "next/navigation";

export default function AccountDataRightsRedirect(): never {
  redirect("/account/data-export");
}
