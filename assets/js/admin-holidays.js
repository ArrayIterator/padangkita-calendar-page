(() => {
  const root = document.querySelector('[data-pkcal-holiday-admin]');
  if (!root) return;
  const labels = JSON.parse(root.dataset.labels || '{}');
  const country = root.querySelector('[data-holiday-country]');
  const year = root.querySelector('[data-holiday-year]');
  const language = root.querySelector('[data-holiday-language]');
  const search = root.querySelector('[data-holiday-search]');
  const source = root.querySelector('[data-holiday-source]');
  const status = root.querySelector('[data-holiday-status]');
  const body = root.querySelector('[data-holiday-rows]');
  const translationHead = root.querySelector('[data-holiday-translation-head]');
  const buttons = [...root.querySelectorAll('button')];
  let rows = [];
  let dirty = false;

  const setStatus = (text, isError = false) => {
    status.textContent = text;
    status.classList.toggle('is-error', isError);
  };
  const setBusy = (busy) => {
    buttons.forEach((button) => { button.disabled = busy; });
    root.setAttribute('aria-busy', busy ? 'true' : 'false');
  };
  const markDirty = () => { dirty = true; };

  function request(action, extra = {}) {
    const data = new FormData();
    data.set('action', action);
    data.set('_ajax_nonce', root.dataset.nonce);
    data.set('country', country.value);
    data.set('year', year.value);
    data.set('language', language.value);
    Object.entries(extra).forEach(([key, value]) => data.set(key, value));
    return fetch(root.dataset.ajaxUrl, {
      method: 'POST',
      credentials: 'same-origin',
      body: data,
    }).then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.data?.message || labels.failed);
      }
      return payload.data;
    });
  }

  function cellInput(value, field, type = 'text') {
    const input = document.createElement('input');
    input.type = type;
    input.value = value;
    input.dataset.field = field;
    input.className = type === 'date' ? '' : 'widefat';
    input.addEventListener('input', markDirty);
    return input;
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    body.replaceChildren();
    rows.forEach((row, index) => {
      const haystack = `${row.date} ${row.name} ${row.translation}`.toLowerCase();
      if (query && !haystack.includes(query)) return;
      const tr = document.createElement('tr');
      tr.dataset.index = String(index);
      tr.className = row.deleted ? 'is-deleted' : '';

      const dateCell = document.createElement('td');
      dateCell.append(cellInput(row.date, 'date', 'date'));
      const nameCell = document.createElement('td');
      nameCell.append(cellInput(row.name, 'name'));
      const typeCell = document.createElement('td');
      const type = document.createElement('select');
      type.dataset.field = 'type';
      [['national', labels.national], ['joint_leave', labels.jointLeave]]
        .forEach(([value, label]) => {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = label;
          option.selected = row.type === value;
          type.append(option);
        });
      type.addEventListener('change', markDirty);
      typeCell.append(type);
      const translationCell = document.createElement('td');
      translationCell.append(cellInput(row.translation, 'translation'));
      const stateCell = document.createElement('td');
      stateCell.textContent = row.deleted ? labels.removed
        : row.custom ? labels.custom
          : row.overridden ? labels.edited : labels.official;
      const actionCell = document.createElement('td');
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'button-link-delete';
      toggle.textContent = row.deleted ? labels.restore : labels.remove;
      toggle.addEventListener('click', () => {
        collect();
        if (row.custom && !row.deleted) rows.splice(index, 1);
        else row.deleted = !row.deleted;
        dirty = true;
        render();
      });
      actionCell.append(toggle);
      tr.append(dateCell, nameCell, typeCell, translationCell, stateCell, actionCell);
      body.append(tr);
    });
    if (!body.children.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = labels.empty;
      tr.append(td);
      body.append(tr);
    }
  }

  function collect() {
    body.querySelectorAll('tr[data-index]').forEach((tr) => {
      const row = rows[Number(tr.dataset.index)];
      if (!row) return;
      tr.querySelectorAll('[data-field]').forEach((field) => {
        row[field.dataset.field] = field.value;
      });
    });
  }

  function applyPayload(payload) {
    rows = payload.rows || [];
    dirty = false;
    const selectedYear = String(payload.year);
    year.replaceChildren(...(payload.years || []).map((value) => {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = String(value);
      option.selected = String(value) === selectedYear;
      return option;
    }));
    translationHead.textContent = `${labels.translation} (${payload.languageName})`;
    source.replaceChildren();
    if (payload.source) {
      const link = document.createElement('a');
      link.href = payload.source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = payload.decree || labels.officialSource;
      source.append(`${labels.source}: `, link);
    } else {
      source.textContent = labels.noPack;
    }
    render();
  }

  async function fetchRows(force = false) {
    if (!force && dirty && !window.confirm(labels.discard)) return;
    setBusy(true);
    setStatus(labels.fetching);
    try {
      applyPayload(await request('pkcal_holidays_fetch'));
      setStatus(labels.fetched);
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      setBusy(false);
    }
  }

  root.querySelector('[data-holiday-fetch]').addEventListener('click', () => fetchRows());
  [country, year, language].forEach((field) =>
    field.addEventListener('change', () => fetchRows()));
  search.addEventListener('input', () => { collect(); render(); });
  root.querySelector('[data-holiday-add]').addEventListener('click', () => {
    collect();
    rows.push({
      date: `${year.value}-01-01`,
      name: '',
      type: 'national',
      translation: '',
      builtInTranslation: '',
      custom: true,
      deleted: false,
      overridden: true,
      originalDate: `${year.value}-01-01`,
      originalName: '',
      originalType: 'national',
    });
    dirty = true;
    search.value = '';
    render();
    body.querySelector('tr:last-child [data-field="name"]')?.focus();
  });
  root.querySelector('[data-holiday-save]').addEventListener('click', async () => {
    collect();
    setBusy(true);
    setStatus(labels.saving);
    try {
      applyPayload(await request('pkcal_holidays_save', {
        rows: JSON.stringify(rows),
      }));
      setStatus(labels.saved);
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      setBusy(false);
    }
  });
  root.querySelector('[data-holiday-reset]').addEventListener('click', async () => {
    if (!window.confirm(labels.resetConfirm)) return;
    setBusy(true);
    setStatus(labels.saving);
    try {
      applyPayload(await request('pkcal_holidays_reset'));
      setStatus(labels.resetDone);
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      setBusy(false);
    }
  });

  fetchRows(true);
})();
