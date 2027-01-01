"use client";

import { useState } from "react";
import type { PublicProductDto } from "@repo/shared-schema/v1";
import { PlaceholderImage } from "@repo/ui/placeholder-image";

type GalleryImage = { imageUrl: string };

/** The primary image first (and shown by default), then the admin's order. */
export function galleryImages(images: PublicProductDto["images"]): GalleryImage[] {
  return images
    .filter((image): image is typeof image & { imageUrl: string } =>
      Boolean(image.imageUrl),
    )
    .sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });
}

export function ProductGallery({
  name,
  images: productImages,
}: {
  name: string;
  images: PublicProductDto["images"];
}) {
  const images = galleryImages(productImages);
  const [activeIndex, setActiveIndex] = useState(0);
  const active = images[activeIndex] ?? images[0];

  return (
    <div className="min-w-0">
      <div className="grid min-h-[240px] sm:min-h-[360px] place-items-center rounded-[14px] bg-[#f4f9fc] p-8">
        {active ? (
          <img
            referrerPolicy="no-referrer"
            src={active.imageUrl}
            alt={name}
            className="max-h-[340px] w-full object-contain"
          />
        ) : (
          <PlaceholderImage label={name} variant="product" />
        )}
      </div>
      {images.length > 1 ? (
        <div className="mt-5 flex flex-wrap justify-center gap-4">
          {images.map((image, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={`${index}-${image.imageUrl}`}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Show ${name} image ${index + 1}`}
                aria-pressed={selected}
                className={`flex h-[54px] w-[54px] cursor-pointer place-items-center p-2 z-[1] rounded-lg border overflow-hidden bg-white relative transition-colors hover:border-[#c8322b] ${selected ? "border-[#c8322b]" : "border-[#dfe7ee]"
                  }`}
              >
                <img
                  referrerPolicy="no-referrer"
                  src={image.imageUrl}
                  alt=""
                  className="h-full w-full object-contain z-0"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
