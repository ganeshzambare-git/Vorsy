import { redirect } from "next/navigation";

export default function ClientRootRedirectPage() {
  redirect("/client/dashboard");
}
