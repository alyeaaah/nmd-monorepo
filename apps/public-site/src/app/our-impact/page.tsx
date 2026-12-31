import { permanentRedirect } from "next/navigation";

export default function LegacyPurposePage() {
  permanentRedirect("/about");
}
