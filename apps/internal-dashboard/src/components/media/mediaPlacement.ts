import type { EditorialMediaAsset } from "@repo/shared-schema/v1";

export type MediaPlacement = "cover" | "inline" | "gallery";
export type MediaPlacementSelection = { asset: EditorialMediaAsset; altText: string; credit: string | null };

export function makeMediaPlacementSelection(
  asset: EditorialMediaAsset,
  placement: MediaPlacement,
  altText: string,
  credit: string,
): MediaPlacementSelection | null {
  const alt = altText.trim();
  const attribution = credit.trim();
  if (!asset.verified || asset.status !== "ACTIVE" || alt.length > 300 || attribution.length > 300) return null;
  if (placement !== "cover" && !alt) return null;
  return { asset, altText: alt, credit: placement === "inline" ? null : attribution || null };
}
