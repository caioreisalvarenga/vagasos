/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca"
        }
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(99,102,241,.25), 0 8px 30px rgba(0,0,0,.35)"
      }
    }
  },
  plugins: []
};
