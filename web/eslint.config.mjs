import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// React Compiler advisory rules: set-state-in-effect is off (legacy load-on-mount effects); the others stay warnings.
const advisory = {
  "react-hooks/set-state-in-effect": "off",
  "react-hooks/immutability": "warn",
  "react-hooks/purity": "warn",
  "react-hooks/refs": "warn",
};

// Product, avatar and proof images are user-uploaded or blob: URLs with unknown hosts, so next/image cannot optimise them.
const images = { "@next/next/no-img-element": "off" };
const config = [...nextVitals, ...nextTs, { rules: { ...advisory, ...images } }, { ignores: [".next/**", "node_modules/**"] }];
export default config;
