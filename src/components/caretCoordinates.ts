/** Computed styles copied onto a mirror element so its text wraps exactly like the textarea's. */
const MIRRORED_STYLES = [
  "box-sizing",
  "width",
  "overflow-x",
  "overflow-y",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "font-style",
  "font-weight",
  "font-size",
  "font-family",
  "line-height",
  "letter-spacing",
  "word-spacing",
  "text-indent",
  "text-transform",
  "tab-size",
];

/**
 * Position of a character inside a textarea, relative to the textarea's top-left corner. `top` is the top of the
 * caret's line and `height` is that line's height, both in pixels.
 */
export const caretCoordinates = (el: HTMLTextAreaElement, position: number) => {
  const computed = getComputedStyle(el);
  const mirror = document.createElement("div");
  for (const name of MIRRORED_STYLES) {
    mirror.style.setProperty(name, computed.getPropertyValue(name));
  }
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.top = "0";
  mirror.style.left = "-9999px";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";

  mirror.textContent = el.value.slice(0, position);
  const marker = document.createElement("span");
  marker.textContent = el.value.slice(position) || ".";
  mirror.appendChild(marker);

  document.body.appendChild(mirror);
  const borderTop = parseFloat(computed.borderTopWidth) || 0;
  const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
  const coords = {
    top: marker.offsetTop + borderTop - el.scrollTop,
    left: marker.offsetLeft + borderLeft,
    height: marker.offsetHeight,
  };
  mirror.remove();
  return coords;
};
