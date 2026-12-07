/**
 * An invisible focus target for the top of a Sheet. <dialog>.showModal() focuses the first focusable element,
 * which in an edit form is a text box and pops up the keyboard; an element with the autofocus attribute wins instead.
 * The attribute is set from the ref because React's autoFocus only calls focus() and does not render the attribute.
 */
export function FocusAnchor() {
  return <div ref={(el) => el?.setAttribute("autofocus", "")} tabIndex={-1} className="outline-none" aria-hidden="true" />;
}
