// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", ".expo/*", "node_modules/*"],
  },
  {
    rules: {
      // Screens load data in an effect and form modals reset their state when
      // they open (same pattern as the quotation-app reference). Both set
      // state from an effect on purpose, so this rule is off rather than
      // silenced line by line.
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);
