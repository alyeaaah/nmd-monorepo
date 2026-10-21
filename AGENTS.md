# Project conventions

- Style frontend changes with Tailwind utility classes and the existing theme tokens. Avoid new handwritten CSS files, inline style objects, or hard-coded color values when an existing token applies. Use Tailwind classes through component `className` / `classNames` APIs for third-party component styling.
- Use the reusable `Button` exported by `@repo/ui` (`packages/ui/src/components/Button.tsx`) for application buttons. Do not import `Button` directly from `antd` or introduce standalone native button implementations in feature code. Use shared buttons for dialog footers and confirmation actions as well. Extend the shared component when a reusable capability is needed.
