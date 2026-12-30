/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        wa: {
          green: '#00A884',
          greenHover: '#008F72',
          lightBg: '#EFEAE2',
          lightHeader: '#F0F2F5',
          lightOut: '#D9FDD3',
          lightBorder: '#E9EDEF',
          darkBg: '#0B141A',
          darkSidebar: '#111B21',
          darkHeader: '#202C33',
          darkOut: '#005C4B',
          darkIn: '#202C33',
          darkBorder: '#2A3942',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
