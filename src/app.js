(() => {
  const STORAGE_KEY = 'family-check-v1';
  const DEFAULT_LANG = 'ru';
  const DEFAULT_MODE = 'first';
  const VALID_LANGS = new Set(['ru', 'en']);
  const VALID_MODES = new Set(['first', 'again']);

  const root = document.documentElement;
  const byId = (id) => document.getElementById(id);
  const uiStrings = JSON.parse(byId('ui-strings').textContent);

  let state = {
    lang: DEFAULT_LANG,
    mode: DEFAULT_MODE,
    done: { first: {}, again: {} },
    skip: {},
  };
  let resetArmed = false;

  // Restore saved state from localStorage
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.done) {
      state = {
        ...state,
        ...saved,
        lang: VALID_LANGS.has(saved.lang) ? saved.lang : DEFAULT_LANG,
        mode: VALID_MODES.has(saved.mode) ? saved.mode : DEFAULT_MODE,
        done: {
          first: { ...(saved.done.first || {}) },
          again: { ...(saved.done.again || {}) },
        },
        skip: { ...(saved.skip || {}) },
      };
    }
  } catch {
    // Ignore storage errors (private browsing, disabled storage, etc.)
  }

  // Apply URL query overrides (?lang=ru|en, ?mode=first|again)
  const params = new URLSearchParams(window.location.search);
  const queryLang = params.get('lang');
  const queryMode = params.get('mode');
  if (VALID_LANGS.has(queryLang)) state.lang = queryLang;
  if (VALID_MODES.has(queryMode)) state.mode = queryMode;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }

  function syncUrlParam(key, value) {
    const current = new URLSearchParams(window.location.search);
    if (!current.has(key)) return;
    current.set(key, value);
    const qs = current.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }

  function format(template, vars) {
    return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function bilingual(ruText, enText) {
    return `<span class="r" lang="ru">${escapeHtml(ruText)}</span><span class="e" lang="en">${escapeHtml(enText)}</span>`;
  }

  function isStepVisible(stepEl) {
    return state.mode === 'first' || stepEl.dataset.repeat === 'true';
  }

  function isStepRequired(stepEl) {
    return isStepVisible(stepEl) && stepEl.dataset.optional !== 'true';
  }

  function updateSubheadings(sectionEl) {
    const subheadings = sectionEl.querySelectorAll('.subh');
    for (const heading of subheadings) {
      let hasVisibleStep = false;
      let cursor = heading.nextElementSibling;
      while (cursor && !cursor.classList.contains('subh')) {
        if (cursor.classList.contains('step') && isStepVisible(cursor)) {
          hasVisibleStep = true;
          break;
        }
        cursor = cursor.nextElementSibling;
      }
      heading.hidden = !hasVisibleStep;
    }
  }

  function paint() {
    root.dataset.l = state.lang;
    root.lang = state.lang;
    root.dataset.mode = state.mode;
    document.title = uiStrings[state.lang].title;

    for (const btn of document.querySelectorAll('[data-lang]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === state.lang));
    }
    for (const btn of document.querySelectorAll('[data-mode]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.mode));
    }

    const doneMap = state.done[state.mode];
    let totalDone = 0;
    let totalRequired = 0;

    for (const sectionEl of document.querySelectorAll('details[data-section]')) {
      const sectionId = sectionEl.id;
      const skipped = Boolean(state.skip[sectionId]);
      const stepEls = Array.from(sectionEl.querySelectorAll('.step'));

      let sectionDone = 0;
      let sectionRequired = 0;

      for (const stepEl of stepEls) {
        const input = stepEl.querySelector('input[type="checkbox"]');
        const checked = Boolean(doneMap[input.id]);
        input.checked = checked;

        if (isStepRequired(stepEl)) {
          sectionRequired += 1;
          if (checked) sectionDone += 1;
        }
      }

      updateSubheadings(sectionEl);

      if (!skipped) {
        totalDone += sectionDone;
        totalRequired += sectionRequired;
      }

      const statusHtml = skipped
        ? bilingual(uiStrings.ru.status.not_used, uiStrings.en.status.not_used)
        : sectionRequired === 0
          ? bilingual(uiStrings.ru.status.optional, uiStrings.en.status.optional)
          : bilingual(
              format(uiStrings.ru.status.progress, { done: sectionDone, total: sectionRequired }),
              format(uiStrings.en.status.progress, { done: sectionDone, total: sectionRequired })
            );

      const tocBtn = byId(`k-${sectionId}`);
      if (tocBtn) {
        tocBtn.className = skipped ? 'skip' : sectionRequired > 0 && sectionDone === sectionRequired ? 'done' : '';
        tocBtn.querySelector('b').innerHTML = statusHtml;
      }

      sectionEl.querySelector('summary b').innerHTML = statusHtml;
      sectionEl.querySelector('.body').hidden = skipped;
      sectionEl.querySelector('[data-skip]').innerHTML = skipped
        ? bilingual(uiStrings.ru.actions.restore_section, uiStrings.en.actions.restore_section)
        : bilingual(uiStrings.ru.actions.skip_section, uiStrings.en.actions.skip_section);
    }

    byId('total').innerHTML = bilingual(
      format(uiStrings.ru.status.total, { done: totalDone, total: totalRequired }),
      format(uiStrings.en.status.total, { done: totalDone, total: totalRequired })
    );

    byId('reset').innerHTML = bilingual(uiStrings.ru.actions.reset, uiStrings.en.actions.reset);
    resetArmed = false;
  }

  function openHashTarget() {
    const rawHash = window.location.hash.slice(1);
    if (!rawHash) return;

    let targetId;
    try {
      targetId = decodeURIComponent(rawHash);
    } catch {
      return;
    }

    const targetEl = byId(targetId);
    if (!targetEl) return;

    const stepEl = targetEl.closest('.step');
    if (stepEl && !isStepVisible(stepEl)) {
      state.mode = 'first';
      paint();
    }

    const detailsEl = targetEl.matches('details') ? targetEl : targetEl.closest('details');
    if (detailsEl) detailsEl.open = true;

    const scrollTarget = stepEl || targetEl;
    scrollTarget.scrollIntoView();
  }

  document.addEventListener('change', (event) => {
    if (!event.target.matches('.step input[type="checkbox"]')) return;
    state.done[state.mode][event.target.id] = event.target.checked;
    save();
    paint();
  });

  document.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    const data = btn.dataset;

    if (data.lang && VALID_LANGS.has(data.lang)) {
      state.lang = data.lang;
      syncUrlParam('lang', state.lang);
      save();
      paint();
    } else if (data.mode && VALID_MODES.has(data.mode)) {
      state.mode = data.mode;
      syncUrlParam('mode', state.mode);
      save();
      paint();
    } else if (data.go) {
      const sectionEl = byId(data.go);
      if (sectionEl) {
        sectionEl.open = true;
        sectionEl.scrollIntoView();
        window.history.replaceState(null, '', `#${data.go}`);
      }
    } else if ('term' in data) {
      const calloutBody = btn.nextElementSibling;
      calloutBody.hidden = !calloutBody.hidden;
      btn.setAttribute('aria-expanded', String(!calloutBody.hidden));
    } else if (data.skip) {
      state.skip[data.skip] = !state.skip[data.skip];
      save();
      paint();
    } else if (btn.id === 'reset') {
      if (resetArmed) {
        state.done[state.mode] = {};
        save();
        paint();
      } else {
        resetArmed = true;
        btn.innerHTML = bilingual(
          uiStrings.ru.actions.reset_confirm,
          uiStrings.en.actions.reset_confirm
        );
      }
    }
  });

  window.addEventListener('hashchange', openHashTarget);

  paint();
  openHashTarget();
})();
