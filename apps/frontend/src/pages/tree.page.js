import { pageHeader } from '../js/components/page-header/page-header.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { dropdown } from '../js/components/dropdown/dropdown.js';
import { toastProblem } from '../js/components/toast/toast.js';
import { card } from '../js/components/cards/cards.js';
import { drawTree } from '../js/components/family-tree/family-tree.js';
import { getTree } from '../js/services/members.service.js';
import { el } from '../js/utils/dom.js';
import { downloadPdf, downloadPng } from '../js/utils/export-image.js';
import { loadPhotos } from '../js/utils/tree-photos.js';
import { bloodline, buildGraph } from '../js/utils/tree-graph.js';

const ZOOM = { min: 0.2, max: 2.5, step: 1.25 };
const FILE_NAME = 'family-tree';

export async function renderTreePage(container, { user }) {
  const { members, links, problems } = await getTree();
  const heading = pageHeader({
    title: 'Family tree',
    lead: 'Point at someone to see their ancestors and descendants. Drag to move.',
  });
  if (members.length === 0) {
    container.replaceChildren(
      heading,
      emptyState({
        icon: 'tree',
        title: 'Nobody here yet',
        text: 'The tree is drawn from the family members and how they are related.',
        action: ['#/members', 'Go to family members'],
      }),
    );
    return;
  }

  const graph = buildGraph(members, links);
  const collapsed = new Set();
  const frame = el('div', {
    class: 'tree',
    tabindex: '0',
    role: 'group',
    'aria-label': 'Tree view',
  });
  const focus = el(
    'select',
    { id: 'tree-focus', onchange: () => draw() },
    ...members.map(({ id, fullName }) => el('option', { value: id }, fullName)),
  );
  focus.value = members.find(({ userId }) => userId === user.id)?.id ?? members[0].id;
  let zoom = 1;
  let photos = new Map();

  function draw() {
    const { scrollLeft, scrollTop } = frame;
    const onToggle = (id) => {
      if (!collapsed.delete(id)) collapsed.add(id);
      draw();
      // Redrawing replaced the button that had the focus.
      frame.querySelector(`[data-person="${id}"]`)?.focus();
    };
    frame.replaceChildren(
      drawTree({ graph, focus: focus.value, collapsed, zoom, photos, onToggle }),
    );
    frame.scrollLeft = scrollLeft;
    frame.scrollTop = scrollTop;
  }

  function zoomTo(value) {
    const next = Math.min(ZOOM.max, Math.max(ZOOM.min, value));
    // Keep the middle of the view in the middle.
    const middleX = (frame.scrollLeft + frame.clientWidth / 2) / zoom;
    const middleY = (frame.scrollTop + frame.clientHeight / 2) / zoom;
    zoom = next;
    draw();
    frame.scrollLeft = middleX * zoom - frame.clientWidth / 2;
    frame.scrollTop = middleY * zoom - frame.clientHeight / 2;
  }
  const fit = () => {
    const { width, height } = frame.firstChild.dataset;
    zoomTo(Math.min(1, frame.clientWidth / width, frame.clientHeight / height));
  };

  frame.addEventListener(
    'wheel',
    (event) => {
      // Ctrl + wheel is also what a trackpad pinch sends. A plain wheel still scrolls.
      if (!event.ctrlKey) return;
      event.preventDefault();
      zoomTo(zoom * Math.exp(-event.deltaY / 300));
    },
    { passive: false },
  );

  const choose = (event) => showLine(event.target.closest?.('[data-id]')?.dataset.id);
  /** Everyone above and below this person stays bright. */
  function showLine(id) {
    const related = id ? bloodline(graph, id) : new Set();
    frame.firstChild.classList.toggle('choosing', Boolean(id));
    for (const node of frame.querySelectorAll('[data-id], [data-people]')) {
      const people = node.dataset.id ? [node.dataset.id] : node.dataset.people.split(' ');
      const [child, ...parents] = people;
      node.classList.toggle(
        'related',
        related.has(child) && (!parents.length || parents.some((parent) => related.has(parent))),
      );
    }
  }
  frame.addEventListener('pointerover', (event) => event.pointerType === 'mouse' && choose(event));
  frame.addEventListener('pointerleave', () => showLine(null));
  frame.addEventListener('focusin', choose);
  frame.addEventListener('focusout', () => showLine(null));
  dragToMove(frame);

  const attempt = (work) => () => work().catch(toastProblem);
  const button = (label, action, name) =>
    el(
      'button',
      {
        type: 'button',
        class: 'secondary',
        'aria-label': name,
        onclick: action,
      },
      label,
    );

  container.replaceChildren(
    heading,
    el(
      'div',
      { class: 'tree-tools' },
      el(
        'div',
        { class: 'field' },
        el('label', { for: 'tree-focus' }, 'Show how people are related to'),
        focus,
      ),
      el(
        'div',
        { class: 'actions' },
        button('−', () => zoomTo(zoom / ZOOM.step), 'Zoom out'),
        button('+', () => zoomTo(zoom * ZOOM.step), 'Zoom in'),
        button('Fit', fit),
        dropdown('Save', [
          {
            label: 'As an image',
            onSelect: attempt(() => downloadPng(frame.firstChild, FILE_NAME)),
          },
          { label: 'As a PDF', onSelect: attempt(() => downloadPdf(frame.firstChild, FILE_NAME)) },
        ]),
      ),
    ),
    frame,
    ...(problems.length
      ? [
          card(
            'Please check',
            el(
              'ul',
              { class: 'list' },
              ...problems.map(({ memberIds, message }) =>
                el('li', {}, el('a', { href: `#/members/${memberIds[0]}` }, message)),
              ),
            ),
          ),
        ]
      : []),
  );
  draw();
  fit();

  // The tree is useful right away; the faces follow.
  photos = await loadPhotos(members);
  if (photos.size === 0) return;
  const controls = () => [...frame.querySelectorAll('a, [role="button"]')];
  const focused = controls().indexOf(document.activeElement);
  draw();
  controls()[focused]?.focus();
}

/** Moves the view with a pressed mouse. Fingers already do this. */
function dragToMove(frame) {
  let start = null;
  let moved = false;
  frame.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    start = { x: event.clientX + frame.scrollLeft, y: event.clientY + frame.scrollTop };
    moved = false;
  });
  frame.addEventListener('pointermove', (event) => {
    if (!start) return;
    if (event.buttons === 0) return stop();
    const [left, top] = [start.x - event.clientX, start.y - event.clientY];
    if (Math.hypot(left - frame.scrollLeft, top - frame.scrollTop) > 4) moved = true;
    if (!moved) return;
    frame.classList.add('dragging');
    frame.scrollTo(left, top);
  });
  const stop = () => {
    start = null;
    frame.classList.remove('dragging');
  };
  frame.addEventListener('pointerup', stop);
  // Otherwise the browser drags the link, or opens the person at the end.
  frame.addEventListener('dragstart', (event) => event.preventDefault());
  frame.addEventListener(
    'click',
    (event) => {
      if (moved) event.preventDefault();
      moved = false;
    },
    { capture: true },
  );
}
