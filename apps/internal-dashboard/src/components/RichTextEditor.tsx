import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from "react";
import ReactQuill, { Quill } from "react-quill-new";
import { Input, Modal } from "antd";
import "react-quill-new/dist/quill.snow.css";

type RichTextEditorProps = {
  value?: string | null;
  disabled?: boolean;
  placeholder?: string;
  minHeight?: number;
  onBlur?: () => void;
  onChange: (value: string) => void;
};

type QuillInstance = InstanceType<typeof ReactQuill.Quill>;

export type RichTextEditorRef = {
  getEditor: () => QuillInstance | null;
};

// Quill core ships no "table" toolbar icon, so register one for our custom handler.
const tableIcon = `<svg viewBox="0 0 18 18"><rect class="ql-fill" x="1" y="2" width="16" height="14" rx="1"></rect><line class="ql-stroke" x1="1" y1="7" x2="17" y2="7"></line><line class="ql-stroke" x1="1" y1="12" x2="17" y2="12"></line><line class="ql-stroke" x1="6" y1="2" x2="6" y2="16"></line><line class="ql-stroke" x1="12" y1="2" x2="12" y2="16"></line></svg>`;
try {
  const icons = Quill.import("ui/icons") as Record<string, string>;
  if (!icons.table) icons.table = tableIcon;
} catch {
  /* Quill registry not ready at module load — harmless */
}

function RichTextEditorComponent(
  {
    value,
    disabled = false,
    placeholder = "Write content here",
    minHeight = 210,
    onBlur,
    onChange,
  }: RichTextEditorProps,
  ref: React.Ref<RichTextEditorRef>,
) {
  const quillRef = useRef<ReactQuill | null>(null);
  const savedSelectionRef = useRef<{ index: number; length: number } | null>(
    null,
  );

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageValue, setImageValue] = useState("");

  const getQuill = useCallback((): QuillInstance | null => {
    return quillRef.current?.getEditor() ?? null;
  }, []);

  const saveSelection = useCallback(() => {
    const quill = getQuill();
    if (!quill) return;
    savedSelectionRef.current = quill.getSelection() ?? { index: 0, length: 0 };
  }, [getQuill]);

  const restoreSelection = useCallback(() => {
    const quill = getQuill();
    const selection = savedSelectionRef.current;
    if (!quill || !selection) return;
    quill.focus();
    quill.setSelection(selection.index, selection.length);
  }, [getQuill]);

  // Quill's onChange hands us the editor's semantic HTML. Forward exactly that —
  // NOT quill.root.innerHTML. Reading innerHTML here caused spaces/newlines to be
  // dropped because the controlled value Quill compared against drifted from its
  // own internal DOM, triggering a re-conversion that reset the selection.
  const handleChange = useCallback(
    (html: string) => {
      onChange(html);
    },
    [onChange],
  );

  const insertLink = useCallback(() => {
    const url = linkValue.trim();
    setLinkModalOpen(false);
    if (!url) return;
    restoreSelection();
    const quill = getQuill();
    if (quill) quill.format("link", url);
    setLinkValue("");
  }, [getQuill, linkValue, restoreSelection]);

  const insertImage = useCallback(() => {
    const url = imageValue.trim();
    setImageModalOpen(false);
    if (!url) return;
    restoreSelection();
    const quill = getQuill();
    if (quill) {
      const selection =
        quill.getSelection() ?? { index: quill.getLength(), length: 0 };
      quill.insertText(selection.index, "\n", "image", url);
    }
    setImageValue("");
  }, [getQuill, imageValue, restoreSelection]);

  const insertTable = useCallback(() => {
    const quill = getQuill();
    if (!quill) return;
    const selection =
      quill.getSelection() ?? { index: quill.getLength(), length: 0 };
    const tableHtml =
      '<table><tbody><tr><td>Column 1</td><td>Column 2</td></tr><tr><td><br></td><td><br></td></tr></tbody></table>';
    quill.clipboard.dangerouslyPasteHTML(selection.index, tableHtml);
    quill.setSelection(selection.index + 1, 0);
    restoreSelection();
  }, [getQuill, restoreSelection]);

  const openLinkModal = useCallback(() => {
    if (disabled) return;
    saveSelection();
    setLinkValue("");
    setLinkModalOpen(true);
  }, [disabled, saveSelection]);

  const openImageModal = useCallback(() => {
    if (disabled) return;
    saveSelection();
    setImageValue("");
    setImageModalOpen(true);
  }, [disabled, saveSelection]);

  // Use Quill's native toolbar (array + handlers) instead of an external DOM
  // container. External containers are the main source of "formatting buttons
  // don't apply" issues because Quill can't reliably bind them after a
  // StrictMode remount.
  const modules = useMemo(
    () => ({
      toolbar: {
        container: [
          [{ header: [2, 3, false] }],
          ["bold", "italic"],
          [{ list: "ordered" }, { list: "bullet" }],
          ["link", "image", "table"],
          ["clean"],
        ],
        handlers: {
          link: openLinkModal,
          image: openImageModal,
          table: insertTable,
        },
      },
    }),
    [openLinkModal, openImageModal, insertTable],
  );

  useImperativeHandle(
    ref,
    () => ({ getEditor: getQuill }),
    [getQuill],
  );

  return (
    <div
      className={`rounded-xl border bg-white ${disabled ? "border-[#e5e7eb] bg-[#f8fafc]" : "border-[#d9e2ea]"
        }`}
    >
      <ReactQuill
        ref={quillRef}
        theme="snow"
        value={value ?? ""}
        readOnly={disabled}
        placeholder={placeholder}
        modules={modules}
        onChange={handleChange}
        onBlur={() => {
          onBlur?.();
        }}
        className="rich-text-editor-content text-[12px] leading-6 text-[#1f2937] outline-none disabled:cursor-not-allowed"
        style={{ ["--rte-min-height" as string]: `${minHeight}px` } as React.CSSProperties}
      />

      <Modal
        title="Insert Link"
        open={linkModalOpen}
        onOk={insertLink}
        onCancel={() => setLinkModalOpen(false)}
        okText="Insert"
        destroyOnClose
      >
        <Input
          autoFocus
          placeholder="https://example.com"
          value={linkValue}
          onChange={(event) => setLinkValue(event.target.value)}
          onPressEnter={insertLink}
        />
      </Modal>

      <Modal
        title="Insert Image"
        open={imageModalOpen}
        onOk={insertImage}
        onCancel={() => setImageModalOpen(false)}
        okText="Insert"
        destroyOnClose
      >
        <Input
          autoFocus
          placeholder="https://example.com/image.png"
          value={imageValue}
          onChange={(event) => setImageValue(event.target.value)}
          onPressEnter={insertImage}
        />
      </Modal>
    </div>
  );
}

export const RichTextEditor = forwardRef<RichTextEditorRef, RichTextEditorProps>(
  RichTextEditorComponent,
);
