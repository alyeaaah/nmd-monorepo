import {test} from "node:test";
import assert from "node:assert/strict";
import {validateMigrationRequest} from "../scripts/migration-release-gate.mjs";

const sha="a".repeat(40);
const valid={GITHUB_EVENT_NAME:"workflow_dispatch",TARGET_ENVIRONMENT:"staging",GITHUB_REF:"refs/heads/staging",TARGET_MODE:"bootstrap",EXPECTED_COMMIT:sha,GITHUB_SHA:sha,PRIVATE_CHECKPOINT:"receipt-fixture-2027"};
test("migration request gate only accepts explicit reviewed branch+SHA and opaque receipt",()=>{
  assert.doesNotThrow(()=>validateMigrationRequest(valid));
  assert.doesNotThrow(()=>validateMigrationRequest({...valid,TARGET_ENVIRONMENT:"production",GITHUB_REF:"refs/heads/main",TARGET_MODE:"upgrade"}));
  for(const changes of [{GITHUB_EVENT_NAME:"push"},{GITHUB_REF:"refs/heads/develop"},{TARGET_ENVIRONMENT:"production"},{EXPECTED_COMMIT:"b".repeat(40)},{PRIVATE_CHECKPOINT:"postgres://secret"},{PRIVATE_CHECKPOINT:""},{TARGET_MODE:"auto"}])
    assert.throws(()=>validateMigrationRequest({...valid,...changes}));
});
