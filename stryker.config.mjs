/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  checkers: ["typescript"],
  tsconfigFile: "tsconfig.json",
  coverageAnalysis: "perTest",
  mutate: [
    "src/modules/ass/utils/ass.ts",
    "src/modules/ass/utils/cues.ts",
    "src/modules/ass/utils/exportText.ts",
    "src/modules/ass/utils/overrideTags.ts",
    "src/modules/typesetting/utils/shapes.ts",
    "src/modules/typesetting/utils/typesetting.ts",
    "src/modules/typesetting/utils/colorSpace.ts",
  ],
  reporters: ["clear-text", "progress", "html"],
  htmlReporter: { fileName: "reports/mutation/index.html" },
  thresholds: { high: 90, low: 80, break: 80 },
  concurrency: 4,
  timeoutMS: 10000,
};
