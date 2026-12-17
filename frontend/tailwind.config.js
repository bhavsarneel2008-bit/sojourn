/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        ivory: {
          DEFAULT: '#FAF8F4',
          subtle: '#F3EFE6',
          border: '#E6E1D6',
        },
        ink: {
          DEFAULT: '#161B22',
          muted: '#4A525E',
          panel: '#0D1117',
          surface: '#161B22',
          border: '#2A313C',
        },
      },
    },
  },
  plugins: [],
}
