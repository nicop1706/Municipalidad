/** Identidad visual: verde bosque, mostaza y superficies menta claro. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        institucional: { 50: '#eef4f2', 100: '#dbe8e4', 200: '#b9d0c9', 500: '#4d7168', 600: '#3d5750', 700: '#324941', 800: '#263b35', 900: '#1c2d28' },
        oro: { 400: '#e0b92f', 500: '#d4a91c', 600: '#b38c10' },
        superficie: '#e6eeec',
      },
      fontFamily: { sans: ['Jost', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
};
