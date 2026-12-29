import { el } from '../../utils/dom.js';

/**
 * Divides a long form into steps. The form itself, its checks and its saving stay the same.
 * `steps`: [{ title, fields, choices }], with field names and the legends of `addPeopleChoice`
 * groups. Everything in the form must belong to a step.
 */
export function wizard(form, steps) {
  const submit = form.querySelector('[type="submit"]');
  const groups = new Map(
    [...form.querySelectorAll('fieldset')].map((group) => [
      group.querySelector('legend').textContent,
      group,
    ]),
  );
  const parts = steps.map(({ title, fields = [], choices = [] }) => {
    const content = [
      ...fields.map((name) => form.elements[name].closest('.field')),
      ...choices.map((legend) => groups.get(legend)).filter(Boolean),
    ];
    return el('div', { class: 'wizard-step', role: 'group', 'aria-label': title }, ...content);
  });
  form.prepend(...parts);

  const marks = steps.map(({ title }) => el('li', {}, el('span', {}, title)));
  const position = el('p', { class: 'muted', 'aria-live': 'polite' });
  const button = (label, onclick, className) =>
    el('button', { type: 'button', class: className, onclick }, label);
  const back = button('Back', () => show(current - 1, true), 'secondary');
  const next = button('Next', () => goOn());
  submit.before(back, next);
  form.classList.add('wizard');
  // The browser cannot point at a field in a hidden step, so the steps are checked here.
  form.noValidate = true;
  // Capturing, to be asked before the form's own handler.
  form.addEventListener(
    'submit',
    (event) => {
      // Enter in an earlier step goes on instead of saving.
      const ready = current === steps.length - 1 && steps.every((_, index) => complete(index));
      if (ready) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (current < steps.length - 1) goOn();
    },
    { capture: true },
  );
  // The server refused a field: show the step it is in.
  form.addEventListener('field-error', ({ target }) => {
    show(parts.findIndex((part) => part.contains(target)));
  });

  let current = 0;
  show(0);
  form.prepend(el('ol', { class: 'wizard-steps' }, ...marks), position);
  return form;

  function show(index, focus = false) {
    current = index;
    const last = index === steps.length - 1;
    parts.forEach((part, i) => (part.hidden = i !== index));
    marks.forEach((mark, i) => {
      mark.className = i < index ? 'done' : '';
      if (i === index) mark.setAttribute('aria-current', 'step');
      else mark.removeAttribute('aria-current');
    });
    position.textContent = `Step ${index + 1} of ${steps.length}: ${steps[index].title}`;
    back.hidden = index === 0;
    next.hidden = last;
    submit.hidden = !last;
    if (focus) parts[index].querySelector('input, select, textarea')?.focus();
  }

  /** The first invalid field of a step, which the browser then explains. */
  function complete(index) {
    const invalid = [...parts[index].querySelectorAll('input, select, textarea')].find(
      (input) => !input.checkValidity(),
    );
    if (!invalid) return true;
    if (index !== current) show(index);
    invalid.reportValidity();
    return false;
  }

  function goOn() {
    if (complete(current)) show(current + 1, true);
  }
}
