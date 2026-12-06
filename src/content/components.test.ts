import { describe, it, expect } from 'vitest';
import { COMPONENT_CATALOG, filterCatalog, getCatalogComponentById } from './components.ts';

describe('Component Catalog & Search Filter (src/content/components.ts)', () => {
  it('returns all components when query is empty and category is ALL', () => {
    expect(filterCatalog('', 'ALL')).toHaveLength(COMPONENT_CATALOG.length);
  });

  it('filters by search keyword across name, symbol, and use case', () => {
    const res = filterCatalog('resistor');
    expect(res.some((c) => c.id === 'resistor-axial')).toBe(true);
    expect(res.some((c) => c.id === 'ldr-sensor')).toBe(true);

    const bySymbol = filterCatalog('LED');
    expect(bySymbol.some((c) => c.id === 'led-5mm')).toBe(true);
  });

  it('filters by category and retrieves items safely by id', () => {
    const actuators = filterCatalog('', 'Actuator');
    expect(actuators.every((c) => c.category === 'Actuator')).toBe(true);
    expect(actuators.length).toBeGreaterThanOrEqual(2);

    expect(getCatalogComponentById('dc-motor').symbol).toBe('M');
    expect(getCatalogComponentById('unknown-id').id).toBe(COMPONENT_CATALOG[0].id);
  });
});
