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
        spatial: {
          navy: "#07111F",
          blue: "#0B1728",
          surface: "#122338",
          teal: "#14B8A6",
          cyan: "#22D3EE",
          "teal-light": "#5EEAD4",
          text: "#F8FAFC",
          secondary: "#CBD5E1",
          muted: "#94A3B8",
        },
        vorksy: {
          orange: "#14B8A6",
          yellow: "#22D3EE",
          black: "#07111F",
          lime: "#5EEAD4",
          white: "#F8FAFC",
          cream: "#0B1728",
        },
        brand: {
          primary: "#F8FAFC",
          secondary: "#CBD5E1",
          accent: "#22D3EE",
          lime: "#5EEAD4",
          yellow: "#22D3EE",
          teal: "#14B8A6",
          surface: "#07111F",
          unlocked: "#0F2933",
        },
        "unlocked-contact-bg": "#0F2933",
        "surface-low": "#0B1728",
        "outline-variant": "rgba(148, 163, 184, 0.22)",
        background: "#07111F",
        foreground: "#F8FAFC",
        card: {
          DEFAULT: "#122338",
          foreground: "#F8FAFC",
        },
        primary: {
          DEFAULT: "#14B8A6",
          foreground: "#04101B",
        },
        secondary: {
          DEFAULT: "#122338",
          foreground: "#F8FAFC",
        },
        accent: {
          DEFAULT: "#22D3EE",
          foreground: "#04101B",
        },
        teal: {
          DEFAULT: "#14B8A6",
          foreground: "#04101B",
        },
        muted: {
          DEFAULT: "#122338",
          foreground: "#94A3B8",
        },
        destructive: {
          DEFAULT: "#EF4444",
          foreground: "#FFFFFF",
        },
        border: "rgba(148, 163, 184, 0.22)",
        input: "rgba(148, 163, 184, 0.25)",
        ring: "#22D3EE",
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
