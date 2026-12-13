/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        mcqc: { dark: '#0B2942', petrol: '#0F3D5E', surface: '#F4F6F9' },
      },
    },
  },
  plugins: [],
};