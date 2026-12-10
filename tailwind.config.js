/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        sheet: '#F6F4EE',
        ink: '#1C211E',
        muted: '#57605B',
        rule: '#DDD8CC',
        primary: '#0F5C4D',
        'primary-hover': '#0B473B',
        urgent: '#B3261E',
        warning: '#8A5300',
      },
    },
  },
  plugins: [],
};
