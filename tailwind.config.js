/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#060b16',
          900: '#0b1324',
          850: '#101a30',
          800: '#15223d',
          700: '#1e3054',
        },
      },
    },
  },
  plugins: [],
};
