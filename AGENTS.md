# Project conventions

- Style frontend changes with Tailwind utility classes and the existing theme tokens. Avoid new handwritten CSS files, inline style objects, or hard-coded color values when an existing token applies. Use Tailwind classes through component `className` / `classNames` APIs for third-party component styling.
- Use the reusable `Button` exported by `@repo/ui` (`packages/ui/src/components/Button.tsx`) for application buttons. Do not import `Button` directly from `antd` or introduce standalone native button implementations in feature code. Use shared buttons for dialog footers and confirmation actions as well. Extend the shared component when a reusable capability is needed.

- Use the typography design system defined in each app’s `tailwind.config` for all future frontend development: use the named `text-heading-*`, `text-body-*`, `text-caption`, and `text-overline` utilities and configured font families. Avoid arbitrary font sizes, handwritten font-size/line-height styles, and generic size utilities when a design-system token applies.
