/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // NAVORA Blush & Terracotta Design Tokens
      colors: {
        // Brand colors
        'wine':       '#713C42',
        'espresso':   '#46332F',
        'blush':      '#E8A0AE',
        'rose':       '#D95F76',
        'terracotta': '#E98952',
        'golden':     '#F2BD59',

        // Surfaces
        'bg-base':    '#F3E5D5',
        'bg-surface': '#FFF9F3',

        // Utility
        'navora-border':  '#E7D5C8',
        'navora-muted':   '#927C73',

        // Status
        'status-success': '#66856B',
        'status-warning': '#D99A3C',
        'status-error':   '#C84D55',
        'status-info':    '#7B9EC8',
      },

      fontFamily: {
        heading: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        body:    ['"Inter"', 'system-ui', 'sans-serif'],
        sans:    ['"Inter"', 'system-ui', 'sans-serif'],
      },

      borderRadius: {
        'sm':  '6px',
        'md':  '10px',
        'lg':  '14px',
        'xl':  '20px',
        '2xl': '28px',
      },

      boxShadow: {
        'sm':  '0 1px 3px rgba(70, 51, 47, 0.08)',
        'md':  '0 4px 12px rgba(70, 51, 47, 0.10)',
        'lg':  '0 8px 24px rgba(70, 51, 47, 0.12)',
        'xl':  '0 16px 40px rgba(70, 51, 47, 0.14)',
      },

      animation: {
        'fade-in':    'fadeIn 0.2s ease-out',
        'slide-up':   'slideUp 0.3s ease-out',
        'slide-in':   'slideIn 0.25s ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },

      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateX(-10px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
      },
    },
  },
  plugins: [],
};
