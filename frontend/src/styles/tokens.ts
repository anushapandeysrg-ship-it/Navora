// =============================================================================
// Design tokens: Cherry Noir x Sunflower Gold.
// The single source of color. tailwind.config.js reads this file, and
// globals.css exposes the same values as CSS variables.
// =============================================================================

export const palette = {
  cherry: '#AD343E',
  iron: '#474747',
  gold: '#F2AF29',
  noir: '#000000',
  eggshell: '#E0E0CE',
} as const;

export const neutrals = {
  white: '#FFFFFF',
  background: palette.eggshell,
  surface: '#F7F7F0',
  text: palette.noir,
  textMuted: '#666666',
  border: '#CBCBC0',
} as const;

// Meaning is shown with brand colors plus an icon and a label
export const semantic = {
  success: palette.iron,
  error: palette.cherry,
} as const;

export const colors = {
  ...palette,
  ...neutrals,
  ...semantic,

  // Map routes
  routePrimary: palette.cherry,
  routeAlt: palette.gold,
  routeDelayed: palette.gold,
  routeCompleted: palette.noir,

  chartColors: [palette.cherry, palette.iron, palette.gold, palette.noir],
} as const;

export const spacing = {
  xs: '4px',
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  '2xl': '48px',
  '3xl': '64px',
} as const;

export const radius = {
  sm: '6px',
  md: '10px',
  lg: '14px',
  xl: '20px',
  full: '9999px',
} as const;

export const shadows = {
  sm: '0 1px 2px rgba(0, 0, 0, 0.06)',
  md: '0 3px 10px rgba(0, 0, 0, 0.10)',
  lg: '0 8px 24px rgba(0, 0, 0, 0.16)',
  xl: '0 16px 40px rgba(0, 0, 0, 0.24)',
} as const;

export const typography = {
  fontHeading: '"Plus Jakarta Sans", system-ui, sans-serif',
  fontBody: '"Inter", system-ui, sans-serif',
} as const;

// Each tone has its own color and icon (see StatusBadge)
export const statusConfig = {
  PENDING: { label: 'Pending', tone: 'warn' },
  ASSIGNED: { label: 'Assigned', tone: 'info' },
  PICKED_UP: { label: 'Picked Up', tone: 'info' },
  IN_TRANSIT: { label: 'In Transit', tone: 'active' },
  DELIVERED: { label: 'Delivered', tone: 'good' },
  FAILED: { label: 'Failed', tone: 'bad' },
  CANCELLED: { label: 'Cancelled', tone: 'muted' },
  DELAYED: { label: 'Delayed', tone: 'bad' },
  ON_DUTY: { label: 'On Duty', tone: 'good' },
  UNAVAILABLE: { label: 'Unavailable', tone: 'muted' },
  INACTIVE: { label: 'Inactive', tone: 'muted' },
  IN_USE: { label: 'In use', tone: 'active' },
  AVAILABLE: { label: 'Available', tone: 'good' },
  ON_DELIVERY: { label: 'On Delivery', tone: 'active' },
  OFF_DUTY: { label: 'Off Duty', tone: 'muted' },
  SUSPENDED: { label: 'Suspended', tone: 'bad' },
  ACTIVE: { label: 'Available', tone: 'good' },
  IN_MAINTENANCE: { label: 'Under maintenance', tone: 'warn' },
  RETIRED: { label: 'Inactive', tone: 'muted' },
} as const;
