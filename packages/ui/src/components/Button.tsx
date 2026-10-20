import type { ButtonHTMLAttributes, ReactNode } from "react";

const sizeClasses = {
  sm: "h-7 min-w-7 gap-1 px-2 text-xs",
  md: "h-9 min-w-9 gap-1.5 px-4 text-sm",
  lg: "h-12 min-w-12 gap-2 px-6 text-base",
} as const;

const variantClasses = {
  primary:
    "border-brand-500 bg-brand-500 text-white hover:border-brand-600 hover:bg-brand-600",
  danger:
    "border-red-500 bg-white text-red-600 hover:border-red-600 hover:bg-red-50",
  success:
    "border-emerald-500 bg-emerald-500 text-white hover:border-emerald-600 hover:bg-emerald-600",
  outline:
    "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50",
} as const;

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  children: ReactNode;
  size?: keyof typeof sizeClasses;
  variant?: keyof typeof variantClasses;
};

export function Button({
  children,
  className = "",
  size = "md",
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  const classes = [
    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border font-display font-semibold leading-none tracking-normal transition-colors disabled:pointer-events-none disabled:opacity-50",
    sizeClasses[size],
    variantClasses[variant],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button {...props} className={classes} type={type}>
      {children}
    </button>
  );
}
