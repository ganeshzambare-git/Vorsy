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
        brand: {
          primary: "#081E36",
          secondary: "#102A43",
          accent: "#00D2D3",
          teal: "#0F766E",
          surface: "#F3F7F7",
          unlocked: "#F0FDFA",
        },
        "unlocked-contact-bg": "#F0FDFA",
        "surface-low": "#F9FDFD",
        "outline-variant": "#DFE3E3",
        background: "#F3F7F7",
        foreground: "#081E36",
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#081E36",
        },
        primary: {
          DEFAULT: "#081E36",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#102A43",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#00D2D3",
          foreground: "#081E36",
        },
        teal: {
          DEFAULT: "#0F766E",
          foreground: "#FFFFFF",
        },
        muted: {
          DEFAULT: "#E2EBEB",
          foreground: "#3E5469",
        },
        destructive: {
          DEFAULT: "#B91C1C",
          foreground: "#FFFFFF",
        },
        border: "#CBD8D8",
        input: "#CBD8D8",
        ring: "#00D2D3",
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
      },
    },
  },
  plugins: [],
};

export default config;
