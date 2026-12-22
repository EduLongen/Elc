// Small helpers the demos share.

export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Adds an SVG element to a parent. */
export function draw(parent, name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  parent.append(element);
  return element;
}

/** Puts values into a text such as "Seat {seat}". */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

/** Joins names the way the page's language does. */
export const list = (names) => new Intl.ListFormat(document.documentElement.lang).format(names);

/** Returns a function that tells screen readers what a key press just did. */
export function speaker(figure) {
  const line = document.createElement("p");
  line.className = "unseen";
  line.setAttribute("aria-live", "polite");
  figure.append(line);
  return (words) => {
    line.textContent = words;
  };
}

/**
 * Calls onFrame(seconds since the last frame) until it returns false. Without
 * motion it gets one very long frame instead. Returns a function that starts it.
 */
export function animation(onFrame) {
  let frame = 0;
  let last = 0;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame = onFrame(dt) ? requestAnimationFrame(tick) : 0;
  };
  return () => {
    if (calm.matches) onFrame(1e6);
    else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
}
