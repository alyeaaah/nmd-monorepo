"use client";

import React, {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";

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
  ghost: "border-transparent bg-transparent text-slate-700 hover:bg-slate-100",
  text: "border-transparent bg-transparent text-gray-darkCharcoal hover:bg-black/5",
} as const;

const shapeClasses = {
  default: "rounded-md",
  round: "rounded-full",
  circle: "rounded-full aspect-square !px-0",
} as const;

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  children?: ReactNode;
  icon?: ReactNode;
  loading?: boolean;
  size?: keyof typeof sizeClasses;
  variant?: keyof typeof variantClasses;
  shape?: keyof typeof shapeClasses;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      children,
      className = "",
      size = "md",
      type = "button",
      variant = "primary",
      shape = "default",
      icon,
      loading = false,
      disabled,
      ...props
    },
    ref,
  ) {
    const classes = [
      "inline-flex shrink-0 cursor-pointer items-center justify-center border font-display font-semibold leading-none tracking-normal transition-colors disabled:pointer-events-none disabled:opacity-50",
      shapeClasses[shape],
      sizeClasses[size],
      variantClasses[variant],
      className,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <button
        {...props}
        ref={ref}
        className={classes}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || props["aria-busy"]}
      >
        {loading ? (
          <svg
            className="h-4 w-4 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8V0A12 12 0 0 0 0 12h4Z"
            />
          </svg>
        ) : (
          icon
        )}
        {children}
      </button>
    );
  },
);
