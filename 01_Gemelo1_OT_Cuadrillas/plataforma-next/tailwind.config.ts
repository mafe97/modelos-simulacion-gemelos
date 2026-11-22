import type { Config } from "tailwindcss";

// Los colores salen de variables CSS (claro/oscuro) definidas en app/globals.css
const v = (n: string) => `color-mix(in srgb, var(--${n}) calc(<alpha-value> * 100%), transparent)`;
const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: v("bg"), panel: v("panel"), band: v("band"), ink: v("ink"), ink2: v("ink2"), muted: v("muted"), rule: v("rule"), grid: v("grid"),
        accent: v("accent"), "accent-2": v("accent-2"), "accent-soft": v("accent-soft"), "on-accent": v("on-accent"),
        blue: v("blue"), "blue-soft": v("blue-soft"), base: v("base"), travel: v("travel"), help: v("help"),
        good: v("good"), warn: v("warn"), bad: v("bad"), "good-soft": v("good-soft"), "warn-soft": v("warn-soft"), "bad-soft": v("bad-soft"),
      },
      fontFamily: {
        ui: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
        head: ['"Segoe UI Variable Display"', '"Avenir Next"', '"Trebuchet MS"', "system-ui", "sans-serif"],
        mono: ["ui-monospace", '"SF Mono"', '"Cascadia Mono"', "Menlo", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
