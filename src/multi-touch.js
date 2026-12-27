// Count each independent pointer contact as one tap. Pointer Events deliver
// separate pointerdown events for simultaneous fingers on the same target.
export function bindMultiTouchTap(button, onTap) {
  if (!button || typeof button.addEventListener !== "function" || typeof onTap !== "function") {
    throw new TypeError("A button and tap callback are required.");
  }
  const onPointerDown = (event) => {
    if (!["touch", "pen", "mouse"].includes(event.pointerType)) return;
    // Ignore secondary mouse/pen buttons (right click, barrel button) so they
    // cannot accidentally score as a deliberate squeeze.
    if (event.pointerType !== "touch" && event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    onTap();
  };
  // Keyboard/assistive-technology clicks have no pointerType. Touch-generated
  // compatibility clicks may also have detail === 0, so detail alone is unsafe.
  const onClick = (event) => {
    if (event.detail === 0 && !event.pointerType) onTap();
  };
  button.addEventListener("pointerdown", onPointerDown, { passive: false });
  button.addEventListener("click", onClick);
  return () => {
    button.removeEventListener("pointerdown", onPointerDown);
    button.removeEventListener("click", onClick);
  };
}
