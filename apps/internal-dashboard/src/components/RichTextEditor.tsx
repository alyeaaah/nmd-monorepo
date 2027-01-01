import { Button } from "@repo/ui/button";
import {
  BoldOutlined,
  ItalicOutlined,
  LinkOutlined,
  OrderedListOutlined,
  PictureOutlined,
  RedoOutlined,
  TableOutlined,
  UndoOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import {
  Dropdown,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Tooltip,
  Typography,
} from "antd";
import type { MenuProps } from "antd";
import type { ReactNode } from "react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactQuill, { Quill } from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";

// Heading blot that adds a `text-heading-N` class so stored HTML carries the
// styling hook chosen from the toolbar (Heading 1/2/3 => text-heading-1/2/3).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const QuillHeader = Quill.import("formats/header") as any;

class HeadingBlot extends QuillHeader {
  static create(value: string | number | boolean) {
    const node = super.create(value) as HTMLElement;
    if (typeof value === "number") {
      node.classList.add(`text-heading-${value}`);
    }
    return node;
  }
}

Quill.register("formats/header", HeadingBlot, true);
import {
  toUploadImageError,
  uploadProductImage,
  validateImageFile,
  type UploadImageError,
} from "../hooks/media";
import { MediaPicker } from "./media/MediaPicker";
import { FileUploadDropzone } from "./upload/FileUploadDropzone";

const GENERAL_DESCRIPTION_FORMATS = ["bold", "italic", "underline", "list", "link", "blockquote"];

type RichTextEditorProps = {
  value?: string | null;
  disabled?: boolean;
  imageUploadDisabled?: boolean;
  enableMediaPicker?: boolean;
  /** General catalog uses only the formatting retained by its server sanitizer. */
  generalDescription?: boolean;
  uploadImage?: typeof uploadProductImage;
  placeholder?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  minHeight?: number;
  onBlur?: () => void;
  onChange: (value: string) => void;
};

type LinkFormValues = {
  label: string;
  url: string;
};

type TableFormValues = {
  rows: number;
  columns: number;
};

type EditorRange = {
  index: number;
  length: number;
};

type PendingImageUpload = {
  file: File;
  objectUrl: string;
  status: "uploading" | "error";
  progress: number;
  error: UploadImageError | null;
};

type QuillInstance = InstanceType<typeof ReactQuill.Quill>;

export type RichTextEditorRef = {
  getEditor: () => QuillInstance | null;
};

const { Text } = Typography;

const headingItems: MenuProps["items"] = [
  { key: "1", label: "Heading 1" },
  { key: "2", label: "Heading 2" },
  { key: "3", label: "Heading 3" },
  { key: "4", label: "Heading 4" },
  { key: "normal", label: "Normal" },
];

function buildTableHtml(rows: number, columns: number) {
  const cells = Array.from({ length: columns }, () => "<td><br></td>").join("");
  const body = Array.from({ length: rows }, () => `<tr>${cells}</tr>`).join("");

  return `<table><tbody>${body}</tbody></table><p><br></p>`;
}

function findClosestCell(node: Node | null) {
  let current = node;

  while (current) {
    if (
      current instanceof HTMLElement &&
      (current.tagName === "TD" || current.tagName === "TH")
    ) {
      return current as HTMLTableCellElement;
    }
    current = current.parentNode;
  }

  return null;
}

function cloneEmptyCell(cell: HTMLTableCellElement) {
  const clone = cell.cloneNode(false) as HTMLTableCellElement;
  clone.innerHTML = "<br>";
  return clone;
}

function isConnectedTableCell(
  cell: HTMLTableCellElement | null,
): cell is HTMLTableCellElement {
  return Boolean(cell?.isConnected && cell.closest("table"));
}

function RichTextEditorComponent(
  {
    value,
    disabled = false,
    imageUploadDisabled = false,
    enableMediaPicker = false,
    generalDescription = false,
    uploadImage = uploadProductImage,
    placeholder = "Write content here",
    ariaLabel,
    ariaInvalid,
    ariaDescribedBy,
    minHeight = 210,
    onBlur,
    onChange,
  }: RichTextEditorProps,
  ref: React.Ref<RichTextEditorRef>,
) {
  const quillRef = useRef<ReactQuill | null>(null);
  const savedSelectionRef = useRef<EditorRange | null>(null);
  const currentTableCellRef = useRef<HTMLTableCellElement | null>(null);
  const pendingImageUploadRef = useRef<PendingImageUpload | null>(null);
  const imageUploadTokenRef = useRef(0);
  const [linkForm] = Form.useForm<LinkFormValues>();
  const [tableForm] = Form.useForm<TableFormValues>();
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [pendingImageUpload, setPendingImageUpload] =
    useState<PendingImageUpload | null>(null);

  const getQuill = useCallback((): QuillInstance | null => {
    return quillRef.current?.getEditor() ?? null;
  }, []);
  useEffect(() => {
    const root = getQuill()?.root;
    if (root && ariaLabel) {
      root.setAttribute("role", "textbox");
      root.setAttribute("aria-label", ariaLabel);
      root.setAttribute("aria-multiline", "true");
      root.setAttribute("aria-invalid", String(Boolean(ariaInvalid)));
      if (ariaDescribedBy) root.setAttribute("aria-describedby", ariaDescribedBy);
      else root.removeAttribute("aria-describedby");
    }
  }, [ariaLabel, ariaInvalid, ariaDescribedBy, getQuill]);


  const saveSelection = useCallback(() => {
    const quill = getQuill();
    if (!quill) return;
    savedSelectionRef.current = quill.getSelection() ?? savedSelectionRef.current ?? {
      index: quill.getLength(),
      length: 0,
    };
  }, [getQuill]);

  const restoreSelection = useCallback(() => {
    const quill = getQuill();
    const selection = savedSelectionRef.current;
    if (!quill || !selection) return null;
    quill.focus();
    quill.setSelection(selection.index, selection.length);
    return selection;
  }, [getQuill]);

  const emitHtml = useCallback(() => {
    const quill = getQuill();
    if (!quill) return;
    onChange(quill.root.innerHTML);
  }, [getQuill, onChange]);

  const rememberCurrentTableCell = useCallback(() => {
    const selection = window.getSelection();
    const cell = findClosestCell(selection?.anchorNode ?? null);

    if (cell) {
      currentTableCellRef.current = cell;
    }
  }, []);

  useEffect(() => {
    const quill = getQuill();
    const root = quill?.root;
    if (!quill || !root) return;

    const handleSelectionChange = (range: EditorRange | null) => {
      if (range) {
        savedSelectionRef.current = range;
      }
      rememberCurrentTableCell();
    };

    root.addEventListener("mouseup", rememberCurrentTableCell);
    root.addEventListener("keyup", rememberCurrentTableCell);
    quill.on("selection-change", handleSelectionChange);

    return () => {
      root.removeEventListener("mouseup", rememberCurrentTableCell);
      root.removeEventListener("keyup", rememberCurrentTableCell);
      quill.off("selection-change", handleSelectionChange);
    };
  }, [getQuill, rememberCurrentTableCell]);

  useEffect(() => {
    pendingImageUploadRef.current = pendingImageUpload;
  }, [pendingImageUpload]);

  useEffect(() => {
    return () => {
      if (pendingImageUploadRef.current) {
        URL.revokeObjectURL(pendingImageUploadRef.current.objectUrl);
      }
    };
  }, []);

  const runCommand = useCallback(
    (command: "undo" | "redo") => {
      if (disabled) return;
      const quill = getQuill();
      if (!quill) return;
      quill.focus();
      quill.history[command]();
      emitHtml();
    },
    [disabled, emitHtml, getQuill],
  );

  const toggleFormat = useCallback(
    (format: string) => {
      if (disabled) return;
      const quill = getQuill();
      if (!quill) return;
      quill.focus();
      const current = quill.getFormat();
      quill.format(format, !current[format], "user");
    },
    [disabled, getQuill],
  );

  const setList = useCallback(
    (list: "ordered" | "bullet") => {
      if (disabled) return;
      const quill = getQuill();
      if (!quill) return;
      quill.focus();
      quill.format("list", quill.getFormat().list === list ? false : list, "user");
    },
    [disabled, getQuill],
  );

  const setHeading = useCallback(
    (key: string) => {
      if (disabled) return;
      const quill = getQuill();
      if (!quill) return;
      quill.focus();
      quill.format("header", key === "normal" ? false : Number(key), "user");
    },
    [disabled, getQuill],
  );

  const openLinkModal = useCallback(() => {
    if (disabled) return;
    const quill = getQuill();
    const selection = quill?.getSelection();
    saveSelection();
    const selectedText =
      quill && selection && selection.length > 0
        ? quill.getText(selection.index, selection.length)
        : "";
    const selectedUrl = quill?.getFormat(selection ?? undefined).link;

    linkForm.setFieldsValue({
      label: selectedText.trim(),
      url: typeof selectedUrl === "string" ? selectedUrl : "",
    });
    setLinkModalOpen(true);
  }, [disabled, getQuill, linkForm, saveSelection]);

  const submitLink = useCallback(async () => {
    const values = await linkForm.validateFields();
    const label = values.label.trim();
    const url = values.url.trim();
    const quill = getQuill();
    const selection = restoreSelection();

    setLinkModalOpen(false);
    if (!quill || !selection || !url) return;

    if (label) {
      quill.deleteText(selection.index, selection.length);
      quill.insertText(selection.index, label, "link", url);
      quill.setSelection(selection.index + label.length, 0);
    } else if (selection.length > 0) {
      quill.formatText(selection.index, selection.length, "link", url);
    } else {
      quill.insertText(selection.index, url, "link", url);
      quill.setSelection(selection.index + url.length, 0);
    }

    emitHtml();
    linkForm.resetFields();
  }, [emitHtml, getQuill, linkForm, restoreSelection]);

  const insertImageAtSavedSelection = useCallback(
    (url: string, altText?: string) => {
      const quill = getQuill();
      const selection =
        restoreSelection() ??
        (quill ? { index: quill.getLength(), length: 0 } : null);
      if (!quill || !selection) return;

      quill.deleteText(selection.index, selection.length);
      quill.insertEmbed(selection.index, "image", url, "user");
      if (altText) quill.formatText(selection.index, 1, "alt", altText, "user");
      quill.setSelection(selection.index + 1, 0);
      emitHtml();
    },
    [emitHtml, getQuill, restoreSelection],
  );

  const clearPendingImageUpload = useCallback(() => {
    imageUploadTokenRef.current += 1;
    const pending = pendingImageUploadRef.current;
    if (pending) {
      URL.revokeObjectURL(pending.objectUrl);
    }
    setPendingImageUpload(null);
  }, []);

  const openImageModal = useCallback(() => {
    if (disabled || imageUploadDisabled) return;
    saveSelection();
    setImageModalOpen(true);
  }, [disabled, imageUploadDisabled, saveSelection]);

  const closeImageModal = useCallback(() => {
    setImageModalOpen(false);
    clearPendingImageUpload();
  }, [clearPendingImageUpload]);

  const startImageUpload = useCallback(
    (file: File) => {
      if (disabled || imageUploadDisabled) return;
      clearPendingImageUpload();
      const uploadToken = imageUploadTokenRef.current + 1;
      imageUploadTokenRef.current = uploadToken;

      const validationError = validateImageFile(file);
      const objectUrl = URL.createObjectURL(file);

      if (validationError) {
        setPendingImageUpload({
          file,
          objectUrl,
          status: "error",
          progress: 0,
          error: validationError,
        });
        return;
      }

      setPendingImageUpload({
        file,
        objectUrl,
        status: "uploading",
        progress: 0,
        error: null,
      });

      uploadImage(file, (percent) => {
        if (imageUploadTokenRef.current !== uploadToken) return;
        setPendingImageUpload((current) =>
          current ? { ...current, progress: percent } : current,
        );
      })
        .then((response) => {
          URL.revokeObjectURL(objectUrl);
          if (imageUploadTokenRef.current !== uploadToken) return;
          setPendingImageUpload(null);
          setImageModalOpen(false);
          insertImageAtSavedSelection(response.data.url);
        })
        .catch((error) => {
          if (imageUploadTokenRef.current !== uploadToken) return;
          setPendingImageUpload((current) =>
            current
              ? {
                  ...current,
                  status: "error",
                  error: toUploadImageError(error),
                }
              : current,
          );
        });
    },
    [clearPendingImageUpload, insertImageAtSavedSelection, uploadImage, disabled, imageUploadDisabled],
  );

  const retryImageUpload = useCallback(() => {
    const target = pendingImageUploadRef.current;
    if (!target) return;
    startImageUpload(target.file);
  }, [startImageUpload]);

  const openTableModal = useCallback(() => {
    if (disabled) return;
    saveSelection();
    tableForm.setFieldsValue({ rows: 2, columns: 2 });
    setTableModalOpen(true);
  }, [disabled, saveSelection, tableForm]);

  const submitTable = useCallback(async () => {
    const values = await tableForm.validateFields();
    const rows = values.rows || 2;
    const columns = values.columns || 2;
    const quill = getQuill();
    const selection = restoreSelection();

    setTableModalOpen(false);
    if (!quill || !selection) return;

    quill.clipboard.dangerouslyPasteHTML(
      selection.index,
      buildTableHtml(rows, columns),
    );
    quill.setSelection(selection.index + 1, 0);
    emitHtml();
    tableForm.resetFields();
  }, [emitHtml, getQuill, restoreSelection, tableForm]);

  const mutateCurrentTable = useCallback(
    (action: "add-row" | "add-column") => {
      if (disabled) return;
      const quill = getQuill();
      if (!quill) return;

      restoreSelection();
      const range = quill.getSelection() ?? savedSelectionRef.current;
      const [leaf] = range ? quill.getLeaf(range.index) : [];
      const cellFromSelection = findClosestCell(leaf?.domNode ?? null);
      const cell = isConnectedTableCell(cellFromSelection)
        ? cellFromSelection
        : isConnectedTableCell(currentTableCellRef.current)
          ? currentTableCellRef.current
          : null;
      const row = cell?.parentElement as HTMLTableRowElement | null;
      const table = cell?.closest("table");
      const columnIndex = cell?.cellIndex ?? -1;
      if (!cell || !row || !table || columnIndex < 0) return;

      if (action === "add-row") {
        const newRow = row.cloneNode(false) as HTMLTableRowElement;
        Array.from(row.cells).forEach((targetCell) => {
          newRow.appendChild(cloneEmptyCell(targetCell));
        });
        row.after(newRow);
        currentTableCellRef.current = newRow.cells[columnIndex] ?? null;
      } else {
        Array.from(table.rows).forEach((targetRow) => {
          const sourceCell =
            targetRow.cells[columnIndex] ??
            targetRow.cells[targetRow.cells.length - 1] ??
            cell;
          sourceCell.after(cloneEmptyCell(sourceCell));
        });
        currentTableCellRef.current = row.cells[columnIndex + 1] ?? null;
      }

      emitHtml();
    },
    [disabled, emitHtml, getQuill, restoreSelection],
  );

  const tableItems = useMemo<MenuProps["items"]>(
    () => [
      { key: "insert", label: "Insert table" },
      { key: "add-row", label: "Add row below" },
      { key: "add-column", label: "Add column right" },
    ],
    [],
  );

  const modules = useMemo(
    () => ({
      toolbar: false,
      history: {
        delay: 500,
        maxStack: 100,
        userOnly: true,
      },
    }),
    [],
  );

  useImperativeHandle(ref, () => ({ getEditor: getQuill }), [getQuill]);

  return (
    <div
      className={`rich-text-editor grid gap-2 ${
        disabled ? "rich-text-editor-disabled" : ""
      }`}
    >
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-[#d9e2ea] bg-white px-2 py-1.5">
        <ToolbarButton
          label="Undo"
          icon={<UndoOutlined />}
          disabled={disabled}
          onClick={() => runCommand("undo")}
        />
        <ToolbarButton
          label="Redo"
          icon={<RedoOutlined />}
          disabled={disabled}
          onClick={() => runCommand("redo")}
        />
        {!generalDescription && <Dropdown
          menu={{ items: headingItems, onClick: ({ key }) => setHeading(key) }}
          trigger={["click"]}
          disabled={disabled}
        >
          <Button
            variant="text"
            size="sm"
            type="button"
            className="!h-7 !min-w-7 !w-7 !p-0 !rounded-md !border-0 !bg-slate-100 !text-slate-500 font-sans !text-caption !font-semibold hover:!bg-slate-200 hover:!text-slate-600 focus-visible:outline-none focus-visible:shadow-none disabled:!opacity-50"
            disabled={disabled}
            aria-label="Heading"
            title="Heading"
          >
            H
          </Button>
        </Dropdown>}
        <ToolbarButton
          label="Bold"
          icon={<BoldOutlined />}
          disabled={disabled}
          onClick={() => toggleFormat("bold")}
        />
        <ToolbarButton
          label="Italic"
          icon={<ItalicOutlined />}
          disabled={disabled}
          onClick={() => toggleFormat("italic")}
        />
        <ToolbarButton
          label="Bulleted list"
          icon={<UnorderedListOutlined />}
          disabled={disabled}
          onClick={() => setList("bullet")}
        />
        <ToolbarButton
          label="Numbered list"
          icon={<OrderedListOutlined />}
          disabled={disabled}
          onClick={() => setList("ordered")}
        />
        <ToolbarButton
          label="Link"
          icon={<LinkOutlined />}
          disabled={disabled}
          onClick={openLinkModal}
        />
        {!generalDescription && <ToolbarButton
          label="Image"
          icon={<PictureOutlined />}
          disabled={disabled || imageUploadDisabled}
          onClick={openImageModal}
        />}
        {!generalDescription && enableMediaPicker && <ToolbarButton label="Choose existing inline image" icon={<PictureOutlined />}
          disabled={disabled} onClick={() => {
            // Toolbar click should retain the most recent editor selection.
            saveSelection();
            setMediaPickerOpen(true);
          }} />}
        {!generalDescription && enableMediaPicker && <MediaPicker open={mediaPickerOpen} placement="inline"
          onCancel={() => setMediaPickerOpen(false)}
          onSelect={({ asset, altText }) => {
            if (disabled) return;
            setMediaPickerOpen(false);
            insertImageAtSavedSelection(asset.url, altText);
          }} />}
        {!generalDescription && <Dropdown
          menu={{
            items: tableItems,
            onClick: ({ key }) => {
              if (key === "insert") openTableModal();
              if (key === "add-row" || key === "add-column") {
                mutateCurrentTable(key);
              }
            },
          }}
          trigger={["click"]}
          disabled={disabled}
        >
          <Button
            variant="text"
            size="sm"
            type="button"
            className="!h-7 !min-w-7 !w-7 !p-0 !rounded-md !border-0 !bg-slate-100 !text-slate-500 font-sans !text-caption !font-semibold hover:!bg-slate-200 hover:!text-slate-600 focus-visible:outline-none focus-visible:shadow-none disabled:!opacity-50"
            disabled={disabled}
            aria-label="Table"
            title="Table"
          >
            <TableOutlined />
          </Button>
        </Dropdown>}
      </div>

      <ReactQuill
        ref={quillRef}
        theme="snow"
        value={value ?? ""}
        readOnly={disabled}
        placeholder={placeholder}
        modules={modules}
        formats={generalDescription ? GENERAL_DESCRIPTION_FORMATS : undefined}
        onChange={(html, _delta, source) => {
          // ReactQuill normalizes controlled HTML during programmatic
          // hydration (including whitespace). This does not constitute a
          // human edit or a new editorial revision. Custom toolbar commands
          // use the user source or call emitHtml explicitly.
          if (source === "user") onChange(html);
        }}
        onBlur={() => onBlur?.()}
        className="rich-text-editor-content rounded-lg border border-[#d9e2ea] bg-white text-[12px] leading-6 text-[#1f2937] outline-none"
        style={
          {
            ["--rte-min-height" as string]: `${minHeight}px`,
          } as React.CSSProperties
        }
      />

      <Modal
        title="Insert hyperlink"
        open={linkModalOpen}
        onCancel={() => setLinkModalOpen(false)}
        destroyOnClose
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="!px-4 font-sans !font-bold text-body-md"
              onClick={() => setLinkModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="lg"
              shape="round"
              className="!px-4 font-sans !font-bold text-body-md"
              onClick={() => void submitLink()}
            >
              Insert
            </Button>
          </div>
        }
      >
        <Form form={linkForm} layout="vertical" requiredMark={false}>
          <Form.Item name="label" label="Label">
            <Input
              placeholder="Display text"
              onPressEnter={() => void submitLink()}
            />
          </Form.Item>
          <Form.Item
            name="url"
            label="URL"
            rules={[{ required: true, message: "URL is required." }]}
          >
            <Input
              autoFocus
              placeholder="https://example.com"
              onPressEnter={() => void submitLink()}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Insert image"
        open={imageModalOpen}
        onCancel={closeImageModal}
        footer={null}
        destroyOnClose
      >
        <div className="grid gap-4">
          {pendingImageUpload ? (
            <div className="relative overflow-hidden rounded-lg border border-[#d9e2ea] bg-[#f8fafc]">
              <img
                className="max-h-[260px] w-full object-contain"
                src={pendingImageUpload.objectUrl}
                alt="Image upload preview"
              />
              <div className="border-t border-[#d9e2ea] bg-white px-4 py-3">
                {pendingImageUpload.status === "uploading" ? (
                  <Progress
                    percent={pendingImageUpload.progress}
                    size="small"
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Text type="danger" className="text-[12px]">
                      {pendingImageUpload.error?.message}
                    </Text>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="md"
                        shape="round"
                        className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                        disabled={disabled || imageUploadDisabled}
                        onClick={retryImageUpload}
                      >
                        Retry
                      </Button>
                      <Button
                        variant="outline"
                        size="md"
                        shape="round"
                        className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                        onClick={clearPendingImageUpload}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <FileUploadDropzone
              accept="image/png,image/jpeg"
              disabled={disabled || imageUploadDisabled}
              hint="PNG, JPG up to 5MB"
              onFilesSelected={([file]) => {
                if (file) startImageUpload(file);
              }}
            />
          )}
        </div>
      </Modal>

      <Modal
        title="Insert table"
        open={tableModalOpen}
        onCancel={() => setTableModalOpen(false)}
        destroyOnClose
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="!px-4 font-sans !font-bold text-body-md"
              onClick={() => setTableModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="lg"
              shape="round"
              className="!px-4 font-sans !font-bold text-body-md"
              onClick={() => void submitTable()}
            >
              Insert
            </Button>
          </div>
        }
      >
        <Form
          form={tableForm}
          layout="vertical"
          requiredMark={false}
          initialValues={{ rows: 2, columns: 2 }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Form.Item
              name="rows"
              label="Rows"
              rules={[{ required: true, message: "Rows are required." }]}
            >
              <InputNumber min={1} max={20} className="w-full" />
            </Form.Item>
            <Form.Item
              name="columns"
              label="Columns"
              rules={[{ required: true, message: "Columns are required." }]}
            >
              <InputNumber min={1} max={10} className="w-full" />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}

function ToolbarButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip title={label}>
      <Button
        variant="text"
        size="md"
        shape="circle"
        className="!h-7 !min-w-7 !w-7 !p-0 !rounded-md !border-0 !bg-slate-100 !text-slate-500 font-sans !text-caption !font-semibold hover:!bg-slate-200 hover:!text-slate-600 focus-visible:outline-none focus-visible:shadow-none disabled:!opacity-50"
        icon={icon}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
        aria-label={label}
      />
    </Tooltip>
  );
}

export const RichTextEditor = forwardRef<
  RichTextEditorRef,
  RichTextEditorProps
>(RichTextEditorComponent);
