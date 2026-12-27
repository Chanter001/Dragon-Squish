// Count each independent pointer contact as one tap. Pointer Events deliver
// separate pointerdown events for simultaneous fingers on the same target.
export function bindMultiTouchTap(button, onTap) {
  if (!button || typeof button.addEventListener !== "function" || typeof onTap !== "function") {
    throw new TypeError("A button and tap callback are required.");
  }
  const onPointerDown = (event) => {
    if (!["touch", "pen", "mouse"].includes(event.pointerType)) return;
    // Only the primary button is a valid squeeze gesture for mouse and pen.
    // Touch contacts report button 0 and remain independently countable.
    if ((event.pointerType === "mouse" || event.pointerType === "pen") && event.button !== 0) return;
    event.preventDefault();
    onTap();
  };
  // Preserve keyboard and assistive-technology activation without counting
  // the compatibility click generated after a pointer interaction twice.
  const onClick = (event) => {
    if (event.detail === 0) onTap();
  };
  button.addEventListener("pointerdown", onPointerDown, { passive: false });
  button.addEventListener("click", onClick);
  return () => {
    button.removeEventListener("pointerdown", onPointerDown);
    button.removeEventListener("click", onClick);
  };
}
