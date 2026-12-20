// =============================================================================
// Frontend tests — basic smoke test
// =============================================================================

import { describe, it, expect } from 'vitest';

describe('Design tokens', () => {
  it('exports required color tokens', async () => {
    const { colors } = await import('../styles/tokens');
    expect(colors.wineBrown).toBe('#713C42');
    expect(colors.roseRed).toBe('#D95768');
    expect(colors.terracotta).toBe('#E98952');
    expect(colors.bgBase).toBe('#F5E9DC');
    expect(colors.bgSurface).toBe('#FFF9F2');
  });

  it('exports status config for all order statuses', async () => {
    const { statusConfig } = await import('../styles/tokens');
    expect(statusConfig.PENDING).toBeDefined();
    expect(statusConfig.IN_TRANSIT).toBeDefined();
    expect(statusConfig.DELIVERED).toBeDefined();
  });
});
