// Vanilla TypeScript Entry Point — Step 4: Lessons 1–3 End-to-End with Live Sim, Auto-Checked Tasks,
// Lesson 3 "Make It Go Wrong" Overload Fault, Subtle Completion Celebration, and EN/SI/TA i18n.

import './styles/main.css';
import { CHAPTERS, getChapterById } from './content/chapters.ts';
import { LESSONS, LESSON_SLUGS, getLessonBySlug, getLessonsByChapter } from './content/lessons/index.ts';
import type { LessonData, LessonParamsState, SliderParamKey, ToggleParamKey } from './content/lessons/types.ts';
import {
  loadState,
  saveState,
  resetState,
  toggleLessonCompleted,
  exportStateAsJson,
  importStateFromJson
} from './core/storage.ts';
import { parseRoute, pushRoute, type AppPage, type ParsedRoute, type SectionHash } from './core/router.ts';
import { setLocale, SUPPORTED_LOCALES, t } from './i18n/index.ts';
import { createSimulationState, stepSimulation, createComponent, type PinRef, type StepResult } from './sim/index.ts';
import { StageEngine } from './scenes/stageEngine.ts';
import { createSceneForLesson } from './scenes/registry.ts';
import { WorkbenchDemoScene } from './scenes/workbenchDemoScene.ts';
import { BuildWorkbenchScene } from './scenes/buildWorkbenchScene.ts';
import { ComponentShowcaseScene } from './scenes/componentShowcaseScene.ts';
import { COMPONENT_CATALOG, filterCatalog, getCatalogComponentById } from './content/components.ts';
import { SandboxSketchHost } from './core/sketchHost.ts';
import { STARTER_SKETCHES, type FriendlyCodeError, type HardwareCommand } from './core/codeRunner.ts';
import { BuildHistoryManager, GUIDED_MISSIONS, STARTER_TEMPLATES } from './core/buildMode.ts';
import { buildSandboxShareUrl, decodeSandboxShare, extractShareTokenFromSearch } from './core/shareCodec.ts';
import { buildCircuitSchematic } from './core/schematicRenderer.ts';
import {
  createQuizState,
  requestQuizHint,
  submitQuizAttempt,
  createAssemblyState,
  takeApartAll,
  selectTrayPart,
  attemptSnapToFootprint,
  snapAllParts,
  type QuizState,
  type QuizTarget,
  type AssemblyState,
  type AssemblyPartDef
} from './core/practiceModes.ts';

function defaultParamsForLesson(lesson: LessonData): LessonParamsState {
  const params: LessonParamsState = {
    voltageV: 9.0,
    resistanceOhms: 330,
    capacitanceUf: 600,
    wiperPct: 50,
    baseDrivePct: 50,
    dutyCyclePct: 50,
    lightPct: 70,
    servoAngle: 90,
    distanceCm: 45,
    switchClosed: true,
    switchBClosed: false,
    reversePolarity: false,
    triggeredFault: false
  };
  for (const ctrl of lesson.controls) {
    if (ctrl.kind === 'slider') {
      params[ctrl.param] = ctrl.defaultValue;
    } else {
      params[ctrl.param] = ctrl.defaultValue;
    }
  }
  return params;
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) return;

  let state = loadState();
  setLocale(state.language);

  const systemReducedMotion =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  let route: ParsedRoute = parseRoute(window.location.pathname, window.location.hash, LESSON_SLUGS);
  let viewMode: '3d' | 'schematic' = state.settings.viewMode;
  let highlightedPartId: string | null = null;
  let pinnedSchematicPartId: string | null = null;
  let schZoom = 1;
  let schPanX = 0;
  let schPanY = 0;
  let sidebarVisible = window.innerWidth >= 1024;
  let panelCollapsed = false;
  let panelWidthPx = 400;
  let mobileSnap: 'peek' | 'half' | 'full' = 'half';
  let webglAvailable = true;
  let activeSceneId = '';
  let settingsFeedback = '';
  let settingsFeedbackError = false;

  const lessonParamsMap = new Map<string, LessonParamsState>();
  let simState = createSimulationState();
  let lastSimResult: StepResult | null = null;
  let justCompletedLessonId: string | null = null;

  // Step 6: Per-Lesson Practice Modes ('live' | 'quiz' | 'assemble')
  let lessonPracticeMode: 'live' | 'quiz' | 'assemble' = 'live';
  let quizState: QuizState | null = null;
  let assemblyState: AssemblyState | null = null;

  // Step 7: Components Page & Compare Table State (3D preview loads only when a component is selected!)
  let componentsViewMode: 'cards' | 'compare' = 'cards';
  let catalogQuery = '';
  let catalogCategory = 'ALL';
  let selectedCatalogId: string | null = null;

  function getLessonPartsForPractice(lesson: LessonData): { quizTargets: QuizTarget[]; assemblyParts: AssemblyPartDef[] } {
    const net = lesson.buildNetlist(getLessonParams(lesson));
    const hints: Record<string, string> = {
      battery: 'Teal & amber power block on the left side of the workbench.',
      switch: 'Dark base with the pivoting brass knife lever at the top.',
      resistor: 'Tan ceramic cylinder with 4 painted color bands.',
      led: 'Translucent glowing dome on the right side of the workbench.'
    };
    const quizTargets: QuizTarget[] = net.components.map((c) => ({
      partId: c.id,
      label: c.label,
      prompt: `Find and click the ${c.label} on the 3D workbench.`,
      hint: hints[c.type] ?? `Look for the ${c.label} on the workbench.`
    }));
    const assemblyParts: AssemblyPartDef[] = net.components.map((c) => ({
      partId: c.id,
      label: c.label
    }));
    return { quizTargets, assemblyParts };
  }

  // Step 5: Build Mode & Free Build Sandbox State (Undo/Redo/Reset, Guided Missions, 3 Templates, Share URL)
  let buildSubMode: 'sandbox' | 'mission' | 'code' = 'sandbox';
  let activeMissionIdx = 0;
  let sandboxTitle = STARTER_TEMPLATES[0].name;
  let selectedPinRef: PinRef | null = null;
  let buildRunResult: StepResult | null = null;
  let shareStatusMsg = '';
  let shareUrlValue = '';

  // Step 8: In-Browser Web Worker Code Editor & Serial Console State
  const sketchHost = new SandboxSketchHost();
  let sketchCode = STARTER_SKETCHES[0].code;
  let sketchError: FriendlyCodeError | null = null;
  let serialLogs: { ts: string; text: string }[] = [];

  // Restore shared Free Build circuit automatically if ?s=<token> is in the URL
  let initialBuildSnap = {
    components: STARTER_TEMPLATES[0].components,
    wires: STARTER_TEMPLATES[0].wires
  };
  const urlShareToken = extractShareTokenFromSearch(window.location.search);
  if (urlShareToken) {
    const decoded = decodeSandboxShare(urlShareToken);
    if (decoded.ok) {
      sandboxTitle = decoded.payload.name;
      initialBuildSnap = {
        components: decoded.payload.components.map((c) =>
          createComponent(c.id, c.type, { label: c.label, params: c.params })
        ),
        wires: decoded.payload.wires
      };
      route = { page: 'sandbox', lessonSlug: route.lessonSlug, section: 'overview' };
      shareStatusMsg = `Restored shared circuit "${sandboxTitle}" from URL!`;
    } else {
      shareStatusMsg = `Could not load share link: ${decoded.error}`;
    }
  }
  let buildHistory = new BuildHistoryManager(initialBuildSnap);

  function getLessonParams(lesson: LessonData): LessonParamsState {
    let p = lessonParamsMap.get(lesson.id);
    if (!p) {
      p = defaultParamsForLesson(lesson);
      lessonParamsMap.set(lesson.id, p);
    }
    return p;
  }

  root.innerHTML = `
    <div class="app-shell">
      <a href="#page-overlay" class="skip-link">Skip to main content</a>
      <header class="topbar" role="banner">
        <div class="topbar-left">
          <button type="button" id="btn-sidebar" class="btn" aria-label="${t('nav.toggleSidebar')}" aria-expanded="${sidebarVisible}">☰</button>
          <a href="/" id="brand-link" class="brand">
            <span class="brand-mark" aria-hidden="true">⚡</span>
            <span>${t('app.name')}</span>
          </a>
        </div>

        <nav class="topbar-nav" aria-label="Main Navigation">
          <button type="button" class="nav-btn" data-page="home"></button>
          <button type="button" class="nav-btn" data-page="lesson"></button>
          <button type="button" class="nav-btn" data-page="sandbox"></button>
          <button type="button" class="nav-btn" data-page="components"></button>
          <button type="button" class="nav-btn" data-page="reference"></button>
          <button type="button" class="nav-btn" data-page="settings"></button>
        </nav>

        <div class="topbar-right">
          <button type="button" id="btn-view-toggle" class="btn" aria-pressed="false"></button>
          <button type="button" id="btn-reset-cam" class="btn"></button>
          <label class="sr-only" for="select-language">${t('nav.language')}</label>
          <select id="select-language" class="btn" aria-label="${t('nav.language')}">
            ${SUPPORTED_LOCALES.map(
              (loc) => `<option value="${loc.code}" ${loc.code === state.language ? 'selected' : ''}>${loc.code.toUpperCase()}</option>`
            ).join('')}
          </select>
        </div>
      </header>

      <div class="workspace">
        <div id="drawer-backdrop" class="drawer-backdrop" hidden></div>
        <aside id="chapter-sidebar" class="sidebar" aria-label="Lesson Sidebar" ${sidebarVisible ? '' : 'hidden'}></aside>

        <div id="stage-wrap" class="stage-wrap" aria-label="Interactive 3D Workbench Stage">
          <div id="stage-canvas" class="stage-canvas"></div>
          <div id="stage-schematic" class="stage-schematic" aria-label="2D Circuit Schematic View"></div>
          <div id="stage-callout" class="stage-callout" role="status" hidden></div>
          <div id="telemetry-pill" class="telemetry-pill" aria-live="polite" hidden></div>

          <div class="stage-fab-group" role="group" aria-label="3D Stage Quick Controls">
            <button type="button" id="fab-view-toggle" class="stage-fab-btn" aria-label="${t('nav.viewSchematic')}" aria-pressed="false" title="${t('nav.viewSchematic')}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 12h3l2-4 2 8 2-4h1"/></svg>
            </button>
            <button type="button" id="fab-reset-cam" class="stage-fab-btn" aria-label="${t('nav.resetCamera')}" title="${t('nav.resetCamera')}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
            </button>
          </div>

          <div id="stage-fallback" class="overlay-card" hidden role="alert">
            <h2>${t('fallback.noWebglTitle')}</h2>
            <p>${t('fallback.noWebglBody')}</p>
          </div>

          <aside id="controls-hint" class="controls-hint" role="dialog" aria-label="${t('controlsHint.title')}" ${state.settings.controlsHintDismissed ? 'hidden' : ''}>
            <h2>${t('controlsHint.title')}</h2>
            <ul>
              <li>${t('controlsHint.pan')}</li>
              <li>${t('controlsHint.rotate')}</li>
              <li>${t('controlsHint.zoom')}</li>
            </ul>
            <button type="button" id="btn-dismiss-hint" class="btn btn-primary">${t('controlsHint.dismiss')}</button>
          </aside>
        </div>

        <div id="panel-resizer" class="panel-resizer" role="separator" aria-orientation="vertical" aria-label="Resize panel" tabindex="0"></div>

        <main id="page-overlay" class="right-panel" data-snap="half" aria-label="Active Workspace Panel" style="--panel-width:${panelWidthPx}px">
          <div id="sheet-handle" class="sheet-handle" aria-hidden="true"></div>
          <div class="overlay-topbar">
            <h1 id="overlay-mini-title" class="overlay-topbar-title">Elenic Workbench</h1>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <div class="snap-controls" role="group" aria-label="Sheet Height">
                <button type="button" class="snap-btn" data-snap-target="peek" aria-pressed="false">Peek</button>
                <button type="button" class="snap-btn" data-snap-target="half" aria-pressed="true">Half</button>
                <button type="button" class="snap-btn" data-snap-target="full" aria-pressed="false">Full</button>
              </div>
              <button type="button" id="btn-panel-minimize" class="btn overlay-minimize-btn desktop-collapse-btn" aria-expanded="true" title="Collapse or expand right panel">⇥</button>
            </div>
          </div>
          <div id="overlay-body" class="overlay-body"></div>
        </main>

        <div id="aria-status" class="sr-only" role="status" aria-live="polite"></div>
      </div>

      <footer class="footer" role="contentinfo">
        <span id="footer-credit"></span>
        <span id="footer-lang"></span>
      </footer>
    </div>
  `;

  const stageWrap = document.getElementById('stage-wrap') as HTMLElement;
  const stageCanvas = document.getElementById('stage-canvas') as HTMLElement;
  const stageSchematic = document.getElementById('stage-schematic') as HTMLElement;
  const stageCallout = document.getElementById('stage-callout') as HTMLElement;
  const panelResizer = document.getElementById('panel-resizer') as HTMLElement;
  const telemetryPill = document.getElementById('telemetry-pill') as HTMLElement;
  const stageFallback = document.getElementById('stage-fallback') as HTMLElement;
  const drawerBackdrop = document.getElementById('drawer-backdrop') as HTMLElement;
  const sidebarEl = document.getElementById('chapter-sidebar') as HTMLElement;
  const btnSidebar = document.getElementById('btn-sidebar') as HTMLButtonElement;
  const btnViewToggle = document.getElementById('btn-view-toggle') as HTMLButtonElement;
  const btnResetCam = document.getElementById('btn-reset-cam') as HTMLButtonElement;
  const fabViewToggle = document.getElementById('fab-view-toggle') as HTMLButtonElement;
  const fabResetCam = document.getElementById('fab-reset-cam') as HTMLButtonElement;
  const selectLang = document.getElementById('select-language') as HTMLSelectElement;
  const controlsHint = document.getElementById('controls-hint') as HTMLElement;
  const btnDismissHint = document.getElementById('btn-dismiss-hint') as HTMLButtonElement;
  const pageOverlayCard = document.getElementById('page-overlay') as HTMLElement;
  const pageOverlay = document.getElementById('overlay-body') as HTMLElement;
  const overlayMiniTitle = document.getElementById('overlay-mini-title') as HTMLElement;
  const btnPanelMinimize = document.getElementById('btn-panel-minimize') as HTMLButtonElement;
  const sheetHandle = document.getElementById('sheet-handle') as HTMLElement;
  const snapButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-snap-target]'));
  const ariaStatus = document.getElementById('aria-status') as HTMLElement;

  function pageShows3DStage(): boolean {
    if (route.page === 'settings' || route.page === 'reference' || route.page === 'not-found') {
      return false;
    }
    if (route.page === 'components') {
      return selectedCatalogId !== null;
    }
    return true;
  }

  function syncLayoutAndCameraFraming(): void {
    const show3D = pageShows3DStage();
    const isDesktop = window.innerWidth >= 1024;

    stageWrap.hidden = !show3D;
    pageOverlayCard.classList.toggle('full-page', !show3D);
    panelResizer.hidden = !show3D || !isDesktop || panelCollapsed;
    btnPanelMinimize.hidden = !show3D;

    if (show3D && isDesktop) {
      pageOverlayCard.classList.toggle('collapsed', panelCollapsed);
      pageOverlayCard.style.setProperty('--panel-width', `${panelWidthPx}px`);
      btnPanelMinimize.setAttribute('aria-expanded', String(!panelCollapsed));
      btnPanelMinimize.textContent = panelCollapsed ? '⇤' : '⇥';
    } else {
      pageOverlayCard.classList.remove('collapsed');
    }

    pageOverlayCard.dataset.snap = mobileSnap;
    snapButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.snapTarget === mobileSnap)));

    // Compute exact visible stage insets (viewport minus header/HUD, floating controls, and bottom sheet)
    const isMobile = window.innerWidth <= 768;
    drawerBackdrop.hidden = !(sidebarVisible && isMobile);

    if (webglAvailable && show3D) {
      const stageH = Math.max(1, stageWrap.clientHeight || window.innerHeight - (isMobile ? 78 : 88));
      const hudTop = !telemetryPill.hidden ? (isMobile ? 46 : 52) : 12;

      if (!isDesktop) {
        const sheetHeightPx =
          mobileSnap === 'peek'
            ? 74
            : mobileSnap === 'half'
            ? Math.round(stageH * (isMobile ? 0.48 : 0.46))
            : Math.round(stageH * (isMobile ? 0.74 : 0.84));
        stage.setVisibleInsets(
          {
            top: hudTop,
            right: isMobile ? 58 : 16,
            bottom: sheetHeightPx + 8,
            left: 14
          },
          true
        );
      } else {
        // On desktop the 3D stage occupies its own flex column (never behind the right panel)
        stage.setVisibleInsets({ top: hudTop, right: 16, bottom: 16, left: 16 }, true);
      }
      stage.forceResize();
    }
    if (viewMode === 'schematic') {
      const sheetPad = !isDesktop && show3D ? (mobileSnap === 'peek' ? 80 : mobileSnap === 'half' ? Math.round((stageWrap.clientHeight || 600) * 0.48) : Math.round((stageWrap.clientHeight || 600) * 0.74)) : 12;
      stageSchematic.style.paddingBottom = `${sheetPad}px`;
    }
  }

  let lastSchematicNodeMeta = new Map<string, { title: string; detail: string }>();

  function renderStageCallout(
    callout: { title: string; detail: string; x: number; y: number; pinned: boolean } | null
  ): void {
    if (!callout || (route.page === 'lesson' && lessonPracticeMode === 'quiz')) {
      stageCallout.hidden = true;
      return;
    }
    const w = stageWrap.clientWidth || 320;
    const h = stageWrap.clientHeight || 240;
    const clampedX = Math.max(88, Math.min(w - 88, callout.x));
    const clampedY = Math.max(54, Math.min(h - 24, callout.y));
    stageCallout.style.left = `${clampedX}px`;
    stageCallout.style.top = `${clampedY}px`;
    stageCallout.classList.toggle('pinned', callout.pinned);
    stageCallout.innerHTML = `
      <strong class="stage-callout-title">${callout.title}</strong>
      ${callout.detail ? `<span class="stage-callout-detail">${callout.detail}</span>` : ''}
    `;
    stageCallout.hidden = false;
  }

  function syncSchematicCallout(partId: string | null, pinned = false): void {
    if (viewMode !== 'schematic' || !partId) {
      if (viewMode === 'schematic') renderStageCallout(null);
      return;
    }
    const meta = lastSchematicNodeMeta.get(partId);
    const el = stageSchematic.querySelector<SVGGElement>(`.sch-part[data-part-id="${partId}"]`);
    if (!meta || !el) {
      renderStageCallout(null);
      return;
    }
    const wrapRect = stageWrap.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const x = elRect.left - wrapRect.left + elRect.width / 2;
    const y = elRect.top - wrapRect.top + 8;
    renderStageCallout({ title: meta.title, detail: meta.detail, x, y, pinned });
  }

  function applySchematicTransform(): void {
    const vp = stageSchematic.querySelector<HTMLElement>('.schematic-viewport');
    if (vp) {
      vp.style.transform = `translate(${schPanX}px, ${schPanY}px) scale(${schZoom})`;
    }
    const activeId = pinnedSchematicPartId ?? highlightedPartId;
    if (activeId) {
      syncSchematicCallout(activeId, Boolean(pinnedSchematicPartId));
    }
  }

  function renderActiveSchematic(): void {
    if (viewMode !== 'schematic') return;
    const isReduced = state.settings.reducedMotion || Boolean(systemReducedMotion);

    let netlist = null;
    let simResult: StepResult | null = null;
    let title = 'Circuit Schematic';

    if (route.page === 'lesson') {
      const lesson = getLessonBySlug(route.lessonSlug) ?? LESSONS[0];
      const params = getLessonParams(lesson);
      netlist = lesson.buildNetlist(params);
      simResult = lastSimResult;
      title = t(lesson.titleKey);
    } else if (route.page === 'sandbox') {
      const snap = buildHistory.getSnapshot();
      netlist = snap;
      simResult = buildRunResult ?? stepSimulation(snap, createSimulationState(), 0.05);
      title = buildSubMode === 'mission' ? GUIDED_MISSIONS[activeMissionIdx]?.title ?? 'Guided Mission' : sandboxTitle;
    }

    const doc = buildCircuitSchematic(netlist, simResult, {
      reducedMotion: isReduced,
      highlightedPartId,
      title
    });

    if (!doc.valid) {
      lastSchematicNodeMeta.clear();
      pinnedSchematicPartId = null;
      renderStageCallout(null);
      stageSchematic.innerHTML = `
        <div class="schematic-empty-card" role="status">
          <h2>Schematic View</h2>
          <p>${doc.emptyMessage ?? 'No schematic is available for this view yet.'}</p>
        </div>
      `;
      return;
    }

    lastSchematicNodeMeta = new Map(
      doc.nodes.map((n) => {
        const stateTag =
          n.state === 'blown'
            ? ' • BLOWN'
            : n.state === 'fault'
            ? ' • OVERLOAD'
            : n.state === 'active'
            ? ' • Active'
            : '';
        return [n.id, { title: n.label, detail: `${n.valueText}${stateTag}` }];
      })
    );

    stageSchematic.innerHTML = `
      <div class="schematic-viewport" style="transform:translate(${schPanX}px,${schPanY}px) scale(${schZoom})">
        ${doc.svg}
      </div>
      <div class="schematic-zoom-bar" role="group" aria-label="Schematic Zoom Controls">
        <button type="button" class="sch-zoom-btn" data-sch-zoom="in" aria-label="Zoom schematic in">+</button>
        <button type="button" class="sch-zoom-btn" data-sch-zoom="out" aria-label="Zoom schematic out">−</button>
        <button type="button" class="sch-zoom-btn" data-sch-zoom="reset" aria-label="Reset schematic zoom">1:1</button>
      </div>
    `;

    stageSchematic.querySelectorAll<HTMLButtonElement>('[data-sch-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.schZoom;
        if (action === 'in') schZoom = Math.min(2.6, +(schZoom + 0.25).toFixed(2));
        else if (action === 'out') schZoom = Math.max(0.65, +(schZoom - 0.25).toFixed(2));
        else {
          schZoom = 1;
          schPanX = 0;
          schPanY = 0;
        }
        applySchematicTransform();
      });
    });

    stageSchematic.querySelectorAll<SVGGElement>('.sch-part[data-part-id]').forEach((el) => {
      const pid = el.dataset.partId ?? null;
      const setHover = (active: boolean) => {
        highlightedPartId = active ? pid : pinnedSchematicPartId;
        stage.setHighlightedPart(highlightedPartId);
        stageSchematic.querySelectorAll<SVGGElement>('.sch-part').forEach((n) => {
          n.classList.toggle('highlighted', n.dataset.partId === highlightedPartId);
        });
        syncSchematicCallout(highlightedPartId, Boolean(pinnedSchematicPartId && !active));
      };
      el.addEventListener('pointerenter', () => setHover(true));
      el.addEventListener('pointerleave', () => setHover(false));
      el.addEventListener('focus', () => setHover(true));
      el.addEventListener('blur', () => setHover(false));
      el.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const nextId = pinnedSchematicPartId === pid ? null : pid;
        pinnedSchematicPartId = nextId;
        highlightedPartId = nextId;
        stage.setHighlightedPart(nextId);
        stageSchematic.querySelectorAll<SVGGElement>('.sch-part').forEach((n) => {
          n.classList.toggle('highlighted', n.dataset.partId === highlightedPartId);
        });
        syncSchematicCallout(nextId, Boolean(nextId));
        if (nextId) announce(`Highlighted ${el.getAttribute('aria-label') ?? nextId}`);
      });
    });

    // Keep pinned/hovered schematic callout live-synced when sliders/toggles re-render the schematic
    const activeId = pinnedSchematicPartId ?? highlightedPartId;
    if (activeId && lastSchematicNodeMeta.has(activeId)) {
      syncSchematicCallout(activeId, Boolean(pinnedSchematicPartId));
    } else if (viewMode === 'schematic') {
      renderStageCallout(null);
    }
  }

  stageSchematic.addEventListener('click', (e) => {
    if (viewMode !== 'schematic') return;
    if (!(e.target as HTMLElement).closest('.sch-part') && !(e.target as HTMLElement).closest('button')) {
      pinnedSchematicPartId = null;
      highlightedPartId = null;
      stage.setHighlightedPart(null);
      stageSchematic.querySelectorAll<SVGGElement>('.sch-part').forEach((n) => n.classList.remove('highlighted'));
      renderStageCallout(null);
    }
  });

  function syncViewModeVisuals(): void {
    const isSchematic = viewMode === 'schematic';
    stageCanvas.classList.toggle('view-hidden', isSchematic);
    stageSchematic.classList.toggle('view-active', isSchematic);
    stageSchematic.setAttribute('aria-hidden', String(!isSchematic));
    if (isSchematic) {
      stageCallout.hidden = true;
      renderActiveSchematic();
    }
    syncLayoutAndCameraFraming();
  }

  // Pinch-to-zoom, wheel zoom, and drag-pan inside the 2D schematic view (works cleanly on phone & desktop)
  let schPinchStart: number | null = null;
  let schDragActive = false;
  let schDragLast = { x: 0, y: 0 };

  stageSchematic.addEventListener(
    'wheel',
    (e) => {
      if (viewMode !== 'schematic') return;
      e.preventDefault();
      schZoom = Math.max(0.65, Math.min(2.6, +(schZoom - e.deltaY * 0.0015).toFixed(3)));
      applySchematicTransform();
    },
    { passive: false }
  );

  stageSchematic.addEventListener('pointerdown', (e) => {
    if (viewMode !== 'schematic' || (e.target as HTMLElement).closest('button')) return;
    schDragActive = true;
    schDragLast = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointermove', (e) => {
    if (!schDragActive) return;
    schPanX += e.clientX - schDragLast.x;
    schPanY += e.clientY - schDragLast.y;
    schDragLast = { x: e.clientX, y: e.clientY };
    applySchematicTransform();
  });

  window.addEventListener('pointerup', () => {
    schDragActive = false;
  });

  stageSchematic.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        schDragActive = false;
        schPinchStart = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    },
    { passive: true }
  );

  stageSchematic.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 2 && schPinchStart !== null) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const factor = dist / Math.max(1, schPinchStart);
        schPinchStart = dist;
        schZoom = Math.max(0.65, Math.min(2.6, +(schZoom * factor).toFixed(3)));
        applySchematicTransform();
      }
    },
    { passive: true }
  );

  function closeMobileDrawer(): void {
    sidebarVisible = false;
    sidebarEl.hidden = true;
    drawerBackdrop.hidden = true;
    btnSidebar.setAttribute('aria-expanded', 'false');
  }

  drawerBackdrop.addEventListener('click', () => {
    closeMobileDrawer();
  });

  fabViewToggle.addEventListener('click', () => {
    btnViewToggle.click();
  });

  fabResetCam.addEventListener('click', () => {
    btnResetCam.click();
  });

  btnPanelMinimize.addEventListener('click', () => {
    panelCollapsed = !panelCollapsed;
    syncLayoutAndCameraFraming();
    announce(panelCollapsed ? 'Side panel collapsed.' : 'Side panel expanded.');
  });

  snapButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      mobileSnap = (btn.dataset.snapTarget as 'peek' | 'half' | 'full') ?? 'half';
      syncLayoutAndCameraFraming();
      announce(`Bottom sheet set to ${mobileSnap} height.`);
    });
  });

  // Touch drag on mobile bottom sheet handle to snap between peek / half / full
  let sheetDragStartY = 0;
  sheetHandle.addEventListener('pointerdown', (e) => {
    sheetDragStartY = e.clientY;
    const onUp = (upEvt: PointerEvent) => {
      window.removeEventListener('pointerup', onUp);
      const dy = upEvt.clientY - sheetDragStartY;
      if (dy < -30) {
        mobileSnap = mobileSnap === 'peek' ? 'half' : 'full';
      } else if (dy > 30) {
        mobileSnap = mobileSnap === 'full' ? 'half' : 'peek';
      }
      syncLayoutAndCameraFraming();
    };
    window.addEventListener('pointerup', onUp);
  });

  // Desktop right-column drag resizer (and keyboard Left/Right support)
  panelResizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    panelResizer.classList.add('dragging');
    const onMove = (mv: PointerEvent) => {
      panelWidthPx = Math.max(300, Math.min(640, window.innerWidth - mv.clientX));
      pageOverlayCard.style.setProperty('--panel-width', `${panelWidthPx}px`);
      stage.forceResize();
    };
    const onUp = () => {
      panelResizer.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  panelResizer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      panelWidthPx = Math.min(640, panelWidthPx + 24);
      syncLayoutAndCameraFraming();
    } else if (e.key === 'ArrowRight') {
      panelWidthPx = Math.max(300, panelWidthPx - 24);
      syncLayoutAndCameraFraming();
    }
  });

  window.addEventListener('resize', () => syncLayoutAndCameraFraming());
  const footerCredit = document.getElementById('footer-credit') as HTMLElement;
  const footerLang = document.getElementById('footer-lang') as HTMLElement;
  const navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.nav-btn'));

  function announce(msg: string): void {
    ariaStatus.textContent = msg;
  }

  const stage = new StageEngine({
    container: stageCanvas,
    reducedMotion: state.settings.reducedMotion || Boolean(systemReducedMotion),
    lowPowerMode: state.settings.lowPowerMode,
    onWebGLUnavailable: () => {
      webglAvailable = false;
      stageFallback.hidden = false;
      announce(t('fallback.noWebglTitle'));
    },
    onContextLost: () => {
      stageFallback.hidden = false;
      stageFallback.innerHTML = `<h2>${t('fallback.contextLost')}</h2>`;
      announce(t('fallback.contextLost'));
    },
    onContextRestored: () => {
      stageFallback.hidden = true;
      announce(t('fallback.contextRestored'));
    },
    onPinClick: (pinRef) => {
      if (route.page === 'sandbox') {
        handleBuildPinSelect(pinRef as PinRef);
      }
    },
    onWireClick: (wireId) => {
      if (route.page === 'sandbox') {
        buildHistory.removeWire(wireId);
        buildRunResult = null;
        syncBuildScene();
        renderBuildPanel();
        announce(`Removed wire ${wireId}`);
      }
    },
    onPartClick: (partId) => {
      highlightedPartId = partId;
      stage.setHighlightedPart(partId);
      if (route.page === 'lesson' && lessonPracticeMode === 'quiz' && quizState) {
        handleQuizPick(partId);
      }
    },
    onPartHover: (partId) => {
      if (viewMode === 'schematic') return;
      highlightedPartId = partId;
    },
    onFootprintClick: (footprintPartId) => {
      if (route.page === 'lesson' && lessonPracticeMode === 'assemble' && assemblyState) {
        const trayId = assemblyState.selectedTrayPartId;
        if (trayId) {
          handleAssemblySnap(trayId, footprintPartId);
        }
      }
    },
    onCalloutChange: (callout) => {
      // In Schematic view, the popup is driven by the 2D schematic symbols instead of the hidden 3D canvas
      if (viewMode === 'schematic') return;
      renderStageCallout(callout);
    }
  });

  function syncPracticeVisuals(): void {
    if (!webglAvailable || route.page !== 'lesson') return;
    if (lessonPracticeMode === 'quiz' && quizState && !quizState.completed && quizState.usedHintOnCurrent) {
      const target = quizState.targets[quizState.currentIndex];
      stage.setParam('quizHintPartId', target?.partId ?? '');
    } else {
      stage.setParam('quizHintPartId', '');
    }

    if (lessonPracticeMode === 'assemble' && assemblyState) {
      stage.setParam('assemblyPlacedIds', assemblyState.placedIds.join(','));
    } else {
      stage.setParam('assemblyPlacedIds', 'ALL');
    }
  }

  function handleQuizPick(partId: string): void {
    if (!quizState) return;
    const lesson = getLessonBySlug(route.lessonSlug) ?? LESSONS[0];
    quizState = submitQuizAttempt(quizState, partId);
    if (quizState.completed) {
      const prevBest = state.progress.quizBestFirstTry[lesson.id] ?? 0;
      if (quizState.firstTryScore > prevBest) {
        state.progress.quizBestFirstTry[lesson.id] = quizState.firstTryScore;
        saveState(state);
      }
    }
    syncPracticeVisuals();
    renderLessonPanel();
    announce(quizState.lastFeedback);
  }

  function handleAssemblySnap(partId: string, footprintPartId: string): void {
    if (!assemblyState) return;
    assemblyState = attemptSnapToFootprint(assemblyState, partId, footprintPartId);
    syncPracticeVisuals();
    renderLessonPanel();
    announce(assemblyState.lastFeedback);
  }

  function syncBuildScene(): void {
    if (!webglAvailable || route.page !== 'sandbox') return;
    const snap = buildHistory.getSnapshot();
    stage.setParam('netlistJson', JSON.stringify(snap));
    stage.setParam('selectedPin', selectedPinRef ?? '');
    if (buildRunResult) {
      stage.setParam('simResultJson', JSON.stringify(buildRunResult));
    }
    if (viewMode === 'schematic') {
      renderActiveSchematic();
    }
  }

  function handleBuildPinSelect(pinRef: PinRef): void {
    if (!selectedPinRef) {
      selectedPinRef = pinRef;
      announce(`Selected pin ${pinRef}. Pick a second pin to connect a wire.`);
    } else if (selectedPinRef === pinRef) {
      selectedPinRef = null;
      announce(`Deselected pin ${pinRef}.`);
    } else {
      buildHistory.addWire(selectedPinRef, pinRef);
      announce(`Connected wire from ${selectedPinRef} to ${pinRef}.`);
      selectedPinRef = null;
      buildRunResult = null;
    }
    syncBuildScene();
    renderBuildPanel();
  }

  function buildPwmWaveformMarkup(dutyPct: number): string {
    const clamped = Math.max(5, Math.min(100, Math.round(dutyPct)));
    const duty = clamped / 100;
    const vAvg = (9.0 * duty).toFixed(2);
    const cycles = 3;
    const periodW = 84;
    const startX = 9;
    const yHigh = 14;
    const yLow = 58;
    const yAvg = yLow - (yLow - yHigh) * duty;

    const pts: string[] = [];
    const fills: string[] = [];
    for (let i = 0; i < cycles; i++) {
      const x0 = startX + i * periodW;
      const xOnEnd = x0 + periodW * duty;
      const x1 = x0 + periodW;
      if (i === 0) pts.push(`${x0},${yLow}`);
      pts.push(`${x0},${yHigh}`, `${xOnEnd.toFixed(1)},${yHigh}`);
      if (duty < 1) {
        pts.push(`${xOnEnd.toFixed(1)},${yLow}`, `${x1},${yLow}`);
      } else {
        pts.push(`${x1},${yHigh}`);
      }
      fills.push(
        `<rect x="${x0}" y="${yHigh}" width="${(periodW * duty).toFixed(1)}" height="${yLow - yHigh}" fill="rgba(63,224,197,0.16)" />`
      );
    }

    return `
      <div class="pwm-scope-head">
        <span class="pwm-scope-title">⚡ PWM Oscilloscope</span>
        <div class="pwm-scope-metrics">
          <span>Duty: <code>${clamped}%</code></span>
          <span>Vavg: <code>${vAvg} V</code></span>
          <span>LED: <code>${clamped}%</code></span>
        </div>
      </div>
      <svg class="pwm-scope-svg" viewBox="0 0 270 72" role="img" aria-label="PWM square wave at ${clamped}% duty cycle, average voltage ${vAvg} volts">
        <line x1="9" y1="${yHigh}" x2="261" y2="${yHigh}" stroke="rgba(63,224,197,0.22)" stroke-dasharray="3 3" stroke-width="1" />
        <line x1="9" y1="${yLow}" x2="261" y2="${yLow}" stroke="rgba(255,214,170,0.24)" stroke-width="1.2" />
        ${fills.join('')}
        <polyline fill="none" stroke="#3fe0c5" stroke-width="2.6" stroke-linejoin="round" points="${pts.join(' ')}" />
        <line x1="9" y1="${yAvg.toFixed(1)}" x2="261" y2="${yAvg.toFixed(1)}" stroke="#ffb347" stroke-dasharray="5 3" stroke-width="1.6" />
        <text x="12" y="11" font-size="8.5" fill="#9ff5e6" font-family="monospace">9V ON</text>
        <text x="12" y="69" font-size="8.5" fill="#a8988a" font-family="monospace">0V OFF</text>
        <text x="202" y="${Math.max(12, yAvg - 3).toFixed(1)}" font-size="8.5" font-weight="700" fill="#ffb347" font-family="monospace">Vavg ${vAvg}V</text>
      </svg>
    `;
  }

  function evaluateActiveLesson(rerenderOnAutoComplete = true): StepResult | null {
    if (route.page !== 'lesson') {
      telemetryPill.hidden = true;
      return null;
    }

    const lesson = getLessonBySlug(route.lessonSlug) ?? LESSONS[0];
    const params = getLessonParams(lesson);
    const netlist = lesson.buildNetlist(params);
    const sim = stepSimulation(netlist, simState, 0.05);
    simState = sim.nextState;
    lastSimResult = sim;

    // Record if learner experienced the "make it go wrong" fault (Lesson 3)
    if (sim.faults.length > 0 && !params.triggeredFault) {
      params.triggeredFault = true;
    }

    // Push live simulation outputs to the DOM-free 3D Scene Module
    if (webglAvailable) {
      stage.setParam('switchClosed', params.switchClosed);
      stage.setParam('switchBClosed', params.switchBClosed);
      stage.setParam('resistanceOhms', params.resistanceOhms);
      stage.setParam('wiperPct', params.wiperPct);
      stage.setParam('baseDrivePct', params.baseDrivePct);
      stage.setParam('dutyCyclePct', params.dutyCyclePct);
      stage.setParam('lightPct', params.lightPct);
      stage.setParam('reversePolarity', params.reversePolarity);
      stage.setParam('distanceCm', params.distanceCm);
      stage.setParam('servoAngle', params.servoAngle);
      const motorOut = sim.components['m1'];
      if (motorOut) {
        stage.setParam('motorRpm', motorOut.motorRpm ?? Math.abs(motorOut.voltageDropV) * 320);
      }
      const fuseOut = sim.components['f1'];
      stage.setParam('fuseBlown', fuseOut?.visualEffect === 'fuse_blow');
      const capOut = sim.components['c1'];
      const capRatio = capOut
        ? Math.max(0.08, Math.min(1, capOut.intensity || (params.switchClosed ? params.capacitanceUf / 2200 : 0.25)))
        : Math.min(1, params.capacitanceUf / 2200);
      stage.setParam('capChargeRatio', capRatio);
      stage.setParam('currentMa', sim.totalCurrentMa);
      const ledOut = sim.components['led1'];
      if (ledOut) {
        stage.setParam('ledState', `${ledOut.intensity}:${ledOut.visualEffect}`);
      }
      const resOut = sim.components['r1'];
      const resHeat = resOut
        ? resOut.visualEffect === 'heat_glow'
          ? 1
          : Math.min(0.85, resOut.powerMw / 250)
        : 0;
      stage.setParam('resistorHeat', resHeat);
    }

    // Live-update PWM oscilloscope waveform & duty readout without rebuilding slider DOM
    const pwmSlot = document.getElementById('pwm-waveform-slot');
    if (pwmSlot && lesson.sceneId === 'ch3-pwm-timer') {
      pwmSlot.innerHTML = buildPwmWaveformMarkup(params.dutyCyclePct);
    }

    // Update top Telemetry Pill (compact single-line with coloured status dot on mobile)
    telemetryPill.hidden = false;
    const isCircuitOpen = !params.switchClosed || sim.totalCurrentMa <= 0.05;
    const statusKind = sim.faults.length > 0 ? 'fault' : isCircuitOpen ? 'open' : 'safe';
    const statusLabel =
      statusKind === 'fault'
        ? t('telemetry.statusFault')
        : statusKind === 'open'
        ? t('telemetry.statusOpen')
        : t('telemetry.statusSafe');

    const pwmExtra =
      lesson.sceneId === 'ch3-pwm-timer'
        ? `<span class="hud-metric"><span class="hud-label">Duty:</span> <code>${params.dutyCyclePct}%</code></span>`
        : '';

    telemetryPill.innerHTML = `
      <span class="hud-status-wrap" title="${statusLabel}">
        <span class="hud-status-dot ${statusKind}" role="img" aria-label="${statusLabel}"></span>
        <span class="hud-status-text ${statusKind === 'fault' ? 'fault-tag' : ''}">${statusKind === 'fault' ? '⚠ ' : statusKind === 'open' ? '○ ' : '✓ '}${statusLabel}</span>
      </span>
      <span class="hud-metric"><span class="hud-label">${t('telemetry.voltage')}:</span> <code>${sim.supplyVoltageV.toFixed(1)}V</code></span>
      <span class="hud-metric"><span class="hud-label">${t('telemetry.current')}:</span> <code>${sim.totalCurrentMa.toFixed(1)}mA</code></span>
      <span class="hud-metric"><span class="hud-label">${t('telemetry.power')}:</span> <code>${sim.totalPowerMw.toFixed(0)}mW</code></span>
      ${pwmExtra}
    `;

    // Auto-check the lesson's "Try It Yourself" task
    const alreadyDone = state.progress.completedLessonIds.includes(lesson.id);
    if (!alreadyDone && lesson.checkTask(params, sim)) {
      state = toggleLessonCompleted(state, lesson.id);
      saveState(state);
      justCompletedLessonId = lesson.id;
      announce(`${t('lesson.celebrateTitle')} ${t(lesson.titleKey)}`);
      if (rerenderOnAutoComplete) {
        renderSidebar();
        renderLessonPanel();
      }
    }

    if (viewMode === 'schematic') {
      renderActiveSchematic();
    }

    return sim;
  }

  function syncSceneForRoute(): void {
    if (!webglAvailable) return;
    if (route.page === 'lesson') {
      const lesson = getLessonBySlug(route.lessonSlug) ?? LESSONS[0];
      if (lesson && activeSceneId !== lesson.sceneId) {
        activeSceneId = lesson.sceneId;
        simState = createSimulationState();
        stage.loadScene(createSceneForLesson(lesson.sceneId));
      }
      const ch = getChapterById(lesson.chapter);
      document.documentElement.style.setProperty('--accent', ch.accent);
      document.documentElement.style.setProperty('--accent-soft', ch.accentSoft);
      evaluateActiveLesson(false);
      stage.fitToVisibleRect(true);
    } else if (route.page === 'sandbox') {
      if (activeSceneId !== 'build-workbench') {
        activeSceneId = 'build-workbench';
        stage.loadScene(new BuildWorkbenchScene());
      }
      telemetryPill.hidden = true;
      syncBuildScene();
      stage.fitToVisibleRect(true);
    } else if (route.page === 'components') {
      if (selectedCatalogId) {
        if (activeSceneId !== 'component-showcase') {
          activeSceneId = 'component-showcase';
          stage.loadScene(new ComponentShowcaseScene());
        }
        stage.setParam('componentId', selectedCatalogId);
        stage.fitToVisibleRect(true);
        const comp = getCatalogComponentById(selectedCatalogId);
        telemetryPill.hidden = false;
        telemetryPill.innerHTML = `
          <span>3D Preview: <code>${comp.name} (${comp.symbol})</code></span>
          <span>Spec: <code>${comp.keySpec}</code></span>
          <span>Rating: <code>${comp.voltageRating}</code></span>
        `;
      } else {
        telemetryPill.hidden = true;
      }
    } else if (route.page === 'settings' || route.page === 'reference' || route.page === 'not-found') {
      telemetryPill.hidden = true;
    } else if (activeSceneId !== 'workbench-demo') {
      activeSceneId = 'workbench-demo';
      stage.loadScene(new WorkbenchDemoScene());
      telemetryPill.hidden = true;
    } else {
      telemetryPill.hidden = true;
    }
    if (viewMode === 'schematic') {
      renderActiveSchematic();
    }
  }

  function renderChromeLabels(): void {
    const labelMap: Record<AppPage, string> = {
      home: t('nav.home'),
      lesson: t('nav.lessons'),
      components: t('nav.components'),
      sandbox: t('nav.sandbox'),
      reference: t('nav.reference'),
      settings: t('nav.settings'),
      'not-found': '404'
    };
    navButtons.forEach((btn) => {
      const p = btn.dataset.page as AppPage;
      btn.textContent = labelMap[p] ?? p;
      if (p === route.page) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    const isSchematic = viewMode === 'schematic';
    btnViewToggle.setAttribute('aria-pressed', String(isSchematic));
    fabViewToggle.setAttribute('aria-pressed', String(isSchematic));
    fabViewToggle.setAttribute('aria-label', isSchematic ? t('nav.view3d') : t('nav.viewSchematic'));
    fabViewToggle.title = isSchematic ? t('nav.view3d') : t('nav.viewSchematic');
    fabResetCam.setAttribute('aria-label', t('nav.resetCamera'));
    fabResetCam.title = t('nav.resetCamera');
    btnViewToggle.textContent = isSchematic ? `Schematic ⇄ 3D` : `3D ⇄ Schematic`;
    btnResetCam.textContent = `⌖ ${t('nav.resetCamera')}`;
    selectLang.value = state.language;
    footerCredit.textContent = t('app.footerCredit');
    footerLang.textContent = t('settings.languageLabel');
  }

  function renderSidebar(): void {
    const totalDone = state.progress.completedLessonIds.length;
    const totalLessons = LESSONS.length;
    const pct = totalLessons > 0 ? Math.round((totalDone / totalLessons) * 100) : 0;

    const drawerPages: { page: AppPage; label: string }[] = [
      { page: 'home', label: t('nav.home') },
      { page: 'lesson', label: t('nav.lessons') },
      { page: 'sandbox', label: t('nav.sandbox') },
      { page: 'components', label: t('nav.components') },
      { page: 'reference', label: t('nav.reference') },
      { page: 'settings', label: t('nav.settings') }
    ];

    sidebarEl.innerHTML = `
      <div class="drawer-mobile-head">
        <strong>${t('sidebar.heading')}</strong>
        <button type="button" id="btn-drawer-close" class="drawer-close-btn" aria-label="Close menu">✕</button>
      </div>
      <nav class="drawer-mobile-nav" aria-label="Mobile Navigation">
        ${drawerPages
          .map(
            (item) =>
              `<button type="button" class="drawer-nav-btn" data-drawer-page="${item.page}" ${route.page === item.page ? 'aria-current="page"' : ''}>${item.label}</button>`
          )
          .join('')}
      </nav>
      <div class="sidebar-summary">
        <div class="sidebar-summary-row">
          <span>${t('sidebar.totalProgress')}</span>
          <span>${totalDone}/${totalLessons}</span>
        </div>
        <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      ${CHAPTERS.map((ch) => {
        const chLessons = getLessonsByChapter(ch.id);
        const doneCount = chLessons.filter((l) => state.progress.completedLessonIds.includes(l.id)).length;
        const isEmpty = chLessons.length === 0;
        return `
          <section class="chapter-card ${isEmpty ? 'coming-soon' : ''}" style="--ch-accent:${ch.accent}; --ch-soft:${ch.accentSoft}">
            <div class="chapter-head">
              <h2 class="chapter-title">${ch.number}. ${t(ch.titleKey)}</h2>
              ${
                isEmpty
                  ? `<span class="coming-soon-badge">${t('sidebar.emptyChapter')}</span>`
                  : `<span class="chapter-counter" aria-label="${doneCount} of ${chLessons.length} completed">${doneCount}/${chLessons.length}</span>`
              }
            </div>
            <p class="chapter-sub">${t(ch.subtitleKey)}</p>
            ${
              isEmpty
                ? ''
                : `<ul class="lesson-list">
                    ${chLessons
                      .map((lesson) => {
                        const isDone = state.progress.completedLessonIds.includes(lesson.id);
                        const isActive = route.page === 'lesson' && route.lessonSlug === lesson.slug;
                        return `
                          <li>
                            <a href="/${lesson.slug}" class="lesson-link" data-lesson-slug="${lesson.slug}" ${isActive ? 'aria-current="page"' : ''}>
                              <span class="lesson-check ${isDone ? 'done' : ''}" aria-hidden="true">${isDone ? '✓' : lesson.order}</span>
                              <span>${t(lesson.titleKey)}</span>
                            </a>
                          </li>
                        `;
                      })
                      .join('')}
                  </ul>`
            }
          </section>
        `;
      }).join('')}
    `;

    document.getElementById('btn-drawer-close')?.addEventListener('click', () => {
      closeMobileDrawer();
    });

    sidebarEl.querySelectorAll<HTMLButtonElement>('[data-drawer-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.drawerPage as AppPage;
        if (window.innerWidth <= 768) closeMobileDrawer();
        navigate({ page: p, lessonSlug: state.progress.lastLessonSlug || LESSON_SLUGS[0], section: 'overview' });
      });
    });

    sidebarEl.querySelectorAll<HTMLAnchorElement>('.lesson-link').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const slug = link.dataset.lessonSlug;
        if (slug) {
          justCompletedLessonId = null;
          if (window.innerWidth <= 768) closeMobileDrawer();
          navigate({ page: 'lesson', lessonSlug: slug, section: 'overview' });
        }
      });
    });
  }

  function renderLessonPanel(): void {
    const lesson = getLessonBySlug(route.lessonSlug) ?? LESSONS[0];
    const params = getLessonParams(lesson);
    const sim = lastSimResult ?? evaluateActiveLesson(false);
    const isDone = state.progress.completedLessonIds.includes(lesson.id);
    const showCelebration = isDone || justCompletedLessonId === lesson.id;

    const tabs: { id: SectionHash; label: string }[] = [
      { id: 'overview', label: t('tabs.overview') },
      { id: 'parts', label: t('tabs.parts') },
      { id: 'circuit', label: t('tabs.circuit') },
      { id: 'maths', label: t('tabs.maths') }
    ];

    // Interactive Controls Bar (touch-friendly & keyboard-accessible on every tab)
    const controlsHtml = `
      <div class="controls-bar" role="group" aria-label="Live Circuit Controls">
        ${lesson.controls
          .map((ctrl) => {
            if (ctrl.kind === 'toggle') {
              const pressed = params[ctrl.param];
              return `
                <div class="control-item">
                  <span>${t(ctrl.labelKey)}</span>
                  <button type="button" class="switch-btn" data-toggle-param="${ctrl.param}" aria-pressed="${pressed}">
                    ${pressed ? `● ${t('controls.switchOn')}` : `○ ${t('controls.switchOff')}`}
                  </button>
                </div>
              `;
            }
            const val = params[ctrl.param];
            return `
              <div class="control-item">
                <div class="control-label-row">
                  <label for="ctrl-${ctrl.param}">${t(ctrl.labelKey)}</label>
                  <code id="val-${ctrl.param}">${val} ${ctrl.unit}</code>
                </div>
                <input
                  id="ctrl-${ctrl.param}"
                  type="range"
                  data-slider-param="${ctrl.param}"
                  min="${ctrl.min}"
                  max="${ctrl.max}"
                  step="${ctrl.step}"
                  value="${val}"
                />
              </div>
            `;
          })
          .join('')}
        ${
          lesson.wrongMomentKey
            ? `<button type="button" id="btn-trigger-overload" class="btn btn-danger">🔥 ${t('controls.makeItWrongBtn')}</button>`
            : ''
        }
        ${
          lesson.sceneId === 'ch3-pwm-timer'
            ? `<div id="pwm-waveform-slot" class="pwm-scope-card" aria-live="polite">${buildPwmWaveformMarkup(params.dutyCyclePct)}</div>`
            : ''
        }
      </div>
    `;

    const faultBannerHtml =
      sim && sim.faults.length > 0
        ? `<div class="fault-banner" role="alert">⚠ ${sim.faults[0].message}</div>`
        : '';

    const celebrateHtml = showCelebration
      ? `
        <div class="celebrate-banner" role="status">
          <div>
            <strong>✓ ${t('lesson.celebrateTitle')}</strong>
            <span style="margin-left:6px;font-size:12.5px;">${t('lesson.celebrateBody')}</span>
          </div>
          ${
            lesson.nextSlug
              ? `<button type="button" id="btn-celebrate-next" class="btn btn-primary">${t('lesson.nextLesson')} →</button>`
              : ''
          }
        </div>
      `
      : '';

    let tabBody = '';
    if (route.section === 'overview') {
      tabBody = `
        <p class="lesson-hook-lead"><strong>${t(lesson.hookKey)}</strong></p>
        <div class="lesson-box lesson-box-analogy"><strong>💡 ${t('lesson.analogyLabel')}:</strong> ${t(lesson.tabs.overviewKey)}</div>
        ${
          lesson.wrongMomentKey
            ? `<div class="lesson-box ${params.triggeredFault ? 'lesson-box-rescued' : 'lesson-box-wrong'}">
                 <strong>🔥 ${t('lesson.wrongMomentLabel')}:</strong> ${params.triggeredFault ? t('lesson.wrongMomentDone') : t(lesson.wrongMomentKey)}
               </div>`
            : ''
        }
        <div class="lesson-box lesson-box-task"><strong>🎯 ${t('lesson.taskLabel')}:</strong> ${t(lesson.taskKey)}</div>
        <p class="lesson-recap-line"><strong>📌 ${t('lesson.recapLabel')}:</strong> ${t(lesson.recapKey)}</p>
      `;
    } else if (route.section === 'parts') {
      tabBody = `
        <h3>${t('lesson.partsHeading')}</h3>
        <p>${t(lesson.tabs.partsKey)}</p>
        <p>${lesson.tabs.partsIds.map((p) => `<code>${p}</code>`).join(' · ')}</p>
      `;
    } else if (route.section === 'circuit') {
      tabBody = `
        <h3>${t('lesson.circuitHeading')}</h3>
        <p>${t(lesson.tabs.circuitKey)}</p>
        <p><code>${t('telemetry.voltage')}: ${sim?.supplyVoltageV.toFixed(1) ?? '0.0'} V · ${t('telemetry.current')}: ${sim?.totalCurrentMa.toFixed(2) ?? '0.00'} mA · ${t('telemetry.power')}: ${sim?.totalPowerMw.toFixed(1) ?? '0.0'} mW</code></p>
      `;
    } else {
      tabBody = `
        <h3>${t('lesson.mathsHeading')}</h3>
        <div class="lesson-box"><code>${lesson.tabs.mathsFormula}</code></div>
        <p>${t(lesson.tabs.mathsKey)}</p>
        <p><code>Vs = ${sim?.supplyVoltageV.toFixed(2) ?? '0'} V | R_eff = ${Number.isFinite(sim?.effectiveResistanceOhms) ? sim?.effectiveResistanceOhms.toFixed(1) : '∞'} Ω | I = ${sim?.totalCurrentMa.toFixed(2) ?? '0'} mA | P = ${sim?.totalPowerMw.toFixed(1) ?? '0'} mW</code></p>
      `;
    }

    // Bind switch toggles & Practice Mode selector
    const practiceBarHtml = `
      <div class="practice-mode-bar" role="group" aria-label="Lesson Practice Mode">
        <button type="button" class="btn ${lessonPracticeMode === 'live' ? 'btn-primary' : ''}" data-practice-mode="live">⚡ Live Sim</button>
        <button type="button" class="btn ${lessonPracticeMode === 'quiz' ? 'btn-primary' : ''}" data-practice-mode="quiz">🎯 Find-the-Part Quiz</button>
        <button type="button" class="btn ${lessonPracticeMode === 'assemble' ? 'btn-primary' : ''}" data-practice-mode="assemble">🧩 Take-Apart / Assemble</button>
      </div>
    `;

    let practiceSectionHtml = '';
    if (lessonPracticeMode === 'quiz') {
      if (!quizState) {
        quizState = createQuizState(getLessonPartsForPractice(lesson).quizTargets);
      }
      const bestSaved = state.progress.quizBestFirstTry[lesson.id] ?? 0;
      const total = quizState.targets.length;
      const curr = quizState.targets[quizState.currentIndex];
      practiceSectionHtml = `
        <div class="lesson-box" role="region" aria-label="Find-the-Part Quiz">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
            <strong>🎯 Find-the-Part Quiz (First-try, no-hint answers score)</strong>
            <span>Score: <code>${quizState.firstTryScore}/${total}</code> · Saved Best: <code>${bestSaved}/${total}</code></span>
          </div>
          ${
            quizState.completed
              ? `<div class="celebrate-banner" role="status">
                   <strong>✓ Quiz Complete! Final First-Try Score: ${quizState.firstTryScore} / ${total}</strong>
                   <button type="button" id="btn-quiz-replay" class="btn btn-primary">↻ Replay Quiz</button>
                 </div>`
              : curr
              ? `<p style="margin:0 0 8px;font-weight:700;">Question ${quizState.currentIndex + 1}/${total}: ${curr.prompt}</p>
                 ${quizState.usedHintOnCurrent ? `<p class="hint-text">💡 Hint: ${curr.hint} (Pulsing ring shown on 3D board — no point on this question)</p>` : ''}
                 ${quizState.lastFeedback ? `<p class="${quizState.lastFeedbackKind === 'wrong' ? 'feedback-err' : 'feedback-ok'}">${quizState.lastFeedback}</p>` : ''}
                 <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                   <button type="button" id="btn-quiz-hint" class="btn">💡 Show 3D Hint</button>
                   <span class="muted-note">Click part on 3D model or pick via keyboard:</span>
                   ${quizState.targets
                     .map((tg) => `<button type="button" class="btn" data-quiz-pick="${tg.partId}">${tg.label}</button>`)
                     .join('')}
                 </div>`
              : ''
          }
        </div>
      `;
    } else if (lessonPracticeMode === 'assemble') {
      if (!assemblyState) {
        assemblyState = createAssemblyState(getLessonPartsForPractice(lesson).assemblyParts, true);
        syncPracticeVisuals();
      }
      practiceSectionHtml = `
        <div class="lesson-box" role="region" aria-label="Take-Apart and Assemble Exercise">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
            <strong>🧩 Take-Apart / Assemble (${assemblyState.placedIds.length}/${assemblyState.parts.length} placed)</strong>
            <div style="display:flex;gap:6px;">
              <button type="button" id="btn-asm-takeapart" class="btn">⇣ Take Apart</button>
              <button type="button" id="btn-asm-snapall" class="btn btn-primary">⇡ Snap All</button>
            </div>
          </div>
          ${
            assemblyState.completed
              ? `<div class="celebrate-banner" role="status"><strong>✓ Assembly Complete!</strong><span>Every component snapped cleanly onto its footprint and wires reconnected!</span></div>`
              : `<p style="margin:0 0 6px;font-size:12.5px;">Drag any part from the tray onto its glowing 3D footprint (mouse/touch), or tap/keyboard-select a part and snap it to its slot.</p>`
          }
          ${assemblyState.lastFeedback ? `<p class="feedback-ok">${assemblyState.lastFeedback}</p>` : ''}
          <div class="tray-grid">
            ${assemblyState.parts
              .map((pt) => {
                const isPlaced = assemblyState!.placedIds.includes(pt.partId);
                const isSel = assemblyState!.selectedTrayPartId === pt.partId;
                return `
                  <div class="tray-card ${isPlaced ? 'placed' : ''} ${isSel ? 'selected' : ''}" data-drag-part="${pt.partId}">
                    <strong>${pt.label}</strong>
                    ${
                      isPlaced
                        ? `<span>✓ Snapped on 3D board</span>`
                        : `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                             <button type="button" class="btn" data-select-tray="${pt.partId}" aria-pressed="${isSel}">${isSel ? 'Selected — tap 3D slot' : 'Select / Drag'}</button>
                             <button type="button" class="btn btn-primary" data-kb-snap="${pt.partId}">Snap →</button>
                           </div>`
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    pageOverlay.innerHTML = `
      ${lessonPracticeMode === 'live' ? `<div class="sheet-sticky-controls">${controlsHtml}</div>` : ''}
      ${practiceBarHtml}
      ${practiceSectionHtml}
      ${celebrateHtml}
      ${faultBannerHtml}
      <div class="tab-bar" role="tablist" aria-label="Lesson Sections">
        ${tabs
          .map(
            (tb) =>
              `<button type="button" role="tab" class="tab-btn" data-tab="${tb.id}" aria-selected="${route.section === tb.id}">${tb.label}</button>`
          )
          .join('')}
      </div>
      <div role="tabpanel">${tabBody}</div>
      <div class="lesson-actions">
        <button type="button" id="btn-toggle-complete" class="btn ${isDone ? 'btn-primary' : ''}">
          ${isDone ? `✓ ${t('lesson.completed')}` : t('lesson.markComplete')}
        </button>
        ${
          lesson.nextSlug
            ? `<button type="button" id="btn-next-lesson" class="btn btn-primary">${t('lesson.nextLesson')} →</button>`
            : ''
        }
      </div>
    `;

    // Bind Practice Mode switcher (Live Sim / Find-the-Part Quiz / Take-Apart Assemble)
    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-practice-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn.dataset.practiceMode as 'live' | 'quiz' | 'assemble') ?? 'live';
        lessonPracticeMode = mode;
        const practiceData = getLessonPartsForPractice(lesson);
        if (mode === 'quiz') {
          quizState = createQuizState(practiceData.quizTargets);
        } else if (mode === 'assemble') {
          assemblyState = createAssemblyState(practiceData.assemblyParts, true);
        }
        syncPracticeVisuals();
        renderLessonPanel();
      });
    });

    // Bind Quiz buttons
    document.getElementById('btn-quiz-hint')?.addEventListener('click', () => {
      if (!quizState) return;
      quizState = requestQuizHint(quizState);
      syncPracticeVisuals();
      renderLessonPanel();
    });
    document.getElementById('btn-quiz-replay')?.addEventListener('click', () => {
      quizState = createQuizState(getLessonPartsForPractice(lesson).quizTargets);
      syncPracticeVisuals();
      renderLessonPanel();
    });
    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-quiz-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.quizPick;
        if (pid) handleQuizPick(pid);
      });
    });

    // Bind Assembly tray buttons & pointer drag-onto-3D-footprint (works for both mouse & touch!)
    document.getElementById('btn-asm-takeapart')?.addEventListener('click', () => {
      if (!assemblyState) return;
      assemblyState = takeApartAll(assemblyState);
      syncPracticeVisuals();
      renderLessonPanel();
    });
    document.getElementById('btn-asm-snapall')?.addEventListener('click', () => {
      if (!assemblyState) return;
      assemblyState = snapAllParts(assemblyState);
      syncPracticeVisuals();
      renderLessonPanel();
    });
    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-select-tray]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.selectTray;
        if (pid && assemblyState) {
          assemblyState = selectTrayPart(assemblyState, pid);
          renderLessonPanel();
        }
      });
    });
    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-kb-snap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.kbSnap;
        if (pid) handleAssemblySnap(pid, pid);
      });
    });
    pageOverlay.querySelectorAll<HTMLElement>('[data-drag-part]').forEach((card) => {
      const partId = card.dataset.dragPart;
      if (!partId || assemblyState?.placedIds.includes(partId)) return;
      card.addEventListener('pointerdown', (startEvt) => {
        if ((startEvt.target as HTMLElement).tagName === 'BUTTON') return;
        const startX = startEvt.clientX;
        const startY = startEvt.clientY;
        let ghost: HTMLElement | null = null;

        const onMove = (moveEvt: PointerEvent) => {
          if (!ghost && Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY) > 8) {
            ghost = document.createElement('div');
            ghost.className = 'drag-ghost';
            ghost.textContent = card.querySelector('strong')?.textContent ?? partId;
            document.body.appendChild(ghost);
          }
          if (ghost) {
            ghost.style.left = `${moveEvt.clientX}px`;
            ghost.style.top = `${moveEvt.clientY}px`;
          }
        };

        const onUp = (upEvt: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (ghost) {
            ghost.remove();
            const hitFootprint = stage.hitTestFootprintAt(upEvt.clientX, upEvt.clientY);
            if (hitFootprint) {
              handleAssemblySnap(partId, hitFootprint);
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });

    // Bind sliders (live immediate 3D & telemetry update without losing keyboard focus)
    pageOverlay.querySelectorAll<HTMLInputElement>('[data-slider-param]').forEach((input) => {
      input.addEventListener('input', () => {
        const param = input.dataset.sliderParam as SliderParamKey;
        const val = Number(input.value);
        const hadFaultBefore = params.triggeredFault;
        const hadActiveFault = (lastSimResult?.faults.length ?? 0) > 0;
        params[param] = val;

        const unit = lesson.controls.find((c) => c.kind === 'slider' && c.param === param);
        const labelValEl = document.getElementById(`val-${param}`);
        if (labelValEl && unit && unit.kind === 'slider') {
          labelValEl.textContent = `${val} ${unit.unit}`;
        }

        const simAfter = evaluateActiveLesson(true);
        const nowHasFault = (simAfter?.faults.length ?? 0) > 0;
        // Re-render panel only when fault state transitions so slider focus stays smooth
        if (hadFaultBefore !== params.triggeredFault || hadActiveFault !== nowHasFault) {
          const activeId = document.activeElement?.id;
          renderLessonPanel();
          if (activeId) document.getElementById(activeId)?.focus();
        }
      });
    });

    // Bind switch toggles
    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-toggle-param]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const param = btn.dataset.toggleParam as ToggleParamKey;
        params[param] = !params[param];
        evaluateActiveLesson(true);
        renderLessonPanel();
      });
    });

    // One-click "Make It Go Wrong" helper button for overload lessons
    document.getElementById('btn-trigger-overload')?.addEventListener('click', () => {
      params.voltageV = 9.0;
      params.baseDrivePct = 80;
      params.resistanceOhms = 80;
      evaluateActiveLesson(true);
      renderLessonPanel();
    });

    // Tabs
    pageOverlay.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = (btn.dataset.tab as SectionHash) ?? 'overview';
        navigate({ page: 'lesson', lessonSlug: lesson.slug, section: sec });
      });
    });

    document.getElementById('btn-toggle-complete')?.addEventListener('click', () => {
      state = toggleLessonCompleted(state, lesson.id);
      saveState(state);
      renderAll();
    });

    const goNext = (): void => {
      if (lesson.nextSlug) {
        justCompletedLessonId = null;
        navigate({ page: 'lesson', lessonSlug: lesson.nextSlug, section: 'overview' });
      }
    };
    document.getElementById('btn-next-lesson')?.addEventListener('click', goNext);
    document.getElementById('btn-celebrate-next')?.addEventListener('click', goNext);
  }

  function renderSettingsPage(): void {
    const doneCount = state.progress.completedLessonIds.length;
    pageOverlay.innerHTML = `
      <div class="settings-layout">
        <section class="settings-section" aria-label="Display and Accessibility">
          <h2 class="settings-section-title">Preferences &amp; Accessibility</h2>
          <div class="settings-group">
            <div class="setting-row">
              <div class="setting-copy">
                <strong>🌐 ${t('settings.languageTitle')}</strong>
                <p>${t('settings.languageDesc')}</p>
              </div>
              <select id="settings-lang-select" class="btn settings-select" aria-label="${t('settings.languageTitle')}">
                ${SUPPORTED_LOCALES.map(
                  (loc) => `<option value="${loc.code}" ${loc.code === state.language ? 'selected' : ''}>${loc.nativeName}</option>`
                ).join('')}
              </select>
            </div>

            <label class="setting-row" for="chk-reduced-motion">
              <div class="setting-copy">
                <strong>✨ ${t('settings.reducedMotion')}</strong>
                <p>${t('settings.reducedMotionDesc')}</p>
              </div>
              <span class="toggle-switch">
                <input type="checkbox" id="chk-reduced-motion" ${state.settings.reducedMotion ? 'checked' : ''} />
                <span class="toggle-track" aria-hidden="true"></span>
              </span>
            </label>

            <label class="setting-row" for="chk-low-power">
              <div class="setting-copy">
                <strong>🔋 ${t('settings.lowPowerMode')}</strong>
                <p>${t('settings.lowPowerModeDesc')}</p>
              </div>
              <span class="toggle-switch">
                <input type="checkbox" id="chk-low-power" ${state.settings.lowPowerMode ? 'checked' : ''} />
                <span class="toggle-track" aria-hidden="true"></span>
              </span>
            </label>
          </div>
        </section>

        <section class="settings-section" aria-label="Progress and Data Backup">
          <h2 class="settings-section-title">Progress &amp; Local Backup (${doneCount}/${LESSONS.length} completed)</h2>
          <div class="settings-group">
            <div class="setting-row">
              <div class="setting-copy">
                <strong>💾 ${t('settings.backupHeading')}</strong>
                <p>Download a portable JSON backup of your completed lessons and settings, or restore one anytime.</p>
              </div>
              <div class="setting-actions">
                <button type="button" id="btn-export-json" class="btn btn-primary">${t('settings.exportJson')}</button>
                <button type="button" id="btn-import-json" class="btn">${t('settings.importJson')}</button>
                <input type="file" id="input-import-file" accept="application/json,.json" hidden />
              </div>
            </div>

            <div class="setting-row setting-row-danger">
              <div class="setting-copy">
                <strong>⚠ Reset Workbench State</strong>
                <p>Clear completed lessons, quiz scores, and saved preferences on this browser.</p>
              </div>
              <button type="button" id="btn-reset-progress" class="btn btn-danger">${t('settings.resetProgress')}</button>
            </div>
          </div>
        </section>

        ${settingsFeedback ? `<div class="settings-feedback ${settingsFeedbackError ? 'error' : ''}" role="status">${settingsFeedback}</div>` : ''}
      </div>
    `;

    document.getElementById('settings-lang-select')?.addEventListener('change', (e) => {
      const code = (e.target as HTMLSelectElement).value;
      state.language = setLocale(code);
      saveState(state);
      renderAll();
    });

    document.getElementById('chk-reduced-motion')?.addEventListener('change', (e) => {
      const checked = (e.target as HTMLInputElement).checked;
      state.settings.reducedMotion = checked;
      saveState(state);
      stage.setReducedMotion(checked);
    });

    document.getElementById('chk-low-power')?.addEventListener('change', (e) => {
      const checked = (e.target as HTMLInputElement).checked;
      state.settings.lowPowerMode = checked;
      saveState(state);
      stage.setLowPowerMode(checked);
    });

    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const json = exportStateAsJson(state);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'elenic-progress.json';
      a.click();
      URL.revokeObjectURL(url);
      settingsFeedback = t('status.progressExported');
      settingsFeedbackError = false;
      renderSettingsPage();
      announce(settingsFeedback);
    });

    const fileInput = document.getElementById('input-import-file') as HTMLInputElement;
    document.getElementById('btn-import-json')?.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      const result = importStateFromJson(text);
      if (result.ok) {
        state = result.state;
        setLocale(state.language);
        saveState(state);
        stage.setReducedMotion(state.settings.reducedMotion);
        stage.setLowPowerMode(state.settings.lowPowerMode);
        settingsFeedback = t('status.progressImported');
        settingsFeedbackError = false;
        renderAll();
      } else {
        settingsFeedback = t('status.progressImportError');
        settingsFeedbackError = true;
        renderSettingsPage();
      }
      announce(settingsFeedback);
    });

    document.getElementById('btn-reset-progress')?.addEventListener('click', () => {
      state = resetState();
      setLocale(state.language);
      stage.setReducedMotion(false);
      stage.setLowPowerMode(false);
      justCompletedLessonId = null;
      settingsFeedback = '';
      renderAll();
    });
  }

  function applyWorkerHardwareCommand(cmd: HardwareCommand): void {
    const ts = new Date().toISOString().slice(14, 21);
    if (cmd.type === 'serial' && cmd.text !== undefined) {
      serialLogs = [...serialLogs.slice(-30), { ts, text: cmd.text }];
      const consoleEl = document.getElementById('serial-console-log');
      if (consoleEl) {
        consoleEl.innerHTML = serialLogs
          .map((l) => `<div class="serial-line"><span class="serial-ts">[${l.ts}]</span><span>${l.text}</span></div>`)
          .join('');
        consoleEl.scrollTop = consoleEl.scrollHeight;
      }
      return;
    }

    // Drive the live 3D hardware in BuildWorkbenchScene from worker commands!
    const snap = buildHistory.getSnapshot();
    const base = buildRunResult ?? buildHistory.evaluate();
    const nextComponents = { ...base.components };

    for (const c of snap.components) {
      const existing = nextComponents[c.id] ?? {
        id: c.id,
        type: c.type,
        currentMa: 0,
        voltageDropV: 0,
        powerMw: 0,
        active: false,
        intensity: 0,
        visualEffect: 'none' as const
      };
      if (c.type === 'led' && cmd.type === 'digitalWrite') {
        const high = Boolean(cmd.value);
        nextComponents[c.id] = { ...existing, active: high, intensity: high ? 1.2 : 0, visualEffect: 'none' };
      } else if (c.type === 'led' && cmd.type === 'analogWrite') {
        const norm = (cmd.value ?? 0) / 255;
        nextComponents[c.id] = { ...existing, active: norm > 0.02, intensity: norm * 1.3, visualEffect: 'none' };
      } else if (c.type === 'motor' && cmd.type === 'motorSpeed') {
        const rpm = cmd.value ?? 0;
        nextComponents[c.id] = { ...existing, active: Math.abs(rpm) > 10, motorRpm: rpm, intensity: Math.min(1, Math.abs(rpm) / 2400) };
      }
    }

    buildRunResult = { ...base, components: nextComponents };
    syncBuildScene();
  }

  function renderBuildPanel(): void {
    const snap = buildHistory.getSnapshot();
    const liveEval = buildHistory.evaluate();
    const activeMission = GUIDED_MISSIONS[activeMissionIdx];
    const allPins: { ref: PinRef; label: string }[] = [];
    for (const c of snap.components) {
      for (const p of c.pins) {
        allPins.push({ ref: `${c.id}:${p}`, label: `${c.label} (${p})` });
      }
    }

    const modeHeaderHtml = `
      <div style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="btn-mode-sandbox" class="btn ${buildSubMode === 'sandbox' ? 'btn-primary' : ''}">🛠 Free Build</button>
          <button type="button" id="btn-mode-mission" class="btn ${buildSubMode === 'mission' ? 'btn-primary' : ''}">🎯 Guided Missions</button>
          <button type="button" id="btn-mode-code" class="btn ${buildSubMode === 'code' ? 'btn-primary' : ''}">💻 Code &amp; Serial</button>
        </div>
      </div>
    `;

    if (buildSubMode === 'code') {
      const lineCount = Math.max(10, sketchCode.split('\n').length);
      const gutterText = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n');
      const running = sketchHost.isRunning();

      pageOverlay.innerHTML = `
        ${modeHeaderHtml}
        <div class="build-toolbar" style="gap:10px;">
          <button type="button" id="btn-code-run" class="btn btn-primary">${running ? '↻ Restart Sketch' : '▶ Run in Sandbox Worker'}</button>
          <button type="button" id="btn-code-stop" class="btn" ${running ? '' : 'disabled'}>■ Stop</button>
          ${STARTER_SKETCHES.map(
            (sk) => `<button type="button" class="btn" data-load-sketch="${sk.id}">${sk.name}</button>`
          ).join('')}
          <button type="button" id="btn-serial-clear" class="btn">Clear Serial</button>
        </div>

        ${
          sketchError
            ? `<div class="fault-banner" role="alert">⚠ ${sketchError.line ? `Line ${sketchError.line}: ` : ''}${sketchError.message}</div>`
            : ''
        }

        <div class="code-workspace">
          <div>
            <div style="font-size:11.5px;font-weight:700;margin-bottom:4px;">
              sketch.ino (Web Worker · 6s infinite-loop guard · supports <code>digitalWrite</code>, <code>analogWrite</code>, <code>motorSpeed</code>, <code>delay</code>, <code>Serial.println</code>)
            </div>
            <div class="editor-shell">
              <pre id="editor-gutter" class="editor-gutter" aria-hidden="true">${gutterText}</pre>
              <textarea id="editor-textarea" class="editor-textarea" spellcheck="false" aria-label="Sketch Code Editor"></textarea>
            </div>
          </div>

          <div>
            <div style="font-size:11.5px;font-weight:700;margin-bottom:4px;">
              Live Serial Console (${running ? '● Running' : '○ Idle'})
            </div>
            <div id="serial-console-log" class="serial-console" role="log" aria-live="polite">
              ${
                serialLogs.length === 0
                  ? `<span style="color:#6c7a89;">Click "▶ Run in Sandbox Worker" to stream output and drive the 3D workbench...</span>`
                  : serialLogs
                      .map((l) => `<div class="serial-line"><span class="serial-ts">[${l.ts}]</span><span>${l.text}</span></div>`)
                      .join('')
              }
            </div>
          </div>
        </div>
      `;

      const textarea = document.getElementById('editor-textarea') as HTMLTextAreaElement;
      const gutter = document.getElementById('editor-gutter') as HTMLElement;
      textarea.value = sketchCode;

      textarea.addEventListener('input', () => {
        sketchCode = textarea.value;
        const lines = Math.max(10, sketchCode.split('\n').length);
        gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
      });

      textarea.addEventListener('scroll', () => {
        gutter.scrollTop = textarea.scrollTop;
      });

      textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;
          textarea.value = `${textarea.value.slice(0, start)}  ${textarea.value.slice(end)}`;
          textarea.selectionStart = textarea.selectionEnd = start + 2;
          sketchCode = textarea.value;
        }
      });

      document.getElementById('btn-mode-sandbox')?.addEventListener('click', () => {
        sketchHost.stop();
        buildSubMode = 'sandbox';
        renderBuildPanel();
      });
      document.getElementById('btn-mode-mission')?.addEventListener('click', () => {
        sketchHost.stop();
        buildSubMode = 'mission';
        renderBuildPanel();
      });

      pageOverlay.querySelectorAll<HTMLButtonElement>('[data-load-sketch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sk = STARTER_SKETCHES.find((s) => s.id === btn.dataset.loadSketch);
          if (!sk) return;
          sketchHost.stop();
          sketchCode = sk.code;
          sketchError = null;
          renderBuildPanel();
        });
      });

      document.getElementById('btn-code-run')?.addEventListener('click', () => {
        sketchError = null;
        const ts = new Date().toISOString().slice(14, 21);
        serialLogs = [...serialLogs.slice(-25), { ts, text: '--- Running sketch in Web Worker ---' }];
        sketchHost.run(
          sketchCode,
          {
            onCommand: (cmd) => applyWorkerHardwareCommand(cmd),
            onError: (err) => {
              sketchError = err;
              renderBuildPanel();
              announce(`Code error${err.line ? ` on line ${err.line}` : ''}: ${err.message}`);
            },
            onDone: () => {
              renderBuildPanel();
              announce('Sketch finished.');
            }
          },
          6000
        );
        renderBuildPanel();
      });

      document.getElementById('btn-code-stop')?.addEventListener('click', () => {
        sketchHost.stop();
        renderBuildPanel();
        announce('Sketch stopped.');
      });

      document.getElementById('btn-serial-clear')?.addEventListener('click', () => {
        serialLogs = [];
        renderBuildPanel();
      });
      return;
    }

    const missionHtml =
      buildSubMode === 'mission'
        ? `
          <div class="lesson-box">
            <strong>🎯 ${activeMission.title}</strong>
            <p style="margin:4px 0 8px;">${activeMission.description}</p>
            <ul class="mission-steps">
              ${activeMission.steps
                .map((st) => {
                  const ok = st.check(snap, liveEval);
                  return `<li class="mission-step ${ok ? 'done' : ''}">${ok ? '✓' : '○'} ${st.title}</li>`;
                })
                .join('')}
            </ul>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${GUIDED_MISSIONS.map(
                (_m, i) =>
                  `<button type="button" class="btn ${i === activeMissionIdx ? 'btn-primary' : ''}" data-pick-mission="${i}">Mission ${i + 1}</button>`
              ).join('')}
            </div>
          </div>
        `
        : `
          <div class="build-toolbar" aria-label="Starter Project Templates">
            <strong style="font-size:12px;">Starter Templates:</strong>
            ${STARTER_TEMPLATES.map(
              (tpl) =>
                `<button type="button" class="btn" data-pick-template="${tpl.id}">${tpl.name}</button>`
            ).join('')}
          </div>
        `;

    const runBannerHtml = buildRunResult
      ? buildRunResult.valid && buildRunResult.faults.length === 0
        ? `<div class="celebrate-banner" role="status"><strong>✓ Circuit Running Safely!</strong><span>${buildRunResult.totalCurrentMa.toFixed(1)} mA · ${buildRunResult.totalPowerMw.toFixed(0)} mW</span></div>`
        : `<div class="fault-banner" role="alert">⚠ ${(buildRunResult.issues[0]?.message ?? buildRunResult.faults[0]?.message ?? 'Check your wiring!')}</div>`
      : '';

    pageOverlay.innerHTML = `
      ${modeHeaderHtml}

      ${missionHtml}
      ${runBannerHtml}

      <div class="build-toolbar" role="toolbar" aria-label="Wiring Actions">
        <button type="button" id="btn-build-run" class="btn btn-primary">▶ Validate &amp; Run</button>
        <button type="button" id="btn-build-undo" class="btn" ${buildHistory.canUndo() ? '' : 'disabled'}>↶ Undo</button>
        <button type="button" id="btn-build-redo" class="btn" ${buildHistory.canRedo() ? '' : 'disabled'}>↷ Redo</button>
        <button type="button" id="btn-build-reset" class="btn">↺ Reset</button>
        <button type="button" id="btn-build-clear-wires" class="btn">✂ Clear Wires</button>
        ${
          buildSubMode === 'sandbox'
            ? `<button type="button" id="btn-build-share" class="btn">🔗 Share URL</button>`
            : ''
        }
      </div>

      <div style="font-size:12px;font-weight:700;margin-bottom:5px;">
        Click any 2 pins in 3D or select via keyboard pin list (${selectedPinRef ? `Selected: ${selectedPinRef} — choose target pin` : 'pick start pin'}):
      </div>
      <div class="pin-list" role="group" aria-label="Focusable Circuit Pins">
        ${allPins
          .map(
            (p) =>
              `<button type="button" class="pin-btn" data-pin-ref="${p.ref}" aria-pressed="${selectedPinRef === p.ref}">${p.label}</button>`
          )
          .join('')}
      </div>

      <div style="font-size:12px;font-weight:700;margin-bottom:5px;">Connected Wires (${snap.wires.length}) — click a 3D wire or × to remove:</div>
      <div class="wire-list">
        ${
          snap.wires.length === 0
            ? `<span class="muted-note">No wires placed yet.</span>`
            : snap.wires
                .map(
                  (w) =>
                    `<span class="wire-tag"><span>${w.from} ⇄ ${w.to}</span><button type="button" data-rm-wire="${w.id}" aria-label="Remove wire ${w.from} to ${w.to}">×</button></span>`
                )
                .join('')
        }
      </div>

      ${
        shareUrlValue
          ? `<div class="share-box"><input type="text" readonly value="${shareUrlValue}" aria-label="Shareable circuit URL" /></div>`
          : ''
      }
      ${shareStatusMsg ? `<div class="settings-feedback" role="status">${shareStatusMsg}</div>` : ''}
    `;

    document.getElementById('btn-mode-sandbox')?.addEventListener('click', () => {
      buildSubMode = 'sandbox';
      buildRunResult = null;
      selectedPinRef = null;
      renderBuildPanel();
      syncBuildScene();
    });

    document.getElementById('btn-mode-mission')?.addEventListener('click', () => {
      buildSubMode = 'mission';
      const m = GUIDED_MISSIONS[activeMissionIdx];
      buildHistory = new BuildHistoryManager({ components: m.starterComponents, wires: [] });
      buildRunResult = null;
      selectedPinRef = null;
      renderBuildPanel();
      syncBuildScene();
    });

    document.getElementById('btn-mode-code')?.addEventListener('click', () => {
      buildSubMode = 'code';
      renderBuildPanel();
      syncBuildScene();
    });

    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-pick-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMissionIdx = Number(btn.dataset.pickMission) || 0;
        const m = GUIDED_MISSIONS[activeMissionIdx];
        buildHistory = new BuildHistoryManager({ components: m.starterComponents, wires: [] });
        buildRunResult = null;
        selectedPinRef = null;
        renderBuildPanel();
        syncBuildScene();
      });
    });

    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-pick-template]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = STARTER_TEMPLATES.find((x) => x.id === btn.dataset.pickTemplate);
        if (!tpl) return;
        sandboxTitle = tpl.name;
        buildHistory = new BuildHistoryManager({ components: tpl.components, wires: tpl.wires });
        buildRunResult = null;
        selectedPinRef = null;
        shareUrlValue = '';
        shareStatusMsg = `Loaded template: ${tpl.name}`;
        renderBuildPanel();
        syncBuildScene();
      });
    });

    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-pin-ref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleBuildPinSelect(btn.dataset.pinRef as PinRef);
      });
    });

    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-rm-wire]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.rmWire;
        if (id) {
          buildHistory.removeWire(id);
          buildRunResult = null;
          syncBuildScene();
          renderBuildPanel();
        }
      });
    });

    document.getElementById('btn-build-run')?.addEventListener('click', () => {
      buildRunResult = buildHistory.evaluate();
      syncBuildScene();
      renderBuildPanel();
      announce(
        buildRunResult.valid && buildRunResult.faults.length === 0
          ? `Circuit running at ${buildRunResult.totalCurrentMa.toFixed(1)} mA`
          : buildRunResult.issues[0]?.message ?? 'Circuit validation failed'
      );
    });

    document.getElementById('btn-build-undo')?.addEventListener('click', () => {
      buildHistory.undo();
      buildRunResult = null;
      syncBuildScene();
      renderBuildPanel();
    });

    document.getElementById('btn-build-redo')?.addEventListener('click', () => {
      buildHistory.redo();
      buildRunResult = null;
      syncBuildScene();
      renderBuildPanel();
    });

    document.getElementById('btn-build-reset')?.addEventListener('click', () => {
      buildHistory.reset();
      buildRunResult = null;
      selectedPinRef = null;
      syncBuildScene();
      renderBuildPanel();
    });

    document.getElementById('btn-build-clear-wires')?.addEventListener('click', () => {
      const current = buildHistory.getSnapshot();
      buildHistory.commit({ components: current.components, wires: [] });
      buildRunResult = null;
      syncBuildScene();
      renderBuildPanel();
    });

    document.getElementById('btn-build-share')?.addEventListener('click', () => {
      const current = buildHistory.getSnapshot();
      shareUrlValue = buildSandboxShareUrl(window.location.origin, {
        v: 1,
        name: sandboxTitle,
        components: current.components.map((c) => ({ id: c.id, type: c.type, label: c.label, params: c.params })),
        wires: current.wires
      });
      shareStatusMsg = 'Compressed share URL generated — copy and open it in any tab to restore this exact circuit!';
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareUrlValue).catch(() => {});
      }
      renderBuildPanel();
      announce(shareStatusMsg);
    });
  }

  function renderComponentsPage(): void {
    const filtered = filterCatalog(catalogQuery, catalogCategory);
    const activeComp = selectedCatalogId ? getCatalogComponentById(selectedCatalogId) : null;
    const categories = ['ALL', 'Power', 'Passive', 'Optoelectronics', 'Switch', 'Sensor', 'Actuator'];

    pageOverlay.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <p style="margin:0;font-size:13px;">
          ${
            activeComp
              ? `Active 3D Preview: <strong>${activeComp.name}</strong> — <em>${activeComp.analogy}</em>`
              : `Browse all ${COMPONENT_CATALOG.length} electronic parts below — click any card or table row to launch its interactive 3D preview.`
          }
        </p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="btn-comp-cards" class="btn ${componentsViewMode === 'cards' ? 'btn-primary' : ''}">🗂 Cards (${filtered.length})</button>
          <button type="button" id="btn-comp-compare" class="btn ${componentsViewMode === 'compare' ? 'btn-primary' : ''}">📊 Compare Table</button>
          ${activeComp ? `<button type="button" id="btn-close-comp-preview" class="btn">✕ Close 3D Preview</button>` : ''}
          ${activeComp ? `<button type="button" id="btn-open-comp-lesson" class="btn">📘 Related Lesson →</button>` : ''}
        </div>
      </div>

      <div class="catalog-controls">
        <label class="sr-only" for="input-comp-search">Search components</label>
        <input
          id="input-comp-search"
          class="search-input"
          type="search"
          placeholder="Search by name, symbol (LED, R, BAT), or use..."
          value="${catalogQuery}"
        />
        <label class="sr-only" for="select-comp-cat">Filter by category</label>
        <select id="select-comp-cat" class="btn" aria-label="Filter by category">
          ${categories
            .map((cat) => `<option value="${cat}" ${cat === catalogCategory ? 'selected' : ''}>${cat}</option>`)
            .join('')}
        </select>
      </div>

      ${
        componentsViewMode === 'cards'
          ? `<div class="catalog-grid">
              ${
                filtered.length === 0
                  ? `<p>No components match "${catalogQuery}".</p>`
                  : filtered
                      .map(
                        (comp) => `
                          <button type="button" class="catalog-card" data-preview-comp="${comp.id}" aria-pressed="${comp.id === selectedCatalogId}">
                            <div class="catalog-card-head">
                              <strong>${comp.name}</strong>
                              <code>${comp.symbol}</code>
                            </div>
                            <span style="font-size:11.5px;color:var(--accent);font-weight:700;">${comp.category} · ${comp.voltageRating}</span>
                            <span style="color:var(--text-secondary);">${comp.typicalUse}</span>
                            <span style="font-family:var(--font-mono);font-size:11px;">${comp.keySpec}</span>
                          </button>
                        `
                      )
                      .join('')
              }
            </div>`
          : `<div class="compare-table-wrap">
              <table class="compare-table" aria-label="Component Specifications Comparison">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Symbol</th>
                    <th>Category</th>
                    <th>Voltage / Rating</th>
                    <th>Key Spec</th>
                    <th>Package</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map(
                      (comp) => `
                        <tr class="${comp.id === selectedCatalogId ? 'active-row' : ''}" data-compare-row="${comp.id}" tabindex="0">
                          <td><strong>${comp.name}</strong></td>
                          <td><code>${comp.symbol}</code></td>
                          <td>${comp.category}</td>
                          <td><code>${comp.voltageRating}</code></td>
                          <td><code>${comp.keySpec}</code></td>
                          <td>${comp.packageType}</td>
                          <td><button type="button" class="btn btn-primary" data-compare-open="${comp.id}">Load 3D &amp; Lesson</button></td>
                        </tr>
                      `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    `;

    document.getElementById('btn-comp-cards')?.addEventListener('click', () => {
      componentsViewMode = 'cards';
      renderComponentsPage();
    });

    document.getElementById('btn-comp-compare')?.addEventListener('click', () => {
      componentsViewMode = 'compare';
      renderComponentsPage();
    });

    document.getElementById('btn-open-comp-lesson')?.addEventListener('click', () => {
      if (activeComp) navigate({ page: 'lesson', lessonSlug: activeComp.lessonSlug, section: 'parts' });
    });

    document.getElementById('btn-close-comp-preview')?.addEventListener('click', () => {
      selectedCatalogId = null;
      renderAll();
    });

    const searchInput = document.getElementById('input-comp-search') as HTMLInputElement | null;
    searchInput?.addEventListener('input', () => {
      catalogQuery = searchInput.value;
      const pos = searchInput.selectionStart ?? catalogQuery.length;
      renderComponentsPage();
      const restored = document.getElementById('input-comp-search') as HTMLInputElement | null;
      restored?.focus();
      restored?.setSelectionRange(pos, pos);
    });

    document.getElementById('select-comp-cat')?.addEventListener('change', (e) => {
      catalogCategory = (e.target as HTMLSelectElement).value;
      renderComponentsPage();
    });

    const selectPreview = (compId: string, alsoSwitchLesson = false): void => {
      selectedCatalogId = compId;
      const comp = getCatalogComponentById(compId);
      state.progress.lastLessonSlug = comp.lessonSlug;
      saveState(state);
      syncLayoutAndCameraFraming();
      syncSceneForRoute();
      announce(`Loaded ${comp.name} on the 3D stage.`);
      if (alsoSwitchLesson) {
        navigate({ page: 'lesson', lessonSlug: comp.lessonSlug, section: 'parts' });
      } else {
        renderComponentsPage();
      }
    };

    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-preview-comp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.previewComp) selectPreview(btn.dataset.previewComp, false);
      });
    });

    pageOverlay.querySelectorAll<HTMLTableRowElement>('[data-compare-row]').forEach((row) => {
      const id = row.dataset.compareRow;
      if (!id) return;
      row.addEventListener('click', () => selectPreview(id, false));
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectPreview(id, false);
        }
      });
    });

    pageOverlay.querySelectorAll<HTMLButtonElement>('[data-compare-open]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btn.dataset.compareOpen) selectPreview(btn.dataset.compareOpen, true);
      });
    });
  }

  function renderReferencePage(): void {
    pageOverlay.innerHTML = `
      <div class="reference-grid">
        <section class="reference-card">
          <h2>⌨ Keyboard Shortcuts</h2>
          <ul>
            <li><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or <kbd>Arrow Keys</kbd> — Pan 3D camera</li>
            <li><kbd>Q</kbd> / <kbd>E</kbd> — Rotate camera around workbench</li>
            <li><kbd>+</kbd> / <kbd>-</kbd> — Zoom camera in / out</li>
            <li><kbd>R</kbd> — Reset camera to center</li>
            <li><kbd>Tab</kbd> / <kbd>Enter</kbd> / <kbd>Space</kbd> — Navigate tabs, switches, pins, quiz, and assembly tray</li>
          </ul>
        </section>

        <section class="reference-card">
          <h2>🖱 Mouse &amp; Touch Gestures</h2>
          <ul>
            <li><strong>Left-drag / 1-finger drag</strong> — Pan across the workbench</li>
            <li><strong>Right-drag / Shift + drag</strong> — Orbit 3D camera 360°</li>
            <li><strong>Scroll wheel / 2-finger pinch</strong> — Zoom smoothly</li>
            <li><strong>Click 3D pin → click 2nd pin</strong> — Place jumper wire (Build Mode)</li>
            <li><strong>Drag tray part → 3D footprint</strong> — Snap part onto board (Assemble Mode)</li>
          </ul>
        </section>

        <section class="reference-card">
          <h2>📐 Quick Electronics Formulas</h2>
          <ul>
            <li><code>V = I × R</code> — Ohm’s Law (Volts = Amps × Ohms)</li>
            <li><code>P = V × I</code> — Power (Watts = Volts × Amps)</li>
            <li><code>R = (Vs − Vf) / I</code> — Safe LED series resistor</li>
            <li><code>Vout = Vin × R₂ / (R₁ + R₂)</code> — Voltage Divider</li>
            <li><code>τ = R × C</code> — Capacitor RC time constant (seconds)</li>
          </ul>
        </section>
      </div>
    `;
  }

  function syncDocumentHead(): void {
    const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (route.page === 'lesson') {
      const lesson = getLessonBySlug(route.lessonSlug) ?? LESSONS[0];
      const title = `${lesson.order}. ${t(lesson.titleKey)}`;
      document.title = `${t(lesson.titleKey)} — Elenic 3D`;
      overlayMiniTitle.textContent = title;
      if (metaDesc) metaDesc.content = `${t(lesson.hookKey)} ${t(lesson.analogyKey)}`;
    } else if (route.page === 'sandbox') {
      document.title = `Free Build Workbench — Elenic 3D`;
      overlayMiniTitle.textContent = `Free Build Workbench`;
    } else if (route.page === 'components') {
      document.title = `Components & Compare Specs — Elenic 3D`;
      overlayMiniTitle.textContent = `Components & Compare Specs`;
    } else if (route.page === 'reference') {
      document.title = `Controls & Reference — Elenic 3D`;
      overlayMiniTitle.textContent = t('reference.heading');
    } else if (route.page === 'settings') {
      document.title = `Settings — Elenic 3D`;
      overlayMiniTitle.textContent = t('settings.heading');
    } else if (route.page === 'not-found') {
      document.title = `404 Page Not Found — Elenic 3D`;
      overlayMiniTitle.textContent = `404 — Circuit Not Found`;
    } else {
      document.title = `Elenic — Interactive 3D Electronics Learning Workbench`;
      overlayMiniTitle.textContent = t('home.heading');
    }
  }

  function renderOverlay(): void {
    syncDocumentHead();
    if (route.page === 'lesson') {
      renderLessonPanel();
    } else if (route.page === 'sandbox') {
      renderBuildPanel();
    } else if (route.page === 'settings') {
      renderSettingsPage();
    } else if (route.page === 'components') {
      renderComponentsPage();
    } else if (route.page === 'reference') {
      renderReferencePage();
    } else if (route.page === 'not-found') {
      pageOverlay.innerHTML = `
        <h1>404 — Circuit Not Found</h1>
        <p>Looks like this wire leads to an open pin! The page <code>${window.location.pathname}</code> does not exist.</p>
        <div class="lesson-actions">
          <button type="button" id="btn-404-home" class="btn btn-primary">← Back to Home</button>
          <button type="button" id="btn-404-lesson" class="btn">Start Lesson 1</button>
          <button type="button" id="btn-404-sandbox" class="btn">Open Free Build Workbench</button>
        </div>
      `;
      document.getElementById('btn-404-home')?.addEventListener('click', () =>
        navigate({ page: 'home', lessonSlug: route.lessonSlug, section: 'overview' })
      );
      document.getElementById('btn-404-lesson')?.addEventListener('click', () =>
        navigate({ page: 'lesson', lessonSlug: LESSONS[0].slug, section: 'overview' })
      );
      document.getElementById('btn-404-sandbox')?.addEventListener('click', () =>
        navigate({ page: 'sandbox', lessonSlug: route.lessonSlug, section: 'overview' })
      );
    } else if (route.page === 'home') {
      const doneCount = state.progress.completedLessonIds.length;
      const resumeLesson = getLessonBySlug(state.progress.lastLessonSlug) ?? LESSONS[0];
      pageOverlay.innerHTML = `
        <div class="home-hero">
          <div class="hero-eyebrow"><span class="hero-pulse-dot" aria-hidden="true"></span> LIVE 3D ELECTRONICS WORKBENCH</div>
          <p class="hero-lead">${t('home.body')}</p>

          <div class="hero-cta-row">
            <button type="button" id="btn-start-lesson" class="btn btn-primary hero-cta-main">
              ${doneCount > 0 ? `Continue: ${resumeLesson.order}. ${t(resumeLesson.titleKey)} →` : `${t('home.startCta')} →`}
            </button>
            <button type="button" id="btn-home-sandbox" class="btn">⚡ Free Build Lab</button>
          </div>

          <div class="hero-stats-grid" aria-label="Curriculum Highlights">
            <div class="hero-stat-card">
              <strong>${LESSONS.length}</strong>
              <span>Hands-On Lessons</span>
            </div>
            <div class="hero-stat-card">
              <strong>${COMPONENT_CATALOG.length}</strong>
              <span>3D Parts Library</span>
            </div>
            <div class="hero-stat-card">
              <strong>${doneCount}/${LESSONS.length}</strong>
              <span>Your Progress</span>
            </div>
          </div>

          <div class="hero-quick-grid">
            <button type="button" class="hero-feature-card" data-home-jump="ch1">
              <div class="hero-feature-head"><span class="hero-feature-icon">🔋</span> <strong>Electricity Basics</strong> <span class="hero-arrow">→</span></div>
              <span>Voltage, closed loops, Ohm’s Law &amp; safe LEDs</span>
            </button>
            <button type="button" class="hero-feature-card" data-home-jump="ch4">
              <div class="hero-feature-head"><span class="hero-feature-icon">⚙️</span> <strong>Sensors &amp; Actuators</strong> <span class="hero-arrow">→</span></div>
              <span>LDR night-lights, DC motors, fuses, sonar &amp; servos</span>
            </button>
            <button type="button" class="hero-feature-card" data-home-jump="sandbox">
              <div class="hero-feature-head"><span class="hero-feature-icon">🧪</span> <strong>Sandbox &amp; Code</strong> <span class="hero-arrow">→</span></div>
              <span>Wire custom circuits, guided missions &amp; live JS sketches</span>
            </button>
            <button type="button" class="hero-feature-card" data-home-jump="components">
              <div class="hero-feature-head"><span class="hero-feature-icon">🔍</span> <strong>3D Turntable Specs</strong> <span class="hero-arrow">→</span></div>
              <span>Inspect &amp; compare every procedural component side-by-side</span>
            </button>
          </div>
        </div>
      `;
      document.getElementById('btn-start-lesson')?.addEventListener('click', () => {
        navigate({ page: 'lesson', lessonSlug: resumeLesson.slug, section: 'overview' });
      });
      document.getElementById('btn-home-sandbox')?.addEventListener('click', () => {
        navigate({ page: 'sandbox', lessonSlug: route.lessonSlug, section: 'overview' });
      });
      pageOverlay.querySelectorAll<HTMLButtonElement>('[data-home-jump]').forEach((card) => {
        card.addEventListener('click', () => {
          const target = card.dataset.homeJump;
          if (target === 'ch1') navigate({ page: 'lesson', lessonSlug: 'what-is-voltage', section: 'overview' });
          else if (target === 'ch4') navigate({ page: 'lesson', lessonSlug: 'ldr-light-sensor', section: 'overview' });
          else if (target === 'sandbox') navigate({ page: 'sandbox', lessonSlug: route.lessonSlug, section: 'overview' });
          else if (target === 'components') navigate({ page: 'components', lessonSlug: route.lessonSlug, section: 'overview' });
        });
      });
    }
  }

  function renderAll(): void {
    syncLayoutAndCameraFraming();
    renderChromeLabels();
    renderSidebar();
    syncSceneForRoute();
    syncViewModeVisuals();
    renderOverlay();
  }

  function navigate(next: ParsedRoute, replace = false): void {
    if (next.lessonSlug !== route.lessonSlug || next.page !== route.page) {
      lessonPracticeMode = 'live';
      quizState = null;
      assemblyState = null;
    }
    route = next;
    if (next.page === 'lesson') {
      if (next.lessonSlug !== route.lessonSlug || next.page !== route.page) {
        mobileSnap = 'half';
      }
      state.progress.lastLessonSlug = next.lessonSlug;
      saveState(state);
    }
    pushRoute(next, replace);
    renderAll();
  }

  document.getElementById('brand-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    navigate({ page: 'home', lessonSlug: route.lessonSlug, section: 'overview' });
  });

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPage = (btn.dataset.page as AppPage) ?? 'home';
      navigate({ page: targetPage, lessonSlug: state.progress.lastLessonSlug, section: 'overview' });
    });
  });

  btnSidebar.addEventListener('click', () => {
    sidebarVisible = !sidebarVisible;
    sidebarEl.hidden = !sidebarVisible;
    drawerBackdrop.hidden = !(sidebarVisible && window.innerWidth <= 768);
    btnSidebar.setAttribute('aria-expanded', String(sidebarVisible));
  });

  btnViewToggle.addEventListener('click', () => {
    viewMode = viewMode === '3d' ? 'schematic' : '3d';
    state.settings.viewMode = viewMode;
    saveState(state);
    schZoom = 1;
    schPanX = 0;
    schPanY = 0;
    syncViewModeVisuals();
    renderChromeLabels();
    announce(viewMode === 'schematic' ? t('status.schematicMode') : t('status.stage3dMode'));
  });

  btnResetCam.addEventListener('click', () => {
    stage.resetCamera();
    announce(t('status.cameraReset'));
  });

  selectLang.addEventListener('change', () => {
    state.language = setLocale(selectLang.value);
    saveState(state);
    renderAll();
  });

  btnDismissHint.addEventListener('click', () => {
    controlsHint.hidden = true;
    state.settings.controlsHintDismissed = true;
    saveState(state);
  });

  window.addEventListener('popstate', () => {
    route = parseRoute(window.location.pathname, window.location.hash, LESSON_SLUGS);
    renderAll();
  });

  window.addEventListener('hashchange', () => {
    route = parseRoute(window.location.pathname, window.location.hash, LESSON_SLUGS);
    renderAll();
  });

  renderAll();
  if (webglAvailable) announce(t('status.stageReady'));

  // Register offline PWA Service Worker in production builds
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

bootstrap();
