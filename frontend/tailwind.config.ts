import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./config/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        vorksy: {
          orange: "#F04400",
          yellow: "#FFD91A",
          black: "#000000",
          lime: "#D0F030",
          white: "#FFFFFF",
          cream: "#F7F4ED",
        },
        brand: {
          primary: "#000000",
          secondary: "#141414",
          accent: "#F04400",
          lime: "#D0F030",
          yellow: "#FFD91A",
          teal: "#0F766E",
          surface: "#F7F4ED",
          unlocked: "#F0FDFA",
        },
        "unlocked-contact-bg": "#F0FDFA",
        "surface-low": "#FAF8F3",
        "outline-variant": "#E5E0D5",
        background: "#F7F4ED",
        foreground: "#000000",
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#000000",
        },
        primary: {
          DEFAULT: "#F04400",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#000000",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#D0F030",
          foreground: "#000000",
        },
        teal: {
          DEFAULT: "#0F766E",
          foreground: "#FFFFFF",
        },
        muted: {
          DEFAULT: "#EDE8DC",
          foreground: "#4B5563",
        },
        destructive: {
          DEFAULT: "#B91C1C",
          foreground: "#FFFFFF",
        },
        border: "#D6CFC0",
        input: "#D6CFC0",
        ring: "#F04400",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        heading: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      borderRadius: {
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.375rem",
        xl: "1rem",
      },
      boxShadow: {
        subtle: "var(--shadow-subtle)",
        card: "var(--shadow-card)",
        elevated: "var(--shadow-elevated)",
        brutal: "4px 4px 0px 0px #000000",
        "brutal-lg": "6px 6px 0px 0px #000000",
      },
    },
  },
  plugins: [],
};

export default config;
