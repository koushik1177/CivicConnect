const path = require("path");
const fs = require("fs");
const { normalize, PROMPT_VERSION } = require("../services/civicAI");

const fixturesPath = path.join(__dirname, "../tests/fixtures/geminiFixtures.json");
const cases = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));

let validMatch = 0;
let categoryMatch = 0;
let priorityMatch = 0;
let uncertainCount = 0;

for (const item of cases) {
  const normalized = normalize(item.fixture);
  if (normalized.valid === item.expected.valid) validMatch++;
  if (normalized.category === item.expected.category) categoryMatch++;
  if (normalized.priority === item.expected.priority) priorityMatch++;
  if (normalized.uncertain) uncertainCount++;
}

const total = cases.length;
const report = {
  promptVersion: PROMPT_VERSION,
  mode: "recorded_fixture_baseline",
  totalCases: total,
  validityAgreement: `${validMatch}/${total} (${((validMatch / total) * 100).toFixed(1)}%)`,
  categoryAccuracy: `${categoryMatch}/${total} (${((categoryMatch / total) * 100).toFixed(1)}%)`,
  priorityAgreement: `${priorityMatch}/${total} (${((priorityMatch / total) * 100).toFixed(1)}%)`,
  uncertainFlagged: `${uncertainCount}/${total}`,
};

console.log(JSON.stringify(report, null, 2));
