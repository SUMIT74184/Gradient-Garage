import { redirect } from "next/navigation";
import { href } from "@/config/sections";

/** The section itself lives on the home page; item pages are /toolkit/<id>. */
export default function Page() {
  redirect(`/${href("library")}`);
}
