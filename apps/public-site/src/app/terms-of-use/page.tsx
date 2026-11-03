import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms and Conditions | Dexa Nigeria",
  description: "Terms and conditions that apply when you access or use the Dexa in Nigeria website.",
};

const sections: LegalSection[] = [
  {
    id: "overview",
    title: "Overview",
    body: (
      <p>
        Welcome to the Dexa in Nigeria website (the “Website”). Please read these Terms and
        Conditions before accessing or using the Website. Dexa Group provides the Website subject to
        your compliance with these Terms and Conditions. By accessing or using the Website, you agree
        that you have read, understood and agree to be bound by these Terms and Conditions. If you do
        not agree to these Terms and Conditions, please do not access or use the Website. In this
        Website, the term “We” or “we” refers to Dexa Group (including all companies under the Dexa
        Group). “You” refers to each person accessing and/or using this Website.
      </p>
    ),
  },
  {
    id: "use-of-website",
    title: "Use of Website",
    body: (
      <>
        <p>
          All information, including but not limited to, documents, graphics, images, logos,
          designs, formats, programs, video, features, text, articles, infographics, or other
          material provided and/or published in the Website (the “Contents”) are the sole property
          of Dexa Group or the owner of the Content who legally grants rights to Dexa Group.
        </p>
        <p>
          Furthermore, Dexa Group is the owner of the copyright and/or intellectual property rights
          in the Website. Trademarks, logos, images, and characters used by us, whether or not
          published within the Website and whether registered or not registered, are under the name
          of or owned by Dexa Group or the relevant owner who legally grants license rights to Dexa
          Group, unless stipulated otherwise. Copyright is protected.
        </p>
        <p>You are allowed to use the Website and/or Content, provided that:</p>
        <ul className="m-0 grid list-disc gap-2 pl-6">
          <li>
            The copyright, trademark, other proprietary or intellectual property notice appears on
            all copies;
          </li>
          <li>
            Use of the Website and/or Content is for general knowledge, non-commercial or your
            personal use only;
          </li>
          <li>The Contents are not modified in any way; and</li>
          <li>
            No graphics, images or relevant material available from this Website are used separately
            from the accompanying text.
          </li>
        </ul>
        <p>
          Except as permitted above, no license, title or right in the Website and/or the Contents,
          whether express or implied, is granted to you as a result of your use of the Website
          and/or the Contents. Any other use, including but not limited to, reproduction,
          modification, duplication, distribution, transmission, republication, copying, sale, or
          re-displaying of the Content within the Website is strictly prohibited. Harassment in any
          way and form on this Website is strictly prohibited, including by e-mail or by the use of
          inappropriate or abusive language. You may not download, distribute, or publish content
          through the Website that is racial in nature, defamatory, insulting, indecent,
          threatening, invasive of privacy or publicity rights, rude, illegal, or inappropriate, or
          which has the potential to cause disputes, hostility, and so on.
        </p>
        <p>
          You assume full responsibility and all risk arising from use of the Website and/or the
          Content. Although we make reasonable efforts to ensure the accuracy and completeness of the
          Content within the Website, we are not responsible if the Content provided within the
          Website is inaccurate, incomplete or does not meet your needs. The Contents are presented
          “AS IS” and may include incompleteness, inaccuracies or typographical errors. Furthermore,
          we are entitled to make additions, deletions or modifications to the Contents, and to
          terminate, change, suspend or discontinue any aspect of the Website, including the
          availability of any features of the Website, at any time without prior notice.
        </p>
        <p>
          All comments, suggestions, graphics, ideas, and other information or material that you
          submit to us through this Website, except for personal information submitted by you in
          accordance with the{" "}
          <Link href="/privacy-notice" className={legalLinkClass}>
            Privacy Notice
          </Link>
          , will be considered non-confidential material and will become Dexa Group’s right for any
          commercial or non-commercial purposes, even if these Terms and Conditions are subsequently
          amended or terminated.
        </p>
      </>
    ),
  },
  {
    id: "hcp-portal",
    title: "HCP Portal",
    body: (
      <p>
        Professional content in the HCP portal is intended for verified healthcare professionals.
        Keep your sign-in details confidential and do not share professional content with the
        public. Do not submit false reports through the safety and contact forms.
      </p>
    ),
  },
  {
    id: "medical-information",
    title: "Medical Information",
    body: (
      <>
        <p>
          Dexa Group does not practice medicine or provide medical services of any kind, including on
          or through the Website. The Contents and/or other information contained on the Website are
          provided for informational purposes only and are not meant to be a substitute for advice,
          diagnosis or treatment provided by a qualified and licensed physician or other healthcare
          provider. If you experience certain symptoms and feel that you are suffering from a
          medical problem, you should never disregard or delay seeking medical advice from a
          physician or other qualified health professional concerning your medical condition.
        </p>
        <p>
          The Content and/or other information contained on the Website is intended to provide
          nutritional and health information in general. Please consult a doctor if you have any
          other health questions or concerns about the reaction to a product. You may not use the
          Content and/or other information contained on the Website as a diagnosis or treatment
          solution for your health problems or medical condition.
        </p>
      </>
    ),
  },
  {
    id: "products",
    title: "Products",
    body: (
      <p>
        Please note that product names, descriptions, and labeling are intended for Indonesia origin.
        Products may not be available in all countries or may be available under a different name,
        in different strengths, or for different indications. Some products are available only by
        prescription through your local healthcare professional. By accessing and/or using the
        Website, you assume your own responsibility and risk to comply with local laws and
        regulations.
      </p>
    ),
  },
  {
    id: "links",
    title: "Links",
    body: (
      <p>
        The Website may contain links to websites operated by third parties. These links are
        provided for your convenience only. Dexa Group has no control over, and is not responsible
        for, the content, availability or privacy practices of those websites. Accessing any linked
        website is at your own risk and subject to that website’s own terms and conditions.
      </p>
    ),
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of Liability",
    body: (
      <p>
        To the extent permitted by the prevailing laws and regulations, Dexa Group makes no
        representations or warranties with respect to the Contents and/or the Website. Under no
        circumstances shall Dexa Group be responsible for any loss, including but not limited to,
        direct damages, indirect damages, special damages (including loss of profit), consequential
        or incidental damages arising from or in connection with the existence of, access to and/or
        use of the Website and/or Content by you, regardless of whether Dexa Group has been advised
        of the possibility of such damages.
      </p>
    ),
  },
  {
    id: "privacy-policy",
    title: "Privacy Policy",
    body: (
      <p>
        These Terms and Conditions also refer to our{" "}
        <Link href="/privacy-notice" className={legalLinkClass}>
          Privacy Notice
        </Link>
        . By accessing or using the Website, you agree to and accept the practices described in the
        Privacy Notice.
      </p>
    ),
  },
  {
    id: "governing-law",
    title: "Governing Law",
    body: (
      <p>
        These Terms and Conditions and the Website are governed by the laws of the Republic of
        Indonesia, without regard to principles of conflicts of law.
      </p>
    ),
  },
  {
    id: "further-information",
    title: "Further Information",
    body: (
      <p>
        We may change these Terms and Conditions from time to time by posting the updated version on
        the Website. We encourage you to visit frequently to stay informed. For any other information
        or further inquiry, please e-mail{" "}
        <a href="mailto:info@dexagroup.com" className={legalLinkClass}>
          info@dexagroup.com
        </a>{" "}
        or use the{" "}
        <Link href="/contact" className={legalLinkClass}>
          contact form
        </Link>
        .
      </p>
    ),
  },
];

export default function TermsOfUsePage() {
  return (
    <LegalPage
      slug="terms-of-use"
      title="Terms and Conditions"
      intro="Terms and conditions that apply when you access or use the Dexa in Nigeria website."
      sections={sections}
    />
  );
}
