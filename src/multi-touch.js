// Count each independent pointer contact as one tap. Pointer Events deliver
// separate pointerdown events for simultaneous fingers on the same target.
export function bindMultiTouchTap(button, onTap) {
  if (!button || typeof button.addEventListener !== "function" || typeof onTap !== "function") {
    throw new TypeError("A button and tap callback are required.");
  }
  let lastPointerDownAt = -Infinity;
  const onPointerDown = (event) => {
    if (!["touch", "pen", "mouse"].includes(event.pointerType)) return;
    // Only the primary button is a valid squeeze gesture for mouse and pen.
    // Touch contacts report button 0 and remain independently countable.
    if ((event.pointerType === "mouse" || event.pointerType === "pen") && event.button !== 0) return;
    lastPointerDownAt = Date.now();
    event.preventDefault();
    onTap();
  };
  // Modern PointerEvents identify touch-generated compatibility clicks with
  // pointerType="touch" (and some engines expose sourceCapabilities). Use
  // that metadata so a keyboard press immediately after touching still works.
  // Older engines without either field use the short time-window fallback.
  const onClick = (event) => {
    if (event.detail !== 0) return;
    const hasPointerMetadata = "pointerType" in event || "sourceCapabilities" in event;
    const touchCompatibilityClick =
      event.pointerType === "touch" ||
      event.sourceCapabilities?.firesTouchEvents === true ||
      (!hasPointerMetadata && Date.now() - lastPointerDownAt <= 750);
    if (!touchCompatibilityClick) onTap();
  };
  button.addEventListener("pointerdown", onPointerDown, { passive: false });
  button.addEventListener("click", onClick);
  return () => {
    button.removeEventListener("pointerdown", onPointerDown);
    button.removeEventListener("click", onClick);
  };
}
