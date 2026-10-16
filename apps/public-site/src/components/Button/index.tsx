"use client";

import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode
} from "react";

const sizeClasses = {
  xl: "h-12 lg:h-[60px] lg:min-w-[112px] gap-2 px-[30px] py-1.5 lg:text-[20px] text-[16px] font-semibold",
  lg: "h-12 gap-3 px-6 text-[16px] font-bold",
  md: "h-9 min-w-[54px] gap-1.5 px-[18px] text-[14px] font-semibold"
} as const;

const variantClasses = {
  primary: "border-[#b92b26] bg-[#b92b26] text-white hover:border-[#9f221e] hover:bg-[#9f221e]",
  navy: "border-[#062f5d] bg-[#062f5d] text-white hover:border-[#041f3f] hover:bg-[#041f3f]",
  outline: "border-[#b92b26] bg-white text-[#b92b26] hover:bg-[#fff0f0]",
  white: "border-white bg-white text-[#b92b26] hover:bg-[#fff7f7]"
} as const;

type ButtonSize = keyof typeof sizeClasses;
type ButtonVariant = keyof typeof variantClasses;

type SharedButtonProps = {
  children: ReactNode;
  className?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
};

type NativeButtonProps = SharedButtonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "size"> & {
    href?: never;
  };

type ButtonLinkProps = SharedButtonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "href"> & {
    href: string;
  };

export type ButtonProps = NativeButtonProps | ButtonLinkProps;

export function Button({
  children,
  className = "",
  size = "lg",
  variant = "primary",
  ...props
}: ButtonProps) {
  const classes = [
    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border font-display capitalize leading-none tracking-normal opacity-100 transition-colors disabled:pointer-events-none disabled:opacity-50",
    sizeClasses[size],
    variantClasses[variant],
    className
  ]
    .filter(Boolean)
    .join(" ");

  if ("href" in props && props.href) {
    const linkProps = props as ButtonLinkProps;

    return (
      <Link {...linkProps} className={classes}>
        {children}
      </Link>
    );
  }

  const buttonProps = props as NativeButtonProps;

  return (
    <button
      {...buttonProps}
      className={classes}
      type={buttonProps.type ?? "button"}
    >
      {children}
    </button>
  );
}
