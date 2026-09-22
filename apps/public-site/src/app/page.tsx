import { HomeHero } from "./home-hero";

// Server Component by default: data fetching for SEO-critical content
// happens here at request/build time, not client-side.
async function getHeroCopy() {
  return {
    heading: "Ship faster with a shared design system",
    body:
      "This page is server-rendered by Next.js for SEO, while sharing the exact same Ant Design theme and UI components as the internal dashboard."
  };
}

export default async function HomePage() {
  const { heading, body } = await getHeroCopy();

  return <HomeHero heading={heading} body={body} />;
}
