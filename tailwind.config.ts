import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: 'class',
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // Warm neutrals from the shared Pulse palette. Overriding `gray` keeps
        // every existing gray-* class but moves it onto the suite's ground.
        gray: {
          50:  '#faf8f4',
          100: '#f4f2ec',
          200: '#e2ded5',
          300: '#c9c3b6',
          400: '#9a9385',
          500: '#615b50',
          600: '#4e4a42',
          700: '#3a3731',
          800: '#2c2a26',
          900: '#1c1b18',
          950: '#121110',
        },
        // The suite's teal accent stands in for blue: links, focus, selection.
        blue: {
          50:  '#e8f5f4',
          100: '#cdebe9',
          200: '#9fd8d5',
          300: '#6cc5c1',
          400: '#4fb5b1',
          500: '#178f8d',
          600: '#0e7c7b',
          700: '#0c6564',
          800: '#0d5150',
          900: '#0e4443',
          950: '#082c2c',
        },
        brand: {
          DEFAULT: '#ff9b25',
          soft:    '#ffcd92',
          strong:  '#b35c00',
          ink:     '#15171c',
          muted:   '#3a2a12',
        },
      },
      fontFamily: {
        sans:    ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-body)', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'fade-in':        { from: { opacity: '0' },             to: { opacity: '1' } },
        'slide-in-right': { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
      },
      animation: {
        'fade-in':        'fade-in 150ms ease-out',
        'slide-in-right': 'slide-in-right 200ms ease-out',
      },
    },
  },
  plugins: [],
};
export default config;
