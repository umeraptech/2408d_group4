/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  corePlugins: {
    // The luxury template ships Bootstrap; disable Tailwind's preflight reset
    // so utilities can be used without disturbing the template look.
    preflight: false,
  },
  theme: {
    extend: {},
  },
  plugins: [],
};
