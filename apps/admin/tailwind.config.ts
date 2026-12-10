import type { Config } from 'tailwindcss';

const config = {
  darkMode: ['class'],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  // content: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
  prefix: '',
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },

    extend: {
      transitionProperty: {
        // Customize or disable transition properties
        none: 'none',
      },
      colors: {
        // B Burgers brand tokens (mirror apps/app/src/theme/tokens.js).
        // Token names are legacy from the Wasel theme: nile = Deep Turquoise
        // (primary), nile-deep = Kohl, mango = CTA, chili = Carnelian,
        // mint = Malachite, amber = Gold. Every primary usage pairs with white text.
        'primary-color': '#006B64',
        'secondary-color': '#006B64',
        'secondary-border-color': '#1D1B19',
        nile: '#006B64',
        'nile-deep': '#1D1B19',
        'nile-tint': '#DDEEEA',
        mango: '#006B64',
        chili: '#B5482E',
        mint: '#1F6A4F',
        amber: '#C29A45',
        canvas: '#F9F5E8',
        paper: '#FFFFFF',
        ink: '#1D1B19',
        smoke: '#6B655C',
        line: '#D8D0BE',
        'mint-tint': '#E3EFEA',
        'amber-tint': '#F7EEDA',
        'chili-tint': '#F6E7E2',
      },
      fontFamily: {
        display: ['var(--font-display)', 'sans-serif'],
        body: ['var(--font-body)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
        brand: ['var(--font-brand)', 'Impact', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
        btn: '10px',
      },
      width: {
        'custom-button': '110px',
        'app-bar-search-width': '408px',
      },
      height: {
        'custom-button': '45px',
      },
      fontSize: {
        'heading-1': '20px',
        'heading-2': '36px',
        'card-h1': '16px',
        'card-h2': '',
        'btn-h': '',
      },
    },
  },
  plugins: [],
} satisfies Config;

export default config;
