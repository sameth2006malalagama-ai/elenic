// Structured Component Catalog for the Components Page, Searchable Cards & Side-by-Side Compare Table

import type { ComponentType } from '../sim/types.ts';

export interface CatalogComponent {
  id: string;
  simType: ComponentType | 'arduino' | 'esp32' | 'servo' | 'oled';
  name: string;
  symbol: string;
  category: 'Power' | 'Passive' | 'Optoelectronics' | 'Switch' | 'Sensor' | 'Actuator' | 'Controller';
  voltageRating: string;
  keySpec: string;
  packageType: string;
  analogy: string;
  typicalUse: string;
  pins: readonly string[];
  lessonSlug: string;
}

export const COMPONENT_CATALOG: readonly CatalogComponent[] = [
  {
    id: 'battery-9v',
    simType: 'battery',
    name: 'DC Battery Pack (1.5V–12V)',
    symbol: 'BAT',
    category: 'Power',
    voltageRating: '1.5V – 12V DC',
    keySpec: '9.0 V nominal, 0.5 Ω internal',
    packageType: 'Snap Terminal Block',
    analogy: 'A water pump lifting water to a high tank to create pressure.',
    typicalUse: 'Supplies electrical potential difference (voltage) to push current around a loop.',
    pins: ['POS (+)', 'NEG (-)'],
    lessonSlug: 'what-is-voltage'
  },
  {
    id: 'resistor-axial',
    simType: 'resistor',
    name: 'Carbon Film Resistor',
    symbol: 'R',
    category: 'Passive',
    voltageRating: '250V max / 0.25W',
    keySpec: '50 Ω – 10 kΩ (4-band color code)',
    packageType: 'Axial Through-Hole',
    analogy: 'A narrow bottleneck in a garden hose that restricts water flow.',
    typicalUse: 'Limits current to protect LEDs and divides voltage into smaller fractions.',
    pins: ['Lead A', 'Lead B'],
    lessonSlug: 'ohm-sweet-ohm'
  },
  {
    id: 'led-5mm',
    simType: 'led',
    name: '5mm Light Emitting Diode (LED)',
    symbol: 'LED',
    category: 'Optoelectronics',
    voltageRating: '2.0V Vf / 25 mA max',
    keySpec: 'Vf = 2.0 V, If = 20 mA',
    packageType: '5mm Epoxy Dome (T-1 3/4)',
    analogy: 'A glowing one-way turnstile that lights up when pushed forward.',
    typicalUse: 'Emits colored light when forward-biased with a series current-limiting resistor.',
    pins: ['Anode (+)', 'Cathode (-)'],
    lessonSlug: 'what-is-voltage'
  },
  {
    id: 'switch-spst',
    simType: 'switch',
    name: 'Toggle Knife Switch (SPST)',
    symbol: 'SW',
    category: 'Switch',
    voltageRating: '24V DC / 2A',
    keySpec: '0.05 Ω (CLOSED) / ∞ Ω (OPEN)',
    packageType: 'Single-Pole Lever',
    analogy: 'A drawbridge over a river that lets traffic cross only when lowered.',
    typicalUse: 'Mechanically opens or closes a conducting path to start or stop current.',
    pins: ['IN (COM)', 'OUT (NO)'],
    lessonSlug: 'current-flow'
  },
  {
    id: 'fuse-glass',
    simType: 'fuse',
    name: 'Fast-Blow Safety Fuse',
    symbol: 'F',
    category: 'Passive',
    voltageRating: '32V DC',
    keySpec: '50 mA – 500 mA trip threshold',
    packageType: '5×20mm Glass Cartridge',
    analogy: 'A weak safety bridge link that snaps intentionally to save the road.',
    typicalUse: 'Melts open during a short circuit or overload to protect the battery and loads.',
    pins: ['Lead A', 'Lead B'],
    lessonSlug: 'ohm-sweet-ohm'
  },
  {
    id: 'capacitor-elec',
    simType: 'capacitor',
    name: 'Electrolytic Capacitor',
    symbol: 'C',
    category: 'Passive',
    voltageRating: '16V DC',
    keySpec: '100 µF – 2200 µF',
    packageType: 'Radial Can',
    analogy: 'A temporary water tower that keeps flowing briefly when the pump stops.',
    typicalUse: 'Stores energy in an electric field for RC timing delays and voltage smoothing.',
    pins: ['POS (+)', 'NEG (-)'],
    lessonSlug: 'what-is-voltage'
  },
  {
    id: 'ldr-sensor',
    simType: 'ldr',
    name: 'Photoresistor (LDR)',
    symbol: 'LDR',
    category: 'Sensor',
    voltageRating: '150V max',
    keySpec: '200 Ω (Bright) – 15 kΩ (Dark)',
    packageType: 'CdS Serpentine Disc',
    analogy: 'A solar-activated highway that opens extra lanes when sunlight hits it.',
    typicalUse: 'Senses ambient light levels for automatic night-lights and laser tripwires.',
    pins: ['Lead A', 'Lead B'],
    lessonSlug: 'ohm-sweet-ohm'
  },
  {
    id: 'dc-motor',
    simType: 'motor',
    name: 'Brushed DC Hobby Motor',
    symbol: 'M',
    category: 'Actuator',
    voltageRating: '3V – 9V DC',
    keySpec: '0 – 2600 RPM (reversible)',
    packageType: '130 Cylindrical Can + Fan',
    analogy: 'A waterwheel spun clockwise or backward depending on current direction.',
    typicalUse: 'Converts DC electrical current into continuous rotary mechanical motion.',
    pins: ['Motor (+)', 'Motor (-)'],
    lessonSlug: 'current-flow'
  },
  {
    id: 'piezo-buzzer',
    simType: 'buzzer',
    name: 'Piezo Acoustic Buzzer',
    symbol: 'BZ',
    category: 'Actuator',
    voltageRating: '3V – 12V Peak',
    keySpec: '220 Hz – 2.5 kHz',
    packageType: '12mm Cylindrical Drum',
    analogy: 'A tiny drumhead tapped hundreds of times per second by electrical pulses.',
    typicalUse: 'Produces audible tones, beeps, and alarm sirens.',
    pins: ['POS (+)', 'NEG (-)'],
    lessonSlug: 'current-flow'
  },
  {
    id: 'potentiometer-10k',
    simType: 'potentiometer',
    name: '10 kΩ Rotary Potentiometer',
    symbol: 'POT',
    category: 'Passive',
    voltageRating: '24V DC / 0.2W',
    keySpec: '0 Ω – 10 kΩ linear taper',
    packageType: 'Panel-Mount Knob + 3 Lugs',
    analogy: 'A smooth faucet dial that blends pressure anywhere from trickle to full flow.',
    typicalUse: 'Continuously adjusts LED brightness, audio volume, or reference voltage.',
    pins: ['CCW', 'Wiper', 'CW'],
    lessonSlug: 'voltage-divider-dimmer'
  },
  {
    id: 'transistor-npn',
    simType: 'resistor',
    name: 'NPN Transistor (2N2222)',
    symbol: 'Q',
    category: 'Switch',
    voltageRating: '40V Vce / 600 mA',
    keySpec: 'β (hFE) ≈ 100 – 300 gain',
    packageType: 'TO-92 D-Profile Epoxy',
    analogy: 'A heavy hydraulic valve opened effortlessly by a tiny control lever.',
    typicalUse: 'Lets a tiny signal current switch or amplify a much larger load current.',
    pins: ['Emitter (E)', 'Base (B)', 'Collector (C)'],
    lessonSlug: 'transistor-switch'
  }
];

export function filterCatalog(
  query: string,
  category: string = 'ALL'
): CatalogComponent[] {
  const q = query.trim().toLowerCase();
  return COMPONENT_CATALOG.filter((item) => {
    const matchesCat = category === 'ALL' || item.category === category;
    if (!matchesCat) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.symbol.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.keySpec.toLowerCase().includes(q) ||
      item.typicalUse.toLowerCase().includes(q)
    );
  });
}

export function getCatalogComponentById(id: string): CatalogComponent {
  return COMPONENT_CATALOG.find((c) => c.id === id) ?? COMPONENT_CATALOG[0];
}
