// Next's test-only mocked Google font response hook. Only the local journey
// build sets NEXT_FONT_GOOGLE_MOCKED_RESPONSES; production keeps real fonts.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const font = process.env.JOURNEY23_FIXTURE_FONT;
assert.ok(
  font &&
    path.isAbsolute(font) &&
    /\.ttf$/i.test(font) &&
    !/[()"\n\r]/.test(font) &&
    fs.existsSync(font),
);
module.exports = new Proxy(
  {},
  {
    get(_target, key) {
      if (
        typeof key !== "string" ||
        !key.startsWith("https://fonts.googleapis.com/css2?")
      )
        return undefined;
      const family = new URL(key).searchParams.get("family")?.split(":")[0];
      assert.ok(["Poppins", "Raleway", "Manrope", "Inter"].includes(family));
      return ["400", "500", "600", "700", "800"]
        .map(
          (weight) =>
            "/* latin */\n@font-face {\nfont-family: '" +
            family +
            "';\nfont-style: normal;\nfont-weight: " +
            weight +
            ";\nfont-display: swap;\nsrc: url(" +
            font +
            ") format('truetype');\n}",
        )
        .join("\n");
    },
  },
);
