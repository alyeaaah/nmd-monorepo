# RichTextEditor (apps/internal-dashboard)

- Component: `apps/internal-dashboard/src/components/RichTextEditor.tsx`
- Uses **react-quill-new** (not `react-quill`), the maintained React 18 fork that
  fixes the StrictMode double-mount bug (dashboard mounts under React.StrictMode in
  `main.tsx`). Import: `import ReactQuill from "react-quill-new"` and
  `import "react-quill-new/dist/quill.snow.css"`.
- Prop contract (must stay stable for `NewsForm.tsx` news article form):
  `{ value?, disabled?, placeholder?, minHeight?, onBlur?, onChange }`.
- Toolbar: a custom DOM container (`#rich-text-editor-toolbar`) holds Quill's
  default buttons (ql-header/ql-bold/ql-italic/ql-list/ql-clean) plus antd-icon
  custom controls (Link/Image/Table) that open antd Modals. Quill's own rendered
  toolbar is hidden via CSS (`.ql-toolbar.ql-snow:not(.rich-text-toolbar)`).
- Styling overrides live in `apps/internal-dashboard/src/index.css` (`.rich-text-toolbar`
  / `.rich-text-editor-content` blocks). Snow CSS is imported inside the component
  module so it loads after index.css and the overrides (later in cascade) win.
- `minHeight` is passed as the CSS var `--rte-min-height` on the ReactQuill wrapper.
- Verification: `tsc --noEmit` and `vite build` both pass. A live browser screenshot
  was NOT taken because the dashboard requires auth (Supabase-backed login) that is
  unreachable in this environment.
