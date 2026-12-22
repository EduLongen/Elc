// Two pictures of the same moment, one over the other, with a line to drag.

export function startCompare(figure, text) {
  const frame = figure.querySelector(".sides");
  const range = add("input", { type: "range", min: 0, max: 100, className: "unseen", ariaLabel: text.line });
  add("span", { className: "knob" });

  function add(name, properties) {
    const element = Object.assign(document.createElement(name), properties);
    frame.append(element);
    return element;
  }

  function show(share) {
    range.value = share;
    frame.style.setProperty("--split", `${range.value}%`);
    range.setAttribute("aria-valuetext", text.shown.replace("{n}", range.value));
  }

  const follow = (event) => {
    const r = frame.getBoundingClientRect();
    show(((event.clientX - r.left) / r.width) * 100);
  };
  frame.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    frame.setPointerCapture(event.pointerId);
    follow(event);
    frame.addEventListener("pointermove", follow);
    frame.addEventListener("lostpointercapture", () => frame.removeEventListener("pointermove", follow), { once: true });
  });
  range.addEventListener("input", () => show(range.value));

  figure.classList.add("live");
  show(40);
}
