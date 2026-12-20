import { describe, it, expect, vi } from 'vitest';

vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/test');
vi.stubEnv('JWT_SECRET', 'test-secret-that-is-at-least-32-characters-long');

const { pointAlong, distanceKm, travelledPath } = await import('../src/utils/geo.js');
const { rankCandidates } = await import('../src/services/matching.js');
const { progressOf } = await import('../src/services/fleetService.js');

type Point = [number, number];
const base = { vehicleId: 'v', plateNumber: 'KA', totalDeliveries: 100, onTimeDeliveries: 90, capacityKg: 100 };

describe('geometry', () => {
  it('finds the midpoint of a path and clamps the ends', () => {
    const path: Point[] = [[77.6, 12.9], [77.6, 13.0]];
    expect(pointAlong(path, 0.5)[1]).toBeCloseTo(12.95, 5);
    expect(pointAlong(path, 2)).toEqual([77.6, 13.0]);
    expect(distanceKm(path[0]!, path[1]!)).toBeCloseTo(11.1, 1);
  });

  it('cuts the travelled part at the current position', () => {
    const done = travelledPath([[77.6, 12.9], [77.6, 13.0], [77.6, 13.1]], 0.75);
    expect(done).toHaveLength(3);
    expect(done[2]![1]).toBeCloseTo(13.05, 4);
  });
});

describe('driver matching', () => {
  const job = {
    pickup: [77.6, 12.97] as Point,
    dropoff: [77.62, 12.97] as Point,
    weightKg: 50,
    priority: 'NORMAL' as const,
    deadline: null,
  };
  const drivers = [
    { ...base, driverId: 'far', name: 'Far', position: [77.7, 12.97] as Point },
    { ...base, driverId: 'near', name: 'Near', position: [77.6, 12.97] as Point },
    { ...base, driverId: 'small', name: 'Small', position: [77.6, 12.97] as Point, capacityKg: 5 },
  ];

  it('prefers the nearer driver and drops vehicles that cannot carry the load', () => {
    const ranked = rankCandidates(drivers, job);
    expect(ranked.map((c) => c.driverId)).toEqual(['near', 'far']);
    const { distance, record, capacity, deadline } = ranked[0]!.breakdown;
    expect(ranked[0]!.score).toBe(distance + record + capacity + deadline);
  });

  it('flags a deadline that cannot be met', () => {
    const [best] = rankCandidates(drivers, { ...job, deadline: new Date(60_000) }, 0);
    expect(best!.meetsDeadline).toBe(false);
    expect(best!.breakdown.deadline).toBe(0);
  });
});

describe('simulation', () => {
  it('runs ten times faster than real time by default and stops at 1', () => {
    const start = new Date(0);
    expect(progressOf(start, 20, 60_000)).toBeCloseTo(0.5);
    expect(progressOf(start, 20, 600_000)).toBe(1);
  });
});
