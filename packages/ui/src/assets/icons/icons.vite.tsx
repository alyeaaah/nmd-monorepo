/// <reference path="../../svg.d.ts" />

import type { ComponentPropsWithoutRef } from "react";
import IconLogoUrl from "./logo.svg?url";
import ViteChatIconUrl from "./chat.svg?url";

export { ViteChatIconUrl, IconLogoUrl as ViteIconLogoUrl };

export type IconProps = ComponentPropsWithoutRef<"img"> & {
  size?: "small" | "regular";
};

export function ViteIconLogo({ alt = "NMDC Feed logo", size, ...props }: IconProps) {
  const width = props.width ?? (size === "small" ? 24 : undefined);
  const height = props.height ?? (size === "small" ? 24 : undefined);

  return <img src={IconLogoUrl} alt={alt} width={width} height={height} {...props} />;
}
