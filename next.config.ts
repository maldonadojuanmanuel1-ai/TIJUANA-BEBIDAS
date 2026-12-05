import type { NextConfig } from "next";

const config: NextConfig = {
  output: process.env.EXPORTAR ? "export" : undefined,
  trailingSlash: !!process.env.EXPORTAR,
};
export default config;
