declare module "*.svg" {
  import type { ComponentType, SVGProps } from "react";

  const Component: ComponentType<SVGProps<SVGSVGElement>>;
  export default Component;
}

declare module "*.svg?url" {
  const src: string;
  export default src;
}
