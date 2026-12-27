(() => {
  const STORAGE_KEY = 'family-check-v1';
  const DEFAULT_LANG = 'ru';
  const VALID_LANGS = new Set(['ru', 'en']);
  const VALID_STATES = new Set(['done', 'skipped']);

  const root = document.documentElement;
  const page = root.dataset.page || 'checklist';
  const byId = (id) => document.getElementById(id);
  const uiStrings = JSON.parse(byId('ui-strings').textContent);
  const defaultsConfig = uiStrings.defaults || { services: [], device_couplings: {} };
  const catalog = uiStrings.catalog || { pickable: [], always: [], devices: [], forked: [] };

  const allSectionEls = Array.from(document.querySelectorAll('details[data-section]'));
  const pickableIds = new Set(catalog.pickable || []);
  const alwaysIds = new Set(catalog.always || []);
  const deviceIds = new Set(catalog.devices || []);
  const forkedIds = new Set(catalog.forked || []);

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

  function normalizeStepsMap(saved) {
    const steps = {};
    if (saved && saved.steps && typeof saved.steps === 'object') {
      for (const [k, v] of Object.entries(saved.steps)) {
        if (VALID_STATES.has(v)) steps[k] = v;
      }
      return steps;
    }
    const rawDone = saved && saved.done;
    if (!rawDone || typeof rawDone !== 'object') return steps;
    const source = rawDone.first && typeof rawDone.first === 'object' ? rawDone.first : rawDone;
    for (const [k, v] of Object.entries(source)) {
      if (v === true) steps[k] = 'done';
    }
    return steps;
  }

  function normalizeForksMap(saved) {
    const forks = {};
    if (saved && saved.forks && typeof saved.forks === 'object') {
      for (const [secId, mode] of Object.entries(saved.forks)) {
        if (mode === 'manual' && forkedIds.has(secId)) forks[secId] = 'manual';
      }
    }
    return forks;
  }

  function hasLegacyActivity(saved, stepsMap) {
    if (!saved) return false;
    const anySteps = Object.keys(stepsMap).length > 0;
    const anySkip = Object.keys(saved.skip || {}).length > 0;
    return anySteps || anySkip;
  }

  function migrateLegacySelection(saved, stepsMap) {
    const skip = saved.skip || {};
    const selected = {};
    for (const id of pickableIds) {
      if (id === 'ipad') continue;
      if (!skip[id]) selected[id] = true;
    }
    const chromeChecked = ['c-chrome', 'c-ext', 'p-fill'].some((id) => Boolean(stepsMap[id]));
    if (chromeChecked || !skip.mac || !skip.passwords) {
      if (pickableIds.has('chrome')) selected.chrome = true;
    }
    return selected;
  }

  let state = {
    lang: DEFAULT_LANG,
    steps: {},
    forks: {},
    setupDone: false,
    selected: null,
  };
  let resetArmed = false;
  let activeStepId = null;
  let hoveredStepId = null;
  let activeStepMeta = new Map();
  let flashTimer = null;
  let flashedEls = [];
  let forkSwitchTimer = null;

  // Restore saved state from localStorage
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === 'object') {
      const lang = VALID_LANGS.has(saved.lang) ? saved.lang : DEFAULT_LANG;
      const steps = normalizeStepsMap(saved);
      const forks = normalizeForksMap(saved);

      if (typeof saved.setupDone === 'boolean' && saved.selected && typeof saved.selected === 'object') {
        const cleanSelected = {};
        for (const [id, on] of Object.entries(saved.selected)) {
          if (on && pickableIds.has(id)) cleanSelected[id] = true;
        }
        state = { lang, steps, forks, setupDone: saved.setupDone, selected: cleanSelected };
      } else if (hasLegacyActivity(saved, steps)) {
        state = {
          lang,
          steps,
          forks,
          setupDone: true,
          selected: migrateLegacySelection(saved, steps),
        };
      } else {
        state = { lang, steps, forks, setupDone: false, selected: buildInitialSelection() };
      }
    }
  } catch {
    // Ignore storage errors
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

  function langQueryString() {
    const current = new URLSearchParams(window.location.search);
    if (!current.has('lang')) return '';
    current.set('lang', state.lang);
    const qs = current.toString();
    return qs ? `?${qs}` : '';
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
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  function getEffectiveBranch(sectionEl) {
    if (sectionEl.dataset.hasFork !== 'true') {
      return { mode: null, canSwitchToCheckup: false };
    }
    const checkupSteps = Array.from(sectionEl.querySelectorAll('.step')).filter(
      (st) => st.dataset.branch === 'checkup'
    );
    const checkupAvailable = checkupSteps.some((st) => stepMatchesDevices(st));
    if (!checkupAvailable) {
      return { mode: 'manual', canSwitchToCheckup: false };
    }
    const mode = state.forks[sectionEl.id] === 'manual' ? 'manual' : 'checkup';
    return { mode, canSwitchToCheckup: true };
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

  function stateGlyph(stepState) {
    if (stepState === 'done') return '✓';
    if (stepState === 'skipped') return '×';
    return '○';
  }

  function updateCaption() {
    const captionEl = byId('progress-caption');
    if (!captionEl) return;
    const targetId =
      hoveredStepId && activeStepMeta.has(hoveredStepId)
        ? hoveredStepId
        : activeStepId && activeStepMeta.has(activeStepId)
          ? activeStepId
          : null;

    if (targetId) {
      const meta = activeStepMeta.get(targetId);
      const st = state.steps[targetId] || 'empty';
      captionEl.classList.remove('is-placeholder');
      captionEl.innerHTML = `<span class="cap-ico" data-state="${st}" aria-hidden="true">${stateGlyph(st)}</span>${bilingual(
        `${meta.secRu}: ${meta.stepRu}`,
        `${meta.secEn}: ${meta.stepEn}`
      )}`;
    } else {
      captionEl.classList.add('is-placeholder');
      captionEl.innerHTML = bilingual(
        uiStrings.ru.status.caption_default,
        uiStrings.en.status.caption_default
      );
    }

    const slotsEl = byId('progress-slots');
    if (slotsEl) {
      for (const slot of slotsEl.querySelectorAll('.slot')) {
        slot.dataset.active = String(Boolean(activeStepId && slot.dataset.target === activeStepId));
      }
    }
  }

  function paintProgressBar(activeGroups) {
    const slotsEl = byId('progress-slots');
    if (!slotsEl) return;

    activeStepMeta = new Map();
    const groupsHtml = activeGroups
      .map(({ secEl, steps }) => {
        const secRu = secEl.dataset.titleRu || secEl.id;
        const secEn = secEl.dataset.titleEn || secEl.id;
        const slotsHtml = steps
          .map((stepEl) => {
            const stepId = stepEl.dataset.step;
            const stepRu = stepEl.dataset.titleRu || stepId;
            const stepEn = stepEl.dataset.titleEn || stepId;
            const stepState = state.steps[stepId] || 'empty';
            activeStepMeta.set(stepId, { secRu, secEn, stepRu, stepEn });
            const label =
              state.lang === 'en' ? `${secEn}: ${stepEn}` : `${secRu}: ${stepRu}`;
            const isActive = activeStepId === stepId ? 'true' : 'false';
            return `<button type="button" class="slot" data-target="${escapeHtml(stepId)}" data-state="${stepState}" data-active="${isActive}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"></button>`;
          })
          .join('');
        return `<div class="slot-group" data-sec="${escapeHtml(secEl.id)}" style="flex:${steps.length} 1 0">${slotsHtml}</div>`;
      })
      .join('');

    slotsEl.innerHTML = groupsHtml;

    if (activeStepId && !activeStepMeta.has(activeStepId)) {
      activeStepId = null;
    }
    if (hoveredStepId && !activeStepMeta.has(hoveredStepId)) {
      hoveredStepId = null;
    }
    updateCaption();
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

  function paintChecklist() {
    const editLink = byId('edit-selection');
    if (editLink) {
      editLink.setAttribute('href', `./${langQueryString()}`);
    }

    let totalDone = 0;
    let totalSkipped = 0;
    let totalSteps = 0;
    let totalMinutes = 0;
    let visiblePhaseIndex = 0;
    const activeGroups = [];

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

        const branchInfo = getEffectiveBranch(sectionEl);
        const forkBackEl = sectionEl.querySelector(`[data-fork-back="${sectionId}"]`);
        if (forkBackEl) {
          forkBackEl.hidden = !(branchInfo.mode === 'manual' && branchInfo.canSwitchToCheckup);
        }

        const allSteps = Array.from(sectionEl.querySelectorAll('.step'));
        const branchEligible = allSteps.filter(
          (st) => !st.dataset.branch || st.dataset.branch === branchInfo.mode
        );
        const anyDeviceMatch = branchEligible.some((st) => stepMatchesDevices(st));
        const activeStepsSet = new Set(
          branchEligible.filter((st) => !anyDeviceMatch || stepMatchesDevices(st))
        );

        let sectionDone = 0;
        let sectionSkipped = 0;
        const activeStepsList = [];

        for (const stepEl of allSteps) {
          const visible = activeStepsSet.has(stepEl);
          stepEl.hidden = !visible;

          const stepId = stepEl.dataset.step;
          const stepState = state.steps[stepId] || 'empty';
          stepEl.dataset.state = stepState;

          const doneBtn = stepEl.querySelector('[data-act="done"]');
          const skipBtn = stepEl.querySelector('[data-act="skip"]');
          if (doneBtn) doneBtn.setAttribute('aria-pressed', String(stepState === 'done'));
          if (skipBtn) skipBtn.setAttribute('aria-pressed', String(stepState === 'skipped'));

          if (!visible) continue;

          activeStepsList.push(stepEl);
          if (stepState === 'done') sectionDone += 1;
          else if (stepState === 'skipped') sectionSkipped += 1;
        }

        updateSubheadings(sectionEl);

        const sectionTotal = activeStepsList.length;
        const sectionRemaining = sectionTotal - sectionDone - sectionSkipped;
        totalDone += sectionDone;
        totalSkipped += sectionSkipped;
        totalSteps += sectionTotal;

        if (sectionTotal > 0) {
          activeGroups.push({ secEl: sectionEl, steps: activeStepsList });
        }

        const isFinished = sectionTotal > 0 && sectionRemaining === 0;
        const summaryStatusHtml = bilingual(
          format(uiStrings.ru.status.progress, { done: sectionDone, total: sectionTotal }),
          format(uiStrings.en.status.progress, { done: sectionDone, total: sectionTotal })
        );

        sectionEl.dataset.finished = String(isFinished);
        sectionEl.querySelector('summary b').innerHTML = summaryStatusHtml;

        if (tocBtn) {
          tocBtn.className = isFinished ? 'done' : '';
          const progEl = tocBtn.querySelector('.toc-prog');
          if (progEl) {
            const segsHtml = activeStepsList
              .map((stEl) => {
                const st = state.steps[stEl.dataset.step] || 'empty';
                return `<i class="toc-seg" data-state="${st}"></i>`;
              })
              .join('');
            const checkHtml = isFinished
              ? `<span class="toc-check${sectionDone === 0 ? ' is-skipped' : ''}">✓</span>`
              : '';
            progEl.innerHTML = `${checkHtml}<span class="toc-bar">${segsHtml}</span>`;
          }
        }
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

    paintProgressBar(activeGroups);

    const leadEl = byId('lead');
    if (leadEl) {
      leadEl.innerHTML = bilingual(
        format(uiStrings.ru.lead, { time: formatDuration(totalMinutes, 'ru') }),
        format(uiStrings.en.lead, { time: formatDuration(totalMinutes, 'en') })
      );
    }

    const totalRemaining = totalSteps - totalDone - totalSkipped;
    const totalEl = byId('total');
    if (totalEl) {
      totalEl.innerHTML = bilingual(
        format(uiStrings.ru.status.total, {
          done: totalDone,
          skipped: totalSkipped,
          remaining: totalRemaining,
        }),
        format(uiStrings.en.status.total, {
          done: totalDone,
          skipped: totalSkipped,
          remaining: totalRemaining,
        })
      );
    }

    const resetBtn = byId('reset');
    if (resetBtn) {
      resetBtn.innerHTML = bilingual(uiStrings.ru.actions.reset, uiStrings.en.actions.reset);
    }
    resetArmed = false;
  }

  function paint() {
    root.dataset.l = state.lang;
    root.lang = state.lang;
    document.title = uiStrings[state.lang].title;

    for (const btn of document.querySelectorAll('[data-lang]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === state.lang));
    }

    if (page === 'picker') {
      paintPicker();
    } else {
      paintChecklist();
    }
  }

  function flashSteps(stepEls) {
    for (const el of flashedEls) el.classList.remove('step-flash');
    if (flashTimer) clearTimeout(flashTimer);
    flashedEls = stepEls.filter((el) => el && el.classList);
    for (const el of flashedEls) {
      void el.offsetWidth;
      el.classList.add('step-flash');
    }
    flashTimer = setTimeout(() => {
      for (const el of flashedEls) el.classList.remove('step-flash');
      flashedEls = [];
      flashTimer = null;
    }, 2500);
  }

  function flashStep(stepEl) {
    flashSteps(stepEl ? [stepEl] : []);
  }

  function animateForkReveal(secEl, branchMode) {
    if (!secEl) return;
    const revealed = [];
    const revealedSteps = [];
    const forkBack = secEl.querySelector(`[data-fork-back="${secEl.id}"]`);
    if (branchMode === 'manual' && forkBack && !forkBack.hidden) {
      revealed.push(forkBack);
    }
    for (const st of secEl.querySelectorAll('.step')) {
      if (!st.hidden && st.dataset.branch === branchMode) {
        revealed.push(st);
        revealedSteps.push(st);
      }
    }
    for (const el of revealed) {
      el.classList.remove('fork-entering');
      void el.offsetWidth;
      el.classList.add('fork-entering');
    }
    const anchor = revealed[0];
    if (anchor) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (revealedSteps.length > 0) flashSteps(revealedSteps);
    setTimeout(() => {
      for (const el of revealed) el.classList.remove('fork-entering');
    }, 300);
  }

  function switchForkWithTransition(secId, targetMode, triggerBtn) {
    const secEl = byId(secId);
    if (!secEl || forkSwitchTimer) return;

    const leavingMode = targetMode === 'manual' ? 'checkup' : 'manual';
    const leavingEls = [];
    const forkBack = secEl.querySelector(`[data-fork-back="${secId}"]`);
    if (leavingMode === 'manual' && forkBack && !forkBack.hidden) {
      leavingEls.push(forkBack);
    }
    for (const st of secEl.querySelectorAll('.step')) {
      if (!st.hidden && st.dataset.branch === leavingMode) leavingEls.push(st);
    }

    if (triggerBtn) triggerBtn.classList.add('is-loading');
    for (const el of leavingEls) el.classList.add('fork-leaving');

    forkSwitchTimer = setTimeout(() => {
      forkSwitchTimer = null;
      if (triggerBtn) triggerBtn.classList.remove('is-loading');
      for (const el of leavingEls) el.classList.remove('fork-leaving');

      if (targetMode === 'manual') {
        state.forks[secId] = 'manual';
      } else {
        delete state.forks[secId];
      }
      const firstTarget = Array.from(secEl.querySelectorAll('.step')).find(
        (st) => st.dataset.branch === targetMode
      );
      if (firstTarget) activeStepId = firstTarget.dataset.step;
      save();
      paint();
      animateForkReveal(secEl, targetMode);
    }, 450);
  }

  function jumpToStep(stepId, { smooth = true } = {}) {
    const stepEl = byId(stepId);
    if (!stepEl) return;

    const detailsEl = stepEl.closest('details[data-section]');
    let changed = false;

    if (detailsEl && detailsEl.dataset.always !== 'true' && !state.selected[detailsEl.id]) {
      state.selected[detailsEl.id] = true;
      changed = true;
    }

    if (stepEl.dataset.devices && !stepMatchesDevices(stepEl)) {
      const firstDev = stepEl.dataset.devices.split(',')[0];
      if (firstDev && deviceIds.has(firstDev)) {
        state.selected[firstDev] = true;
        changed = true;
      }
    }

    if (detailsEl && stepEl.dataset.branch) {
      const wantManual = stepEl.dataset.branch === 'manual';
      const isManual = state.forks[detailsEl.id] === 'manual';
      if (wantManual && !isManual) {
        state.forks[detailsEl.id] = 'manual';
        changed = true;
      } else if (!wantManual && isManual) {
        delete state.forks[detailsEl.id];
        changed = true;
      }
    }

    activeStepId = stepId;
    hoveredStepId = null;

    if (changed) {
      save();
      paint();
    } else {
      updateCaption();
    }

    if (detailsEl) detailsEl.open = true;

    stepEl.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    flashStep(stepEl);
  }

  function openHashTarget() {
    if (page !== 'checklist') return;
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
    if (stepEl && stepEl.dataset.step) {
      jumpToStep(stepEl.dataset.step, { smooth: false });
      return;
    }

    const detailsEl = targetEl.matches('details') ? targetEl : targetEl.closest('details[data-section]');
    let changed = false;

    if (detailsEl && detailsEl.dataset.always !== 'true' && !state.selected[detailsEl.id]) {
      state.selected[detailsEl.id] = true;
      changed = true;
    }

    if (changed) {
      save();
      paint();
    }

    if (detailsEl) {
      detailsEl.open = true;
      const firstVisible = Array.from(detailsEl.querySelectorAll('.step')).find((st) => !st.hidden);
      if (firstVisible) {
        activeStepId = firstVisible.dataset.step;
        updateCaption();
      }
    }

    targetEl.scrollIntoView();
  }

  // Track currently viewed step on scroll (checklist page)
  let scrollRaf = null;
  function syncActiveStepFromScroll() {
    scrollRaf = null;
    if (page !== 'checklist') return;
    const barEl = byId('progress-bar');
    const barBottom = barEl && barEl.getBoundingClientRect ? barEl.getBoundingClientRect().bottom : 80;
    const anchorY = barBottom + 24;

    let bestId = null;
    let bestScore = Infinity;

    for (const secEl of allSectionEls) {
      if (secEl.hidden || !secEl.open) continue;
      for (const stepEl of secEl.querySelectorAll('.step')) {
        if (stepEl.hidden || !stepEl.getBoundingClientRect) continue;
        const rect = stepEl.getBoundingClientRect();
        if (rect.bottom <= barBottom || rect.top > window.innerHeight) continue;
        const dist = Math.abs(rect.top - anchorY);
        if (dist < bestScore) {
          bestScore = dist;
          bestId = stepEl.dataset.step;
        }
      }
    }

    if (bestId && bestId !== activeStepId) {
      activeStepId = bestId;
      updateCaption();
    }
  }

  if (page === 'checklist') {
    window.addEventListener(
      'scroll',
      () => {
        if (scrollRaf !== null || typeof window.requestAnimationFrame !== 'function') return;
        scrollRaf = window.requestAnimationFrame(syncActiveStepFromScroll);
      },
      { passive: true }
    );

    const slotsContainer = byId('progress-slots');
    if (slotsContainer && typeof slotsContainer.addEventListener === 'function') {
      slotsContainer.addEventListener('mouseover', (event) => {
        const slot = event.target.closest && event.target.closest('.slot');
        if (!slot) return;
        hoveredStepId = slot.dataset.target;
        updateCaption();
      });
      slotsContainer.addEventListener('mouseout', (event) => {
        const slot = event.target.closest && event.target.closest('.slot');
        if (!slot) return;
        hoveredStepId = null;
        updateCaption();
      });
      slotsContainer.addEventListener('focusin', (event) => {
        const slot = event.target.closest && event.target.closest('.slot');
        if (!slot) return;
        hoveredStepId = slot.dataset.target;
        updateCaption();
      });
      slotsContainer.addEventListener('focusout', () => {
        hoveredStepId = null;
        updateCaption();
      });
    }

    window.addEventListener('hashchange', openHashTarget);
  }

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
      save();
      window.location.href = `./checklist.html${langQueryString()}`;
    } else if (data.target) {
      jumpToStep(data.target, { smooth: true });
    } else if (data.act === 'done' || data.act === 'skip') {
      const stepId = data.step;
      if (!stepId) return;
      const nextState = data.act === 'skip' ? 'skipped' : 'done';
      if (state.steps[stepId] === nextState) {
        delete state.steps[stepId];
      } else {
        state.steps[stepId] = nextState;
      }
      activeStepId = stepId;
      save();
      paint();
    } else if (data.act === 'manual' && data.sec && forkedIds.has(data.sec)) {
      switchForkWithTransition(data.sec, 'manual', btn);
    } else if (data.act === 'checkup' && data.sec && forkedIds.has(data.sec)) {
      switchForkWithTransition(data.sec, 'checkup', btn);
    } else if (data.go) {
      const sectionEl = byId(data.go);
      if (sectionEl && !sectionEl.hidden) {
        sectionEl.open = true;
        const firstVisible = Array.from(sectionEl.querySelectorAll('.step')).find((st) => !st.hidden);
        if (firstVisible) {
          activeStepId = firstVisible.dataset.step;
          updateCaption();
        }
        sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if ('term' in data) {
      const calloutBody = btn.nextElementSibling;
      calloutBody.hidden = !calloutBody.hidden;
      btn.setAttribute('aria-expanded', String(!calloutBody.hidden));
    } else if (btn.id === 'reset') {
      if (resetArmed) {
        state.steps = {};
        state.forks = {};
        activeStepId = null;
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

  paint();
  openHashTarget();
})();
