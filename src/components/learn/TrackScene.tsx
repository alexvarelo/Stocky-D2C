import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { useTheme } from "@/contexts/ThemeContext";
import type { TrackId } from "@/content/learn";
import { cn } from "@/lib/utils";
import { AcademyIcon } from "./AcademyIcon";
import { TRACK_SCENE_CAPTIONS } from "./trackSceneCaptions";

type Mounted = Awaited<ReturnType<typeof import("./three/stage").mountScene>>;

interface TrackSceneProps {
  trackId: TrackId;
  className?: string;
  /** Lets people turn the scene by dragging. Without it the scene only leans towards the pointer. */
  interactive?: boolean;
  /** Hides the scene from screen readers where the text beside it already says the same. */
  decorative?: boolean;
}

/** Animated inflatable icon for a course. Three.js loads only when this is on the page. */
export function TrackScene({ trackId, className, interactive = false, decorative = false }: TrackSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<Mounted | null>(null);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const turn = useRef({ yaw: 0, pitch: 0 });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const { resolvedTheme } = useTheme();
  const reducedMotion = useReducedMotion() ?? false;
  const options = { dark: resolvedTheme === "dark", still: reducedMotion };
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let visible = false;
    turn.current = { yaw: 0, pitch: 0 };

    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      mounted.current?.update({ visible });
    });
    const resized = new ResizeObserver(() => mounted.current?.update({}));

    import("./three/stage")
      .then(({ mountScene }) => mountScene({ canvas, trackId, visible, turn: turn.current, ...latest.current }))
      .then((scene) => {
        if (cancelled) return scene.unmount();
        mounted.current = scene;
        // Anything may have changed while the model was loading.
        scene.update({ visible, turn: turn.current, ...latest.current });
        setState("ready");
      })
      .catch(() => {
        // No WebGL, or a file could not be downloaded.
        if (!cancelled) setState("failed");
      });
    onScreen.observe(canvas);
    resized.observe(canvas);

    return () => {
      cancelled = true;
      onScreen.disconnect();
      resized.disconnect();
      mounted.current?.unmount();
      mounted.current = null;
    };
  }, [trackId]);

  useEffect(() => {
    mounted.current?.update({ dark: options.dark, still: options.still });
  }, [options.dark, options.still]);

  const turnTo = (yaw: number, pitch: number) => {
    turn.current = { yaw, pitch };
    mounted.current?.update({ turn: turn.current });
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ...turn.current };
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) {
      const { x, y, yaw, pitch } = drag.current;
      turnTo(yaw + (e.clientX - x) * 0.008, Math.min(0.7, Math.max(-0.3, pitch + (e.clientY - y) * 0.004)));
    } else if (!interactive && !reducedMotion && e.pointerType === "mouse") {
      const box = e.currentTarget.getBoundingClientRect();
      turnTo(((e.clientX - box.left) / box.width - 0.5) * 0.6, ((e.clientY - box.top) / box.height - 0.5) * 0.25);
    }
  };

  const endDrag = () => {
    drag.current = null;
  };

  if (state === "failed") {
    return (
      <div className={cn("flex items-center justify-center", className)}>
        <AcademyIcon size={96} />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": TRACK_SCENE_CAPTIONS[trackId] })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => !interactive && turnTo(0, 0)}
      className={cn(
        "block transition-opacity duration-700",
        state === "ready" ? "opacity-100" : "opacity-0",
        // Vertical swipes still scroll the page on touch screens.
        interactive && "touch-pan-y cursor-grab active:cursor-grabbing",
        className,
      )}
    />
  );
}
