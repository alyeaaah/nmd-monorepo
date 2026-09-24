/// <reference path="../../svg.d.ts" />

import type { ComponentPropsWithoutRef } from "react";
import IconLogoAsset from "./logo.svg?url";

type StaticAsset = string | { src: string };

const logoAsset = IconLogoAsset as unknown as StaticAsset;
const iconLogoSrc = typeof logoAsset === "string" ? logoAsset : logoAsset.src;

export type IconProps = ComponentPropsWithoutRef<"img"> & {
  asImg?: boolean;
  src?: string;
  size?: "small" | "regular";
};

export function IconLogo({
  asImg = false,
  src = iconLogoSrc,
  alt = "Dexa logo",
  size,
  ...props
}: IconProps) {
  const width = props.width ?? (size === "small" ? 24 : undefined);
  const height = props.height ?? (size === "small" ? 24 : undefined);

  return <img src={src} alt={alt} width={width} height={height} {...props} />;
}
