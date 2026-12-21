// =============================================================================
// Frontend tests — basic smoke test
// =============================================================================

import { describe, it, expect } from 'vitest';

describe('Design tokens', () => {
  it('exports required color tokens', async () => {
    const { colors } = await import('../styles/tokens');
    expect(colors.cherry).toBe('#AD343E');
    expect(colors.iron).toBe('#474747');
    expect(colors.gold).toBe('#F2AF29');
    expect(colors.noir).toBe('#000000');
    expect(colors.eggshell).toBe('#E0E0CE');
  });

  it('exports status config for all order statuses', async () => {
    const { statusConfig } = await import('../styles/tokens');
    expect(statusConfig.PENDING).toBeDefined();
    expect(statusConfig.IN_TRANSIT).toBeDefined();
    expect(statusConfig.DELIVERED).toBeDefined();
  });
});
