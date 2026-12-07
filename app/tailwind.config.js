/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cream: "#FAF9F6",
        forest: {
          DEFAULT: "#1F4E3D",
          dark: "#163A2D",
          light: "#2E6B52",
          pale: "#E7F0EA",
        },
        terra: {
          DEFAULT: "#C85A32",
          dark: "#A84826",
          pale: "#F6E3D9",
        },
      },
    },
  },
  plugins: [],
};
