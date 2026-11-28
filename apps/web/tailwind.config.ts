import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "#090f1c",
        panel: "#121a2f",
        accent: "#5eead4",
        warn: "#f59e0b",
      },
    },
  },
  plugins: [],
} satisfies Config;
