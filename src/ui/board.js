const NOTES = {
  global: 'Best score per device, worldwide. Your best is shared under a random name and ID, nothing else.',
  local: 'Showing this device only.',
  offline: 'Leaderboard unreachable. Showing this device only.',
};

/** Draws the leaderboard panel: mode tabs, ranked rows and a status note. */
export class BoardView {
  constructor(root) {
    this.list = root.querySelector('[data-board="rows"]');
    this.note = root.querySelector('[data-board="note"]');
    this.tabs = [...root.querySelectorAll('[data-board-mode]')];
    this.request = 0;
  }

  /** `fetchRows` resolves to { rows, scope }; only the latest call is drawn. */
  async show(mode, fetchRows) {
    const request = ++this.request;
    for (const tab of this.tabs) tab.setAttribute('aria-checked', String(tab.dataset.boardMode === mode));
    this.list.replaceChildren();
    this.note.textContent = 'Loading…';
    const { rows, scope } = await fetchRows();
    if (request !== this.request) return;
    this.list.replaceChildren(...rows.map(rowElement));
    this.note.textContent = rows.length ? NOTES[scope] : 'No scores yet. Play a run to set the first one.';
  }
}

function rowElement({ name, score, you }, i) {
  const li = document.createElement('li');
  if (you) li.className = 'you';
  // textContent, never innerHTML: names come from a server.
  const cells = [['rank', i + 1], ['name', you ? `${name} (you)` : name], ['points', Number(score).toLocaleString()]];
  for (const [cls, text] of cells) {
    const span = document.createElement('span');
    span.className = cls;
    span.textContent = text;
    li.append(span);
  }
  return li;
}
