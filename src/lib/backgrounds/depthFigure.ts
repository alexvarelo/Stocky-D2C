/** The figure on the page that can sit inside the photo. The hero registers it; the backdrop reads it. */
let figure: HTMLElement | null = null;
const listeners = new Set<() => void>();

export const getDepthFigure = () => figure;

export function setDepthFigure(element: HTMLElement | null) {
  figure = element;
  listeners.forEach((notify) => notify());
}

export function subscribeDepthFigure(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
