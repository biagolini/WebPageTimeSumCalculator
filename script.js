document.getElementById('addRowBtn').addEventListener('click', () => addEntry());
document.getElementById('addActivityBtn').addEventListener('click', () => addActivity());
document.getElementById('clearAllBtn').addEventListener('click', clearAll);
document.getElementById('copySummaryBtn').addEventListener('click', copySummary);
document.querySelectorAll('.lang-btn').forEach(btn => {
  btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
});
document.getElementById('settingsBtn').addEventListener('click', toggleSettingsMenu);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.getElementById('settingsOverlay').hidden) toggleSettingsMenu();
});
document.getElementById('gymForm').addEventListener('submit', event => {
  event.preventDefault();
  addGym();
});
document.getElementById('gymSelect').addEventListener('change', event => setGym(event.target.value));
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
document.querySelectorAll('.unit-btn').forEach(btn => {
  btn.addEventListener('click', () => setUnits(btn.dataset.units));
});

window.onload = function () {
  currentLang = localStorage.getItem('lang') || 'en';
  loadSettings();
  applyLanguage();
  loadPreviousEntries();
};

let entryCounter = 0;
let currentLang = 'en';

const KM_PER_MILE = 1.609344;

// Session settings: time mode ('sum' or 'continuous'), selected gym, shared treadmill and distance units.
const settings = { mode: 'sum', gymId: '', sameTreadmill: false, treadmill: '', units: 'metric' };
// Gyms registered in the settings menu: [{ id, name, treadmills: [string] }].
let gyms = [];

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

function saveGyms() {
  localStorage.setItem('gyms', JSON.stringify(gyms));
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Restores settings and gyms. Older data (a free-text gym and a flat treadmill list) becomes one gym.
function loadSettings() {
  const saved = readStorage('settings', {});
  settings.mode = saved.mode === 'continuous' ? 'continuous' : 'sum';
  settings.units = saved.units === 'imperial' ? 'imperial' : 'metric';
  settings.sameTreadmill = saved.sameTreadmill === true;
  settings.treadmill = typeof saved.treadmill === 'string' ? saved.treadmill : '';
  settings.gymId = typeof saved.gymId === 'string' ? saved.gymId : '';

  const savedGyms = readStorage('gyms', null);
  if (Array.isArray(savedGyms)) {
    gyms = savedGyms
      .filter(g => g && typeof g.name === 'string' && g.id)
      .map(g => ({
        id: String(g.id),
        name: g.name,
        treadmills: Array.isArray(g.treadmills) ? g.treadmills.filter(v => typeof v === 'string') : []
      }));
  } else {
    const legacyName = typeof saved.gym === 'string' ? saved.gym.trim() : '';
    const legacyList = readStorage('treadmills', []);
    const legacyTreadmills = Array.isArray(legacyList) ? legacyList.filter(v => typeof v === 'string') : [];
    if (legacyName || legacyTreadmills.length > 0) {
      gyms = [{ id: newId(), name: legacyName || 'Gym', treadmills: legacyTreadmills }];
      settings.gymId = gyms[0].id;
    }
    saveGyms();
  }
  if (!gyms.some(g => g.id === settings.gymId)) settings.gymId = '';
  document.getElementById('sameTreadmill').checked = settings.sameTreadmill;
}

function getSelectedGym() {
  return gyms.find(g => g.id === settings.gymId) || null;
}

// Treadmill IDs of the selected gym (empty when no gym is chosen).
function getGymTreadmills() {
  const gym = getSelectedGym();
  return gym ? gym.treadmills : [];
}

// Switches between separate times ('sum') and a continuous clock ('continuous').
function setMode(mode) {
  settings.mode = mode === 'continuous' ? 'continuous' : 'sum';
  saveSettings();
  applySetupState();
  updateSums();
}

// Switches distance units. Distances are stored in km, so only what is displayed changes.
function setUnits(units) {
  settings.units = units === 'imperial' ? 'imperial' : 'metric';
  saveSettings();
  refreshDistanceInputs();
  applySetupState();
  updateSums();
}

// Chooses the gym. Treadmill choices that do not exist in the new gym are cleared.
function setGym(gymId) {
  settings.gymId = gyms.some(g => g.id === gymId) ? gymId : '';
  const available = getGymTreadmills();
  if (!available.includes(settings.treadmill)) settings.treadmill = '';
  document.querySelectorAll('[data-field="treadmill"]').forEach(select => {
    if (!available.includes(select.value)) select.value = '';
  });
  saveSettings();
  refreshTreadmillSelects();
  saveEntries();
  updateCopySummary();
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

// Reflects settings in the UI: mode and unit buttons, hint, unit labels, shared treadmill, card visibility.
function applySetupState() {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    const active = btn.dataset.mode === settings.mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('.unit-btn').forEach(btn => {
    const active = btn.dataset.units === settings.units;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('.unit-dist').forEach(el => {
    el.textContent = distanceUnit();
  });
  document.getElementById('modeHint').textContent =
    t(settings.mode === 'continuous' ? 'mode.continuousHint' : 'mode.sumHint');
  document.getElementById('globalTreadmillField').hidden = !settings.sameTreadmill;
  document.getElementById('entriesContainer').classList.toggle('same-treadmill', settings.sameTreadmill);
}

function distanceUnit() {
  return settings.units === 'imperial' ? 'mi' : 'km';
}

// Display units per kilometre (1 for metric).
function distanceFactor() {
  return settings.units === 'imperial' ? 1 / KM_PER_MILE : 1;
}

// Converts stored kilometres to the displayed unit, rounded to two decimals.
function kmToDisplay(km) {
  return Math.round(km * distanceFactor() * 100) / 100;
}

// Exact kilometres kept on a card's distance input (what is saved and summed).
function getDistanceKm(card) {
  return parseFloat(card.querySelector('[data-field="distance"]').dataset.km) || 0;
}

// Re-renders every distance input in the current unit from its stored kilometres.
function refreshDistanceInputs() {
  document.querySelectorAll('[data-field="distance"]').forEach(input => {
    input.value = kmToDisplay(parseFloat(input.dataset.km) || 0);
  });
}

// Builds the <option> list for a treadmill select, keeping a removed ID that is still selected.
function treadmillOptionsHtml(selected) {
  const list = getGymTreadmills();
  const ids = selected && !list.includes(selected) ? [selected, ...list] : list;
  let placeholder = t('treadmill.choose');
  if (!selected && list.length === 0) placeholder = t(getSelectedGym() ? 'treadmill.none' : 'treadmill.noGym');
  const options = ids.map(id =>
    `<option value="${escapeHtml(id)}"${id === selected ? ' selected' : ''}>${escapeHtml(id)}</option>`);
  return `<option value="">${placeholder}</option>${options.join('')}`;
}

// Rebuilds every treadmill select (shared and per card) after the gym, list or language changes.
function refreshTreadmillSelects() {
  const shared = document.getElementById('globalTreadmill');
  shared.innerHTML = treadmillOptionsHtml(settings.treadmill);
  document.querySelectorAll('[data-field="treadmill"]').forEach(select => {
    select.innerHTML = treadmillOptionsHtml(select.value);
  });
}

// Rebuilds the gym select on the main page.
function refreshGymSelect() {
  const select = document.getElementById('gymSelect');
  const placeholder = t(gyms.length > 0 ? 'gym.choose' : 'gym.none');
  const options = gyms.map(g =>
    `<option value="${escapeHtml(g.id)}"${g.id === settings.gymId ? ' selected' : ''}>${escapeHtml(g.name)}</option>`);
  select.innerHTML = `<option value="">${placeholder}</option>${options.join('')}`;
}

// Renders the gyms in the settings menu, each with its treadmill chips and an add-treadmill form.
function renderGymList() {
  const list = document.getElementById('gymList');
  list.innerHTML = '';
  if (gyms.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'gym-empty';
    empty.textContent = t('settings.empty');
    list.appendChild(empty);
    return;
  }

  gyms.forEach(gym => {
    const item = document.createElement('li');
    item.className = 'gym-item';

    const head = document.createElement('div');
    head.className = 'gym-head';
    const name = document.createElement('span');
    name.className = 'gym-name';
    name.textContent = gym.name;
    const removeGymBtn = document.createElement('button');
    removeGymBtn.type = 'button';
    removeGymBtn.className = 'delete-btn';
    removeGymBtn.textContent = '×';
    removeGymBtn.setAttribute('aria-label', `${t('settings.remove')} ${gym.name}`);
    removeGymBtn.addEventListener('click', () => removeGym(gym.id));
    head.append(name, removeGymBtn);

    const sub = document.createElement('div');
    sub.className = 'setup-label';
    sub.textContent = t('settings.treadmills');

    const chips = document.createElement('ul');
    chips.className = 'chip-list';
    if (gym.treadmills.length === 0) {
      const none = document.createElement('li');
      none.className = 'setup-hint';
      none.textContent = t('settings.noTreadmills');
      chips.appendChild(none);
    }
    gym.treadmills.forEach(id => {
      const chip = document.createElement('li');
      chip.className = 'chip';
      const label = document.createElement('span');
      label.textContent = id;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'chip-remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `${t('settings.remove')} ${id}`);
      remove.addEventListener('click', () => removeTreadmill(gym.id, id));
      chip.append(label, remove);
      chips.appendChild(chip);
    });

    const form = document.createElement('form');
    form.className = 'inline-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 30;
    input.autocomplete = 'off';
    input.placeholder = t('placeholder.treadmillNew');
    input.dataset.gymInput = gym.id;
    const add = document.createElement('button');
    add.type = 'submit';
    add.className = 'btn btn-primary';
    add.textContent = t('settings.add');
    form.append(input, add);
    form.addEventListener('submit', event => {
      event.preventDefault();
      addTreadmill(gym.id, input.value);
    });

    item.append(head, sub, chips, form);
    list.appendChild(item);
  });
}

// Re-renders everything that depends on the gym list.
function refreshGymViews() {
  renderGymList();
  refreshGymSelect();
  refreshTreadmillSelects();
}

// Registers the typed gym name, ignoring blanks and duplicates.
function addGym() {
  const input = document.getElementById('gymNew');
  const name = input.value.trim();
  if (name && !gyms.some(g => g.name.toLowerCase() === name.toLowerCase())) {
    const gym = { id: newId(), name, treadmills: [] };
    gyms.push(gym);
    saveGyms();
    if (!settings.gymId) {
      settings.gymId = gym.id;
      saveSettings();
    }
    refreshGymViews();
    const treadmillInput = document.querySelector(`[data-gym-input="${gym.id}"]`);
    if (treadmillInput) treadmillInput.focus();
  }
  input.value = '';
}

function removeGym(gymId) {
  gyms = gyms.filter(g => g.id !== gymId);
  saveGyms();
  if (settings.gymId === gymId) {
    setGym('');
  }
  refreshGymViews();
}

// Adds a treadmill ID to a gym, ignoring blanks and duplicates within that gym.
function addTreadmill(gymId, rawId) {
  const gym = gyms.find(g => g.id === gymId);
  const id = rawId.trim();
  if (gym && id && !gym.treadmills.some(v => v.toLowerCase() === id.toLowerCase())) {
    gym.treadmills.push(id);
    saveGyms();
    refreshGymViews();
  }
  const input = document.querySelector(`[data-gym-input="${gymId}"]`);
  if (input) input.focus();
}

function removeTreadmill(gymId, id) {
  const gym = gyms.find(g => g.id === gymId);
  if (!gym) return;
  gym.treadmills = gym.treadmills.filter(v => v !== id);
  saveGyms();
  refreshGymViews();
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
  refreshGymViews();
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
      if (input.dataset.field === 'distance') {
        input.dataset.km = (parseFloat(input.value) || 0) / distanceFactor();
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

// Creates a run card (distance + time + incline + treadmill + optional comment). Distance is in km.
// A treadmill left undefined is copied from the last run card so repeated segments need no retyping.
function addEntry(distance = 0, hour = 0, minute = 0, second = 0, comment = '', incline = 0, treadmill) {
  entryCounter++;
  const distanceKm = parseFloat(distance) || 0;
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
        <label><span data-i18n="field.distance">Distance</span> (<span class="unit-dist">${distanceUnit()}</span>)</label>
        <input type="number" step="0.1" min="0" value="${kmToDisplay(distanceKm)}" data-km="${distanceKm}" data-field="distance">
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
      totalDistance += getDistanceKm(entry);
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

// Run time and pace ignore activity cards; total time includes them. Distance arrives in km.
function updateSummary(totalDistanceKm, runSeconds, totalSeconds) {
  const totalDistance = totalDistanceKm * distanceFactor();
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
  const gym = getSelectedGym();
  // With a shared treadmill it is stated once, right after the gym, instead of on every run line.
  const sharedTreadmill = settings.sameTreadmill ? settings.treadmill : '';
  const header = [];
  if (gym) header.push(`${t('summaryText.gym')}: ${gym.name}`);
  if (sharedTreadmill) header.push(`${t('summaryText.treadmill')} ${sharedTreadmill}`);
  if (header.length > 0) lines.push(header.join(', '));

  getSegments().forEach(({ entry, seconds: entrySeconds }) => {
    const timeStr = formatSummaryTime(entrySeconds);
    const comment = entry.querySelector('[data-field="comment"]').value.trim();
    const suffix = comment ? ` - ${comment}` : '';

    let line;
    if (entry.dataset.type === 'run') {
      const incline = parseFloat(entry.querySelector('[data-field="incline"]').value) || 0;
      const treadmill = settings.sameTreadmill ? '' : getCardTreadmill(entry);
      line = `${formatDistance(kmToDisplay(getDistanceKm(entry)))} ${distanceUnit()} ${t('summaryText.in')} ${timeStr}`;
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
      const distance = entry.querySelector('[data-field="distance"]').dataset.km;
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
