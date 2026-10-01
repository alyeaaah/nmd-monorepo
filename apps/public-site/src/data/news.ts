export type NewsCategory = "Healthcare Delivery" | "Clinical Science" | "Community Impact";

export type NewsArticle = {
  slug: string;
  tag: NewsCategory;
  date: string;
  title: string;
  excerpt: string;
  author: string;
  heroLabel: string;
  body: {
    lead: string;
    paragraphs: string[];
    sections: Array<{
      title: string;
      imageLabel: string;
      paragraphs: string[];
    }>;
  };
};

export const newsArticles: NewsArticle[] = [
  {
    slug: "expanding-access-critical-medicines-rural-nigeria",
    tag: "Healthcare Delivery",
    date: "Oct 12, 2025",
    title: "Expanding Access to Critical Medicines in Rural Nigeria",
    excerpt:
      "How new supply chain initiatives are bridging the gap and delivering verified, temperature-stable pharmaceuticals to remote clinics.",
    author: "Dr. Columbus",
    heroLabel: "Healthcare facility image placeholder",
    body: {
      lead:
        "Strengthening local health systems and medicine supply chains can help bring essential treatment closer to communities that need it most.",
      paragraphs: [
        "For many communities across rural Nigeria, access to healthcare depends on more than having a clinic nearby. Essential medicines must also be available, affordable, safe, and delivered reliably to the health facilities where patients receive care.",
        "Yet medicine access can be challenging in remote and underserved areas. Supply-chain disruptions, transportation difficulties, limited storage infrastructure, workforce shortages, and the high cost of medicines can all affect whether essential treatments are available when patients need them."
      ],
      sections: [
        {
          title: "Bringing Medicines Closer to Communities",
          imageLabel: "Pharmacy consultation image placeholder",
          paragraphs: [
            "Primary healthcare facilities play a critical role in connecting rural communities with essential health services. However, a health facility can only provide effective care when the medicines and health products required for treatment are consistently available.",
            "In hard-to-reach communities, community health workers can also extend the reach of primary care. Previous programmes in Nigeria have demonstrated how trained community health workers, supported with appropriate medicines and supervision, can help provide treatment for conditions such as malaria, pneumonia, and diarrhoea closer to where people live.",
            "This approach highlights an important principle: improving medicine access is not simply about increasing the quantity of medicines available. It requires a health system capable of moving the right products to the right places at the right time."
          ]
        }
      ]
    }
  },
  {
    slug: "dexa-group-announces-new-bioequivalence-studies",
    tag: "Clinical Science",
    date: "Sep 28, 2025",
    title: "Dexa Group Announces New Bioequivalence Studies",
    excerpt:
      "Our latest research verified by local regulatory bodies ensures the highest therapeutic standards for affordable essential treatments.",
    author: "Medical Affairs",
    heroLabel: "Clinical research image placeholder",
    body: {
      lead:
        "Bioequivalence research supports confidence in consistent product performance and responsible access to essential medicines.",
      paragraphs: [
        "Clinical science continues to guide the way Dexa Group develops, verifies, and communicates information about medicines distributed across international markets.",
        "Bioequivalence studies compare product performance against accepted scientific standards, helping regulators and healthcare professionals evaluate quality and consistency."
      ],
      sections: [
        {
          title: "Evidence That Supports Product Confidence",
          imageLabel: "Laboratory research image placeholder",
          paragraphs: [
            "Each study is reviewed within the relevant regulatory framework before information is used in market communications.",
            "For healthcare professionals, verified product data supports informed decision-making and responsible patient care."
          ]
        }
      ]
    }
  },
  {
    slug: "empowering-pharmacists-through-digital-training",
    tag: "Community Impact",
    date: "Sep 15, 2025",
    title: "Empowering Pharmacists Through Digital Training",
    excerpt:
      "A look into our new interactive mobile platform providing verified pharmacological education and guidance directly to local chemists.",
    author: "Community Team",
    heroLabel: "Pharmacy training image placeholder",
    body: {
      lead:
        "Digital learning can help pharmacists and pharmacy teams access current product and safety information wherever they work.",
      paragraphs: [
        "Pharmacists are often the first healthcare touchpoint for people seeking medicine information. Supporting them with verified educational resources can improve the quality of conversations around medicine use.",
        "Interactive digital training modules can make product, storage, and safety guidance easier to access across different practice settings."
      ],
      sections: [
        {
          title: "Practical Learning for Everyday Pharmacy Work",
          imageLabel: "Pharmacy education image placeholder",
          paragraphs: [
            "Training content is structured around real practice needs, including product identification, storage considerations, and responsible communication.",
            "The goal is to support better information flow between manufacturers, healthcare professionals, and the communities they serve."
          ]
        }
      ]
    }
  }
];

export const newsList = [...newsArticles, ...newsArticles.map((article) => ({
  ...article,
  slug: `${article.slug}-update`,
  date: article.date
}))];

export function newsHref(article: Pick<NewsArticle, "slug">) {
  return `/news/${article.slug}`;
}

export function getNewsArticle(slug: string) {
  return newsList.find((article) => article.slug === slug);
}
