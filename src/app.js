(() => {
  const STORAGE_KEY = 'family-check-v1';
  const DEFAULT_LANG = 'ru';
  const VALID_LANGS = new Set(['ru', 'en']);

  const root = document.documentElement;
  const byId = (id) => document.getElementById(id);
  const uiStrings = JSON.parse(byId('ui-strings').textContent);
  const defaultsConfig = uiStrings.defaults || { services: [], device_couplings: {} };

  const allSectionEls = Array.from(document.querySelectorAll('details[data-section]'));
  const pickableIds = new Set(
    allSectionEls.filter((el) => el.dataset.always !== 'true').map((el) => el.id)
  );
  const alwaysIds = new Set(
    allSectionEls.filter((el) => el.dataset.always === 'true').map((el) => el.id)
  );
  const deviceIds = new Set(
    allSectionEls.filter((el) => el.dataset.kind === 'device').map((el) => el.id)
  );

  function detectCurrentDevice() {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    const touchPoints = navigator.maxTouchPoints || 0;
    if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1) || (platform === 'MacIntel' && touchPoints > 1)) {
      return 'ipad';
    }
    if (/iPhone|iPod/i.test(ua)) return 'iphone';
    if (/Android/i.test(ua)) return 'android';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
    return null;
  }

  function buildInitialSelection() {
    const selected = {};
    for (const svc of defaultsConfig.services || []) {
      if (pickableIds.has(svc)) selected[svc] = true;
    }
    const detected = detectCurrentDevice();
    if (detected && deviceIds.has(detected)) {
      selected[detected] = true;
      for (const svc of (defaultsConfig.device_couplings && defaultsConfig.device_couplings[detected]) || []) {
        if (pickableIds.has(svc)) selected[svc] = true;
      }
    }
    return selected;
  }

  function normalizeDoneMap(rawDone) {
    if (!rawDone || typeof rawDone !== 'object') return {};
    // Migrate legacy { first: { ... }, again: { ... } } shape -> flat { [stepId]: boolean }
    if (rawDone.first && typeof rawDone.first === 'object') {
      const flat = {};
      for (const [k, v] of Object.entries(rawDone.first)) {
        if (v) flat[k] = true;
      }
      return flat;
    }
    const flat = {};
    for (const [k, v] of Object.entries(rawDone)) {
      if (typeof v === 'boolean' && v) flat[k] = true;
    }
    return flat;
  }

  function hasLegacyActivity(saved, doneMap) {
    if (!saved) return false;
    const anyDone = Object.values(doneMap).some(Boolean);
    const anySkip = Object.keys(saved.skip || {}).length > 0;
    return anyDone || anySkip;
  }

  function migrateLegacySelection(saved, doneMap) {
    const skip = saved.skip || {};
    const selected = {};
    for (const el of allSectionEls) {
      if (el.dataset.always === 'true') continue;
      if (el.id === 'ipad') continue; // didn't exist before split
      if (!skip[el.id]) selected[el.id] = true;
    }
    const chromeChecked = ['c-chrome', 'c-ext', 'p-fill'].some((id) => doneMap[id]);
    if (chromeChecked || !skip.mac || !skip.passwords) {
      if (pickableIds.has('chrome')) selected.chrome = true;
    }
    return selected;
  }

  let state = {
    lang: DEFAULT_LANG,
    done: {},
    setupDone: false,
    selected: null,
  };
  let view = 'setup';
  let resetArmed = false;

  // Restore saved state from localStorage
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === 'object') {
      const lang = VALID_LANGS.has(saved.lang) ? saved.lang : DEFAULT_LANG;
      const done = normalizeDoneMap(saved.done);

      if (typeof saved.setupDone === 'boolean' && saved.selected && typeof saved.selected === 'object') {
        const cleanSelected = {};
        for (const [id, on] of Object.entries(saved.selected)) {
          if (on && pickableIds.has(id)) cleanSelected[id] = true;
        }
        state = { lang, done, setupDone: saved.setupDone, selected: cleanSelected };
        view = saved.setupDone ? 'checklist' : 'setup';
      } else if (hasLegacyActivity(saved, done)) {
        state = {
          lang,
          done,
          setupDone: true,
          selected: migrateLegacySelection(saved, done),
        };
        view = 'checklist';
      } else {
        state = { lang, done, setupDone: false, selected: buildInitialSelection() };
        view = 'setup';
      }
    }
  } catch {
    // Ignore storage errors (private browsing, disabled storage, etc.)
  }

  if (!state.selected) {
    state.selected = buildInitialSelection();
  }

  // Apply URL query override (?lang=ru|en)
  const params = new URLSearchParams(window.location.search);
  const queryLang = params.get('lang');
  if (VALID_LANGS.has(queryLang)) state.lang = queryLang;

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

  function formatDuration(minutes, lang) {
    const rounded = Math.max(5, Math.round(minutes / 5) * 5);
    const strings = uiStrings[lang].status;
    if (rounded < 60) {
      return format(strings.time_minutes, { m: rounded });
    }
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    if (m === 0) {
      return format(strings.time_hours, { h });
    }
    return format(strings.time_hours_minutes, { h, m });
  }

  function isSectionIncluded(sectionEl) {
    return sectionEl.dataset.always === 'true' || Boolean(state.selected[sectionEl.id]);
  }

  function stepMatchesDevices(stepEl) {
    const raw = stepEl.dataset.devices;
    if (!raw) return true;
    const required = raw.split(',').filter(Boolean);
    return required.some((devId) => Boolean(state.selected[devId]));
  }

  function updateSubheadings(sectionEl) {
    const subheadings = sectionEl.querySelectorAll('.subh');
    for (const heading of subheadings) {
      let hasVisibleStep = false;
      let cursor = heading.nextElementSibling;
      while (cursor && !cursor.classList.contains('subh')) {
        if (cursor.classList.contains('step') && !cursor.hidden) {
          hasVisibleStep = true;
          break;
        }
        cursor = cursor.nextElementSibling;
      }
      heading.hidden = !hasVisibleStep;
    }
  }

  function paintPicker() {
    for (const btn of document.querySelectorAll('[data-pick]')) {
      const id = btn.dataset.pick;
      btn.setAttribute('aria-pressed', String(Boolean(state.selected[id])));
    }

    const includedCount =
      Object.values(state.selected).filter(Boolean).length + alwaysIds.size;
    const ctaBtn = byId('build-checklist');
    if (ctaBtn) {
      ctaBtn.innerHTML = bilingual(
        format(uiStrings.ru.picker.submit_count, { count: includedCount }),
        format(uiStrings.en.picker.submit_count, { count: includedCount })
      );
    }
  }

  function paint() {
    root.dataset.l = state.lang;
    root.lang = state.lang;
    root.dataset.view = view;
    document.title = uiStrings[state.lang].title;

    for (const btn of document.querySelectorAll('[data-lang]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === state.lang));
    }

    paintPicker();

    const doneMap = state.done;
    let totalDone = 0;
    let totalRequired = 0;
    let totalMinutes = 0;
    let visiblePhaseIndex = 0;

    for (const phaseEl of document.querySelectorAll('main section[data-phase]')) {
      const phaseSections = Array.from(phaseEl.querySelectorAll('details[data-section]'));
      let phaseVisibleCount = 0;
      let phaseMinutes = 0;

      for (const sectionEl of phaseSections) {
        const sectionId = sectionEl.id;
        const included = isSectionIncluded(sectionEl);
        const tocBtn = byId(`k-${sectionId}`);

        sectionEl.hidden = !included;
        if (tocBtn) tocBtn.hidden = !included;

        if (!included) continue;

        phaseVisibleCount += 1;
        phaseMinutes += Number(sectionEl.dataset.minutes) || 0;

        const stepEls = Array.from(sectionEl.querySelectorAll('.step'));
        // If all steps would be filtered out by device tags on an explicitly picked section, keep all steps visible
        const anyDeviceMatch = stepEls.some((st) => stepMatchesDevices(st));

        let sectionDone = 0;
        let sectionRequired = 0;

        for (const stepEl of stepEls) {
          const deviceOk = !anyDeviceMatch || stepMatchesDevices(stepEl);
          stepEl.hidden = !deviceOk;

          const input = stepEl.querySelector('input[type="checkbox"]');
          const checked = Boolean(doneMap[input.id]);
          input.checked = checked;

          if (deviceOk && stepEl.dataset.optional !== 'true') {
            sectionRequired += 1;
            if (checked) sectionDone += 1;
          }
        }

        updateSubheadings(sectionEl);

        totalDone += sectionDone;
        totalRequired += sectionRequired;

        const statusHtml =
          sectionRequired === 0
            ? bilingual(uiStrings.ru.status.optional, uiStrings.en.status.optional)
            : bilingual(
                format(uiStrings.ru.status.progress, { done: sectionDone, total: sectionRequired }),
                format(uiStrings.en.status.progress, { done: sectionDone, total: sectionRequired })
              );

        if (tocBtn) {
          tocBtn.className = sectionRequired > 0 && sectionDone === sectionRequired ? 'done' : '';
          tocBtn.querySelector('b').innerHTML = statusHtml;
        }
        sectionEl.querySelector('summary b').innerHTML = statusHtml;
      }

      phaseEl.hidden = phaseVisibleCount === 0;
      if (phaseVisibleCount > 0) {
        visiblePhaseIndex += 1;
        totalMinutes += phaseMinutes;
        const numEl = phaseEl.querySelector('.phase-num');
        if (numEl) numEl.textContent = `${visiblePhaseIndex}. `;
        const timeEl = phaseEl.querySelector('[data-phase-time]');
        if (timeEl) {
          timeEl.innerHTML = bilingual(
            `${formatDuration(phaseMinutes, 'ru')}.`,
            `${formatDuration(phaseMinutes, 'en')}.`
          );
        }
      }
    }

    const leadEl = byId('lead');
    if (leadEl) {
      leadEl.innerHTML = bilingual(
        format(uiStrings.ru.lead, { time: formatDuration(totalMinutes, 'ru') }),
        format(uiStrings.en.lead, { time: formatDuration(totalMinutes, 'en') })
      );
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

    const detailsEl = targetEl.matches('details') ? targetEl : targetEl.closest('details[data-section]');
    let changed = false;

    if (view !== 'checklist') {
      view = 'checklist';
      state.setupDone = true;
      changed = true;
    }

    if (detailsEl && detailsEl.dataset.always !== 'true' && !state.selected[detailsEl.id]) {
      state.selected[detailsEl.id] = true;
      changed = true;
    }

    const stepEl = targetEl.closest('.step');
    if (stepEl && !stepMatchesDevices(stepEl) && stepEl.dataset.devices) {
      const firstDev = stepEl.dataset.devices.split(',')[0];
      if (firstDev && deviceIds.has(firstDev)) {
        state.selected[firstDev] = true;
        changed = true;
      }
    }

    if (changed) {
      save();
      paint();
    }

    if (detailsEl) detailsEl.open = true;

    const scrollTarget = stepEl || targetEl;
    scrollTarget.scrollIntoView();
  }

  document.addEventListener('change', (event) => {
    if (!event.target.matches('.step input[type="checkbox"]')) return;
    if (event.target.checked) {
      state.done[event.target.id] = true;
    } else {
      delete state.done[event.target.id];
    }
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
    } else if (data.pick && pickableIds.has(data.pick)) {
      const id = data.pick;
      const next = !state.selected[id];
      if (next) {
        state.selected[id] = true;
        if (data.kind === 'device') {
          for (const svc of (defaultsConfig.device_couplings && defaultsConfig.device_couplings[id]) || []) {
            if (pickableIds.has(svc)) state.selected[svc] = true;
          }
        }
      } else {
        delete state.selected[id];
      }
      save();
      paint();
    } else if (btn.id === 'build-checklist') {
      state.setupDone = true;
      view = 'checklist';
      save();
      paint();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (btn.id === 'edit-selection') {
      view = 'setup';
      paint();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (data.go) {
      const sectionEl = byId(data.go);
      if (sectionEl && !sectionEl.hidden) {
        sectionEl.open = true;
        sectionEl.scrollIntoView();
        window.history.replaceState(null, '', `#${data.go}`);
      }
    } else if ('term' in data) {
      const calloutBody = btn.nextElementSibling;
      calloutBody.hidden = !calloutBody.hidden;
      btn.setAttribute('aria-expanded', String(!calloutBody.hidden));
    } else if (btn.id === 'reset') {
      if (resetArmed) {
        state.done = {};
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
