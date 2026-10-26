import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmIntentPresets } from "../src/components/confirm/confirmIntents";

test("destructive intents use a danger confirm button, others do not", () => {
  for (const intent of ["delete", "reject", "discard"] as const) {
    assert.equal(confirmIntentPresets[intent].danger, true, intent);
  }
  for (const intent of ["save", "submit", "send", "approve", "default"] as const) {
    assert.equal(confirmIntentPresets[intent].danger, false, intent);
  }
});

test("every intent has title, description and confirm label", () => {
  for (const [intent, preset] of Object.entries(confirmIntentPresets)) {
    assert.ok(preset.title && preset.description && preset.confirmText, intent);
  }
});
