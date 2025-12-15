/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#4B5320',
        primaryDark: '#3E451B',
        navy: '#0A1A2F',
        navyLight: '#1E3A5F90',
        greyDark: '#2E2E2E',
        grey: '#3A3A3A',
        greyLight: '#E5E7EB',
        greyExtraLight: '#F3F4F6',
        success: '#3BB143',
        warning: '#F0AD4E',
        danger: '#D9534F',
        white: '#FFFFFF',
        black: '#000000',
      },
      boxShadow: {
        card: '0 10px 25px -5px rgba(0,0,0,0.3), 0 10px 10px -5px rgba(0,0,0,0.25)',
      }
    },
  },
  plugins: [],
}

