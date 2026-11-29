// =============================================================================
// Frontend tests — basic smoke test
// =============================================================================

import { describe, it, expect } from 'vitest';

describe('Design tokens', () => {
  it('exports required color tokens', async () => {
    const { colors } = await import('../styles/tokens');
    expect(colors.wineBrown).toBe('#713C42');
    expect(colors.roseRed).toBe('#D95F76');
    expect(colors.terracotta).toBe('#E98952');
    expect(colors.bgBase).toBe('#F3E5D5');
    expect(colors.bgSurface).toBe('#FFF9F3');
  });

  it('exports status config for all order statuses', async () => {
    const { statusConfig } = await import('../styles/tokens');
    expect(statusConfig.PENDING).toBeDefined();
    expect(statusConfig.IN_TRANSIT).toBeDefined();
    expect(statusConfig.DELIVERED).toBeDefined();
  });
});
