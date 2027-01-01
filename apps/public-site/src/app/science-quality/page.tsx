import { permanentRedirect } from "next/navigation";

export default function LegacySciencePage() {
  permanentRedirect("/about/editorial");
}
