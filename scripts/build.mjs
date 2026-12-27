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
const UI_ICONS_DIR = path.join(ICONS_DIR, 'ui');
const SERVICE_ICONS_DIR = path.join(ICONS_DIR, 'services');
const ICONS_MANIFEST_PATH = path.join(ICONS_DIR, 'manifest.json');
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

function renderIcon(iconName, iconsMap, extraClass = '') {
  if (!iconName) return '';
  const ico = iconsMap.get(iconName);
  if (!ico) return '';
  const classes = ['ico'];
  if (extraClass) classes.push(extraClass);
  if (ico.kind === 'ui') {
    return `<svg class="${classes.join(' ')}" aria-hidden="true" focusable="false"><use href="#ico-${escapeHtml(ico.name)}"/></svg>`;
  }
  if (ico.meta?.darkMode === 'invert') classes.push('ico-dark-invert');
  if (ico.meta?.darkMode === 'backdrop') classes.push('ico-dark-backdrop');
  if (ico.meta?.rounded) classes.push('ico-rounded');
  return `<img class="${classes.join(' ')}" src="icons/${escapeHtml(ico.filename)}" alt="" aria-hidden="true" decoding="async">`;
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

const SVG_PRESENTATION_ATTRS = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'fill-rule',
  'clip-rule',
];

function loadIconManifest(errors) {
  if (!fs.existsSync(ICONS_MANIFEST_PATH)) {
    return { ui: {}, services: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(ICONS_MANIFEST_PATH, 'utf8'));
    return {
      ui: parsed?.ui && typeof parsed.ui === 'object' ? parsed.ui : {},
      services: parsed?.services && typeof parsed.services === 'object' ? parsed.services : {},
    };
  } catch (err) {
    errors.push(`Invalid JSON in ${path.relative(ROOT, ICONS_MANIFEST_PATH)}: ${err.message}`);
    return { ui: {}, services: {} };
  }
}

function loadIcon(iconName, manifest, label, errors, warnings) {
  // 1. UI / custom inline SVG icon (inlined into SVG sprite for currentColor)
  const uiPath = path.join(UI_ICONS_DIR, `${iconName}.svg`);
  if (fs.existsSync(uiPath)) {
    const raw = fs.readFileSync(uiPath, 'utf8').trim();
    const match = raw.match(/<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i);
    if (!match) {
      errors.push(`${label}: invalid SVG markup in ${path.relative(ROOT, uiPath)}`);
      return null;
    }
    const attrs = match[1];
    const inner = match[2].trim();
    const vbMatch = attrs.match(/\bviewBox=["']([^"']+)["']/i);
    const viewBox = vbMatch ? vbMatch[1] : '0 0 24 24';
    const preservedAttrs = [];
    for (const attr of SVG_PRESENTATION_ATTRS) {
      const m = attrs.match(new RegExp(`\\b${attr}=["']([^"']+)["']`, 'i'));
      if (m) preservedAttrs.push(`${attr}="${escapeHtml(m[1])}"`);
    }
    return {
      name: iconName,
      kind: 'ui',
      viewBox,
      symbolAttrs: preservedAttrs.length ? ` ${preservedAttrs.join(' ')}` : '',
      inner,
      meta: manifest.ui[iconName] || {},
    };
  }

  // 2. Service / brand icon (untouched SVG or transparent PNG copied to dist/icons/)
  const svcSvgPath = path.join(SERVICE_ICONS_DIR, `${iconName}.svg`);
  if (fs.existsSync(svcSvgPath)) {
    const raw = fs.readFileSync(svcSvgPath, 'utf8').trim();
    const match = raw.match(/<svg\b([^>]*)>[\s\S]*<\/svg>\s*$/i);
    if (!match) {
      errors.push(`${label}: invalid SVG markup in ${path.relative(ROOT, svcSvgPath)}`);
      return null;
    }
    if (!/\bviewBox=["'][^"']+["']/i.test(match[1])) {
      warnings.push(`${label}: ${path.relative(ROOT, svcSvgPath)} is missing viewBox and may not scale properly`);
    }
    return {
      name: iconName,
      kind: 'service',
      ext: 'svg',
      filename: `${iconName}.svg`,
      srcPath: svcSvgPath,
      meta: manifest.services[iconName] || {},
    };
  }

  const svcPngPath = path.join(SERVICE_ICONS_DIR, `${iconName}.png`);
  if (fs.existsSync(svcPngPath)) {
    const buf = fs.readFileSync(svcPngPath);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buf.length < 8 || !buf.subarray(0, 8).equals(pngMagic)) {
      errors.push(`${label}: invalid PNG file ${path.relative(ROOT, svcPngPath)}`);
      return null;
    }
    return {
      name: iconName,
      kind: 'service',
      ext: 'png',
      filename: `${iconName}.png`,
      srcPath: svcPngPath,
      meta: manifest.services[iconName] || {},
    };
  }

  warnings.push(`${label}: no icon found for "${iconName}" in src/icons/{ui,services}/, skipping icon`);
  return null;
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
  assertNonEmptyString(siteRu?.ui?.progress_label, `${pRu}: ui.progress_label`, errors);
  assertNonEmptyString(siteRu?.ui?.lead, `${pRu}: ui.lead`, errors);
  assertNonEmptyString(siteRu?.ui?.language_name, `${pRu}: ui.language_name`, errors);
  assertNonEmptyString(siteRu?.ui?.badges?.optional, `${pRu}: ui.badges.optional`, errors);
  for (const key of ['progress', 'total', 'caption_default', 'time_minutes', 'time_hours', 'time_hours_minutes']) {
    assertNonEmptyString(siteRu?.ui?.status?.[key], `${pRu}: ui.status.${key}`, errors);
  }
  for (const key of ['edit_selection', 'done', 'skip', 'manual_instead', 'back_to', 'reset', 'reset_confirm']) {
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
      progress_label: resolveText(siteRu?.ui?.progress_label, siteEn?.ui?.progress_label, `${pEn}: ui.progress_label`, warnings),
      lead: resolveText(siteRu?.ui?.lead, siteEn?.ui?.lead, `${pEn}: ui.lead`, warnings),
      language_name: resolveText(siteRu?.ui?.language_name, siteEn?.ui?.language_name, `${pEn}: ui.language_name`, warnings),
      badges: {
        optional: resolveText(siteRu?.ui?.badges?.optional, siteEn?.ui?.badges?.optional, `${pEn}: ui.badges.optional`, warnings),
      },
      status: {
        progress: resolveText(siteRu?.ui?.status?.progress, siteEn?.ui?.status?.progress, `${pEn}: ui.status.progress`, warnings),
        total: resolveText(siteRu?.ui?.status?.total, siteEn?.ui?.status?.total, `${pEn}: ui.status.total`, warnings),
        caption_default: resolveText(siteRu?.ui?.status?.caption_default, siteEn?.ui?.status?.caption_default, `${pEn}: ui.status.caption_default`, warnings),
        time_minutes: resolveText(siteRu?.ui?.status?.time_minutes, siteEn?.ui?.status?.time_minutes, `${pEn}: ui.status.time_minutes`, warnings),
        time_hours: resolveText(siteRu?.ui?.status?.time_hours, siteEn?.ui?.status?.time_hours, `${pEn}: ui.status.time_hours`, warnings),
        time_hours_minutes: resolveText(siteRu?.ui?.status?.time_hours_minutes, siteEn?.ui?.status?.time_hours_minutes, `${pEn}: ui.status.time_hours_minutes`, warnings),
      },
      actions: {
        edit_selection: resolveText(siteRu?.ui?.actions?.edit_selection, siteEn?.ui?.actions?.edit_selection, `${pEn}: ui.actions.edit_selection`, warnings),
        done: resolveText(siteRu?.ui?.actions?.done, siteEn?.ui?.actions?.done, `${pEn}: ui.actions.done`, warnings),
        skip: resolveText(siteRu?.ui?.actions?.skip, siteEn?.ui?.actions?.skip, `${pEn}: ui.actions.skip`, warnings),
        manual_instead: resolveText(siteRu?.ui?.actions?.manual_instead, siteEn?.ui?.actions?.manual_instead, `${pEn}: ui.actions.manual_instead`, warnings),
        back_to: resolveText(siteRu?.ui?.actions?.back_to, siteEn?.ui?.actions?.back_to, `${pEn}: ui.actions.back_to`, warnings),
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
  const iconManifest = loadIconManifest(errors);
  const iconsMap = new Map();

  const shieldIcon = loadIcon('shield', iconManifest, 'site title', errors, warnings);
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

    const iconDisabled = secRu.icon === null || secRu.icon === false || secRu.icon === 'none';
    const iconName = iconDisabled ? null : secRu.icon || secRu.id;
    if (secEn.icon !== undefined) {
      const enDisabled = secEn.icon === null || secEn.icon === false || secEn.icon === 'none';
      const enIconName = enDisabled ? null : secEn.icon;
      if (enIconName !== iconName) {
        errors.push(`en/${filename}: conflicting icon "${secEn.icon}" (ru has "${iconName}")`);
      }
    }
    if (iconName && !iconsMap.has(iconName)) {
      const iconObj = loadIcon(iconName, iconManifest, `ru/${filename}`, errors, warnings);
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
      if (stRu.branch !== undefined && stRu.branch !== 'checkup' && stRu.branch !== 'manual') {
        errors.push(`ru ${ctx}: branch must be "checkup" or "manual" (got ${JSON.stringify(stRu.branch)})`);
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
          optional: Boolean(stRu.optional),
          branch: stRu.branch || null,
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
      for (const flag of ['optional', 'callout', 'branch']) {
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
        optional: Boolean(stRu.optional),
        branch: stRu.branch || null,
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

    const checkupSteps = steps.filter((s) => s.branch === 'checkup');
    const manualSteps = steps.filter((s) => s.branch === 'manual');
    const hasFork = checkupSteps.length > 0 || manualSteps.length > 0;
    if (hasFork) {
      if (checkupSteps.length === 0 || manualSteps.length === 0) {
        errors.push(`ru/${filename}: forked section must define both "checkup" and "manual" steps`);
      } else {
        let seenManual = false;
        let leftManual = false;
        for (const st of steps) {
          if (st.branch === 'checkup' && seenManual) {
            errors.push(`ru/${filename}: "checkup" steps must appear before "manual" steps`);
            break;
          }
          if (st.branch === 'manual') {
            if (leftManual) {
              errors.push(`ru/${filename}: "manual" steps must be contiguous`);
              break;
            }
            seenManual = true;
          } else if (seenManual) {
            leftManual = true;
          }
        }
      }
    }

    let fork = null;
    if (secRu.fork !== undefined && !hasFork) {
      errors.push(`ru/${filename}: fork config requires both "checkup" and "manual" branch steps`);
    }
    if (secEn.fork !== undefined && !hasFork) {
      errors.push(`en/${filename}: fork config requires both "checkup" and "manual" branch steps`);
    }
    if (hasFork) {
      if (secRu.fork !== undefined && (typeof secRu.fork !== 'object' || secRu.fork === null || Array.isArray(secRu.fork))) {
        errors.push(`ru/${filename}: fork must be an object`);
      } else {
        if (secRu.fork?.to_manual !== undefined) {
          assertNonEmptyString(secRu.fork.to_manual, `ru/${filename}: fork.to_manual`, errors);
        }
        if (secRu.fork?.default_name !== undefined) {
          assertNonEmptyString(secRu.fork.default_name, `ru/${filename}: fork.default_name`, errors);
        }
        if (!secRu.fork?.to_manual && secEn.fork?.to_manual) {
          errors.push(`en/${filename}: extra fork.to_manual not present in ru/${filename}`);
        }
        if (!secRu.fork?.default_name && secEn.fork?.default_name) {
          errors.push(`en/${filename}: extra fork.default_name not present in ru/${filename}`);
        }

        const toManual = secRu.fork?.to_manual
          ? resolveText(secRu.fork.to_manual, secEn.fork?.to_manual, `en/${filename}: fork.to_manual`, warnings)
          : site.ui.actions.manual_instead;

        const defaultName = secRu.fork?.default_name
          ? resolveText(secRu.fork.default_name, secEn.fork?.default_name, `en/${filename}: fork.default_name`, warnings)
          : checkupSteps[0]
            ? checkupSteps[0].title
            : secTitle;

        fork = {
          toManual,
          backLabel: {
            ru: site.ui.actions.back_to.ru.replace('{name}', defaultName.ru),
            en: site.ui.actions.back_to.en.replace('{name}', defaultName.en),
            enFallback: site.ui.actions.back_to.enFallback || defaultName.enFallback,
          },
        };
      }
    }

    sections.push({
      id: secRu.id,
      phase: secRu.phase,
      kind,
      alwaysIncluded,
      pickerGroup,
      hasFork,
      fork,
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

  return { site, callouts, phases, sections: orderedSections, iconsMap, warnings };
}

function renderSvgSprite(iconsMap) {
  const uiIcons = Array.from(iconsMap.values()).filter((ico) => ico.kind === 'ui');
  if (uiIcons.length === 0) return '';
  const symbols = uiIcons
    .map(
      (ico) =>
        `    <symbol id="ico-${escapeHtml(ico.name)}" viewBox="${escapeHtml(ico.viewBox)}"${ico.symbolAttrs}>${ico.inner}</symbol>`
    )
    .join('\n');
  return `  <svg class="svg-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">
${symbols}
  </svg>`;
}

function renderPickerHeader(site, iconsMap) {
  const langGroupLabel = `${site.ui.lang_group_label.ru} / ${site.ui.lang_group_label.en}`;
  return `    <header>
      <div class="bar">
        <div class="seg lang-seg" role="group" aria-label="${escapeHtml(langGroupLabel)}">
          <button id="l-ru" data-lang="ru" aria-pressed="true">${escapeHtml(site.ui.language_name.ru)}</button>
          <button id="l-en" data-lang="en" aria-pressed="false">${escapeHtml(site.ui.language_name.en)}</button>
        </div>
      </div>
      <h1 class="site-title">${renderIcon('shield', iconsMap, 'ico-title')}<span>${bilingual(escapeHtml(site.title.ru), escapeHtml(site.title.en), site.title.enFallback)}</span></h1>
    </header>`;
}

function renderChecklistHeader(site, sections, iconsMap) {
  const langGroupLabel = `${site.ui.lang_group_label.ru} / ${site.ui.lang_group_label.en}`;
  const tocLabel = `${site.ui.toc_label.ru} / ${site.ui.toc_label.en}`;

  const tocButtons = sections
    .map(
      (sec) =>
        `        <button id="k-${escapeHtml(sec.id)}" data-go="${escapeHtml(sec.id)}"><span class="toc-label">${renderIcon(sec.icon, iconsMap, 'ico-toc')}<span class="toc-text">${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span></span><span class="toc-prog" aria-hidden="true"></span></button>`
    )
    .join('\n');

  return `    <header>
      <div class="bar">
        <div class="seg lang-seg" role="group" aria-label="${escapeHtml(langGroupLabel)}">
          <button id="l-ru" data-lang="ru" aria-pressed="true">${escapeHtml(site.ui.language_name.ru)}</button>
          <button id="l-en" data-lang="en" aria-pressed="false">${escapeHtml(site.ui.language_name.en)}</button>
        </div>
      </div>
      <h1 class="site-title">${renderIcon('shield', iconsMap, 'ico-title')}<span>${bilingual(escapeHtml(site.title.ru), escapeHtml(site.title.en), site.title.enFallback)}</span></h1>
      <div class="checklist-meta">
        <p id="lead"></p>
        <a id="edit-selection" href="./" class="plain edit-btn">${bilingual(escapeHtml(site.ui.actions.edit_selection.ru), escapeHtml(site.ui.actions.edit_selection.en), site.ui.actions.edit_selection.enFallback)}</a>
      </div>
      <nav id="toc" aria-label="${escapeHtml(tocLabel)}">
${tocButtons}
      </nav>
    </header>`;
}

function renderProgressBar(site) {
  const progressLabel = `${site.ui.progress_label.ru} / ${site.ui.progress_label.en}`;
  return `    <div id="progress-bar">
      <div id="progress-slots" role="navigation" aria-label="${escapeHtml(progressLabel)}"></div>
      <div class="progress-meta">
        <span id="progress-caption">${bilingual(escapeHtml(site.ui.status.caption_default.ru), escapeHtml(site.ui.status.caption_default.en), site.ui.status.caption_default.enFallback)}</span>
        <span id="total" aria-live="polite"></span>
      </div>
    </div>`;
}

function renderPicker(site, sections, iconsMap) {
  const deviceSections = sections.filter((sec) => sec.kind === 'device');
  const deviceChips = deviceSections
    .map(
      (sec) =>
        `          <button type="button" class="chip chip-device" data-pick="${escapeHtml(sec.id)}" data-kind="device" aria-pressed="false">${renderIcon(sec.icon, iconsMap, 'ico-chip')}<span>${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span><span class="chip-check" aria-hidden="true"></span></button>`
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
            `            <button type="button" class="chip" data-pick="${escapeHtml(sec.id)}" data-kind="service" aria-pressed="false">${renderIcon(sec.icon, iconsMap, 'ico-chip')}<span>${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span><span class="chip-check" aria-hidden="true"></span></button>`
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

  return `    <section id="picker">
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
  return `    <section id="start">
      <h2>${bilingual(escapeHtml(site.before_start.title.ru), escapeHtml(site.before_start.title.en), site.before_start.title.enFallback)}</h2>
      <div class="r" lang="ru">
        ${renderBlockMd(site.before_start.body.ru)}
      </div>
      <div class="e" lang="${enLang}">
        ${renderBlockMd(site.before_start.body.en)}
      </div>
    </section>`;
}

function renderStep(step, sec, site, callouts) {
  const parts = [];

  if (step.subheading) {
    parts.push(
      `            <h3 class="subh">${bilingual(escapeHtml(step.subheading.ru), escapeHtml(step.subheading.en), step.subheading.enFallback)}</h3>`
    );
  }

  const badges = [];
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
  const branchAttr = step.branch ? ` data-branch="${escapeHtml(step.branch)}"` : '';
  const manualLabel = sec.fork?.toManual || site.ui.actions.manual_instead;
  const manualBtnHtml =
    step.branch === 'checkup'
      ? `\n                <button type="button" class="pill pill-manual" data-act="manual" data-sec="${escapeHtml(sec.id)}"><span class="pill-ico" aria-hidden="true">≡</span>${bilingual(escapeHtml(manualLabel.ru), escapeHtml(manualLabel.en), manualLabel.enFallback)}</button>`
      : '';

  parts.push(`            <div class="step" id="${escapeHtml(step.id)}" data-step="${escapeHtml(step.id)}" data-state="empty" data-optional="${step.optional}"${branchAttr}${devicesAttr} data-title-ru="${escapeHtml(step.title.ru)}" data-title-en="${escapeHtml(step.title.en)}">
              <div class="step-content">
                <div class="step-title">${bilingual(escapeHtml(step.title.ru), escapeHtml(step.title.en), step.title.enFallback)}${badges.join('')}</div>
                ${renderStepBody(step.body)}${calloutHtml}${pathHtml}${linkHtml}
              </div>
              <div class="step-actions">
                <button type="button" class="pill pill-done" data-act="done" data-step="${escapeHtml(step.id)}" aria-pressed="false"><span class="pill-ico" aria-hidden="true">✓</span>${bilingual(escapeHtml(site.ui.actions.done.ru), escapeHtml(site.ui.actions.done.en), site.ui.actions.done.enFallback)}</button>${manualBtnHtml}
                <button type="button" class="pill pill-skip" data-act="skip" data-step="${escapeHtml(step.id)}" aria-pressed="false"><span class="pill-ico" aria-hidden="true">×</span>${bilingual(escapeHtml(site.ui.actions.skip.ru), escapeHtml(site.ui.actions.skip.en), site.ui.actions.skip.enFallback)}</button>
              </div>
            </div>`);

  return parts.join('\n');
}

function renderMain(phases, sections, site, callouts, iconsMap) {
  const phaseSections = phases
    .map((phase) => {
      const grouped = sections.filter((sec) => sec.phase === phase.id);
      const detailsBlocks = grouped
        .map((sec) => {
          const openAttr = phase.openByDefault ? ' open' : '';
          const introHtml = sec.intro
            ? `\n            <p>${bilingual(renderInlineMd(sec.intro.ru), renderInlineMd(sec.intro.en), sec.intro.enFallback)}</p>`
            : '';

          let insertedForkBack = false;
          const stepChunks = [];
          for (const step of sec.steps) {
            if (sec.hasFork && step.branch === 'manual' && !insertedForkBack) {
              insertedForkBack = true;
              const backLabel = sec.fork.backLabel;
              stepChunks.push(
                `            <div class="fork-back" data-fork-back="${escapeHtml(sec.id)}" hidden>\n              <button type="button" class="plain" data-act="checkup" data-sec="${escapeHtml(sec.id)}">${bilingual(escapeHtml(backLabel.ru), escapeHtml(backLabel.en), backLabel.enFallback)}</button>\n            </div>`
              );
            }
            stepChunks.push(renderStep(step, sec, site, callouts));
          }

          return `        <details id="${escapeHtml(sec.id)}" data-section data-kind="${escapeHtml(sec.kind)}" data-always="${sec.alwaysIncluded}" data-has-fork="${sec.hasFork}" data-minutes="${sec.minutes}" data-title-ru="${escapeHtml(sec.title.ru)}" data-title-en="${escapeHtml(sec.title.en)}"${openAttr}>
          <summary>${renderIcon(sec.icon, iconsMap, 'ico-sec')}<span class="sec-title">${bilingual(escapeHtml(sec.title.ru), escapeHtml(sec.title.en), sec.title.enFallback)}</span><b></b></summary>
          <div class="body">${introHtml}
${stepChunks.join('\n')}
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

  return `    <main id="main">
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

  return `    <section id="rules">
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
  return `    <section>
      <h2>${bilingual(escapeHtml(site.incident_response.title.ru), escapeHtml(site.incident_response.title.en), site.incident_response.title.enFallback)}</h2>
      <p class="r" lang="ru">${renderInlineMd(site.incident_response.body.ru)}</p>
      <p class="e" lang="${incEnLang}">${renderInlineMd(site.incident_response.body.en)}</p>
      <button class="plain" id="reset">${bilingual(escapeHtml(site.ui.actions.reset.ru), escapeHtml(site.ui.actions.reset.en), site.ui.actions.reset.enFallback)}</button>
    </section>`;
}

function buildUiStringsJson(site, sections) {
  const payload = {
    ru: {
      title: site.title.ru,
      lead: site.ui.lead.ru,
      status: {
        progress: site.ui.status.progress.ru,
        total: site.ui.status.total.ru,
        caption_default: site.ui.status.caption_default.ru,
        time_minutes: site.ui.status.time_minutes.ru,
        time_hours: site.ui.status.time_hours.ru,
        time_hours_minutes: site.ui.status.time_hours_minutes.ru,
      },
      actions: {
        done: site.ui.actions.done.ru,
        skip: site.ui.actions.skip.ru,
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
        total: site.ui.status.total.en,
        caption_default: site.ui.status.caption_default.en,
        time_minutes: site.ui.status.time_minutes.en,
        time_hours: site.ui.status.time_hours.en,
        time_hours_minutes: site.ui.status.time_hours_minutes.en,
      },
      actions: {
        done: site.ui.actions.done.en,
        skip: site.ui.actions.skip.en,
        reset: site.ui.actions.reset.en,
        reset_confirm: site.ui.actions.reset_confirm.en,
      },
      picker: {
        submit: site.picker.submit.en,
        submit_count: site.picker.submit_count.en,
      },
    },
    defaults: site.picker.defaults,
    catalog: {
      pickable: sections.filter((s) => !s.alwaysIncluded).map((s) => s.id),
      always: sections.filter((s) => s.alwaysIncluded).map((s) => s.id),
      devices: sections.filter((s) => s.kind === 'device').map((s) => s.id),
      forked: sections.filter((s) => s.hasFork).map((s) => s.id),
    },
  };
  return JSON.stringify(payload).replace(/</g, '\\u003c');
}

function build() {
  const { site, callouts, phases, sections, iconsMap, warnings } = loadAndValidate();
  const totalSteps = sections.reduce((sum, sec) => sum + sec.steps.length, 0);
  const allIcons = Array.from(iconsMap.values());
  const uiCount = allIcons.filter((i) => i.kind === 'ui').length;
  const serviceIcons = allIcons.filter((i) => i.kind === 'service');
  const warnSuffix = warnings.length > 0 ? ` [${warnings.length} warning(s)]` : '';
  const iconsSummary = `${uiCount} ui + ${serviceIcons.length} service icons`;

  if (CHECK_ONLY) {
    console.log(`Validation passed: ${phases.length} phases, ${sections.length} sections, ${totalSteps} steps, ${iconsSummary} (ru + en)${warnSuffix}.`);
    return;
  }

  const uiStringsJson = buildUiStringsJson(site, sections);
  const svgSprite = renderSvgSprite(iconsMap);

  const pickerTemplate = fs.readFileSync(path.join(SRC_DIR, 'picker.html'), 'utf8');
  const pickerHtml = pickerTemplate
    .replace('{{TITLE}}', escapeHtml(site.title.ru))
    .replace('{{SVG_SPRITE}}', svgSprite)
    .replace('{{HEADER}}', renderPickerHeader(site, iconsMap))
    .replace('{{PICKER}}', renderPicker(site, sections, iconsMap))
    .replace('{{UI_STRINGS}}', uiStringsJson);

  const checklistTemplate = fs.readFileSync(path.join(SRC_DIR, 'checklist.html'), 'utf8');
  const checklistHtml = checklistTemplate
    .replace('{{TITLE}}', escapeHtml(site.title.ru))
    .replace('{{SVG_SPRITE}}', svgSprite)
    .replace('{{HEADER}}', renderChecklistHeader(site, sections, iconsMap))
    .replace('{{PROGRESS_BAR}}', renderProgressBar(site))
    .replace('{{BEFORE_START}}', renderBeforeStart(site))
    .replace('{{MAIN}}', renderMain(phases, sections, site, callouts, iconsMap))
    .replace('{{SCAM_RULES}}', renderScamRules(site))
    .replace('{{FOOTER}}', renderFooter(site))
    .replace('{{UI_STRINGS}}', uiStringsJson);

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const distIconsDir = path.join(DIST_DIR, 'icons');
  fs.rmSync(distIconsDir, { recursive: true, force: true });
  if (serviceIcons.length > 0) {
    fs.mkdirSync(distIconsDir, { recursive: true });
    for (const ico of serviceIcons) {
      fs.copyFileSync(ico.srcPath, path.join(distIconsDir, ico.filename));
    }
  }
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), pickerHtml, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'checklist.html'), checklistHtml, 'utf8');
  fs.copyFileSync(path.join(SRC_DIR, 'styles.css'), path.join(DIST_DIR, 'styles.css'));
  fs.copyFileSync(path.join(SRC_DIR, 'app.js'), path.join(DIST_DIR, 'app.js'));

  console.log(`Built dist/ (2 pages, ${phases.length} phases, ${sections.length} sections, ${totalSteps} steps, ${iconsSummary})${warnSuffix}.`);
}

build();
