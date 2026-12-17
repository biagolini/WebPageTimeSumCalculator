document.getElementById('addRowBtn').addEventListener('click', () => addEntry());
document.getElementById('addActivityBtn').addEventListener('click', () => addActivity());
document.getElementById('clearAllBtn').addEventListener('click', clearAll);
document.getElementById('copySummaryBtn').addEventListener('click', copySummary);
document.getElementById('langPt').addEventListener('click', () => setLanguage('pt'));
document.getElementById('langEn').addEventListener('click', () => setLanguage('en'));
document.getElementById('langEs').addEventListener('click', () => setLanguage('es'));
document.getElementById('langIt').addEventListener('click', () => setLanguage('it'));
document.getElementById('settingsBtn').addEventListener('click', toggleSettingsMenu);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.getElementById('settingsOverlay').hidden) toggleSettingsMenu();
});
document.getElementById('treadmillForm').addEventListener('submit', event => {
  event.preventDefault();
  addTreadmillOption();
});
document.getElementById('gymName').addEventListener('input', event => {
  settings.gym = event.target.value;
  saveSettings();
  updateCopySummary();
});
document.getElementById('sameTreadmill').addEventListener('change', event => {
  setSameTreadmill(event.target.checked);
});
document.getElementById('globalTreadmill').addEventListener('change', event => {
  settings.treadmill = event.target.value;
  saveSettings();
  updateCopySummary();
});
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

window.onload = function () {
  currentLang = localStorage.getItem('lang') || 'en';
  loadSettings();
  applyLanguage();
  loadPreviousEntries();
};

let entryCounter = 0;
let currentLang = 'en';

// Session settings: time mode ('sum' or 'continuous'), gym name and the shared treadmill.
const settings = { mode: 'sum', gym: '', sameTreadmill: false, treadmill: '' };
// Treadmill IDs registered by the user in the settings menu.
let treadmills = [];

// Reads a JSON value from localStorage, returning the fallback when missing or corrupt.
function readStorage(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value === null || value === undefined ? fallback : value;
  } catch (e) {
    return fallback;
  }
}

function saveSettings() {
  localStorage.setItem('settings', JSON.stringify(settings));
}

function saveTreadmills() {
  localStorage.setItem('treadmills', JSON.stringify(treadmills));
}

// Restores settings and registered treadmills, then syncs the setup controls.
function loadSettings() {
  const saved = readStorage('settings', {});
  settings.mode = saved.mode === 'continuous' ? 'continuous' : 'sum';
  settings.gym = typeof saved.gym === 'string' ? saved.gym : '';
  settings.sameTreadmill = saved.sameTreadmill === true;
  settings.treadmill = typeof saved.treadmill === 'string' ? saved.treadmill : '';

  const savedTreadmills = readStorage('treadmills', []);
  treadmills = Array.isArray(savedTreadmills) ? savedTreadmills.filter(v => typeof v === 'string') : [];

  document.getElementById('gymName').value = settings.gym;
  document.getElementById('sameTreadmill').checked = settings.sameTreadmill;
}

// Switches between separate times ('sum') and a continuous clock ('continuous').
function setMode(mode) {
  settings.mode = mode === 'continuous' ? 'continuous' : 'sum';
  saveSettings();
  applySetupState();
  updateSums();
}

// Turns the shared treadmill on or off. Turning it off seeds every segment with the shared value.
function setSameTreadmill(enabled) {
  settings.sameTreadmill = enabled;
  if (!enabled && settings.treadmill) {
    document.querySelectorAll('[data-field="treadmill"]').forEach(select => {
      if (!select.value) select.value = settings.treadmill;
    });
    saveEntries();
  }
  saveSettings();
  applySetupState();
  updateCopySummary();
}

// Reflects settings in the UI: mode buttons and hint, shared treadmill field, card visibility.
function applySetupState() {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    const active = btn.dataset.mode === settings.mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.getElementById('modeHint').textContent =
    t(settings.mode === 'continuous' ? 'mode.continuousHint' : 'mode.sumHint');
  document.getElementById('globalTreadmillField').hidden = !settings.sameTreadmill;
  document.getElementById('entriesContainer').classList.toggle('same-treadmill', settings.sameTreadmill);
}

// Builds the <option> list for a treadmill select, keeping a removed ID that is still selected.
function treadmillOptionsHtml(selected) {
  const ids = selected && !treadmills.includes(selected) ? [selected, ...treadmills] : treadmills;
  const placeholder = treadmills.length === 0 && !selected ? t('treadmill.none') : t('treadmill.choose');
  const options = ids.map(id =>
    `<option value="${escapeHtml(id)}"${id === selected ? ' selected' : ''}>${escapeHtml(id)}</option>`);
  return `<option value="">${placeholder}</option>${options.join('')}`;
}

// Rebuilds every treadmill select (shared and per card) after the list or language changes.
function refreshTreadmillSelects() {
  const selects = [document.getElementById('globalTreadmill'), ...document.querySelectorAll('[data-field="treadmill"]')];
  selects.forEach(select => {
    select.innerHTML = treadmillOptionsHtml(select === selects[0] ? settings.treadmill : select.value);
  });
}

// Renders the registered treadmills in the settings menu, each with a remove button.
function renderTreadmillList() {
  const list = document.getElementById('treadmillList');
  list.innerHTML = '';
  if (treadmills.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'treadmill-empty';
    empty.textContent = t('settings.empty');
    list.appendChild(empty);
    return;
  }
  treadmills.forEach(id => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = id;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-btn';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `${t('settings.remove')} ${id}`);
    remove.addEventListener('click', () => removeTreadmillOption(id));
    item.append(name, remove);
    list.appendChild(item);
  });
}

// Adds the typed treadmill ID to the registered options, ignoring blanks and duplicates.
function addTreadmillOption() {
  const input = document.getElementById('treadmillNew');
  const id = input.value.trim();
  const exists = treadmills.some(v => v.toLowerCase() === id.toLowerCase());
  if (id && !exists) {
    treadmills.push(id);
    saveTreadmills();
    renderTreadmillList();
    refreshTreadmillSelects();
  }
  input.value = '';
  input.focus();
}

function removeTreadmillOption(id) {
  treadmills = treadmills.filter(v => v !== id);
  saveTreadmills();
  renderTreadmillList();
  refreshTreadmillSelects();
}

// The gear opens the full-page settings menu and closes it when pressed again.
function toggleSettingsMenu() {
  const overlay = document.getElementById('settingsOverlay');
  const open = overlay.hidden;
  overlay.hidden = !open;
  document.body.classList.toggle('menu-open', open);
  updateGearLabel();
}

function updateGearLabel() {
  const btn = document.getElementById('settingsBtn');
  const open = !document.getElementById('settingsOverlay').hidden;
  const label = t(open ? 'settings.close' : 'settings.open');
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.classList.toggle('active', open);
}

// Looks up a translation key for the current language, falling back to English then the key itself.
function t(key) {
  const lang = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
  return lang[key] || TRANSLATIONS.en[key] || key;
}

// Switches language, persists the choice, and re-renders every translatable element and card.
function setLanguage(lang) {
  if (!TRANSLATIONS[lang]) return;
  currentLang = lang;
  localStorage.setItem('lang', lang);
  applyLanguage();
}

// Applies the current language to static elements, card labels, and the summary.
function applyLanguage() {
  document.documentElement.lang = currentLang;

  // Static elements tagged with data-i18n (text content).
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });

  // Active state on the language buttons.
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === currentLang);
  });

  // Re-label every existing card (type title, field labels, placeholders).
  document.querySelectorAll('.entry-card').forEach(relabelCard);

  // Page-level placeholders, setup state, treadmill selects, settings menu and gear label.
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  applySetupState();
  refreshTreadmillSelects();
  renderTreadmillList();
  updateGearLabel();

  updateSums();
}

// Updates the translatable labels inside a single card without touching its values.
function relabelCard(card) {
  const type = card.dataset.type;
  const numberEl = card.querySelector('.entry-number');
  if (numberEl) {
    const label = type === 'activity' ? t('card.activity') : t('card.run');
    numberEl.textContent = `${label} ${numberEl.dataset.index}`;
  }

  card.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  card.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
}

// Attaches input listeners that validate, recalculate and persist on every change.
function attachListeners(card) {
  const inputs = card.querySelectorAll('input, textarea, select');
  inputs.forEach(input => {
    input.addEventListener('input', () => {
      if (input.tagName === 'INPUT') {
        validateInput(input);
      }
      updateSums();
      saveEntries();
    });
  });
}

// Shared comment field markup used by both run and activity cards.
function commentFieldHtml(comment) {
  return `
    <div class="input-field input-field-text">
      <label data-i18n="field.comment">Comment (optional)</label>
      <textarea data-field="comment" rows="1" data-i18n-placeholder="placeholder.comment"
        placeholder="e.g. on an incline">${escapeHtml(comment)}</textarea>
    </div>
  `;
}

// Creates a run card (distance + time + incline + treadmill + optional comment).
// A treadmill left undefined is copied from the last run card so repeated segments need no retyping.
function addEntry(distance = 0, hour = 0, minute = 0, second = 0, comment = '', incline = 0, treadmill) {
  entryCounter++;
  const container = document.getElementById('entriesContainer');

  if (treadmill === undefined) {
    const lastSelect = Array.from(container.querySelectorAll('[data-field="treadmill"]')).pop();
    treadmill = lastSelect ? lastSelect.value : settings.treadmill;
  }

  const entryCard = document.createElement('div');
  entryCard.className = 'entry-card';
  entryCard.dataset.entryId = entryCounter;
  entryCard.dataset.type = 'run';

  entryCard.innerHTML = `
    <div class="entry-header">
      <span class="entry-number" data-index="${entryCounter}">${t('card.run')} ${entryCounter}</span>
      <button class="delete-btn" onclick="deleteEntry(${entryCounter})">×</button>
    </div>

    <div class="input-group">
      <div class="input-field">
        <label data-i18n="field.distance">Distance</label>
        <input type="number" step="0.1" min="0" value="${distance}" data-field="distance">
      </div>
      <div class="input-field">
        <label data-i18n="field.hours">Hours</label>
        <input type="number" min="0" max="23" value="${hour}" data-field="hour">
      </div>
      <div class="input-field">
        <label data-i18n="field.minutes">Minutes</label>
        <input type="number" min="0" max="59" value="${minute}" data-field="minute">
      </div>
      <div class="input-field">
        <label data-i18n="field.seconds">Seconds</label>
        <input type="number" min="0" max="59" value="${second}" data-field="second">
      </div>
    </div>

    <div class="input-group input-group-meta">
      <div class="input-field">
        <label data-i18n="field.incline">Incline (%)</label>
        <input type="number" step="0.5" min="0" max="40" value="${incline}" data-field="incline">
      </div>
      <div class="input-field input-field-select treadmill-field">
        <label data-i18n="field.treadmill">Treadmill</label>
        <select data-field="treadmill">${treadmillOptionsHtml(treadmill)}</select>
      </div>
    </div>

    ${commentFieldHtml(comment)}

    <div class="sum-display">
      <span class="sum-label" data-i18n="card.cumulative">${t('card.cumulative')}</span> <span class="sum-time">00:00:00</span>
    </div>
  `;

  container.appendChild(entryCard);
  attachListeners(entryCard);
  updateSums();
}

// Creates an activity card (time + free text + optional comment, e.g. strength training).
function addActivity(hour = 0, minute = 0, second = 0, text = '', comment = '') {
  entryCounter++;
  const container = document.getElementById('entriesContainer');

  const activityCard = document.createElement('div');
  activityCard.className = 'entry-card activity-card';
  activityCard.dataset.entryId = entryCounter;
  activityCard.dataset.type = 'activity';

  activityCard.innerHTML = `
    <div class="entry-header">
      <span class="entry-number" data-index="${entryCounter}">${t('card.activity')} ${entryCounter}</span>
      <button class="delete-btn" onclick="deleteEntry(${entryCounter})">×</button>
    </div>

    <div class="input-group input-group-activity">
      <div class="input-field">
        <label data-i18n="field.hours">Hours</label>
        <input type="number" min="0" max="23" value="${hour}" data-field="hour">
      </div>
      <div class="input-field">
        <label data-i18n="field.minutes">Minutes</label>
        <input type="number" min="0" max="59" value="${minute}" data-field="minute">
      </div>
      <div class="input-field">
        <label data-i18n="field.seconds">Seconds</label>
        <input type="number" min="0" max="59" value="${second}" data-field="second">
      </div>
    </div>

    <div class="input-field input-field-text">
      <label data-i18n="field.activity">Activity</label>
      <textarea data-field="text" rows="1" data-i18n-placeholder="placeholder.activity"
        placeholder="e.g. leg training">${escapeHtml(text)}</textarea>
    </div>

    ${commentFieldHtml(comment)}

    <div class="sum-display">
      <span class="sum-label" data-i18n="card.cumulative">${t('card.cumulative')}</span> <span class="sum-time">00:00:00</span>
    </div>
  `;

  container.appendChild(activityCard);
  attachListeners(activityCard);
  updateSums();
}

function deleteEntry(entryId) {
  const entryCard = document.querySelector(`[data-entry-id="${entryId}"]`);
  if (entryCard) {
    entryCard.remove();
    updateSums();
    saveEntries();
  }
}

function validateInput(input) {
  const field = input.dataset.field;

  if (field === 'incline') {
    const incline = parseFloat(input.value);
    if (incline < 0) input.value = 0;
    else if (incline > 40) input.value = 40;
    return;
  }

  let value = parseInt(input.value) || 0;

  if (field === 'hour' && value > 23) {
    input.value = 23;
  } else if ((field === 'minute' || field === 'second') && value > 59) {
    input.value = 59;
  } else if (value < 0) {
    input.value = 0;
  }
}

// Returns the time inputs (hour, minute, second) of a card regardless of its type.
function getTimeInputs(card) {
  return {
    hour: parseInt(card.querySelector('[data-field="hour"]').value) || 0,
    minute: parseInt(card.querySelector('[data-field="minute"]').value) || 0,
    second: parseInt(card.querySelector('[data-field="second"]').value) || 0
  };
}

// Turns the entered times (in seconds, card order) into segment durations.
// 'sum': each value is already a duration. 'continuous': each value is the clock reading at the end
// of the segment, so the duration is the difference from the previous reading (0 if it goes backwards).
function computeSegmentSeconds(enteredSeconds, mode) {
  let previous = 0;
  return enteredSeconds.map(entered => {
    if (mode !== 'continuous') return { seconds: entered, backwards: false };
    const backwards = entered < previous;
    const seconds = backwards ? 0 : entered - previous;
    previous = Math.max(previous, entered);
    return { seconds, backwards };
  });
}

// Pairs every card with its segment duration for the current time mode.
function getSegments() {
  const cards = Array.from(document.querySelectorAll('.entry-card'));
  const entered = cards.map(card => {
    const { hour, minute, second } = getTimeInputs(card);
    return hour * 3600 + minute * 60 + second;
  });
  return computeSegmentSeconds(entered, settings.mode).map((segment, i) => ({ entry: cards[i], ...segment }));
}

// Treadmill used by a card: the shared one when "same treadmill" is on, otherwise the card's own.
function getCardTreadmill(card) {
  return settings.sameTreadmill ? settings.treadmill : card.querySelector('[data-field="treadmill"]').value;
}

function updateSums() {
  let totalDistance = 0;
  let cumulativeSeconds = 0;
  let totalSeconds = 0;
  let runSeconds = 0;
  const continuous = settings.mode === 'continuous';

  getSegments().forEach(({ entry, seconds: entrySeconds, backwards }) => {
    // The cumulative time counts every card, runs and activities alike.
    cumulativeSeconds += entrySeconds;
    totalSeconds += entrySeconds;

    // Only runs contribute distance and run time (and therefore pace).
    if (entry.dataset.type === 'run') {
      const distance = parseFloat(entry.querySelector('[data-field="distance"]').value) || 0;
      totalDistance += distance;
      runSeconds += entrySeconds;
    }

    // Continuous mode shows the segment's own duration; separate mode shows the running total.
    const label = entry.querySelector('.sum-label');
    label.dataset.i18n = continuous ? 'card.segment' : 'card.cumulative';
    label.textContent = t(label.dataset.i18n);
    const sumDisplay = entry.querySelector('.sum-time');
    sumDisplay.textContent = formatTime(continuous ? entrySeconds : cumulativeSeconds);
    entry.querySelector('.sum-display').classList.toggle('sum-warn', backwards);
  });

  updateSummary(totalDistance, runSeconds, totalSeconds);
  updateCopySummary();
}

// Run time and pace ignore activity cards; total time includes them.
function updateSummary(totalDistance, runSeconds, totalSeconds) {
  const averagePaceSeconds = totalDistance > 0 ? runSeconds / totalDistance : 0;
  const paceMinutes = Math.floor(averagePaceSeconds / 60);
  const paceSeconds = Math.round(averagePaceSeconds % 60);

  document.getElementById('totalDistance').textContent = totalDistance.toFixed(1);
  document.getElementById('runTime').textContent = formatTime(runSeconds);
  document.getElementById('totalTime').textContent = formatTime(totalSeconds);
  document.getElementById('averagePace').textContent =
    totalDistance > 0 ? `${paceMinutes}:${paceSeconds.toString().padStart(2, '0')}` : '0:00';
}

// Builds the copyable summary, one line per card in display order and in the current language.
function updateCopySummary() {
  const lines = [];
  const gym = settings.gym.trim();
  if (gym) lines.push(`${t('summaryText.gym')}: ${gym}`);

  getSegments().forEach(({ entry, seconds: entrySeconds }) => {
    const timeStr = formatSummaryTime(entrySeconds);
    const comment = entry.querySelector('[data-field="comment"]').value.trim();
    const suffix = comment ? ` - ${comment}` : '';

    let line;
    if (entry.dataset.type === 'run') {
      const distance = parseFloat(entry.querySelector('[data-field="distance"]').value) || 0;
      const incline = parseFloat(entry.querySelector('[data-field="incline"]').value) || 0;
      const treadmill = getCardTreadmill(entry);
      line = `${formatDistance(distance)} km ${t('summaryText.in')} ${timeStr}`;
      if (incline > 0) line += `, ${t('summaryText.incline')} ${incline}%`;
      if (treadmill) line += `, ${t('summaryText.treadmill')} ${treadmill}`;
    } else {
      const text = entry.querySelector('[data-field="text"]').value.trim();
      line = `${timeStr} ${t('summaryText.of')} ${text || t('summaryText.activityFallback')}`;
    }
    lines.push(line + suffix);
  });

  document.getElementById('summaryText').value = lines.join('\n');
}

// Formats a distance as entered, letting whole numbers show without a decimal (2, 2.5).
function formatDistance(distance) {
  return distance.toString();
}

// H:MM:SS, with the hours part omitted when the duration is under one hour (MM:SS).
function formatSummaryTime(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatTime(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

// Escapes user text so it is safe to drop into the card's innerHTML on load.
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function copySummary() {
  const summaryText = document.getElementById('summaryText');
  const text = summaryText.value;
  if (!text) return;

  const btn = document.getElementById('copySummaryBtn');
  const done = () => {
    btn.textContent = t('copy.copied');
    setTimeout(() => { btn.textContent = t('copy.button'); }, 1500);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(summaryText, done));
  } else {
    fallbackCopy(summaryText, done);
  }
}

function fallbackCopy(textarea, done) {
  textarea.removeAttribute('readonly');
  textarea.select();
  document.execCommand('copy');
  textarea.setAttribute('readonly', '');
  window.getSelection().removeAllRanges();
  done();
}

function saveEntries() {
  const entries = [];
  document.querySelectorAll('.entry-card').forEach(entry => {
    const { hour, minute, second } = getTimeInputs(entry);
    const comment = entry.querySelector('[data-field="comment"]').value;
    if (entry.dataset.type === 'run') {
      const distance = entry.querySelector('[data-field="distance"]').value;
      const incline = entry.querySelector('[data-field="incline"]').value;
      const treadmill = entry.querySelector('[data-field="treadmill"]').value;
      entries.push({ type: 'run', distance, hour, minute, second, comment, incline, treadmill });
    } else {
      const text = entry.querySelector('[data-field="text"]').value;
      entries.push({ type: 'activity', hour, minute, second, text, comment });
    }
  });
  localStorage.setItem('entries', JSON.stringify(entries));
}

function loadPreviousEntries() {
  const entries = JSON.parse(localStorage.getItem('entries'));
  if (entries && entries.length > 0) {
    entries.forEach(entry => {
      if (entry.type === 'activity') {
        addActivity(entry.hour, entry.minute, entry.second, entry.text, entry.comment || '');
      } else {
        addEntry(entry.distance, entry.hour, entry.minute, entry.second, entry.comment || '',
          entry.incline || 0, entry.treadmill || '');
      }
    });
  } else {
    addEntry();
  }
}

function clearAll() {
  document.getElementById('entriesContainer').innerHTML = '';
  entryCounter = 0;
  localStorage.removeItem('entries');
  addEntry();
}
