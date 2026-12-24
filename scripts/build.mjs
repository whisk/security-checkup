import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { marked } from 'marked';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'content');
const SRC_DIR = path.join(ROOT, 'src');
const ICONS_DIR = path.join(SRC_DIR, 'icons');
const DIST_DIR = path.join(ROOT, 'dist');

const DEFAULT_LANG = 'ru';
const SECONDARY_LANG = 'en';
const CHECK_ONLY = process.argv.includes('--check');

marked.use({
  gfm: true,
  breaks: true,
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInlineMd(text) {
  return marked.parseInline(String(text).trim(), { gfm: true, breaks: true });
}

function renderBlockMd(text) {
  return marked.parse(String(text).trim(), { gfm: true, breaks: true }).trim();
}

function isMultiBlockMd(text) {
  const s = String(text).trim();
  return /\n\s*\n/.test(s) || /^([-*+]|\d+\.)\s/m.test(s);
}

function bilingual(ruHtml, enHtml, enFallback = false) {
  const enLang = enFallback ? DEFAULT_LANG : SECONDARY_LANG;
  return `<span class="r" lang="ru">${ruHtml}</span><span class="e" lang="${enLang}">${enHtml}</span>`;
}

function renderIcon(iconName, extraClass = '') {
  const cls = extraClass ? `ico ${extraClass}` : 'ico';
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#ico-${escapeHtml(iconName)}"/></svg>`;
}

function renderStepBody(body) {
  const enLang = body.enFallback ? DEFAULT_LANG : SECONDARY_LANG;
  if (!isMultiBlockMd(body.ru) && !isMultiBlockMd(body.en)) {
    return `<p>${bilingual(renderInlineMd(body.ru), renderInlineMd(body.en), body.enFallback)}</p>`;
  }
  return [
    `<div class="r" lang="ru">${renderBlockMd(body.ru)}</div>`,
    `<div class="e" lang="${enLang}">${renderBlockMd(body.en)}</div>`,
  ].join('');
}

function renderCalloutBody(body) {
  const enLang = body.enFallback ? DEFAULT_LANG : SECONDARY_LANG;
  if (!isMultiBlockMd(body.ru) && !isMultiBlockMd(body.en)) {
    return bilingual(renderInlineMd(body.ru), renderInlineMd(body.en), body.enFallback);
  }
  return [
    `<div class="r" lang="ru">${renderBlockMd(body.ru)}</div>`,
    `<div class="e" lang="${enLang}">${renderBlockMd(body.en)}</div>`,
  ].join('');
}

function readYaml(filePath, errors) {
  if (!fs.existsSync(filePath)) {
    errors.push(`Missing file: ${path.relative(ROOT, filePath)}`);
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  return YAML.parse(raw);
}

function listSectionFiles(lang) {
  const dir = path.join(CONTENT_DIR, lang, 'sections');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort();
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim() !== '';
}

function assertNonEmptyString(val, label, errors) {
  if (!isNonEmptyString(val)) {
    errors.push(`${label} must be a non-empty string`);
    return false;
  }
  return true;
}

function isPositiveInt(val) {
  return typeof val === 'number' && Number.isInteger(val) && val > 0;
}

function validateLastVerified(val, label, errors) {
  if (val === undefined || val === null) return;
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    errors.push(`${label}: last_verified must be a YYYY-MM-DD string (got ${JSON.stringify(val)})`);
    return;
  }
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    errors.push(`${label}: last_verified is not a valid calendar date (${val})`);
  }
}

function splitParagraphs(text) {
  return String(text)
    .trim()
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
}

function splitLines(block) {
  return String(block)
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function mergeMissingParagraphs(ruText, enText, label, warnings) {
  const ruBlocks = splitParagraphs(ruText);
  const enBlocks = splitParagraphs(enText);
  const mergedBlocks = [];

  for (let i = 0; i < ruBlocks.length; i += 1) {
    if (i >= enBlocks.length) {
      warnings.push(`${label}: paragraph #${i + 1} missing in en, falling back to ru`);
      mergedBlocks.push(ruBlocks[i]);
      continue;
    }

    const ruLines = splitLines(ruBlocks[i]);
    const enLines = splitLines(enBlocks[i]);
    if (enLines.length < ruLines.length) {
      const mergedLines = [...enLines];
      for (let j = enLines.length; j < ruLines.length; j += 1) {
        warnings.push(`${label}: paragraph #${i + 1} line #${j + 1} missing in en, falling back to ru`);
        mergedLines.push(ruLines[j]);
      }
      mergedBlocks.push(mergedLines.join('\n'));
    } else {
      mergedBlocks.push(enBlocks[i]);
    }
  }

  for (let i = ruBlocks.length; i < enBlocks.length; i += 1) {
    mergedBlocks.push(enBlocks[i]);
  }

  return mergedBlocks.join('\n\n');
}

function resolveText(ruVal, enVal, label, warnings) {
  if (!isNonEmptyString(ruVal)) {
    return { ru: '', en: '', enFallback: false };
  }
  if (!isNonEmptyString(enVal)) {
    warnings.push(`${label}: missing in en, falling back to ru`);
    return { ru: ruVal, en: ruVal, enFallback: true };
  }
  const mergedEn = mergeMissingParagraphs(ruVal, enVal, label, warnings);
  return { ru: ruVal, en: mergedEn, enFallback: false };
}

function loadIconSvg(iconName, label, errors) {
  const iconPath = path.join(ICONS_DIR, `${iconName}.svg`);
  if (!fs.existsSync(iconPath)) {
    errors.push(`${label}: missing icon file ${path.relative(ROOT, iconPath)}`);
    return null;
  }
  const raw = fs.readFileSync(iconPath, 'utf8').trim();
  const match = raw.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/i);
  if (!match) {
    errors.push(`${label}: invalid SVG markup in ${path.relative(ROOT, iconPath)}`);
    return null;
  }
  const attrs = match[1];
  const inner = match[2].trim();
  const vbMatch = attrs.match(/\bviewBox=["']([^"']+)["']/i);
  const viewBox = vbMatch ? vbMatch[1] : '0 0 24 24';
  return { name: iconName, viewBox, inner };
}

function sameStringArray(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

function loadAndValidate() {
  const errors = [];
  const warnings = [];

  const siteRu = readYaml(path.join(CONTENT_DIR, DEFAULT_LANG, 'site.yaml'), errors);
  const siteEn = readYaml(path.join(CONTENT_DIR, SECONDARY_LANG, 'site.yaml'), errors);

  if (!siteRu || !siteEn) {
    console.error(`Content validation failed with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  // Validate required fields in default language (ru)
  const pRu = `content/${DEFAULT_LANG}/site.yaml`;
  const pEn = `content/${SECONDARY_LANG}/site.yaml`;

  assertNonEmptyString(siteRu?.title, `${pRu}: title`, errors);
  assertNonEmptyString(siteRu?.ui?.lang_group_label, `${pRu}: ui.lang_group_label`, errors);
  assertNonEmptyString(siteRu?.ui?.toc_label, `${pRu}: ui.toc_label`, errors);
  assertNonEmptyString(siteRu?.ui?.lead, `${pRu}: ui.lead`, errors);
  assertNonEmptyString(siteRu?.ui?.language_name, `${pRu}: ui.language_name`, errors);
  for (const key of ['start_here', 'optional']) {
    assertNonEmptyString(siteRu?.ui?.badges?.[key], `${pRu}: ui.badges.${key}`, errors);
  }
  for (const key of ['progress', 'optional', 'total', 'time_minutes', 'time_hours', 'time_hours_minutes']) {
    assertNonEmptyString(siteRu?.ui?.status?.[key], `${pRu}: ui.status.${key}`, errors);
  }
  for (const key of ['edit_selection', 'reset', 'reset_confirm']) {
    assertNonEmptyString(siteRu?.ui?.actions?.[key], `${pRu}: ui.actions.${key}`, errors);
  }
  for (const key of ['lead', 'devices_title', 'services_title', 'submit', 'submit_count']) {
    assertNonEmptyString(siteRu?.picker?.[key], `${pRu}: picker.${key}`, errors);
  }
  assertNonEmptyString(siteRu?.before_start?.title, `${pRu}: before_start.title`, errors);
  assertNonEmptyString(siteRu?.before_start?.body, `${pRu}: before_start.body`, errors);
  assertNonEmptyString(siteRu?.scam_rules?.title, `${pRu}: scam_rules.title`, errors);
  assertNonEmptyString(siteRu?.scam_rules?.intro, `${pRu}: scam_rules.intro`, errors);
  if (!Array.isArray(siteRu?.scam_rules?.items) || siteRu.scam_rules.items.length === 0) {
    errors.push(`${pRu}: scam_rules.items must be a non-empty list`);
  }
  assertNonEmptyString(siteRu?.incident_response?.title, `${pRu}: incident_response.title`, errors);
  assertNonEmptyString(siteRu?.incident_response?.body, `${pRu}: incident_response.body`, errors);

  // Resolve site-level bilingual strings
  const site = {
    title: resolveText(siteRu?.title, siteEn?.title, `${pEn}: title`, warnings),
    ui: {
      lang_group_label: resolveText(siteRu?.ui?.lang_group_label, siteEn?.ui?.lang_group_label, `${pEn}: ui.lang_group_label`, warnings),
      toc_label: resolveText(siteRu?.ui?.toc_label, siteEn?.ui?.toc_label, `${pEn}: ui.toc_label`, warnings),
      lead: resolveText(siteRu?.ui?.lead, siteEn?.ui?.lead, `${pEn}: ui.lead`, warnings),
      language_name: resolveText(siteRu?.ui?.language_name, siteEn?.ui?.language_name, `${pEn}: ui.language_name`, warnings),
      badges: {
        start_here: resolveText(siteRu?.ui?.badges?.start_here, siteEn?.ui?.badges?.start_here, `${pEn}: ui.badges.start_here`, warnings),
        optional: resolveText(siteRu?.ui?.badges?.optional, siteEn?.ui?.badges?.optional, `${pEn}: ui.badges.optional`, warnings),
      },
      status: {
        progress: resolveText(siteRu?.ui?.status?.progress, siteEn?.ui?.status?.progress, `${pEn}: ui.status.progress`, warnings),
        optional: resolveText(siteRu?.ui?.status?.optional, siteEn?.ui?.status?.optional, `${pEn}: ui.status.optional`, warnings),
        total: resolveText(siteRu?.ui?.status?.total, siteEn?.ui?.status?.total, `${pEn}: ui.status.total`, warnings),
        time_minutes: resolveText(siteRu?.ui?.status?.time_minutes, siteEn?.ui?.status?.time_minutes, `${pEn}: ui.status.time_minutes`, warnings),
        time_hours: resolveText(siteRu?.ui?.status?.time_hours, siteEn?.ui?.status?.time_hours, `${pEn}: ui.status.time_hours`, warnings),
        time_hours_minutes: resolveText(siteRu?.ui?.status?.time_hours_minutes, siteEn?.ui?.status?.time_hours_minutes, `${pEn}: ui.status.time_hours_minutes`, warnings),
      },
      actions: {
        edit_selection: resolveText(siteRu?.ui?.actions?.edit_selection, siteEn?.ui?.actions?.edit_selection, `${pEn}: ui.actions.edit_selection`, warnings),
        reset: resolveText(siteRu?.ui?.actions?.reset, siteEn?.ui?.actions?.reset, `${pEn}: ui.actions.reset`, warnings),
        reset_confirm: resolveText(siteRu?.ui?.actions?.reset_confirm, siteEn?.ui?.actions?.reset_confirm, `${pEn}: ui.actions.reset_confirm`, warnings),
      },
    },
    picker: {
      lead: resolveText(siteRu?.picker?.lead, siteEn?.picker?.lead, `${pEn}: picker.lead`, warnings),
      devices_title: resolveText(siteRu?.picker?.devices_title, siteEn?.picker?.devices_title, `${pEn}: picker.devices_title`, warnings),
      services_title: resolveText(siteRu?.picker?.services_title, siteEn?.picker?.services_title, `${pEn}: picker.services_title`, warnings),
      submit: resolveText(siteRu?.picker?.submit, siteEn?.picker?.submit, `${pEn}: picker.submit`, warnings),
      submit_count: resolveText(siteRu?.picker?.submit_count, siteEn?.picker?.submit_count, `${pEn}: picker.submit_count`, warnings),
      groups: [],
      defaults: {
        services: Array.isArray(siteRu?.picker?.defaults?.services) ? siteRu.picker.defaults.services : [],
        device_couplings: siteRu?.picker?.defaults?.device_couplings || {},
      },
    },
    before_start: {
      title: resolveText(siteRu?.before_start?.title, siteEn?.before_start?.title, `${pEn}: before_start.title`, warnings),
      body: resolveText(siteRu?.before_start?.body, siteEn?.before_start?.body, `${pEn}: before_start.body`, warnings),
    },
    scam_rules: {
      title: resolveText(siteRu?.scam_rules?.title, siteEn?.scam_rules?.title, `${pEn}: scam_rules.title`, warnings),
      intro: resolveText(siteRu?.scam_rules?.intro, siteEn?.scam_rules?.intro, `${pEn}: scam_rules.intro`, warnings),
      items: [],
    },
    incident_response: {
      title: resolveText(siteRu?.incident_response?.title, siteEn?.incident_response?.title, `${pEn}: incident_response.title`, warnings),
      body: resolveText(siteRu?.incident_response?.body, siteEn?.incident_response?.body, `${pEn}: incident_response.body`, warnings),
    },
  };

  // Validate and resolve picker.groups
  const ruGroups = Array.isArray(siteRu?.picker?.groups) ? siteRu.picker.groups : [];
  const enGroups = Array.isArray(siteEn?.picker?.groups) ? siteEn.picker.groups : [];
  if (ruGroups.length === 0) {
    errors.push(`${pRu}: picker.groups must be a non-empty list`);
  }
  const ruGroupIds = new Set(ruGroups.map((g) => g?.id));
  const enGroupMap = new Map();
  for (const gEn of enGroups) {
    if (!gEn?.id) {
      errors.push(`${pEn}: picker.groups entry missing id`);
      continue;
    }
    if (!ruGroupIds.has(gEn.id)) {
      errors.push(`${pEn}: extra picker group "${gEn.id}" not present in ${pRu}`);
      continue;
    }
    if (enGroupMap.has(gEn.id)) {
      errors.push(`${pEn}: duplicate picker group id "${gEn.id}"`);
      continue;
    }
    enGroupMap.set(gEn.id, gEn);
  }
  site.picker.groups = ruGroups.map((gRu) => {
    assertNonEmptyString(gRu?.id, `${pRu}: picker group id`, errors);
    assertNonEmptyString(gRu?.title, `${pRu}: picker group ${gRu?.id}: title`, errors);
    const gEn = enGroupMap.get(gRu?.id);
    if (!gEn) {
      warnings.push(`${pEn}: picker group "${gRu?.id}" missing in en, falling back to ru`);
      return {
        id: gRu.id,
        title: { ru: gRu.title, en: gRu.title, enFallback: true },
      };
    }
    return {
      id: gRu.id,
      title: resolveText(gRu.title, gEn.title, `${pEn}: picker group ${gRu.id}: title`, warnings),
    };
  });
  const validPickerGroupIds = new Set(site.picker.groups.map((g) => g.id));

  // Validate and resolve scam_rules.items
  const ruScamItems = Array.isArray(siteRu?.scam_rules?.items) ? siteRu.scam_rules.items : [];
  const enScamItems = Array.isArray(siteEn?.scam_rules?.items) ? siteEn.scam_rules.items : [];
  if (enScamItems.length > ruScamItems.length) {
    errors.push(`${pEn}: scam_rules.items has ${enScamItems.length} items, more than ru (${ruScamItems.length})`);
  }
  for (let i = 0; i < ruScamItems.length; i += 1) {
    const rItem = ruScamItems[i];
    const eItem = enScamItems[i];
    assertNonEmptyString(rItem?.term, `${pRu}: scam_rules.items[${i}].term`, errors);
    assertNonEmptyString(rItem?.description, `${pRu}: scam_rules.items[${i}].description`, errors);
    if (!eItem) {
      warnings.push(`${pEn}: scam_rules.items[${i}] missing in en, falling back to ru`);
      site.scam_rules.items.push({
        term: { ru: rItem?.term || '', en: rItem?.term || '', enFallback: true },
        description: { ru: rItem?.description || '', en: rItem?.description || '', enFallback: true },
      });
    } else {
      site.scam_rules.items.push({
        term: resolveText(rItem?.term, eItem.term, `${pEn}: scam_rules.items[${i}].term`, warnings),
        description: resolveText(rItem?.description, eItem.description, `${pEn}: scam_rules.items[${i}].description`, warnings),
      });
    }
  }

  // Validate and resolve phases
  const ruPhases = Array.isArray(siteRu?.phases) ? siteRu.phases : [];
  const enPhases = Array.isArray(siteEn?.phases) ? siteEn.phases : [];
  const ruPhaseIds = new Set(ruPhases.map((ph) => ph?.id));
  const phaseMapEn = new Map();
  for (const phEn of enPhases) {
    if (!phEn?.id) {
      errors.push(`${pEn}: phase missing id`);
      continue;
    }
    if (!ruPhaseIds.has(phEn.id)) {
      errors.push(`${pEn}: extra phase "${phEn.id}" not present in ${pRu}`);
      continue;
    }
    if (phaseMapEn.has(phEn.id)) {
      errors.push(`${pEn}: duplicate phase id "${phEn.id}"`);
      continue;
    }
    phaseMapEn.set(phEn.id, phEn);
  }
  const phases = ruPhases.map((phRu) => {
    assertNonEmptyString(phRu?.id, `${pRu}: phase id`, errors);
    assertNonEmptyString(phRu?.title, `${pRu}: phase ${phRu?.id}: title`, errors);
    const phEn = phaseMapEn.get(phRu?.id);
    if (!phEn) {
      warnings.push(`${pEn}: phase "${phRu?.id}" missing in en, falling back to ru`);
      return {
        id: phRu.id,
        openByDefault: Boolean(phRu.open_by_default),
        title: { ru: phRu.title, en: phRu.title, enFallback: true },
      };
    }
    return {
      id: phRu.id,
      openByDefault: Boolean(phRu.open_by_default),
      title: resolveText(phRu.title, phEn.title, `${pEn}: phase ${phRu.id}: title`, warnings),
    };
  });
  const validPhaseIds = new Set(phases.map((ph) => ph.id));

  // Validate and resolve callouts
  const ruCallouts = siteRu.callouts || {};
  const enCallouts = siteEn.callouts || {};
  const callouts = {};
  for (const key of Object.keys(ruCallouts)) {
    assertNonEmptyString(ruCallouts[key]?.toggle, `${pRu}: callout ${key}: toggle`, errors);
    assertNonEmptyString(ruCallouts[key]?.body, `${pRu}: callout ${key}: body`, errors);
    if (!enCallouts[key]) {
      warnings.push(`${pEn}: callout "${key}" missing in en, falling back to ru`);
      callouts[key] = {
        toggle: { ru: ruCallouts[key].toggle, en: ruCallouts[key].toggle, enFallback: true },
        body: { ru: ruCallouts[key].body, en: ruCallouts[key].body, enFallback: true },
      };
    } else {
      callouts[key] = {
        toggle: resolveText(ruCallouts[key].toggle, enCallouts[key].toggle, `${pEn}: callout ${key}: toggle`, warnings),
        body: resolveText(ruCallouts[key].body, enCallouts[key].body, `${pEn}: callout ${key}: body`, warnings),
      };
    }
  }
  for (const key of Object.keys(enCallouts)) {
    if (!ruCallouts[key]) {
      errors.push(`Extra callout "${key}" in ${pEn} not present in ${pRu}`);
    }
  }

  // Validate section files parity
  const ruFiles = listSectionFiles(DEFAULT_LANG);
  const enFiles = listSectionFiles(SECONDARY_LANG);
  if (JSON.stringify(ruFiles) !== JSON.stringify(enFiles)) {
    errors.push(`Section files mismatch between ru ([${ruFiles.join(', ')}]) and en ([${enFiles.join(', ')}])`);
  }

  const seenSectionIds = new Set();
  const seenStepIds = new Set();
  const sections = [];
  const iconsMap = new Map();

  const shieldIcon = loadIconSvg('shield', 'site title', errors);
  if (shieldIcon) iconsMap.set('shield', shieldIcon);

  for (const filename of ruFiles) {
    const ruPath = path.join(CONTENT_DIR, DEFAULT_LANG, 'sections', filename);
    const enPath = path.join(CONTENT_DIR, SECONDARY_LANG, 'sections', filename);
    if (!fs.existsSync(enPath)) continue;

    const secRu = readYaml(ruPath, errors);
    const secEn = readYaml(enPath, errors) || {};
    if (!secRu) continue;

    assertNonEmptyString(secRu?.id, `ru/${filename}: id`, errors);
    validateLastVerified(secRu?.last_verified, `ru/${filename}`, errors);
    validateLastVerified(secEn?.last_verified, `en/${filename}`, errors);
    if (secEn?.id !== undefined && secEn.id !== secRu.id) {
      errors.push(`${filename}: section id mismatch (ru="${secRu.id}", en="${secEn.id}")`);
    }
    if (seenSectionIds.has(secRu.id)) {
      errors.push(`Duplicate section id "${secRu.id}" in ${filename}`);
    }
    seenSectionIds.add(secRu.id);

    if (!validPhaseIds.has(secRu.phase)) {
      errors.push(`ru/${filename}: unknown phase "${secRu.phase}"`);
    }
    if (secEn.phase !== undefined && secEn.phase !== secRu.phase) {
      errors.push(`en/${filename}: conflicting phase "${secEn.phase}" (ru has "${secRu.phase}")`);
    }

    const kind = secRu.kind || 'service';
    if (kind !== 'service' && kind !== 'device') {
      errors.push(`ru/${filename}: kind must be "service" or "device" (got ${JSON.stringify(secRu.kind)})`);
    }
    if (secEn.kind !== undefined && secEn.kind !== kind) {
      errors.push(`en/${filename}: conflicting kind "${secEn.kind}" (ru has "${kind}")`);
    }

    const alwaysIncluded = Boolean(secRu.always_included);
    if (secEn.always_included !== undefined && Boolean(secEn.always_included) !== alwaysIncluded) {
      errors.push(`en/${filename}: conflicting always_included`);
    }

    const pickerGroup = secRu.picker_group || null;
    if (kind === 'service' && !alwaysIncluded) {
      if (!pickerGroup || !validPickerGroupIds.has(pickerGroup)) {
        errors.push(`ru/${filename}: pickable service must set valid picker_group (got ${JSON.stringify(pickerGroup)})`);
      }
    } else if (pickerGroup) {
      errors.push(`ru/${filename}: device or always_included section should not set picker_group`);
    }
    if (secEn.picker_group !== undefined && secEn.picker_group !== pickerGroup) {
      errors.push(`en/${filename}: conflicting picker_group "${secEn.picker_group}" (ru has "${pickerGroup}")`);
    }

    const minutes = secRu.minutes;
    if (!isPositiveInt(minutes)) {
      errors.push(`ru/${filename}: minutes must be a positive integer`);
    }
    if (secEn.minutes !== undefined && secEn.minutes !== minutes) {
      errors.push(`en/${filename}: conflicting minutes override`);
    }

    const iconName = secRu.icon || secRu.id;
    if (secEn.icon !== undefined && secEn.icon !== iconName) {
      errors.push(`en/${filename}: conflicting icon "${secEn.icon}" (ru has "${iconName}")`);
    }
    if (iconName && !iconsMap.has(iconName)) {
      const iconObj = loadIconSvg(iconName, `ru/${filename}`, errors);
      if (iconObj) iconsMap.set(iconName, iconObj);
    }

    assertNonEmptyString(secRu.title, `ru/${filename}: title`, errors);
    const secTitle = resolveText(secRu.title, secEn.title, `en/${filename}: title`, warnings);

    if (!secRu.intro && secEn.intro) {
      errors.push(`en/${filename}: extra intro not present in ru/${filename}`);
    }
    const secIntro = secRu.intro
      ? resolveText(secRu.intro, secEn.intro, `en/${filename}: intro`, warnings)
      : null;

    if (!Array.isArray(secRu.steps) || secRu.steps.length === 0) {
      errors.push(`ru/${filename}: steps must be a non-empty array`);
      continue;
    }

    const ruStepIds = new Set(secRu.steps.map((st) => st?.id));
    const enStepMap = new Map();
    if (secEn.steps !== undefined) {
      if (!Array.isArray(secEn.steps)) {
        errors.push(`en/${filename}: steps must be an array`);
      } else {
        for (let i = 0; i < secEn.steps.length; i += 1) {
          const stEn = secEn.steps[i];
          if (!isNonEmptyString(stEn?.id)) {
            errors.push(`en/${filename} step #${i + 1}: id must be a non-empty string`);
            continue;
          }
          if (!ruStepIds.has(stEn.id)) {
            errors.push(`en/${filename}: extra step "${stEn.id}" not present in ru/${filename}`);
            continue;
          }
          if (enStepMap.has(stEn.id)) {
            errors.push(`en/${filename}: duplicate step id "${stEn.id}"`);
            continue;
          }
          enStepMap.set(stEn.id, stEn);
        }
      }
    }

    const steps = [];
    for (let i = 0; i < secRu.steps.length; i += 1) {
      const stRu = secRu.steps[i];
      const ctx = `${filename} step #${i + 1} (${stRu?.id || '?'})`;

      assertNonEmptyString(stRu?.id, `ru ${ctx}: id`, errors);
      if (seenStepIds.has(stRu.id)) {
        errors.push(`Duplicate step id "${stRu.id}" in ${filename}`);
      }
      seenStepIds.add(stRu.id);

      if (stRu.callout && !ruCallouts[stRu.callout]) {
        errors.push(`ru ${ctx}: unknown callout "${stRu.callout}"`);
      }
      if (stRu.devices !== undefined) {
        if (!Array.isArray(stRu.devices) || stRu.devices.length === 0 || !stRu.devices.every(isNonEmptyString)) {
          errors.push(`ru ${ctx}: devices must be a non-empty array of device IDs`);
        }
      }
      assertNonEmptyString(stRu.title, `ru ${ctx}: title`, errors);
      assertNonEmptyString(stRu.body, `ru ${ctx}: body`, errors);

      if (stRu.link) {
        if (!/^https?:\/\//.test(stRu.link.url || '')) {
          errors.push(`ru ${ctx}: link.url must start with http:// or https://`);
        }
        assertNonEmptyString(stRu.link.label, `ru ${ctx}: link.label`, errors);
      }

      const stEn = enStepMap.get(stRu.id);
      if (!stEn) {
        warnings.push(`en/${filename}: missing step "${stRu.id}", falling back to ru`);
        steps.push({
          id: stRu.id,
          startHere: Boolean(stRu.start_here),
          optional: Boolean(stRu.optional),
          devices: Array.isArray(stRu.devices) ? stRu.devices : null,
          subheading: stRu.subheading ? { ru: stRu.subheading, en: stRu.subheading, enFallback: true } : null,
          title: { ru: stRu.title, en: stRu.title, enFallback: true },
          body: { ru: stRu.body, en: stRu.body, enFallback: true },
          callout: stRu.callout || null,
          path: stRu.path ? { ru: stRu.path, en: stRu.path, enFallback: true } : null,
          link: stRu.link
            ? {
                urlRu: stRu.link.url,
                urlEn: stRu.link.url,
                labelRu: stRu.link.label,
                labelEn: stRu.link.label,
                enFallback: true,
              }
            : null,
        });
        continue;
      }

      // Guard against conflicting structural overrides in en
      for (const flag of ['start_here', 'optional', 'callout']) {
        if (stEn[flag] !== undefined && stEn[flag] !== stRu[flag]) {
          errors.push(`en ${ctx}: conflicting "${flag}" (en=${JSON.stringify(stEn[flag])}, ru=${JSON.stringify(stRu[flag])})`);
        }
      }
      if (stEn.devices !== undefined && !sameStringArray(stEn.devices, stRu.devices || [])) {
        errors.push(`en ${ctx}: conflicting "devices" (en=${JSON.stringify(stEn.devices)}, ru=${JSON.stringify(stRu.devices)})`);
      }

      if (!stRu.subheading && stEn.subheading) {
        errors.push(`en ${ctx}: extra subheading not present in ru`);
      }
      if (!stRu.path && stEn.path) {
        errors.push(`en ${ctx}: extra path not present in ru`);
      }
      if (!stRu.link && stEn.link) {
        errors.push(`en ${ctx}: extra link not present in ru`);
      }

      let link = null;
      if (stRu.link) {
        const urlRu = stRu.link.url;
        const urlEn = stEn.link?.url || urlRu;
        if (!/^https?:\/\//.test(urlEn || '')) {
          errors.push(`en ${ctx}: link.url must start with http:// or https://`);
        }
        const label = resolveText(stRu.link.label, stEn.link?.label, `en ${ctx}: link.label`, warnings);
        link = {
          urlRu,
          urlEn,
          labelRu: label.ru,
          labelEn: label.en,
          enFallback: label.enFallback,
        };
      }

      steps.push({
        id: stRu.id,
        startHere: Boolean(stRu.start_here),
        optional: Boolean(stRu.optional),
        devices: Array.isArray(stRu.devices) ? stRu.devices : null,
        subheading: stRu.subheading
          ? resolveText(stRu.subheading, stEn.subheading, `en ${ctx}: subheading`, warnings)
          : null,
        title: resolveText(stRu.title, stEn.title, `en ${ctx}: title`, warnings),
        body: resolveText(stRu.body, stEn.body, `en ${ctx}: body`, warnings),
        callout: stRu.callout || null,
        path: stRu.path ? resolveText(stRu.path, stEn.path, `en ${ctx}: path`, warnings) : null,
        link,
      });
    }

    sections.push({
      id: secRu.id,
      phase: secRu.phase,
      kind,
      alwaysIncluded,
      pickerGroup,
      icon: iconName,
      minutes: minutes || 5,
      title: secTitle,
      intro: secIntro,
      steps,
    });
  }

  // Cross-validate device IDs, picker defaults, and couplings
  const validDeviceIds = new Set(sections.filter((s) => s.kind === 'device').map((s) => s.id));
  const pickableServiceIds = new Set(
    sections.filter((s) => s.kind === 'service' && !s.alwaysIncluded).map((s) => s.id)
  );

  for (const sec of sections) {
    for (const step of sec.steps) {
      if (!step.devices) continue;
      for (const devId of step.devices) {
        if (!validDeviceIds.has(devId)) {
          errors.push(`Section "${sec.id}" step "${step.id}": unknown device "${devId}"`);
        }
      }
    }
  }

  for (const svcId of site.picker.defaults.services) {
    if (!pickableServiceIds.has(svcId)) {
      errors.push(`${pRu}: picker.defaults.services contains unknown or non-pickable service "${svcId}"`);
    }
  }
  for (const [devId, coupled] of Object.entries(site.picker.defaults.device_couplings)) {
    if (!validDeviceIds.has(devId)) {
      errors.push(`${pRu}: picker.defaults.device_couplings has unknown device "${devId}"`);
      continue;
    }
    if (!Array.isArray(coupled)) {
      errors.push(`${pRu}: picker.defaults.device_couplings.${devId} must be an array`);
      continue;
    }
    for (const svcId of coupled) {
      if (!pickableServiceIds.has(svcId)) {
        errors.push(`${pRu}: picker.defaults.device_couplings.${devId} references unknown service "${svcId}"`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`Content validation failed with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  if (warnings.length > 0) {
    console.warn(`Content validation passed with ${warnings.length} warning(s):`);
    for (const warn of warnings) {
      console.warn(`  - ${warn}`);
    }
  }

  // Order sections by phase order (preserving filename order within each phase)
  const orderedSections = phases.flatMap((phase) => sections.filter((sec) => sec.phase === phase.id));

  return { site, callouts, phases, sections: orderedSections, icons: Array.from(iconsMap.values()), warnings };
}

function renderSvgSprite(icons) {
  const symbols = icons
    .map(
      (ico) =>
        `    <symbol id="ico-${escapeHtml(ico.name)}" viewBox="${escapeHtml(ico.viewBox)}">${ico.inner}</symbol>`
    )
    .join('\n');
  return `  <svg class="svg-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">
${symbols}
  </svg>`;
}

function renderHeader(site, sections) {
  const langGroupLabel = `${site.ui.lang_group_label.ru} / ${site.ui.lang_group_label.en}`;
  const tocLabel = `${site.ui.toc_label.ru} / ${site.ui.toc_label.en}`;

  const tocButtons = sections
    .map(
      (sec) =>
        `        <button id="k-${escapeHtml(sec.id)}" data-go="${escapeHtml(sec.id)}"><span class="toc-label">${renderIcon(sec.icon, 'ico-toc')}<span class="toc-text">${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span></span><b></b></button>`
    )
    .join('\n');

  return `    <header>
      <div class="bar">
        <div class="seg lang-seg" role="group" aria-label="${escapeHtml(langGroupLabel)}">
          <button id="l-ru" data-lang="ru" aria-pressed="true">${escapeHtml(site.ui.language_name.ru)}</button>
          <button id="l-en" data-lang="en" aria-pressed="false">${escapeHtml(site.ui.language_name.en)}</button>
        </div>
      </div>
      <h1 class="site-title">${renderIcon('shield', 'ico-title')}<span>${bilingual(escapeHtml(site.title.ru), escapeHtml(site.title.en), site.title.enFallback)}</span></h1>
      <div class="checklist-only">
        <div class="checklist-meta">
          <p id="lead"></p>
          <button type="button" id="edit-selection" class="plain edit-btn">${bilingual(escapeHtml(site.ui.actions.edit_selection.ru), escapeHtml(site.ui.actions.edit_selection.en), site.ui.actions.edit_selection.enFallback)}</button>
        </div>
        <nav id="toc" aria-label="${escapeHtml(tocLabel)}">
${tocButtons}
        </nav>
        <p id="total" aria-live="polite"></p>
      </div>
    </header>`;
}

function renderPicker(site, sections) {
  const deviceSections = sections.filter((sec) => sec.kind === 'device');
  const deviceChips = deviceSections
    .map(
      (sec) =>
        `          <button type="button" class="chip chip-device" data-pick="${escapeHtml(sec.id)}" data-kind="device" aria-pressed="false">${renderIcon(sec.icon, 'ico-chip')}<span>${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span><span class="chip-check" aria-hidden="true"></span></button>`
    )
    .join('\n');

  const groupCards = site.picker.groups
    .map((group) => {
      const groupSections = sections.filter(
        (sec) => sec.kind === 'service' && !sec.alwaysIncluded && sec.pickerGroup === group.id
      );
      if (groupSections.length === 0) return '';
      const chips = groupSections
        .map(
          (sec) =>
            `            <button type="button" class="chip" data-pick="${escapeHtml(sec.id)}" data-kind="service" aria-pressed="false">${renderIcon(sec.icon, 'ico-chip')}<span>${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span><span class="chip-check" aria-hidden="true"></span></button>`
        )
        .join('\n');
      return `        <div class="picker-card" data-group="${escapeHtml(group.id)}">
          <h3>${bilingual(escapeHtml(group.title.ru), escapeHtml(group.title.en), group.title.enFallback)}</h3>
          <div class="chip-list">
${chips}
          </div>
        </div>`;
    })
    .filter(Boolean)
    .join('\n');

  return `    <section id="picker" class="setup-only">
      <p class="picker-lead">${bilingual(escapeHtml(site.picker.lead.ru), escapeHtml(site.picker.lead.en), site.picker.lead.enFallback)}</p>
      <div class="picker-block">
        <h2 class="picker-heading">${bilingual(escapeHtml(site.picker.devices_title.ru), escapeHtml(site.picker.devices_title.en), site.picker.devices_title.enFallback)}</h2>
        <div class="chip-row">
${deviceChips}
        </div>
      </div>
      <div class="picker-block">
        <h2 class="picker-heading">${bilingual(escapeHtml(site.picker.services_title.ru), escapeHtml(site.picker.services_title.en), site.picker.services_title.enFallback)}</h2>
        <div class="picker-gallery">
${groupCards}
        </div>
      </div>
      <div class="picker-actions">
        <button type="button" id="build-checklist" class="cta">${bilingual(escapeHtml(site.picker.submit.ru), escapeHtml(site.picker.submit.en), site.picker.submit.enFallback)}</button>
      </div>
    </section>`;
}

function renderBeforeStart(site) {
  const enLang = site.before_start.body.enFallback ? DEFAULT_LANG : SECONDARY_LANG;
  return `    <section id="start" class="checklist-only">
      <h2>${bilingual(escapeHtml(site.before_start.title.ru), escapeHtml(site.before_start.title.en), site.before_start.title.enFallback)}</h2>
      <div class="r" lang="ru">
        ${renderBlockMd(site.before_start.body.ru)}
      </div>
      <div class="e" lang="${enLang}">
        ${renderBlockMd(site.before_start.body.en)}
      </div>
    </section>`;
}

function renderStep(step, site, callouts) {
  const parts = [];

  if (step.subheading) {
    parts.push(
      `            <h3 class="subh">${bilingual(escapeHtml(step.subheading.ru), escapeHtml(step.subheading.en), step.subheading.enFallback)}</h3>`
    );
  }

  const badges = [];
  if (step.startHere) {
    badges.push(
      `<span class="opt start">${bilingual(escapeHtml(site.ui.badges.start_here.ru), escapeHtml(site.ui.badges.start_here.en), site.ui.badges.start_here.enFallback)}</span>`
    );
  }
  if (step.optional) {
    badges.push(
      `<span class="opt">${bilingual(escapeHtml(site.ui.badges.optional.ru), escapeHtml(site.ui.badges.optional.en), site.ui.badges.optional.enFallback)}</span>`
    );
  }

  let calloutHtml = '';
  if (step.callout) {
    const c = callouts[step.callout];
    calloutHtml = `\n                <button class="plain" data-term aria-expanded="false">${bilingual(escapeHtml(c.toggle.ru), escapeHtml(c.toggle.en), c.toggle.enFallback)}</button>\n                <div class="more" hidden>${renderCalloutBody(c.body)}</div>`;
  }

  let pathHtml = '';
  if (step.path) {
    const ruPath = escapeHtml(step.path.ru);
    const enPath = escapeHtml(step.path.en);
    if (step.path.enFallback) {
      pathHtml = `\n                <div class="path">${bilingual(ruPath, ruPath, true)}</div>`;
    } else {
      pathHtml = `\n                <div class="path">${bilingual(`${ruPath}<small lang="en">${enPath}</small>`, `${enPath}<small lang="ru">${ruPath}</small>`)}</div>`;
    }
  }

  let linkHtml = '';
  if (step.link) {
    if (step.link.urlRu === step.link.urlEn) {
      linkHtml = `\n                <a class="go" href="${escapeHtml(step.link.urlRu)}" target="_blank" rel="noopener">${bilingual(escapeHtml(step.link.labelRu), escapeHtml(step.link.labelEn), step.link.enFallback)}</a>`;
    } else {
      const enLang = step.link.enFallback ? DEFAULT_LANG : SECONDARY_LANG;
      linkHtml = `\n                <a class="go r" lang="ru" href="${escapeHtml(step.link.urlRu)}" target="_blank" rel="noopener">${escapeHtml(step.link.labelRu)}</a>\n                <a class="go e" lang="${enLang}" href="${escapeHtml(step.link.urlEn)}" target="_blank" rel="noopener">${escapeHtml(step.link.labelEn)}</a>`;
    }
  }

  const devicesAttr = step.devices ? ` data-devices="${escapeHtml(step.devices.join(','))}"` : '';

  parts.push(`            <div class="step" data-optional="${step.optional}"${devicesAttr}>
              <input type="checkbox" id="${escapeHtml(step.id)}">
              <div>
                <label for="${escapeHtml(step.id)}">${bilingual(escapeHtml(step.title.ru), escapeHtml(step.title.en), step.title.enFallback)}${badges.join('')}</label>
                ${renderStepBody(step.body)}${calloutHtml}${pathHtml}${linkHtml}
              </div>
            </div>`);

  return parts.join('\n');
}

function renderMain(phases, sections, site, callouts) {
  const phaseSections = phases
    .map((phase) => {
      const grouped = sections.filter((sec) => sec.phase === phase.id);
      const detailsBlocks = grouped
        .map((sec) => {
          const openAttr = phase.openByDefault ? ' open' : '';
          const introHtml = sec.intro
            ? `\n            <p>${bilingual(renderInlineMd(sec.intro.ru), renderInlineMd(sec.intro.en), sec.intro.enFallback)}</p>`
            : '';
          const stepsHtml = sec.steps.map((step) => renderStep(step, site, callouts)).join('\n');

          return `        <details id="${escapeHtml(sec.id)}" data-section data-kind="${escapeHtml(sec.kind)}" data-always="${sec.alwaysIncluded}" data-minutes="${sec.minutes}"${openAttr}>
          <summary>${renderIcon(sec.icon, 'ico-sec')}<span class="sec-title">${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span><b></b></summary>
          <div class="body">${introHtml}
${stepsHtml}
          </div>
        </details>`;
        })
        .join('\n');

      return `      <section data-phase="${escapeHtml(phase.id)}">
        <h2><span class="phase-num"></span>${bilingual(escapeHtml(phase.title.ru), escapeHtml(phase.title.en), phase.title.enFallback)}</h2>
        <p class="phase-time" data-phase-time></p>
${detailsBlocks}
      </section>`;
    })
    .join('\n');

  return `    <main id="main" class="checklist-only">
${phaseSections}
    </main>`;
}

function renderScamRules(site) {
  const ruItems = site.scam_rules.items
    .map((item) => `          <dt>${escapeHtml(item.term.ru)}</dt>\n          <dd>${renderInlineMd(item.description.ru)}</dd>`)
    .join('\n');
  const enItems = site.scam_rules.items
    .map((item) => {
      const dtLang = item.term.enFallback ? ' lang="ru"' : '';
      const ddLang = item.description.enFallback ? ' lang="ru"' : '';
      return `          <dt${dtLang}>${escapeHtml(item.term.en)}</dt>\n          <dd${ddLang}>${renderInlineMd(item.description.en)}</dd>`;
    })
    .join('\n');
  const introEnLang = site.scam_rules.intro.enFallback ? ' lang="ru"' : '';

  return `    <section id="rules" class="checklist-only">
      <h2>${bilingual(escapeHtml(site.scam_rules.title.ru), escapeHtml(site.scam_rules.title.en), site.scam_rules.title.enFallback)}</h2>
      <div class="r" lang="ru">
        <p>${renderInlineMd(site.scam_rules.intro.ru)}</p>
        <dl>
${ruItems}
        </dl>
      </div>
      <div class="e" lang="en">
        <p${introEnLang}>${renderInlineMd(site.scam_rules.intro.en)}</p>
        <dl>
${enItems}
        </dl>
      </div>
    </section>`;
}

function renderFooter(site) {
  const incEnLang = site.incident_response.body.enFallback ? DEFAULT_LANG : SECONDARY_LANG;
  return `    <section class="checklist-only">
      <h2>${bilingual(escapeHtml(site.incident_response.title.ru), escapeHtml(site.incident_response.title.en), site.incident_response.title.enFallback)}</h2>
      <p class="r" lang="ru">${renderInlineMd(site.incident_response.body.ru)}</p>
      <p class="e" lang="${incEnLang}">${renderInlineMd(site.incident_response.body.en)}</p>
      <button class="plain" id="reset">${bilingual(escapeHtml(site.ui.actions.reset.ru), escapeHtml(site.ui.actions.reset.en), site.ui.actions.reset.enFallback)}</button>
    </section>`;
}

function buildUiStringsJson(site) {
  const payload = {
    ru: {
      title: site.title.ru,
      lead: site.ui.lead.ru,
      status: {
        progress: site.ui.status.progress.ru,
        optional: site.ui.status.optional.ru,
        total: site.ui.status.total.ru,
        time_minutes: site.ui.status.time_minutes.ru,
        time_hours: site.ui.status.time_hours.ru,
        time_hours_minutes: site.ui.status.time_hours_minutes.ru,
      },
      actions: {
        reset: site.ui.actions.reset.ru,
        reset_confirm: site.ui.actions.reset_confirm.ru,
      },
      picker: {
        submit: site.picker.submit.ru,
        submit_count: site.picker.submit_count.ru,
      },
    },
    en: {
      title: site.title.en,
      lead: site.ui.lead.en,
      status: {
        progress: site.ui.status.progress.en,
        optional: site.ui.status.optional.en,
        total: site.ui.status.total.en,
        time_minutes: site.ui.status.time_minutes.en,
        time_hours: site.ui.status.time_hours.en,
        time_hours_minutes: site.ui.status.time_hours_minutes.en,
      },
      actions: {
        reset: site.ui.actions.reset.en,
        reset_confirm: site.ui.actions.reset_confirm.en,
      },
      picker: {
        submit: site.picker.submit.en,
        submit_count: site.picker.submit_count.en,
      },
    },
    defaults: site.picker.defaults,
  };
  return JSON.stringify(payload).replace(/</g, '\\u003c');
}

function build() {
  const { site, callouts, phases, sections, icons, warnings } = loadAndValidate();
  const totalSteps = sections.reduce((sum, sec) => sum + sec.steps.length, 0);
  const warnSuffix = warnings.length > 0 ? ` [${warnings.length} warning(s)]` : '';

  if (CHECK_ONLY) {
    console.log(`Validation passed: ${phases.length} phases, ${sections.length} sections, ${totalSteps} steps, ${icons.length} icons (ru + en)${warnSuffix}.`);
    return;
  }

  const template = fs.readFileSync(path.join(SRC_DIR, 'template.html'), 'utf8');
  const html = template
    .replace('{{TITLE}}', escapeHtml(site.title.ru))
    .replace('{{SVG_SPRITE}}', renderSvgSprite(icons))
    .replace('{{HEADER}}', renderHeader(site, sections))
    .replace('{{PICKER}}', renderPicker(site, sections))
    .replace('{{BEFORE_START}}', renderBeforeStart(site))
    .replace('{{MAIN}}', renderMain(phases, sections, site, callouts))
    .replace('{{SCAM_RULES}}', renderScamRules(site))
    .replace('{{FOOTER}}', renderFooter(site))
    .replace('{{UI_STRINGS}}', buildUiStringsJson(site));

  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');
  fs.copyFileSync(path.join(SRC_DIR, 'styles.css'), path.join(DIST_DIR, 'styles.css'));
  fs.copyFileSync(path.join(SRC_DIR, 'app.js'), path.join(DIST_DIR, 'app.js'));

  console.log(`Built dist/ (${phases.length} phases, ${sections.length} sections, ${totalSteps} steps, ${icons.length} icons)${warnSuffix}.`);
}

build();
