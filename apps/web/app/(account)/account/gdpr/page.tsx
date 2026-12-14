import { redirect } from "next/navigation";

export default function AccountGdprRedirect(): never {
  redirect("/account/data-export");
}
