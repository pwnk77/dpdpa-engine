import { redirect } from "next/navigation";

// Results are now recorded one subject at a time on /assess.
export default function Testing() {
  redirect("/assess");
}
