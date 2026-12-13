import { redirect } from "next/navigation";

export default function CyberFraudRedirectPage() {
  redirect("/?tab=voice");
}
