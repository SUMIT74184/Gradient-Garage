import { redirect } from "next/navigation";
import { href } from "@/config/sections";

/** The section itself lives on the home page; item pages are /checkpoints/<id>. */
export default function Page() {
  redirect(`/${href("model")}`);
}
