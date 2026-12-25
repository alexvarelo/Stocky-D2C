import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import type { BackgroundSetting } from "@/lib/backgrounds/settings";

interface PageBackdropProps {
  setting: BackgroundSetting;
  /** Undefined while an uploaded photo is being read. */
  url?: string;
  /** Colour shown until the image arrives. */
  base?: string;
}

/** The photo behind a page: fixed to the window, darkened so white text stays readable on top. */
export function PageBackdrop({ setting, url, base = "#14161a" }: PageBackdropProps) {
  const reducedMotion = useReducedMotion();
  const { dim, blur } = setting;
  // The photo leads at the top of the page and steps back once the content takes over.
  const { scrollY } = useScroll();
  const recede = useTransform(scrollY, [0, 420], [0, 0.45]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ backgroundColor: base }}>
      <AnimatePresence initial={false}>
        {url && (
          <motion.img
            key={url}
            src={url}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.6 }}
            // Scaled up a little so the blur never shows a soft edge at the window border.
            style={blur ? { filter: `blur(${blur}px)`, scale: 1 + blur / 200 } : undefined}
          />
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-[#06070a]" style={{ opacity: dim / 100 }} />
      {/* The headline figures sit straight on the photo, so it darkens from where they start.
          The top stays clear: only buttons with their own surface are up there. */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_12%,rgb(6_7_10/0.5)_34%)]" />
      <motion.div className="absolute inset-0 bg-[#06070a]" style={{ opacity: recede }} />
    </div>
  );
}
