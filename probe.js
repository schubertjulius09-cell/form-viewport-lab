const find = selector => document.querySelector(selector);
const measure = find('.measure');
const inset = measure.appendChild(document.createElement('b'));
const units = ['vh', 'dvh', 'svh', 'lvh'].map(unit => {
  const element = measure.appendChild(document.createElement('i'));
  element.style.height = `100${unit}`;
  return { unit, element };
});
const mode = window.matchMedia('(display-mode: standalone)');
const viewport = window.visualViewport;
const output = find('#report');
const status = find('#status');
const frames = [];
let capture = false;
let scheduled = 0;
let started = 0;

const rounded = value => Math.round(value * 10) / 10;
const rectangle = element => {
  const { top, bottom, height, width } = element.getBoundingClientRect();
  return { top: rounded(top), bottom: rounded(bottom), height: rounded(height), width: rounded(width) };
};
const meta = name => find(`meta[name="${name}"]`)?.content ?? null;

function measureViewport(reason) {
  const root = document.documentElement;
  const computedInset = getComputedStyle(inset);
  const middle = root.clientWidth / 2;
  return {
    reason,
    ms: rounded(performance.now() - started),
    visibility: document.visibilityState,
    screen: { width: screen.width, height: screen.height, devicePixelRatio },
    layout: { width: root.clientWidth, height: root.clientHeight, innerHeight },
    visual: viewport ? {
      width: rounded(viewport.width), height: rounded(viewport.height),
      offsetTop: rounded(viewport.offsetTop), scale: viewport.scale,
    } : null,
    safeArea: { top: parseFloat(computedInset.paddingTop), bottom: parseFloat(computedInset.paddingBottom) },
    units: Object.fromEntries(units.map(({ unit, element }) => [
      unit, CSS.supports('height', `100${unit}`) ? rectangle(element).height : null,
    ])),
    fixed: rectangle(find('.fixed-area')),
    shell: rectangle(find('.shell')),
    scroll: rectangle(find('.scroll')),
    dock: rectangle(find('.dock')),
    dockOffset: parseFloat(getComputedStyle(find('.dock')).marginBottom),
    contentPadding: parseFloat(getComputedStyle(find('.content')).paddingBottom),
    keyboardFieldFocused: document.activeElement === find('#keyboard'),
    hitTest: {
      lastLayoutRow: Boolean(document.elementFromPoint(middle, root.clientHeight - 1)),
      firstRowOutside: Boolean(document.elementFromPoint(middle, root.clientHeight)),
    },
  };
}

function append(reason) {
  if (!capture || frames.length >= 200) return;
  frames.push(measureViewport(reason));
  status.textContent = `Recording · ${frames.length} snapshots`;
}

function schedule(reason) {
  if (!capture || scheduled) return;
  scheduled = requestAnimationFrame(() => {
    scheduled = 0;
    append(reason);
  });
}

function report() {
  return JSON.stringify({
    schema: 1,
    experiment: document.body.dataset.experiment,
    mode: { standaloneMedia: mode.matches, navigatorStandalone: navigator.standalone ?? null },
    metadata: { viewport: meta('viewport'), statusBar: meta('apple-mobile-web-app-status-bar-style') },
    snapshots: frames,
  }, null, 2);
}

find('#start').addEventListener('click', () => {
  if (capture) return;
  frames.length = 0;
  started = performance.now();
  capture = true;
  output.value = '';
  append('start');
});
find('#checkpoint').addEventListener('click', () => {
  if (capture) append('checkpoint');
  else status.textContent = 'Start recording to add a checkpoint.';
});
find('#save').addEventListener('click', async () => {
  if (!capture) return;
  if (scheduled) cancelAnimationFrame(scheduled);
  scheduled = 0;
  append('finish');
  capture = false;
  output.value = report();
  output.hidden = false;
  try {
    await navigator.clipboard.writeText(output.value);
    status.textContent = 'Copied. Paste the report in the chat.';
  } catch {
    status.textContent = 'Touch and hold the report below, then select all and copy.';
  }
});

find('#display-mode').textContent = mode.matches || navigator.standalone === true
  ? 'Home Screen web app' : 'Browser tab · open the installed Lab icon for the standalone test';
for (const event of ['resize', 'pageshow']) window.addEventListener(event, () => schedule(event));
for (const event of ['resize', 'scroll']) viewport?.addEventListener(event, () => schedule(`visual-${event}`));
for (const event of ['focusin', 'focusout', 'visibilitychange']) {
  document.addEventListener(event, () => schedule(event));
}
