'use client';

import {useEffect} from 'react';

// Keep the same editing behavior for project budgets and budget templates,
// including fields nested inside labels and draggable rows.
export function installBudgetFieldEditing(root: Document) {
  function isEditor(value: EventTarget | null): value is HTMLInputElement | HTMLTextAreaElement {
    return value instanceof HTMLElement && value.matches(
      '.budget-dialog input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=hidden]), .budget-dialog textarea',
    );
  }

  function finishOnEnter(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || !isEditor(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.target.blur();
  }

  function finishOnOutsideClick(event: PointerEvent) {
    const active = root.activeElement;
    if (!isEditor(active) || !(event.target instanceof Node) || active.contains(event.target)) return;
    // Clicking the editor's own label should still activate that editor.
    if (event.target instanceof Element && event.target.closest('label')?.contains(active)) return;
    active.blur();
  }

  root.addEventListener('keydown', finishOnEnter, true);
  root.addEventListener('pointerdown', finishOnOutsideClick, true);
  return () => {
    root.removeEventListener('keydown', finishOnEnter, true);
    root.removeEventListener('pointerdown', finishOnOutsideClick, true);
  };
}

export default function BudgetFieldEditing() {
  useEffect(() => installBudgetFieldEditing(document), []);
  return null;
}
