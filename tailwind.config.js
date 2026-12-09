/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{html,js,jsx,ts,tsx,json}"],
  theme: {
    extend: {
      colors: {
        primary: "var(--colorPrimary)",
      },
      textColor: {
        primary: "var(--colorPrimary)",
      },
      backgroundColor: {
        primary: "var(--colorPrimary)",
      },
      fontWeight: {
        semimormal: "450",
      },
      fontFamily: {
        sans: ["inherit", "sans-serif"],
      },
    },
  },
};
