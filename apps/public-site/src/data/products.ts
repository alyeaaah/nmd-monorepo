export type ProductCategory = "Branded Generic" | "Integrative Modern Natural Medicine";
export type ProductForm = "Tablet" | "Syrup" | "Capsule";

export type ProductDosage = {
  title: string;
  body: string;
};

export type ProductWarning = {
  title: string;
  status: "Consult Your Doctor" | "Not Recommended";
  body: string;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  form: ProductForm;
  indication: string;
  composition: string[];
  package: string;
  atcClassification: string;
  dosages: ProductDosage[];
  warnings: ProductWarning[];
};

export const products: Product[] = [
  {
    id: "1",
    slug: "boska",
    name: "Boska",
    category: "Branded Generic",
    form: "Tablet",
    indication:
      "For effective and fast relief of headache, migraine and other pain associated with rheumatic, muscle pain, toothache and sinusitis.",
    composition: ["Paracetamol 500 mg", "Caffeine 30 mg"],
    package: "2 strips of 10 tablets",
    atcClassification: "N02B",
    dosages: [
      { title: "0 to 12 Years Old", body: "Not for use in children under 12 years." },
      { title: "18 Years Old and Above", body: "1-2 tablets every 4-6 hours while symptoms persist." },
      { title: "Other Details", body: "Do not exceed 8 tablets in 24 hours. If symptoms persist after 3 days, consult your physician." }
    ],
    warnings: [
      { title: "Alcohol", status: "Consult Your Doctor", body: "Safety of this item for use with alcohol has not been established. Please consult your doctor." },
      { title: "Machinery", status: "Consult Your Doctor", body: "Safety of this item for use while operating heavy machinery has not been established. Please consult your doctor." },
      { title: "Pregnancy", status: "Not Recommended", body: "This item is not safe for use during pregnancy." },
      { title: "Lactation", status: "Not Recommended", body: "This item is not safe for use during lactation." }
    ]
  },
  {
    id: "2",
    slug: "herbacough-100-ml",
    name: "Herbacough 100 ml",
    category: "Integrative Modern Natural Medicine",
    form: "Syrup",
    indication: "Helps relieve cough and soothe throat discomfort.",
    composition: ["Natural herbal extract blend"],
    package: "Bottle 100 ml",
    atcClassification: "R05X",
    dosages: [
      { title: "Children", body: "Use according to label direction or healthcare professional advice." },
      { title: "Adults", body: "Use according to label direction or healthcare professional advice." }
    ],
    warnings: [
      { title: "Pregnancy", status: "Consult Your Doctor", body: "Consult a healthcare professional before use during pregnancy." },
      { title: "Allergy", status: "Consult Your Doctor", body: "Do not use if allergic to any listed ingredient." }
    ]
  },
  {
    id: "3",
    slug: "herbacough-stick-pack",
    name: "Herbacough Stick Pack",
    category: "Integrative Modern Natural Medicine",
    form: "Syrup",
    indication: "Helps relieve cough symptoms in a convenient single-use pack.",
    composition: ["Natural herbal extract blend"],
    package: "Stick pack sachets",
    atcClassification: "R05X",
    dosages: [
      { title: "Adults", body: "Use according to label direction or healthcare professional advice." }
    ],
    warnings: [
      { title: "Allergy", status: "Consult Your Doctor", body: "Do not use if allergic to any listed ingredient." }
    ]
  },
  {
    id: "4",
    slug: "konos-1x4-tablet",
    name: "Konos (1x4 Tablet)",
    category: "Branded Generic",
    form: "Tablet",
    indication: "Product information is available on approved label and packaging.",
    composition: ["Refer to approved label"],
    package: "1 strip of 4 tablets",
    atcClassification: "R05",
    dosages: [
      { title: "Adults", body: "Use according to package insert or healthcare professional advice." }
    ],
    warnings: [
      { title: "Pregnancy", status: "Consult Your Doctor", body: "Consult your doctor before use." }
    ]
  },
  {
    id: "5",
    slug: "konos-25x4-tablet",
    name: "Konos (25x4 Tablet)",
    category: "Branded Generic",
    form: "Tablet",
    indication: "Product information is available on approved label and packaging.",
    composition: ["Refer to approved label"],
    package: "25 strips of 4 tablets",
    atcClassification: "R05",
    dosages: [
      { title: "Adults", body: "Use according to package insert or healthcare professional advice." }
    ],
    warnings: [
      { title: "Pregnancy", status: "Consult Your Doctor", body: "Consult your doctor before use." }
    ]
  },
  {
    id: "6",
    slug: "stimuno-100-ml",
    name: "Stimuno 100 ml",
    category: "Integrative Modern Natural Medicine",
    form: "Syrup",
    indication: "Helps support immune system function.",
    composition: ["Phyllanthus niruri extract"],
    package: "Bottle 100 ml",
    atcClassification: "A13A",
    dosages: [
      { title: "Children", body: "Use according to label direction or healthcare professional advice." },
      { title: "Adults", body: "Use according to label direction or healthcare professional advice." }
    ],
    warnings: [
      { title: "Autoimmune Condition", status: "Consult Your Doctor", body: "Consult your doctor before use if you have an autoimmune condition." }
    ]
  },
  {
    id: "7",
    slug: "stimuno-forte-3x10-capsules",
    name: "Stimuno Forte (3x10 Capsules)",
    category: "Integrative Modern Natural Medicine",
    form: "Capsule",
    indication: "Helps support immune system function.",
    composition: ["Phyllanthus niruri extract"],
    package: "3 strips of 10 capsules",
    atcClassification: "A13A",
    dosages: [
      { title: "Adults", body: "Use according to label direction or healthcare professional advice." }
    ],
    warnings: [
      { title: "Pregnancy", status: "Consult Your Doctor", body: "Consult your doctor before use." }
    ]
  }
];

export function productHref(product: Pick<Product, "id" | "slug">) {
  return `/products/${product.id}?name=${product.slug}`;
}

export function getProductById(id: string) {
  return products.find((product) => product.id === id);
}
