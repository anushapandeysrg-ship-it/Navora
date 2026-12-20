// =============================================================================
// Design Tokens — NAVORA Blush & Terracotta Design System
//
// These tokens are the single source of truth for the NAVORA color palette.
// Always use these tokens; never hardcode color values in components.
// =============================================================================

export const colors = {
  // Primary backgrounds
  bgBase: '#F5E9DC',       // Soft Beige — main background
  bgSurface: '#FFF9F2',    // Warm Ivory — card surfaces
  bgElevated: '#FFFFFF',   // Pure white for elevated elements

  // Dark surfaces
  wineBrown: '#713C42',    // Sidebar background, dark headers
  espresso: '#49352F',     // Main text, dark labels

  // Primary accents
  blushPink: '#E9A3B2',    // Active nav indicator, subtle accents
  roseRed: '#D95768',      // Primary action buttons, key CTAs
  terracotta: '#E98952',   // Secondary actions, charts
  goldenYellow: '#F2B84B', // Warnings, highlights

  // Supporting colors
  border: '#E7D5C8',       // Card borders, dividers
  mutedText: '#927C73',    // Placeholder text, secondary info
  mainText: '#49352F',     // Body text (same as espresso)

  // Status colors
  success: '#66856B',      // Delivered, active, online
  warning: '#D99A3C',      // Delayed, caution
  error: '#C84D55',        // Failed, error, destructive
  info: '#7B9EC8',         // Informational

  // Map route colors
  routePrimary: '#D95768',    // Active delivery route
  routeAlt: '#E98952',        // Alternative route
  routeDelayed: '#C84D55',    // Delayed/at-risk route
  routeCompleted: '#66856B',  // Completed route

  // Chart palette (in order)
  chartColors: ['#D95768', '#E98952', '#F2B84B', '#66856B', '#E9A3B2', '#7B9EC8'],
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
  sm: '0 1px 3px rgba(70, 51, 47, 0.08)',
  md: '0 4px 12px rgba(70, 51, 47, 0.10)',
  lg: '0 8px 24px rgba(70, 51, 47, 0.12)',
  xl: '0 16px 40px rgba(70, 51, 47, 0.14)',
} as const;

export const typography = {
  fontHeading: '"Plus Jakarta Sans", system-ui, sans-serif',
  fontBody: '"Inter", system-ui, sans-serif',
} as const;

// Status badge configurations
export const statusConfig = {
  // Order statuses
  PENDING: { label: 'Pending', color: '#D99A3C', bg: '#FEF3C7' },
  ASSIGNED: { label: 'Assigned', color: '#7B9EC8', bg: '#EFF6FF' },
  PICKED_UP: { label: 'Picked Up', color: '#E98952', bg: '#FFF7ED' },
  IN_TRANSIT: { label: 'In Transit', color: '#D95768', bg: '#FFF1F3' },
  DELIVERED: { label: 'Delivered', color: '#66856B', bg: '#F0FDF4' },
  FAILED: { label: 'Failed', color: '#C84D55', bg: '#FEF2F2' },
  CANCELLED: { label: 'Cancelled', color: '#927C73', bg: '#F5F5F4' },

  DELAYED: { label: 'Delayed', color: '#C84D55', bg: '#FEF2F2' },

  // Driver statuses
  ON_DUTY: { label: 'On Duty', color: '#66856B', bg: '#F0FDF4' },
  UNAVAILABLE: { label: 'Unavailable', color: '#927C73', bg: '#F5F5F4' },
  INACTIVE: { label: 'Inactive', color: '#927C73', bg: '#F5F5F4' },
  IN_USE: { label: 'In use', color: '#D95768', bg: '#FFF1F3' },
  AVAILABLE: { label: 'Available', color: '#66856B', bg: '#F0FDF4' },
  ON_DELIVERY: { label: 'On Delivery', color: '#D95768', bg: '#FFF1F3' },
  OFF_DUTY: { label: 'Off Duty', color: '#927C73', bg: '#F5F5F4' },
  SUSPENDED: { label: 'Suspended', color: '#C84D55', bg: '#FEF2F2' },

  // Vehicle statuses
  ACTIVE: { label: 'Available', color: '#66856B', bg: '#F0FDF4' },
  IN_MAINTENANCE: { label: 'Under maintenance', color: '#D99A3C', bg: '#FEF3C7' },
  RETIRED: { label: 'Inactive', color: '#927C73', bg: '#F5F5F4' },
} as const;
