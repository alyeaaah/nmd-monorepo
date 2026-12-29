/// <reference path="../../svg.d.ts" />

import type { ComponentPropsWithoutRef } from "react";
import IconChatAsset from "./chat.svg?url";
import IconLogoAsset from "./logo.svg?url";

type StaticAsset = string | { src: string };

const chatAsset = IconChatAsset as unknown as StaticAsset;
export const IconChatUrl =
  typeof chatAsset === "string" ? chatAsset : chatAsset.src;

const logoAsset = IconLogoAsset as unknown as StaticAsset;
const iconLogoSrc = typeof logoAsset === "string" ? logoAsset : logoAsset.src;
export const IconLogoUrl = iconLogoSrc;

export type IconProps = ComponentPropsWithoutRef<"img"> & {
  asImg?: boolean;
  src?: string;
  size?: "small" | "regular";
};

export function IconLogo({
  asImg = false,
  src = iconLogoSrc,
  alt = "NMDC Feed logo",
  size,
  ...props
}: IconProps) {
  const width = props.width ?? (size === "small" ? 24 : undefined);
  const height = props.height ?? (size === "small" ? 24 : undefined);

  return <img src={src} alt={alt} width={width} height={height} {...props} />;
}
