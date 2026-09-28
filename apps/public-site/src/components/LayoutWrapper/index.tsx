import type { ReactNode } from "react";

type LayoutWrapperProps = {
  children: ReactNode;
  className?: string;
  isPreview?: boolean;
};

export default function LayoutWrapper({ children, className = "", isPreview }: LayoutWrapperProps) {
  return isPreview ? (
    <div className={`w-full ${className}`}>
      {children}
    </div>
  ) : (
    <div className={`mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-10 ${className}`}>
      {children}
    </div>
  );
}
