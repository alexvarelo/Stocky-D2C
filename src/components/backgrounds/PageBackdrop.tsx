import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { getDepthFigure, subscribeDepthFigure } from "@/lib/backgrounds/depthFigure";
import { framePhoto, type Figure, type Framing, type MaskGrid, type Rect } from "@/lib/backgrounds/framing";
import type { BackgroundSetting } from "@/lib/backgrounds/settings";
import { cn } from "@/lib/utils";

const GRID_WIDTH = 480;
/** Above this blur the edge of the foreground no longer matches the photo. */
const MAX_DEPTH_BLUR = 4;

function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

async function loadGrid(url: string): Promise<MaskGrid> {
  const image = await loadImage(url);
  const width = GRID_WIDTH;
  const height = Math.max(1, Math.round((GRID_WIDTH * image.naturalHeight) / image.naturalWidth));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  return { width, height, alpha: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4 + 3]) };
}

/** Where each character is, relative to the frame and with the page scrolled to the top. */
function measureFigure(element: HTMLElement, frame: HTMLElement): Figure {
  const box = element.getBoundingClientRect();
  const area = frame.parentElement!.getBoundingClientRect(); // Scrolls with the page, unlike the frame.
  const height = parseFloat(getComputedStyle(element).fontSize) * 0.73; // Digits in Inter, centred in the line.
  const text = element.firstChild;
  const range = document.createRange();
  const glyphs = Array.from(text?.textContent ?? "").flatMap((char, i) => {
    if (!text || !char.trim()) return [];
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    const { left, width } = range.getBoundingClientRect();
    return [{ x: left - area.left, width, separator: /[.,'’٫٬]/.test(char), digit: /\d/.test(char) }];
  });
  return { x: box.left - area.left, y: box.top - area.top + (box.height - height) / 2, width: box.width, height, glyphs };
}

interface PageBackdropProps {
  setting: BackgroundSetting;
  /** Undefined while an uploaded photo is being read. */
  url?: string;
  /** Mask of the photo's foreground, when it has one. */
  maskUrl?: string;
  /** Colour shown until the image arrives. */
  base?: string;
}

/**
 * The photo behind a page, darkened so white text stays readable on top. It is drawn twice: once
 * behind everything and once, cut out to its foreground, over the figure marked with DepthFigure.
 */
export function PageBackdrop({ setting, url, maskUrl, base = "#14161a" }: PageBackdropProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const figure = useSyncExternalStore(subscribeDepthFigure, getDepthFigure);
  const [photo, setPhoto] = useState<{ url: string; ratio: number }>();
  const [mask, setMask] = useState<{ url: string; grid: MaskGrid }>();
  const [framing, setFraming] = useState<Framing & { bottom?: number }>();
  const { dim, blur } = setting;
  const wantsDepth = !!maskUrl && setting.depth && blur <= MAX_DEPTH_BLUR;

  useEffect(() => {
    if (!url) return;
    let current = true;
    loadImage(url).then(
      (image) => current && setPhoto({ url, ratio: image.naturalWidth / image.naturalHeight }),
      () => undefined, // The base colour stays.
    );
    return () => {
      current = false;
    };
  }, [url]);

  useEffect(() => {
    if (!maskUrl) return setMask(undefined);
    let current = true;
    loadGrid(maskUrl).then(
      (grid) => current && setMask({ url: maskUrl, grid }),
      () => undefined, // Without the mask the figure simply stays in front.
    );
    return () => {
      current = false;
    };
  }, [maskUrl]);

  const grid = wantsDepth && mask?.url === maskUrl ? mask.grid : null;
  const ratio = photo?.url === url ? photo?.ratio : undefined;

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame || !ratio) return;
    const update = () => {
      const size = { width: frame.clientWidth, height: frame.clientHeight };
      const rect = figure ? measureFigure(figure, frame) : null;
      setFraming({ ...framePhoto(ratio, size, grid, rect), bottom: rect ? rect.y + rect.height : undefined });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    if (figure) observer.observe(figure);
    return () => observer.disconnect();
  }, [ratio, grid, figure]);

  // The photo leads at the top of the page and steps back once the content takes over.
  const { scrollY } = useScroll();
  const recede = useTransform(scrollY, [0, 420], [0, 0.45]);
  const layer = ratio && framing ? { url: url!, photo: framing.photo, bottom: framing.bottom, dim, blur, recede } : null;

  return (
    <>
      <Frame className="-z-10" frameRef={frameRef} style={{ backgroundColor: base }}>
        {layer && <PhotoLayer key={url} {...layer} />}
      </Frame>
      {layer && framing?.behind && grid && (
        <Frame className="-z-[4]">
          <div
            className="absolute inset-0"
            style={{
              maskImage: `url("${maskUrl}")`,
              maskRepeat: "no-repeat",
              maskSize: `${layer.photo.width}px ${layer.photo.height}px`,
              maskPosition: `${layer.photo.x}px ${layer.photo.y}px`,
              WebkitMaskImage: `url("${maskUrl}")`,
              WebkitMaskRepeat: "no-repeat",
              WebkitMaskSize: `${layer.photo.width}px ${layer.photo.height}px`,
              WebkitMaskPosition: `${layer.photo.x}px ${layer.photo.y}px`,
            }}
          >
            <PhotoLayer key={url} {...layer} />
          </div>
        </Frame>
      )}
    </>
  );
}

interface FrameProps {
  className: string;
  style?: CSSProperties;
  frameRef?: React.Ref<HTMLDivElement>;
  children?: ReactNode;
}

/** Fills the page column and stays put while the content scrolls. Uses the tallest mobile viewport, so the photo does not jump when the browser bar hides. */
function Frame({ className, style, frameRef, children }: FrameProps) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-clip", className)} style={style}>
      <div ref={frameRef} className="sticky top-0 h-[100lvh] overflow-hidden">
        {children}
      </div>
    </div>
  );
}

interface PhotoLayerProps {
  url: string;
  photo: Rect;
  /** Bottom of the main figure, which marks where the text starts. */
  bottom?: number;
  dim: number;
  blur: number;
  recede: MotionValue<number>;
}

function PhotoLayer({ url, photo, bottom, dim, blur, recede }: PhotoLayerProps) {
  const reducedMotion = useReducedMotion();
  // Clear at the top, darker from the label above the figure, darkest under it.
  const scrim = bottom
    ? `linear-gradient(to bottom, transparent ${bottom - 270}px, rgb(6 7 10 / 0.5) ${bottom - 95}px, rgb(6 7 10 / 0.64) ${bottom + 20}px)`
    : "linear-gradient(to bottom, transparent 12%, rgb(6 7 10 / 0.55) 34%)";
  return (
    <motion.div
      className="absolute inset-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reducedMotion ? 0 : 0.6 }}
    >
      <img
        src={url}
        alt=""
        className="absolute max-w-none"
        style={{
          left: photo.x,
          top: photo.y,
          width: photo.width,
          height: photo.height,
          // Scaled up a little so the blur never shows a soft edge at the window border.
          ...(blur ? { filter: `blur(${blur}px)`, transform: `scale(${1 + blur / 200})` } : undefined),
        }}
      />
      <div className="absolute inset-0 bg-[#06070a]" style={{ opacity: dim / 100 }} />
      <div className="absolute inset-0" style={{ backgroundImage: scrim }} />
      <motion.div className="absolute inset-0 bg-[#06070a]" style={{ opacity: recede }} />
    </motion.div>
  );
}
