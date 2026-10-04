import { UploadOutlined } from "@ant-design/icons";
import { Typography, Upload } from "antd";
import type { RcFile } from "antd/es/upload";

const { Text } = Typography;

type FileUploadDropzoneProps = {
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  compact?: boolean;
  minHeight?: number;
  title?: string;
  hint?: string;
  className?: string;
  onFilesSelected: (files: File[]) => void;
};

export function FileUploadDropzone({
  accept,
  multiple = false,
  disabled = false,
  compact = false,
  minHeight = 112,
  title = "Click to upload or drag and drop",
  hint,
  className,
  onFilesSelected,
}: FileUploadDropzoneProps) {
  const classes = [
    "product-image-uploader",
    compact ? "product-image-uploader-compact" : "product-image-uploader-wide",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Upload.Dragger
      accept={accept}
      multiple={multiple}
      disabled={disabled}
      fileList={[]}
      showUploadList={false}
      className={classes}
      beforeUpload={(file: RcFile, fileList: RcFile[]) => {
        if (multiple && fileList[0]?.uid === file.uid) {
          onFilesSelected(fileList);
        }
        if (!multiple) onFilesSelected([file]);
        return Upload.LIST_IGNORE;
      }}
    >
      <div
        className="grid place-items-center text-center"
        style={{ minHeight }}
      >
        <div>
          <UploadOutlined className="mb-2 text-[22px] text-[#c93531]" />
          <Text className="block text-[13px] font-semibold text-[#c93531]">
            {title}
          </Text>
          {hint ? (
            <Text className="text-[12px] text-slate-400">{hint}</Text>
          ) : null}
        </div>
      </div>
    </Upload.Dragger>
  );
}
