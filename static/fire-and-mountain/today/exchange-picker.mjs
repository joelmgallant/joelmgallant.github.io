// The haiku-day Exchange move: tap one of four options, guess the other person's pick, optionally add a short note.
import { ApiError } from './exchange-api.mjs';
import { otherName } from './exchange-core.mjs';
import { playSting } from './exchange-sounds.mjs';
import { element } from './exchange-ui.mjs';

const MAX_NOTE = 140;

/** A row of four toggle buttons; onChoose(index) fires on every tap. */
function optionRow(options, className, chosen, onChoose) {
  const buttons = options.map((option, index) => {
    const button = element('button', { type: 'button', className, textContent: option });
    button.setAttribute('aria-pressed', String(index === chosen));
    button.addEventListener('click', () => {
      buttons.forEach((other, otherIndex) => other.setAttribute('aria-pressed', String(otherIndex === index)));
      onChoose(index);
    });
    return button;
  });
  return element('div', { className: `${className}-row`, role: 'group' }, ...buttons);
}

/** Builds the pick form. `existing` pre-fills an edit; onSaved gets the API response; onCancel (optional) abandons an edit. */
export function createPicker({ api, date, me, options, existing, onSaved, onCancel }) {
  const draft = { pick: existing?.pick ?? null, guess: existing?.guess ?? null };
  const status = element('p', { className: 'composer-status', role: 'status' });
  const lockButton = element('button', { type: 'button', className: 'big-button lock', textContent: 'Lock it in' });
  const refresh = () => { lockButton.disabled = draft.pick === null || draft.guess === null; };

  const note = element('textarea', { className: 'answer-input', maxLength: MAX_NOTE, rows: 2, placeholder: 'A few words, if you like…', value: existing?.text ?? '' });
  const noteBox = element('div', { className: 'note-box', hidden: !existing?.text }, note);
  const noteToggle = element('button', { type: 'button', className: 'mini note-toggle', textContent: '+ add a note', hidden: Boolean(existing?.text) });
  noteToggle.addEventListener('click', () => { noteBox.hidden = false; noteToggle.hidden = true; note.focus(); });

  lockButton.addEventListener('click', async () => {
    lockButton.disabled = true;
    status.textContent = 'Locking it in…';
    try {
      const updated = await api.put(date, { pick: draft.pick, guess: draft.guess, text: note.value.trim() || undefined });
      playSting('lock');
      onSaved(updated);
    } catch (error) {
      playSting('buzz');
      status.textContent = error instanceof ApiError && error.status === 409 ? "Too late, this round's closed." : `${error.message} Try again?`;
      refresh();
    }
  });
  refresh();

  const cancel = onCancel ? element('button', { type: 'button', className: 'mini', textContent: 'Never mind' }) : null;
  cancel?.addEventListener('click', onCancel);
  return element('div', { className: 'composer picker' },
    element('p', { className: 'pick-label', textContent: 'Your pick' }),
    optionRow(options, 'pick-option', draft.pick, (index) => { draft.pick = index; refresh(); }),
    element('p', { className: 'pick-label', textContent: `And ${otherName(me)} picked…?` }),
    optionRow(options, 'guess-option', draft.guess, (index) => { draft.guess = index; refresh(); }),
    noteToggle, noteBox,
    element('div', { className: 'composer-actions' }, lockButton, cancel), status);
}
