import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev logs print server action arguments, which include private form tokens.
  logging: { serverFunctions: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
