/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['Instrument Serif', 'Noto Sans Devanagari', 'Georgia', 'serif'],
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        editorial: '0 1px 2px rgba(17,17,16,0.04), 0 8px 24px rgba(17,17,16,0.03)',
        'editorial-hover': '0 2px 6px rgba(17,17,16,0.06), 0 12px 32px rgba(17,17,16,0.06)',
      },
    },
  },
  plugins: [],
}
