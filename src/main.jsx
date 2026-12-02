import { GlossaryProvider } from './Term.jsx';
import { readSaved, usePersistentState, writeSaved } from './persist.js';
import { StyleCodes } from './StyleCodes.jsx';
import { StartHere } from './StartHere.jsx';
import { PillowsWorkspace } from './PillowsWorkspace.jsx';
import { SpecialtyNote, SupportTopics } from './SupportTopics.jsx';
import { CanadaGuide } from './CanadaGuide.jsx';
import { RdcLineup } from './RdcLineup.jsx';
import { AvailabilityCheck } from './AvailabilityCheck.jsx';
import { TileSelect } from './StepFlow.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowRight, Armchair, BatteryCharging, BookOpen, Check, CheckCircle2, Info, Layers3, Menu, Search, ShieldCheck, Sparkles, SwatchBook, Wrench, X, ClipboardCheck, Plus, Pillow, User } from './icons.jsx';
import './styles.css';
import './brand.css';
import './brand-dark.css';
import './customer.css';
import './ipad.css';
import './studio.css';
import { buildSitEntry, buildSwatchIndex, encodeRmsSku, findLiftTier, findCompatibleBattery, getDefaultRmsGroup, withReclineData } from './logic.js';
import { SectionalDesignStudio } from './SectionalDesignStudio.jsx';
import { CustomerWorkspace, RecentCustomers } from './CustomerWorkspace.jsx';
import { addLine, deleteCustomer, emptyPlan, lineFromLead, loadPlan, normalizePlan, openCustomer, planHasContent, saveCustomer, savePlan } from './plan.js';
import { listName, purgeExpired, sampleCustomers } from './customer.js';
import { deleteBooks } from './sketch.js';
import { deletePhotos } from './photos.js';
import { SkuBuilderWorkspace } from './SkuBuilderWorkspace.jsx';
import { ColorTonesContext, SwatchIndexContext } from './CoverPicker.jsx';
import { FabricsCareWorkspace } from './FabricsCareWorkspace.jsx';
import { FIT_DEFAULTS, FitDiscover } from './FitDiscover.jsx';
import { ModelStyles } from './ModelStyles.jsx';
import { CompareSheet, DrillSheet, SmartSearchSheet, StyleFacts } from './HelperTools.jsx';
import { decodeFitLink } from './fitSummary.js';
import { getGuideStyle, applyGuideOptionDefinitions, formatWallProximity, getGuideProductIndex, getLiftSeriesRatings, getMechanismsForModel, groupModelsBySection, PRODUCT_INDEX_GROUPS, cleanIndexCategories, indexGroupsFor } from './logic.js';

const CUSTOMER_TABS = ['Customer', 'Fit', 'Product Index', 'Fabrics & Care', 'Pillows'];
// Two groups: working with this customer, then the tools. Start here sits last, as help for new reps.
const NAV_GROUPS = [
  ['Customer', [[User, 'Customer'], [Armchair, 'Fit']]],
  ['Tools', [[Wrench, 'SKU Builder'], [Layers3, 'Room Builder'], [BookOpen, 'Product Index'], [SwatchBook, 'Fabrics & Care'], [Pillow, 'Pillows'], [ShieldCheck, 'Support']]],
  ['Help', [[Sparkles, 'Start here']]],
];
const NAV_ITEMS = NAV_GROUPS.flatMap(([, items]) => items);
const newPlanId = () => `cu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const withId = (plan) => (plan.id ? plan : { ...plan, id: newPlanId() });
function MechanismPanel({ mechanisms }) {
  if (!mechanisms.length) return null;
  return <details className="mechanism-group"><summary>How {mechanisms.length === 1 ? 'it works' : 'each version works'} · wall space, weight, features</summary><div className="mechanism-panel">{mechanisms.map((mechanism) => <details className="mechanism-entry" key={mechanism.id}><summary><strong>{mechanism.name}</strong><span>{mechanism.modelPrefixes.join(' · ')}</span>{formatWallProximity(mechanism.wallProximityIn) && <span className="mechanism-chip">Wall space {formatWallProximity(mechanism.wallProximityIn)}</span>}{mechanism.weightTestedLbs && <span className="mechanism-chip">Tested to {mechanism.weightTestedLbs} lb</span>}</summary><ul>{mechanism.featureList.map((feature) => <li key={feature.id}><b>{feature.name}.</b> {feature.benefit}</li>)}</ul>{mechanism.alsoStandard && <p>Also standard: {mechanism.alsoStandard.join('; ')}.</p>}{mechanism.warranty && <p>{mechanism.warranty.join(' ')}</p>}{(mechanism.notes || []).map((note) => <p key={note}>{note}</p>)}</details>)}</div></details>;
}
const modelFor = (catalog, code) => catalog.models_database.find((model) => model.model_code === code);
function App() {
  const [catalog, setCatalog] = useState(null);
  const [researchReference, setResearchReference] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [fitState, setFitState] = useState(() => { const shared = typeof window === 'undefined' ? null : decodeFitLink(window.location.hash); if (shared) return { ...FIT_DEFAULTS, step: 4, answers: { ...FIT_DEFAULTS.answers, ...shared } }; const saved = readSaved('fit', null); return saved && saved.answers && typeof saved.step === 'number' ? { ...FIT_DEFAULTS, ...saved, answers: { ...FIT_DEFAULTS.answers, ...saved.answers } } : FIT_DEFAULTS; });
  useEffect(() => { writeSaved('fit', fitState); }, [fitState]);
  const [modelCode, setModelCode] = usePersistentState('modelCode', '724');
  const [prefix, setPrefix] = usePersistentState('prefix', '10X');
  const [cover, setCover] = usePersistentState('cover', 'DP');
  const [finish, setFinish] = usePersistentState('finish', '007');
  const [patternCode, setPatternCode] = usePersistentState('patternCode', '165667');
  const [colorShade, setColorShade] = usePersistentState('colorShade', '7');
  const [pillowCover, setPillowCover] = usePersistentState('pillowCover', 'FL');
  const [pillowUpgrade, setPillowUpgrade] = usePersistentState('pillowUpgrade', false);
  const [trimCode, setTrimCode] = usePersistentState('trimCode', 'NN');
  const [cushionCode, setCushionCode] = usePersistentState('cushionCode', 'Standard');
  const [optionCodes, setOptionCodes] = usePersistentState('optionCodes', []);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState(() => { const last = readSaved('tab', '') === 'Plan' ? 'Customer' : readSaved('tab', ''); if (NAV_ITEMS.some(([, label]) => label === last)) return last; try { return window.localStorage.getItem('lzb-start-seen') ? 'Fit' : 'Start here'; } catch { return 'Fit'; } });
  useEffect(() => { writeSaved('tab', activeTab); }, [activeTab]);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [buildModelCode, setBuildModelCode] = usePersistentState('buildModelCode', '724');
  const [buildStyle, setBuildStyle] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [indexSearch, setIndexSearch] = usePersistentState('indexSearch', '');
  const [indexGroup, setIndexGroup] = usePersistentState('indexGroup', 'All');
  const [indexSection, setIndexSection] = usePersistentState('indexSection', '');
  const [info, setInfo] = useState(null);
  const [lookup, setLookup] = usePersistentState('lookup', '');
  const [liftWeight, setLiftWeight] = usePersistentState('liftWeight', '');
  const [liftModelCode, setLiftModelCode] = usePersistentState('liftModelCode', '562');
  const [batteryType, setBatteryType] = usePersistentState('batteryType', '10X');
  const [toast, setToast] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [drillOpen, setDrillOpen] = useState(false);
  const [compareRows, setCompareRows] = useState([]);
  const [customerView, setCustomerView] = useState(() => { try { return window.localStorage.getItem('customer-view') === '1'; } catch { return false; } });
  const toggleCustomerView = () => setCustomerView((on) => { const next = !on; try { window.localStorage.setItem('customer-view', next ? '1' : '0'); } catch { /* storage blocked */ } if (next && !CUSTOMER_TABS.includes(activeTab)) setActiveTab('Fit'); return next; });
  useEffect(() => {
    const onKey = (event) => { if (event.key === '/' && !event.metaKey && !event.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) { event.preventDefault(); setSearchOpen(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Saved customers: purged of anything older than the retention window when the app opens, sketches included.
  const [savedCustomers, setSavedCustomers] = useState(() => {
    const { list, removed } = purgeExpired(readSaved('customers', []).filter((entry) => entry && Array.isArray(entry.lines)));
    if (removed) { const kept = new Set(list.map((entry) => entry.id)); const gone = readSaved('customers', []).filter((entry) => entry && !kept.has(entry.id)).map((entry) => entry.id); deleteBooks(gone); deletePhotos(gone); }
    return list;
  });
  useEffect(() => { writeSaved('customers', savedCustomers); }, [savedCustomers]);
  const [plan, setPlan] = useState(() => {
    const loaded = loadPlan(typeof window === 'undefined' ? null : window.localStorage);
    // A working customer whose saved copy has expired is cleared too.
    if (loaded.id && planHasContent(loaded) && !loaded.sample) { const kept = purgeExpired(readSaved('customers', [])).list; if (!kept.some((entry) => entry.id === loaded.id) && readSaved('customers', []).some((entry) => entry.id === loaded.id)) return withId(emptyPlan()); }
    return withId(loaded);
  });
  useEffect(() => { savePlan(window.localStorage, plan); }, [plan]);
  // Every change to a customer with any content is saved to Recent customers, so nothing is lost when you switch.
  useEffect(() => {
    if (!planHasContent(plan)) return undefined;
    const timer = setTimeout(() => setSavedCustomers((list) => saveCustomer(list, plan).list), 400);
    return () => clearTimeout(timer);
  }, [plan]);
  const [customerSection, setCustomerSection] = usePersistentState('customerSection', 'customer');
  const [recentOpen, setRecentOpen] = useState(false);
  const [pendingLayout, setPendingLayout] = useState(null); // a Room Builder room on its way to the sketch pad
  const [sitLog, setSitLog] = useState(() => { try { const saved = JSON.parse(window.localStorage.getItem('sit-log') || '[]'); return Array.isArray(saved) ? saved : []; } catch { return []; } });

  useEffect(() => {
    if (!mobileToolsOpen) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setMobileToolsOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileToolsOpen]);

  useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);
  useEffect(() => { try { window.localStorage.setItem('lzb-start-seen', '1'); } catch { /* storage blocked */ } }, []);

  useEffect(() => {
    const onFloorInfo = (event) => setInfo({ title: event.detail.title, technical: event.detail.text, pitch: event.detail.pitch });
    window.addEventListener('floor-info', onFloorInfo);
    return () => window.removeEventListener('floor-info', onFloorInfo);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch('/catalog_data-v2.json').then((response) => {
        if (!response.ok) throw new Error('Catalog unavailable');
        return response.json();
      }),
      fetch('/canada_lineup_research.json').then((response) => {
        if (!response.ok) throw new Error('Research notes unavailable');
        return response.json();
      }),
      fetch('/recliner-catalog-2026.json').then((response) => {
        if (!response.ok) throw new Error('Recliner catalog unavailable');
        return response.json();
      }),
      fetch('/recliner-collection-index-supplement.json').then((response) => {
        if (!response.ok) throw new Error('Recliner index supplement unavailable');
        return response.json();
      }),
      fetch('/motion-catalog-2026.json').then((response) => {
        if (!response.ok) throw new Error('Motion catalog unavailable');
        return response.json();
      }),
      fetch('/designers-choice-catalog-2026.json').then((response) => {
        if (!response.ok) throw new Error('Designer’s Choice catalog unavailable');
        return response.json();
      }),
      fetch('/stationary-catalog-2026.json').then((response) => {
        if (!response.ok) throw new Error('Stationary catalog unavailable');
        return response.json();
      }),
      fetch('/april-2026-model-cover-applications.json').then((response) => {
        if (!response.ok) throw new Error('Model cover applications unavailable');
        return response.json();
      }),
      fetch('/fabric-cover-program-a26.json').then((response) => {
        if (!response.ok) throw new Error('Fabric cover program unavailable');
        return response.json();
      }),
      fetch('/style-index-2026.json').then((response) => {
        if (!response.ok) throw new Error('Style index unavailable');
        return response.json();
      }),
      fetch('/option-codes-rms.json').then((response) => (response.ok ? response.json() : { options: [] })),
      fetch('/mechanism-guide-2026.json').then((response) => (response.ok ? response.json() : null)),
      fetch('/glossary-2026.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
      fetch('/color-tones.json').then((response) => (response.ok ? response.json() : null)),
      fetch('/swatch-manifest.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
      fetch('/canada-floor-guide-2026.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
      fetch('/available-products-2026.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
      fetch('/catalog-2025-reference.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
      fetch('/training-library-2026.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
      fetch('/rdc-lineup-a26.json').then((response) => (response.ok ? response.json() : null)).catch(() => null),
    ]).then(([productCatalog, research, reclinerCatalog, reclinerIndexSupplement, motionCatalog, designersChoiceCatalog, stationaryCatalog, coverApplications, fabricCoverProgram, styleIndex, rmsOptionCodes, mechanismGuide, glossary, colorTones, swatchManifest, canadaGuide, availableProducts, catalog2025, trainingLibrary, rdcLineup]) => {
      productCatalog.style_index_2026 = styleIndex;
      productCatalog.rms_option_codes = rmsOptionCodes;
      productCatalog.mechanism_guide_2026 = mechanismGuide;
      // Sectional pieces carry their recline reach and the space they need behind them, so the Room Builder keeps every seat able to recline.
      productCatalog.product_profiles = (productCatalog.product_profiles || []).map((profile) => withReclineData(productCatalog, profile));
      productCatalog.glossary_2026 = glossary;
      productCatalog.color_tones = colorTones?.tones || null;
      productCatalog.canada_guide_2026 = canadaGuide;
      productCatalog.available_products_2026 = availableProducts;
      productCatalog.catalog_2025_reference = catalog2025;
      productCatalog.training_library_2026 = trainingLibrary;
      productCatalog.rdc_lineup_a26 = rdcLineup;
      productCatalog.swatch_index = buildSwatchIndex(swatchManifest);
      productCatalog.recliner_catalog_2026 = reclinerCatalog;
      productCatalog.recliner_collection_index_supplement = reclinerIndexSupplement;
      productCatalog.motion_catalog_2026 = motionCatalog;
      productCatalog.designers_choice_catalog_2026 = designersChoiceCatalog;
      productCatalog.stationary_catalog_2026 = stationaryCatalog;
      productCatalog.april_2026_model_cover_applications = coverApplications;
      productCatalog.fabric_cover_program_a26 = fabricCoverProgram;
      setCatalog(applyGuideOptionDefinitions(productCatalog));
      setResearchReference(research);
    }).catch(() => setLoadError(true));
  }, []);

  const currentModel = useMemo(() => modelFor(catalog || { models_database: [] }, modelCode), [catalog, modelCode]);
  const currentPrefix = useMemo(() => catalog?.style_prefixes.find((item) => item.code === prefix), [catalog, prefix]);
  const selectedCover = catalog?.cover_cap_codes.find((item) => item.code === cover);
  const sku = useMemo(() => encodeRmsSku({ prefix, modelCode, cover, patternCode, colorFamily: colorShade, finish, trimCode: trimCode === 'NN' ? '' : trimCode, optionCodes: [...optionCodes.filter((code) => !['FP', 'P1', 'FS', 'Z6', 'DC', 'NB', 'NH', 'NS'].includes(code)), ...(cushionCode === 'Standard' ? [] : [cushionCode]), ...(pillowUpgrade ? ['FP'] : []), ...(pillowCover !== cover ? ['P1'] : [])] }), [prefix, modelCode, cover, patternCode, colorShade, finish, trimCode, optionCodes, cushionCode, pillowUpgrade, pillowCover]);
  const batteryOption = optionCodes.find((code) => code === 'BP1' || code === 'BP2');
  const batteryWarning = batteryOption && !findCompatibleBattery(catalog || { style_prefixes: [], battery_packs: [] }, prefix, batteryOption) ? `${batteryOption} is not compatible with ${currentPrefix?.motion_type || prefix} per the v2 rules. Check compatibility before adding this option.` : '';

  const fullProductIndex = useMemo(() => catalog ? getGuideProductIndex(catalog) : [], [catalog]);
  const indexedProducts = useMemo(() => {
    const query = indexSearch.trim().toLowerCase();
    return fullProductIndex.filter((product) => (indexGroup === 'All' || indexGroupsFor(product).includes(indexGroup)) && (!query || `${product.modelName} ${product.modelCode} ${product.categories.join(' ')} ${product.sources.join(' ')} ${product.notes.join(' ')} ${product.styles.map((style) => `${style.code} ${style.label} ${style.dimensions || ''} ${style.options.join(' ')} ${style.sourceNote || ''}`).join(' ')} ${getMechanismsForModel(catalog, product.modelCode).map((mechanism) => mechanism.name).join(' ')}`.toLowerCase().includes(query)));
  }, [fullProductIndex, indexSearch, indexGroup]);
  const sections = useMemo(() => groupModelsBySection(catalog || {}, indexedProducts, (item) => item.modelName, (item) => item.modelCode, (item) => item.categories?.[0]), [catalog, indexedProducts]);
  const showLauncher = !indexSection && !indexSearch.trim();
  const visibleSections = showLauncher ? [] : !indexSection || indexSection === 'All' || !sections.some((section) => section.name === indexSection) ? sections : sections.filter((section) => section.name === indexSection);


  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 2200); };
  const planCount = plan.lines.reduce((sum, line) => sum + line.qty, 0);
  // The ref always holds the newest plan, so several adds (or a layout) in one click build on each other instead of overwriting.
  const planRef = useRef(plan);
  planRef.current = plan;
  const updatePlan = (updater) => { const next = typeof updater === 'function' ? updater(planRef.current) : updater; planRef.current = next; setPlan(next); };
  const addToPlan = (line, label) => {
    const next = addLine(planRef.current, line);
    const { merged, ...rest } = next;
    updatePlan(rest);
    notify(merged ? `${label || line.modelName} is already in selections, quantity raised` : `${label || line.modelName} added to selections`);
  };
  const editLine = (line) => {
    if (line.kind === 'lead' && line.type === 'Sectional piece' && !catalog?.product_profiles?.some((profile) => String(profile.model_code) === String(line.modelCode) && profile.pieces?.length)) { updateModel(line.modelCode); setActiveTab('SKU Builder'); }
    else if (line.kind === 'sectional' || line.type === 'Sectional piece') { setBuildModelCode(line.modelCode); setActiveTab('Room Builder'); }
    else if (line.kind === 'pillow') setActiveTab('Pillows');
    else { updateModel(line.modelCode); setActiveTab('SKU Builder'); }
  };
  // Fit answers belong to the customer: they are kept with the customer and come back when the customer is reopened.
  useEffect(() => { updatePlan((current) => ({ ...current, fit: fitState.answers.height ? fitState.answers : null })); }, [fitState.answers]);
  const patchFit = (patch) => setFitState((previous) => ({ ...previous, answers: { ...previous.answers, ...patch } }));
  const switchTo = (next) => {
    const fresh = withId(normalizePlan(next));
    updatePlan(fresh);
    setFitState(fresh.fit ? { ...FIT_DEFAULTS, step: fresh.fit.height ? 4 : 0, answers: { ...FIT_DEFAULTS.answers, ...fresh.fit } } : { ...FIT_DEFAULTS, answers: { ...FIT_DEFAULTS.answers } });
    setReportOpen(false);
  };
  const keepCurrent = () => { if (planHasContent(planRef.current)) setSavedCustomers((list) => saveCustomer(list, planRef.current).list); };
  const newCustomer = () => { keepCurrent(); switchTo(emptyPlan()); setCustomerSection('customer'); setActiveTab('Customer'); notify('New customer started. The last one is in Recent.'); };
  const openSavedCustomer = (id) => { keepCurrent(); const next = openCustomer(savedCustomers, id); if (next) { switchTo(next); setRecentOpen(false); setActiveTab('Customer'); notify(`${listName(next.profile, next.customer) || 'Customer'} opened`); } };
  const deleteSavedCustomer = (entry) => { setSavedCustomers((list) => deleteCustomer(list, entry.id)); deleteBooks([entry.id]); deletePhotos([entry.id]); if (entry.id === planRef.current.id) switchTo(emptyPlan()); notify(`${listName(entry.profile, entry.customer) || 'Customer'} deleted`); };
  const hasSamples = savedCustomers.some((entry) => entry.sample);
  const toggleSamples = () => setSavedCustomers((list) => (hasSamples ? list.filter((entry) => !entry.sample) : [...sampleCustomers(), ...list.filter((entry) => !entry.sample)]));
  const customerName = listName(plan.profile, plan.customer);
  const openTab = (tab) => { if (tab === 'Customer') setCustomerSection('selections'); setActiveTab(tab); };
  const planFit = fitState.answers.height ? { height: fitState.answers.height, weight: fitState.answers.weight, need: fitState.answers.need, mechanism: fitState.answers.mechanism, household: fitState.answers.household, material: fitState.answers.material_preference } : null;
  const setLiveOption = (code) => setOptionCodes((prev) => prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]);
  const clearLiveOptions = () => setOptionCodes([]);
  const copySku = async (value = sku) => { try { await navigator.clipboard.writeText(value); setCopied(true); notify('SKU copied to clipboard'); window.setTimeout(() => setCopied(false), 1800); } catch { notify('Clipboard unavailable: select and copy the SKU'); } };
  const logSit = (details) => {
    const entry = buildSitEntry(details);
    if (!entry) return;
    setSitLog((previous) => { const next = [...previous, entry]; try { window.localStorage.setItem('sit-log', JSON.stringify(next)); } catch { /* storage blocked: the log lasts until the page closes */ } return next; });
    notify(`${entry.modelName || entry.modelCode} sit test saved`);
  };
  const copyNote = async (text, label) => { try { await navigator.clipboard.writeText(text); notify(`${label} copied`); } catch { notify('Clipboard unavailable: select the note and copy it'); } };
  const matchedPrefixForBattery = catalog?.style_prefixes.find((item) => item.code === batteryType);
  const batteryCompatibility = matchedPrefixForBattery?.battery_pack === 'INCOMPATIBLE' ? `${batteryType} luxury lift chair is incompatible with battery packs` : matchedPrefixForBattery?.battery_pack ? `${matchedPrefixForBattery.battery_pack} compatible · ${matchedPrefixForBattery.motion_type}` : 'No battery pack required for this manual configuration';
  const weightResult = findLiftTier(catalog || { lift_chair_weight_tiers: [] }, liftWeight, liftModelCode);
  const warranty = catalog?.warranty_rules;

  if (loadError) return <main className="load-error"><h1>Catalog could not be loaded</h1><p>Refresh the page to retry the local catalog.</p></main>;
  if (!catalog) return <main className="loading"><img className="brand-mark" src="/lazboy-logo.png" alt="La-Z-Boy" /><p>Opening the floor guide…</p></main>;

  const showInfo = (title, technical, pitch) => setInfo({ title, technical, pitch });
  const optionInfo = (option) => showInfo(option.name, option.description, `“${option.name} is a thoughtful detail designed to make everyday comfort feel a little more personal.”`);
  const updateModel = (code, group) => { setModelCode(code); setPrefix(group || (catalog ? getDefaultRmsGroup(catalog, code) : '')); setTrimCode('NN'); setCushionCode('Standard'); clearLiveOptions(); setFinish(''); };

  const navItems = customerView ? NAV_ITEMS.filter(([, label]) => CUSTOMER_TABS.includes(label)) : NAV_ITEMS;
  const compareKeys = compareRows.map((row) => `${row.prefix}${row.model}`);
  const addCompare = (row) => { if (!row || compareKeys.includes(`${row.prefix}${row.model}`)) return; if (compareRows.length >= 3) { notify('Compare holds three styles. Remove one first.'); return; } setCompareRows([...compareRows, row]); notify(`${row.prefix}${row.model} added to compare`); };
  const removeCompare = (row) => setCompareRows(compareRows.filter((item) => `${item.prefix}${item.model}` !== `${row.prefix}${row.model}`));

  return <GlossaryProvider glossary={catalog?.glossary_2026 || null}><ColorTonesContext.Provider value={catalog?.color_tones || null}><SwatchIndexContext.Provider value={catalog?.swatch_index || null}><div className={`app ${customerView ? 'customer-view' : ''}`}>
    <aside className="rail">
      <img className="rail-logo" src="/lazboy-logo.png" alt="La-Z-Boy" />
      <div className="rail-divider" />
      {NAV_GROUPS.map(([group, items]) => { const shown = items.filter(([, label]) => navItems.some(([, item]) => item === label)); return shown.length ? <div key={group} className={`rail-group rail-group-${group.toLowerCase()}`} role="group" aria-label={group}>{shown.map(([Icon, label]) => <button key={label} className={`rail-link ${activeTab === label ? 'active' : ''}`} onClick={() => setActiveTab(label)} title={label} aria-label={label} aria-current={activeTab === label ? 'page' : undefined}><Icon size={22} /><span>{label}</span>{label === 'Customer' && planCount > 0 && <b className="nav-badge">{planCount}</b>}</button>)}</div> : null; })}
    </aside>

    <header className="topbar">
      <div className="mobile-brand"><img className="brand-mark-small" src="/lazboy-logo.png" alt="La-Z-Boy" /><span>Floor Assistant</span></div>
      <div className="breadcrumbs"><span>Sales floor</span><span className="crumb-slash">/</span><strong>{activeTab === 'Fit' ? 'Fit & discover' : activeTab}</strong></div>
      <div className="topbar-tools">{!customerView && <button type="button" className="topbar-chip" onClick={() => setSearchOpen(true)} aria-label="Find anything (press /)"><Search size={16} /><span>Search</span></button>}<button type="button" className={`topbar-chip ${customerView ? 'on' : ''}`} onClick={toggleCustomerView} aria-pressed={customerView} title="Switch between your view and a larger, code-free view to turn toward the customer"><span>{customerView ? 'Customer view' : 'Rep view'}</span></button></div>
      {activeTab !== 'Customer' && <button type="button" className="plan-chip customer-chip" onClick={() => setActiveTab('Customer')} aria-label={`${customerName || 'New customer'}, ${planCount} ${planCount === 1 ? 'selection' : 'selections'}`}><User size={18} /><span>{customerName || 'New customer'}</span>{planCount > 0 && <b>{planCount}</b>}</button>}
    </header>

    <main className="main-content">
      {activeTab === 'SKU Builder' && <SkuBuilderWorkspace onReport={() => { setReportOpen(true); setActiveTab('Customer'); }} catalog={catalog} modelCode={modelCode} setModelCode={updateModel} prefix={prefix} setPrefix={setPrefix} cover={cover} setCover={setCover} patternCode={patternCode} setPatternCode={setPatternCode} colorShade={colorShade} setColorShade={setColorShade} finish={finish} setFinish={setFinish} trimCode={trimCode} setTrimCode={setTrimCode} cushionCode={cushionCode} setCushionCode={setCushionCode} optionCodes={optionCodes} setLiveOption={setLiveOption} clearLiveOptions={clearLiveOptions} batteryWarning={batteryWarning} onCopy={copySku} notify={notify} onAddToPlan={addToPlan} />}
      {activeTab === 'Start here' && <StartHere catalog={catalog} onGo={openTab} onDone={() => setActiveTab('Fit')} />}
      {activeTab === 'Product Index' && <section className="module-page product-index-page"><div className="module-intro"><h1>Product <em>index</em></h1></div><div className="knowledge-search card"><Search size={19} /><input aria-label="Search product index" placeholder="Search model, style or option" value={indexSearch} onChange={(event) => setIndexSearch(event.target.value)} /><span className="product-index-count">{indexedProducts.length} {indexedProducts.length === 1 ? 'model' : 'models'}</span>{!customerView && <button type="button" className="back-button hs-quiz" onClick={() => setDrillOpen(true)}><Sparkles size={15} /> Quiz me</button>}</div><div className="product-index-list">{showLauncher && sections.length > 0 && <div className="index-launcher">{sections.map((section) => <button type="button" key={section.name} className="index-launch" onClick={() => setIndexSection(section.name)}><strong>{section.name}</strong><b>{section.items.length}</b><small>{section.items.slice(0, 3).map((item) => item.modelName).join(' · ')}</small></button>)}<button type="button" className="index-launch index-launch-all" onClick={() => setIndexSection('All')}><strong>Browse everything</strong><b>{indexedProducts.length}</b><small>All sections in one list</small></button></div>}{!showLauncher && sections.length > 1 && <div className="index-filter" role="group" aria-label="Filter by section"><button type="button" onClick={() => setIndexSection('')} aria-label="Back to categories">‹ Categories</button><button type="button" className={indexSection === 'All' || !sections.some((section) => section.name === indexSection) ? 'active' : ''} onClick={() => setIndexSection('All')}>All <b>{indexedProducts.length}</b></button>{sections.map((section) => <button type="button" key={section.name} className={indexSection === section.name ? 'active' : ''} onClick={() => setIndexSection(section.name)}>{section.name} <b>{section.items.length}</b></button>)}</div>}{visibleSections.map((section) => <section key={section.name} id={`index-${section.name.replace(/\W+/g, '-')}`} className="index-section"><h2 className="index-section-head">{section.name}<span>{section.items.length} {section.items.length === 1 ? 'model' : 'models'}</span></h2><div className="index-grid">{section.items.map((product) => <details className="product-index-entry card index-card" key={product.modelCode}><summary><span className="index-tile" aria-hidden="true">{product.modelCode}</span><span className="index-card-text"><strong>{product.modelName}</strong><small>{[...new Set(product.styles.map((style) => String(style.label).replace(/ · (new|discontinued)$/, '')))].slice(0, 2).join(' · ') || `Model ${product.modelCode}`}</small></span><span className="index-card-chips">{product.unverified && <em className="chip-warn">Not in guide</em>}{product.styles.some((style) => style.status === 'new') && <em className="chip-new">New</em>}{product.styles.some((style) => /power/i.test(style.label)) && <em>Power</em>}<em>{product.styles.length} {product.styles.length === 1 ? 'style' : 'styles'}</em></span></summary><div className="product-index-detail"><p>{product.notes.join(' ')}</p><div className="product-index-actions"><button type="button" className="primary-button" onClick={() => addToPlan(lineFromLead({ source: 'index', modelCode: product.modelCode, modelName: product.modelName, category: product.styles[0]?.label || product.categories[0] || '' }))}><Plus size={15} /> Add to selections</button><button type="button" className="back-button" onClick={() => { updateModel(product.modelCode); setActiveTab('SKU Builder'); }}>Build a SKU</button>{catalog.product_profiles?.some((profile) => String(profile.model_code) === String(product.modelCode) && profile.pieces?.length) && <button type="button" className="back-button" onClick={() => { setBuildModelCode(String(product.modelCode)); setActiveTab('Room Builder'); }}>Open in Room Builder</button>}</div><MechanismPanel mechanisms={getMechanismsForModel(catalog, product.modelCode)} /><SpecialtyNote guide={catalog.mechanism_guide_2026} modelCode={product.modelCode} /><ModelStyles catalog={catalog} product={product} customerView={customerView} compareKeys={compareKeys} onCompare={addCompare} onPlace={(code) => { setBuildStyle({ model: product.modelCode, prefix: code }); setActiveTab('Room Builder'); }} /></div></details>)}</div></section>)}{!indexedProducts.length && <p className="empty-state">No catalog product matches that search.</p>}</div></section>}
      {activeTab === 'Room Builder' && <SectionalDesignStudio onLayout={(layout) => updatePlan((current) => ({ ...current, layout }))} initialStyle={buildStyle} onStyleUsed={() => setBuildStyle(null)} onBuild={(code) => { updateModel(code); setActiveTab('SKU Builder'); }} catalog={catalog} onAddToPlan={addToPlan} onReport={() => { setReportOpen(true); setActiveTab('Customer'); }} onCopy={copySku} initialModelCode={buildModelCode} onModelChange={setBuildModelCode} onExit={() => setActiveTab('Fit')} onSketch={(layout) => { updatePlan((current) => ({ ...current, layout })); setPendingLayout(layout); setReportOpen(false); setCustomerSection('sketch'); setActiveTab('Customer'); }} />}
      {activeTab === 'Fit' && <FitDiscover onAddToPlan={addToPlan} catalog={catalog} research={researchReference} state={fitState} setState={setFitState} onInfo={showInfo} onCopyText={copyNote} sitLog={sitLog} onLogSit={logSit} onOpenTab={openTab} onSectional={(code) => { setBuildModelCode(code); setActiveTab('Room Builder'); }} onIndex={(name) => { setIndexSearch(name); setIndexGroup('All'); setActiveTab('Product Index'); }} onBuild={(code) => { updateModel(code); setActiveTab('SKU Builder'); }} />}


      {activeTab === 'Customer' && <CustomerWorkspace reportOpen={reportOpen} setReportOpen={setReportOpen} catalog={catalog} plan={plan} setPlan={updatePlan} fit={planFit} fitAnswers={fitState.answers} onFitPatch={patchFit} section={customerSection} setSection={setCustomerSection} onEdit={editLine} onOpenTab={openTab} onCopy={copyNote} onAddLead={(item) => addToPlan(lineFromLead({ source: 'plan', ...item }), item.category)} onNewCustomer={newCustomer} onRecent={() => setRecentOpen(true)} customerView={customerView} pendingLayout={pendingLayout} onLayoutUsed={() => setPendingLayout(null)} onSketchInked={(count) => { if ((planRef.current.sketchPages || 0) !== count) updatePlan((current) => ({ ...current, sketchPages: count })); }} />}
      {activeTab === 'Fabrics & Care' && <FabricsCareWorkspace catalog={catalog} />}
      {activeTab === 'Pillows' && <PillowsWorkspace catalog={catalog} onAddToPlan={addToPlan} onOpenTab={openTab} />}

      {activeTab === 'Support' && <section className="module-page support-reference"><div className="module-intro"><h1>Support</h1></div><div className="support-grid"><details className="support-card card fold-card"><summary><div className="module-head"><span className="module-icon"><ShieldCheck size={19} /></span><div><h2>Warranty at a glance</h2><p>Coverage varies by component and product.</p></div></div></summary><div className="warranty-row"><span className="warranty-term">Limited lifetime</span><div><strong>Frame &amp; springs</strong><small>{warranty?.lifetime_coverage}</small></div><button onClick={() => showInfo('Limited lifetime coverage', warranty?.lifetime_coverage, '“The frame and springs are built to support everyday comfort for years to come.”')} aria-label="Lifetime warranty details"><Info size={15} /></button></div><div className="warranty-row"><span className="warranty-term">3 years</span><div><strong>Electrical components</strong><small>{warranty?.three_year_coverage}</small></div><button onClick={() => showInfo('Electrical component coverage', warranty?.three_year_coverage, '“Power components include limited coverage for added peace of mind.”')} aria-label="Electrical coverage details"><Info size={15} /></button></div><div className="warranty-row"><span className="warranty-term">1 year*</span><div><strong>Cover &amp; cushion foam</strong><small>{warranty?.one_year_coverage}</small></div><button onClick={() => showInfo('Cover and cushion coverage', warranty?.one_year_coverage, '“We can go over the current warranty details for the exact cover you choose.”')} aria-label="Cover warranty details"><Info size={15} /></button></div><p className="fine-print">* Cushion upgrade options may include longer foam coverage. Verify current written warranty terms.</p></details><details className="support-card card fold-card"><summary><div className="module-head"><span className="module-icon"><Activity size={19} /></span><div><h2>Lift chair weight tiers</h2><p>Find an appropriate model rating.</p></div></div></summary><label className="form-field"><span>Guest’s weight (lbs)</span><input type="number" placeholder="Enter weight" value={liftWeight} onChange={(event) => setLiftWeight(event.target.value)} min="1" /></label><div className="sf-group"><h3>Lift chair model</h3><TileSelect label="Lift chair model" columns={2} options={catalog.lift_chair_weight_tiers.map((item) => ({ value: item.model_code, title: item.model, desc: `${item.limit_lbs} lbs` }))} value={liftModelCode} onChange={setLiftModelCode} /></div>{weightResult ? <div className="lookup-result good"><CheckCircle2 size={17} /><p><strong>{weightResult.model} · {weightResult.limit_lbs} lb capacity</strong><small>Based on the entered weight of {liftWeight} lbs. Confirm the model’s current specifications.</small></p></div> : liftWeight ? <div className="lookup-result warning"><Info size={17} /><p><strong>{Number(liftWeight) > (catalog.lift_chair_weight_tiers.find((item) => item.model_code === liftModelCode)?.limit_lbs || 0) ? 'This model is not rated for the entered weight.' : 'Enter a valid weight to check this model.'}</strong><small>Pause and verify model suitability with current product information.</small></p></div> : <div className="tier-list">{catalog.lift_chair_weight_tiers.map((item) => <div key={item.model_code}><span>{item.model}</span><strong>{item.limit_lbs}<small> lbs</small></strong></div>)}</div>}{getLiftSeriesRatings(catalog).length > 0 && <p className="fine-print">Lift series ratings: {getLiftSeriesRatings(catalog).map((series) => `${series.name} (${series.prefixes.join('/')}) ${series.limitLbs} lb`).join(' · ')}. This is a separate cut of the data from the model table above; confirm the style’s own rating before promising it.</p>}</details><details className="support-card card fold-card battery-card"><summary><div className="module-head"><span className="module-icon"><BatteryCharging size={19} /></span><div><h2>Battery compatibility</h2><p>Always check before adding a pack.</p></div></div></summary><div className="sf-group"><h3>Style or power group</h3><div className="scroll-box"><TileSelect label="Style or power group" columns={2} options={catalog.style_prefixes.map((item) => ({ value: item.code, title: item.code, desc: item.motion_type }))} value={batteryType} onChange={setBatteryType} /></div></div><div className={`battery-result ${batteryType === '1HM' ? 'warning' : matchedPrefixForBattery?.power_compatible ? 'good' : ''}`}><span className="battery-result-icon">{batteryType === '1HM' ? <Info size={17} /> : <BatteryCharging size={18} />}</span><div><strong>{batteryCompatibility}</strong><small>BP1: 1 battery · BP2: 2 batteries · 5–7 hrs to recharge · alert at 30%</small></div></div><div className="alert-note"><ShieldCheck size={15} /> Never add a battery pack to a luxury lift chair or console power bundle.</div></details><SupportTopics guide={catalog.mechanism_guide_2026} /><CanadaGuide guide={catalog.canada_guide_2026} /><CanadaGuide guide={catalog.training_library_2026} title="Training library" blurb="Recliner Quiz greet, motion one-pagers, leather and fabric tech, frames, Canada-only programs." /><RdcLineup lineup={catalog.rdc_lineup_a26} /><AvailabilityCheck list={catalog.available_products_2026} reference={catalog.catalog_2025_reference} catalog={catalog} /></div></section>}
          </main>

    <nav className="mobile-tabbar" aria-label="Main navigation">
      {navItems.slice(0, 3).map(([Icon, label]) => <button key={label} className={`mobile-tab ${activeTab === label ? 'active' : ''}`} onClick={() => { setActiveTab(label); setMobileToolsOpen(false); }} aria-current={activeTab === label ? 'page' : undefined}><Icon size={20} /><span>{label === 'Product Index' ? 'Products' : label}</span>{label === 'Customer' && planCount > 0 && <b className="nav-badge">{planCount}</b>}</button>)}
      <button className={`mobile-tab ${mobileToolsOpen || navItems.slice(3).some(([, label]) => activeTab === label) ? 'active' : ''}`} onClick={() => setMobileToolsOpen((open) => !open)} aria-expanded={mobileToolsOpen} aria-controls="mobile-tools-sheet" aria-current={navItems.slice(3).some(([, label]) => activeTab === label) ? 'page' : undefined}><Menu size={20} /><span>All tools</span></button>
    </nav>
    {mobileToolsOpen && <div className="mobile-tools-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setMobileToolsOpen(false)}><section id="mobile-tools-sheet" className="mobile-tools-sheet" role="region" aria-labelledby="mobile-tools-title"><div className="mobile-tools-heading"><div><p className="eyebrow">FLOOR ASSISTANT</p><h2 id="mobile-tools-title">All tools</h2></div><button type="button" className="mobile-tools-close" onClick={() => setMobileToolsOpen(false)} aria-label="Close all tools"><X size={20} /></button></div><div className="mobile-tools-grid">{navItems.slice(3).map(([Icon, label]) => <button type="button" key={label} className={`mobile-tool ${activeTab === label ? 'active' : ''}`} onClick={() => { setActiveTab(label); setMobileToolsOpen(false); }}><Icon size={21} /><span>{label}</span><ArrowRight size={16} /></button>)}</div></section></div>}

    {info && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setInfo(null)}><section className="info-modal" role="dialog" aria-modal="true" aria-labelledby="info-title"><button className="modal-close" onClick={() => setInfo(null)} aria-label="Close information"><X size={19} /></button><span className="modal-symbol"><Info size={20} /></span><p className="eyebrow">OPTION DETAILS</p><h2 id="info-title">{info.title}</h2><div className="modal-section"><span>TECHNICAL SPEC</span><p>{info.technical}</p></div><div className="customer-pitch"><span>CUSTOMER PITCH</span><p>{info.pitch}</p></div><button className="primary-button modal-done" onClick={() => setInfo(null)}>Got it <Check size={15} /></button></section></div>}
    {!customerView && compareRows.length > 0 && <button type="button" className="compare-tray" onClick={() => setCompareOpen(true)}>Compare ({compareRows.length})</button>}
    <RecentCustomers open={recentOpen} onClose={() => setRecentOpen(false)} saved={savedCustomers} currentId={plan.id} onOpen={openSavedCustomer} onDelete={deleteSavedCustomer} onSamples={toggleSamples} hasSamples={hasSamples} />
    <SmartSearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} catalog={catalog} products={fullProductIndex} onOpenModel={(name) => { setIndexSearch(name); setIndexGroup('All'); setIndexSection('All'); setActiveTab('Product Index'); }} onBuild={(code) => { updateModel(code); setActiveTab('SKU Builder'); }} onCompare={addCompare} compareKeys={compareKeys} />
    <CompareSheet open={compareOpen} onClose={() => setCompareOpen(false)} rows={compareRows} onRemove={removeCompare} onClear={() => { setCompareRows([]); setCompareOpen(false); }} />
    <DrillSheet open={drillOpen} onClose={() => setDrillOpen(false)} rows={catalog.style_index_2026?.styles || []} />
    {toast && <div className="toast"><CheckCircle2 size={16} />{toast}</div>}
  </div></SwatchIndexContext.Provider></ColorTonesContext.Provider></GlossaryProvider>;
}

createRoot(document.getElementById('root')).render(<App />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
