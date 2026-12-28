/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        space: {
          950: '#07111F',
          900: '#0B1528',
          850: '#0E1A30',
          800: '#111F33',
          750: '#152740',
          700: '#1B2F4E',
          600: '#26426C',
        },
        nasa: {
          blue: '#267DFF',
          darkBlue: '#1652B5',
          cyan: '#00D2FF',
          green: '#39E77B',
          yellow: '#FFBF47',
          red: '#F05A63',
          border: 'rgba(56, 189, 248, 0.18)',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
