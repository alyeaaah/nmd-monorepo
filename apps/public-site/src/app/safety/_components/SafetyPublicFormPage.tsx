import { SiteFooter } from "@/components/landing/SiteFooter";

type SafetyField = {
  label: string;
  placeholder: string;
  wide?: boolean;
  textarea?: boolean;
};

type SafetyPublicFormPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  tone: "brand" | "navy";
  fields: SafetyField[];
};

const toneStyles = {
  brand: {
    hero: "bg-brand-800",
    icon: "text-brand-800",
    button: "ds-btn-primary"
  },
  navy: {
    hero: "bg-navy-500",
    icon: "text-navy-500",
    button: "ds-btn-navy"
  }
};

export function SafetyPublicFormPage({ eyebrow, title, description, tone, fields }: SafetyPublicFormPageProps) {
  const styles = toneStyles[tone];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#f4f8fc] text-[#17304d]">
      <section className={`${styles.hero} text-white`}>
        <div className="mx-auto max-w-[1540px] px-6 py-16 md:px-16 lg:px-24">
          <div className="mb-5 flex items-center gap-4">
            <span className={`grid h-9 w-9 place-items-center rounded-full bg-white/80 ${styles.icon}`}>!</span>
            <span className="h-px w-8 bg-white/60" />
            <p className="ds-overline text-white/85">{eyebrow}</p>
          </div>
          <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-normal md:text-[40px]">{title}</h1>
          <p className="mt-3 max-w-[1100px] text-base font-medium text-white/90">{description}</p>
        </div>
      </section>

      <section className="mx-auto max-w-[1540px] px-6 py-10 md:px-16 lg:px-24">
        <div className="mx-auto mb-6 flex max-w-[840px] items-start gap-3 rounded-lg bg-[#fde9e7] px-5 py-4 text-sm font-semibold leading-5 text-[#c34a43]">
          <span className="mt-0.5">!</span>
          <p>
            This website is not an emergency service. If you or someone else needs urgent medical attention, contact a
            qualified healthcare professional or your nearest hospital immediately.
          </p>
        </div>

        <form className="mx-auto max-w-[840px] rounded-lg border border-[#dbe3ec] bg-white p-7 shadow-[0_10px_24px_rgba(13,27,47,0.06)]">
          <label className="mb-5 block">
            <span className="mb-2 block text-sm font-semibold text-[#31445a]">Who is reporting?</span>
            <select className="h-11 w-full rounded-lg border border-[#dbe3ec] bg-white px-3 text-sm text-[#9aa7b7] outline-none focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626]">
              <option>Select an option</option>
              <option>Patient</option>
              <option>Caregiver</option>
              <option>Healthcare professional</option>
            </select>
          </label>

          <div className="grid gap-5 md:grid-cols-2">
            {fields.map((field) => (
              <label className={field.wide ? "block md:col-span-2" : "block"} key={field.label}>
                <span className="mb-2 block text-sm font-semibold text-[#31445a]">{field.label}</span>
                {field.textarea ? (
                  <textarea
                    className="min-h-[128px] w-full resize-y rounded-lg border border-[#dbe3ec] px-3 py-3 text-sm outline-none placeholder:text-[#b8c2ce] focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626]"
                    placeholder={field.placeholder}
                  />
                ) : (
                  <input
                    className="h-11 w-full rounded-lg border border-[#dbe3ec] px-3 text-sm outline-none placeholder:text-[#b8c2ce] focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626]"
                    placeholder={field.placeholder}
                  />
                )}
              </label>
            ))}
          </div>

          <label className="mt-5 flex items-start gap-3 text-xs font-medium leading-5 text-[#75849a]">
            <input className="mt-1 h-4 w-4 rounded border-[#9aa7b7]" type="checkbox" />
            I consent to Dexa in Nigeria processing this information for review of this report, in accordance with the
            privacy notice.
          </label>

          <button className={`ds-btn ds-btn-md mt-6 w-full ${styles.button}`} type="submit">
            Submit
          </button>
        </form>
      </section>
      <SiteFooter />
    </div>
  );
}
