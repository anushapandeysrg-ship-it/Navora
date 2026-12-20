import { describe, it, expect, vi } from 'vitest';

vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/test');
vi.stubEnv('JWT_SECRET', 'test-secret-that-is-at-least-32-characters-long');

const { pointAlong, distanceKm } = await import('../src/utils/geo.js');
const { rankCandidates } = await import('../src/services/matching.js');
const { progressOf } = await import('../src/services/fleetService.js');

const base = { vehicleId: 'v', plateNumber: 'KA', totalDeliveries: 100, onTimeDeliveries: 90, capacityKg: 100 };

describe('geometry', () => {
  it('finds the midpoint of a path and clamps the ends', () => {
    const path: [number, number][] = [[77.6, 12.9], [77.6, 13.0]];
    expect(pointAlong(path, 0.5)[1]).toBeCloseTo(12.95, 5);
    expect(pointAlong(path, 2)).toEqual([77.6, 13.0]);
    expect(distanceKm(path[0]!, path[1]!)).toBeCloseTo(11.1, 1);
  });
});

describe('driver matching', () => {
  it('prefers the nearer driver and drops vehicles that cannot carry the load', () => {
    const ranked = rankCandidates(
      [
        { ...base, driverId: 'far', name: 'Far', position: [77.7, 12.97] },
        { ...base, driverId: 'near', name: 'Near', position: [77.6, 12.97] },
        { ...base, driverId: 'small', name: 'Small', position: [77.6, 12.97], capacityKg: 5 },
      ],
      [77.6, 12.97],
      50
    );
    expect(ranked.map((c) => c.driverId)).toEqual(['near', 'far']);
  });
});

describe('simulation', () => {
  it('runs ten times faster than real time by default and stops at 1', () => {
    const start = new Date(0);
    expect(progressOf(start, 20, 60_000)).toBeCloseTo(0.5);
    expect(progressOf(start, 20, 600_000)).toBe(1);
  });
});
