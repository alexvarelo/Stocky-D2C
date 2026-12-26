import type { ReactNode } from "react";
import { setDepthFigure } from "@/lib/backgrounds/depthFigure";

interface DepthFigureProps {
  /** Text the figure ends up with. Reserves its size, so the photo does not move while it counts up. */
  final: string;
  children: ReactNode;
}

/**
 * Lets a figure sit between the photo and its foreground. The layer order lives in PageBackdrop;
 * no element around this one may create a stacking context (transform, opacity below 1, z-index).
 */
export function DepthFigure({ final, children }: DepthFigureProps) {
  return (
    <span className="relative -z-[5] inline-grid">
      <span ref={setDepthFigure} aria-hidden className="invisible col-start-1 row-start-1">
        {final}
      </span>
      <span className="col-start-1 row-start-1">{children}</span>
    </span>
  );
}
