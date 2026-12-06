// Rule 7 & Step 10 SEO Prerenderer:
// - Emits unique <title>, <meta description>, Open Graph tags, JSON-LD Course/LearningResource structured data,
//   and real server-visible HTML text for EVERY lesson slug and top-level page.
// - Generates dist/sitemap.xml, dist/robots.txt, and dist/404.html.

import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = 'https://elenic.vercel.app';
const distDir = path.resolve(process.cwd(), 'dist');
const indexPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error('dist/index.html not found; run vite build first.');
  process.exit(1);
}

const template = fs.readFileSync(indexPath, 'utf-8');

const ROUTES = [
  {
    slug: '',
    title: 'Elenic — Free Interactive 3D Electronics Learning Workbench',
    description:
      'Learn electronics by doing in interactive 3D. Manipulate procedural circuits, wire components, run live simulations, and watch electricity flow.',
    heading: 'Elenic — Interactive 3D Electronics Learning Workbench',
    body: 'Learn electronics by doing across hands-on interactive 3D chapters: Electricity Basics, Passive Components, Active & Logic Circuits, Sensors & Actuators, Capstone Projects, Arduino Uno & Robotics, and ESP32 Wi-Fi & IoT.'
  },
  {
    slug: 'what-is-voltage',
    title: 'What Is Voltage? (Electrical Pressure) — Elenic 3D',
    description: 'Voltage is the invisible electrical pressure waiting to push charges through a circuit. Try the live 3D battery voltage slider.',
    heading: '1. What Is Voltage? (Electrical Pressure)',
    body: 'Picture a water tank raised high on stilts: the higher the tank, the harder gravity pushes water through the pipe. A battery is that pump, and Volts (V) measure its push.'
  },
  {
    slug: 'current-flow',
    title: 'Current & The Closed Loop — Elenic 3D',
    description: 'Electricity never flows unless charges have an unbroken circular path all the way back home. Flip the 3D knife switch to see live current.',
    heading: '2. Current & The Closed Loop',
    body: 'Think of a bicycle chain wrapped around two gears: the moment one link opens, the entire chain freezes everywhere at once. Current (mA) is the speed of that moving chain.'
  },
  {
    slug: 'ohm-sweet-ohm',
    title: 'Ohm’s Law: Push, Resistance & Overload — Elenic 3D',
    description: 'Three numbers rule every circuit: Voltage pushes, Resistance holds back, and Current is the result. Experiment safely with LED overload.',
    heading: '3. Ohm’s Law: Push, Resistance & Overload',
    body: 'Imagine squeezing toothpaste through nozzles of different widths. Voltage is how hard you squeeze, Resistance (Ohms) is how narrow the nozzle is, and Current is how fast the paste shoots out.'
  },
  {
    slug: 'protecting-the-led',
    title: 'Saving the LED: Series Resistors — Elenic 3D',
    description: 'Learn why every LED needs a calculated series resistor to prevent overcurrent burnout.',
    heading: '4. Saving the LED: Series Resistors',
    body: 'Once an LED turns on, it has almost zero internal resistance—without a bodyguard resistor, it gulps current until it smokes!'
  },
  {
    slug: 'capacitor-water-tower',
    title: 'Capacitors: The Temporary Water Tower — Elenic 3D',
    description: 'Explore how capacitors store charge in an electric field and smooth sudden voltage drops.',
    heading: '5. Capacitors: The Temporary Water Tower',
    body: 'Like a city water tower that fills while the pump runs and keeps faucets flowing gently even if the pump pauses.'
  },
  {
    slug: 'voltage-dividers',
    title: 'Ch 2 Capstone: Voltage Divider Dimmer — Elenic 3D',
    description: 'Turn a rotary 3D potentiometer dial to slice supply voltage and smoothly dim an LED.',
    heading: '6. Ch 2 Capstone: Voltage Divider Dimmer',
    body: 'A potentiometer is an adjustable voltage divider—ideal for volume knobs, dimmers, and analog sensor tuning.'
  },
  {
    slug: 'transistor-switch',
    title: 'The Transistor: Electronic Switch & Amplifier — Elenic 3D',
    description: 'Use a tiny Base current to switch a much larger Collector-to-Emitter load electronically.',
    heading: '7. The Transistor: Electronic Switch & Amplifier',
    body: 'Like power steering in a heavy truck: a gentle fingertip nudge on the valve turns massive front wheels effortlessly.'
  },
  {
    slug: 'logic-gates-101',
    title: 'Switch Logic: Series AND Gate — Elenic 3D',
    description: 'Wire two switches in series to build a binary AND gate on the 3D workbench.',
    heading: '8. Switch Logic: Series AND Gate',
    body: 'Like a bank vault that opens only when BOTH the manager key (A) AND the guard key (B) are turned together.'
  },
  {
    slug: 'pwm-and-timers',
    title: 'Ch 3 Capstone: PWM & Timer Dimming — Elenic 3D',
    description: 'Control LED brightness efficiently using Pulse Width Modulation (Duty Cycle).',
    heading: '9. Ch 3 Capstone: PWM & Timer Dimming',
    body: 'Digital chips only know FULL ON or FULL OFF—so they blink rapidly and vary the ON-time percentage (Duty Cycle) to control average power.'
  },
  {
    slug: 'ldr-light-sensor',
    title: 'Light Sensor: The Photoresistor (LDR) — Elenic 3D',
    description: 'Discover how a photoresistor changes resistance with ambient light to control LED current.',
    heading: '10. Light Sensor: The Photoresistor (LDR)',
    body: 'Shining light on an LDR lowers its resistance and opens the path for current to flow.'
  },
  {
    slug: 'dc-motor-speed',
    title: 'Motion: Spinning a Brushed DC Motor — Elenic 3D',
    description: 'Control the speed of a 3D brushed DC hobby motor by adjusting supply voltage.',
    heading: '11. Motion: Spinning a Brushed DC Motor',
    body: 'Higher supply voltage pushes more current through motor coils, spinning the fan rotor proportionally faster.'
  },
  {
    slug: 'motor-polarity-reverse',
    title: 'Reversing Direction: Motor Polarity — Elenic 3D',
    description: 'Swap positive and negative polarity to reverse a DC motor’s spin direction.',
    heading: '12. Reversing Direction: Motor Polarity',
    body: 'Reversing current direction flips the magnetic force inside a DC motor so the shaft spins backward.'
  },
  {
    slug: 'piezo-buzzer-tones',
    title: 'Sound: The Piezo Acoustic Buzzer — Elenic 3D',
    description: 'Power a 3D piezo acoustic buzzer and learn how electrical pulses create sound waves.',
    heading: '13. Sound: The Piezo Acoustic Buzzer',
    body: 'Piezoelectric crystals flex rapidly when energized, tapping the air to emit clear tones and alerts.'
  },
  {
    slug: 'motor-overload-fuse',
    title: 'Overload Safety: Blowing a Glass Fuse — Elenic 3D',
    description: 'Test a fast-blow glass safety fuse during an over-current fault and learn how fuses protect circuits.',
    heading: '14. Overload Safety: Blowing a Glass Fuse',
    body: 'A sacrificial glass fuse melts open when current exceeds its rating, protecting batteries and motors from damage.'
  },
  {
    slug: 'dark-activated-nightlight',
    title: 'Automatic Night-Light (Dark Sensor) — Elenic 3D',
    description: 'Pair an LDR with an NPN transistor to switch a warm night-light LED on automatically in the dark.',
    heading: '15. Automatic Night-Light (Dark Sensor)',
    body: 'As ambient light falls, the LDR divider drives the transistor ON to illuminate the warm night-light automatically.'
  },
  {
    slug: 'ultrasonic-distance-alert',
    title: 'Proximity Sensing: Ultrasonic Alert — Elenic 3D',
    description: 'Move an obstacle toward an ultrasonic sensor to trigger an automatic proximity LED and buzzer alert.',
    heading: '16. Proximity Sensing: Ultrasonic Alert',
    body: 'Ultrasonic sensors measure sound echo timing to detect nearby obstacles and activate warning indicators.'
  },
  {
    slug: 'smart-sensor-gate',
    title: 'Ch 4 Capstone: Smart Servo Barrier Gate — Elenic 3D',
    description: 'Operate an interactive 3D servo barrier gate with precision angle control and status lighting.',
    heading: '17. Ch 4 Capstone: Smart Servo Barrier Gate',
    body: 'Combine power switches, status LEDs, and a geared servo actuator to swing a barrier gate cleanly to exact angles.'
  },
  {
    slug: 'sandbox',
    title: 'Free Build 3D Workbench & Code Editor — Elenic',
    description: 'Wire custom circuits, test starter templates, share circuits via compressed URL, and run sandboxed Web Worker code.',
    heading: 'Free Build 3D Workbench & Sandboxed Code Editor',
    body: 'Build circuits freely, validate wiring with friendly error messages, share compressed URLs with no backend, and test sketches in an infinite-loop-safe Web Worker.'
  },
  {
    slug: 'components',
    title: 'Interactive 3D Components & Compare Specs — Elenic',
    description: 'Search electronic components, inspect procedural 3D models on a turntable, and compare ratings side by side.',
    heading: 'Components Library & Side-by-Side Spec Comparison',
    body: 'Compare batteries, resistors, LEDs, switches, fuses, capacitors, LDR sensors, DC motors, and piezo buzzers.'
  },
  {
    slug: 'reference',
    title: 'Controls, Keyboard Shortcuts & Formulas — Elenic',
    description: 'Complete keyboard navigation, mouse/touch 3D controls, and beginner electronics formulas.',
    heading: 'Keyboard Shortcuts, Touch Controls & Quick Formulas',
    body: 'Pan with WASD, rotate with Q/E, zoom with +/- or pinch, reset with R, and navigate every lesson by keyboard.'
  },
  {
    slug: 'settings',
    title: 'Workbench Settings & Progress Backup — Elenic',
    description: 'Switch between English, Sinhala, and Tamil, toggle Reduced Motion and Low-Power Mode, or export/import progress JSON.',
    heading: 'Workbench Settings',
    body: 'Configure language, accessibility, low-power rendering, and local JSON progress backups.'
  }
];

function renderRouteHtml(route) {
  const canonical = route.slug ? `${SITE_URL}/${route.slug}` : `${SITE_URL}/`;
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': route.slug && !['sandbox', 'components', 'reference', 'settings'].includes(route.slug) ? 'LearningResource' : 'Course',
    name: route.title,
    description: route.description,
    url: canonical,
    isAccessibleForFree: true,
    inLanguage: ['en', 'si', 'ta'],
    provider: { '@type': 'Organization', name: 'Elenic' }
  });

  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${route.title}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${route.description}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${route.title}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${route.description}" />`)
    .replace(
      '</head>',
      `  <link rel="canonical" href="${canonical}" />\n  <script type="application/ld+json">${jsonLd}</script>\n</head>`
    );

  const seoBlock = `
<article class="seo-prerendered" aria-label="${route.heading}">
  <h1>${route.heading}</h1>
  <p>${route.body}</p>
</article>`;

  return html.replace('<!--PRERENDER_OUTLET-->', seoBlock);
}

for (const route of ROUTES) {
  const html = renderRouteHtml(route);
  if (!route.slug) {
    fs.writeFileSync(indexPath, html, 'utf-8');
  } else {
    const dir = path.join(distDir, route.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf-8');
  }
}

// Emit static 404.html for Vercel
const notFoundHtml = renderRouteHtml({
  slug: '404',
  title: '404 Circuit Not Found — Elenic 3D',
  description: 'This page could not be found on Elenic 3D Workbench.',
  heading: '404 — Circuit Not Found',
  body: 'This link points to an open pin. Return to the Elenic home page or launch Lesson 1.'
});
fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml, 'utf-8');

// Emit sitemap.xml & robots.txt
const sitemapEntries = ROUTES.map((r) => {
  const loc = r.slug ? `${SITE_URL}/${r.slug}` : `${SITE_URL}/`;
  return `  <url><loc>${loc}</loc><changefreq>weekly</changefreq><priority>${r.slug ? '0.8' : '1.0'}</priority></url>`;
}).join('\n');

fs.writeFileSync(
  path.join(distDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`,
  'utf-8'
);

fs.writeFileSync(
  path.join(distDir, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`,
  'utf-8'
);

console.log(`[prerender] Generated ${ROUTES.length} SEO routes + 404.html + sitemap.xml + robots.txt`);
