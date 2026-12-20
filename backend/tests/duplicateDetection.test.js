const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeTextSimilarity,
  computeImageSha256,
  rankDuplicateCandidates,
} = require("../services/duplicateDetection");

test("computeTextSimilarity finds shared keywords and higher score for similar descriptions", () => {
  const simHigh = computeTextSimilarity(
    "Large pothole flooding near Main Street junction",
    "Deep pothole with waterlogging at Main Street"
  );
  const simLow = computeTextSimilarity(
    "Large pothole flooding near Main Street junction",
    "Broken streetlight in Central Park"
  );

  assert.ok(simHigh.score > simLow.score);
  assert.ok(simHigh.matchedKeywords.includes("pothole"));
  assert.ok(simHigh.matchedKeywords.includes("main"));
});

test("computeImageSha256 produces deterministic hex digest", () => {
  const a = computeImageSha256(Buffer.from("sample-image-bytes"));
  const b = computeImageSha256(Buffer.from("sample-image-bytes"));
  const c = computeImageSha256(Buffer.from("different-bytes"));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a.length, 64);
});

test("rankDuplicateCandidates combines location, text, and image signals with reasons", () => {
  const hash = computeImageSha256(Buffer.from("pothole-photo"));
  const existingIssues = [
    {
      _id: "1",
      title: "Pothole on Main Road",
      description: "Severe pothole causing traffic jam near Main Road",
      category: "roads",
      status: "pending",
      location: { lat: 17.385, lng: 78.4867, address: "Main Road" },
      imageHashes: [hash],
      aiAnalysis: { objects_detected: ["pothole", "asphalt"] },
    },
    {
      _id: "2",
      title: "Park bench broken",
      description: "Wooden bench damaged in east park",
      category: "parks",
      status: "pending",
      location: { lat: 17.45, lng: 78.55, address: "East Park" },
      imageHashes: [],
      aiAnalysis: { objects_detected: ["bench"] },
    },
  ];

  const matches = rankDuplicateCandidates(
    {
      title: "Deep pothole near Main Road",
      description: "Traffic jam due to severe pothole",
      category: "roads",
      lat: 17.3855,
      lng: 78.4869,
      imageHashes: [hash],
      objects_detected: ["pothole", "road"],
    },
    existingIssues,
    { radiusKm: 3, minScore: 0.2 }
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].issue._id, "1");
  assert.ok(matches[0].overallScore > 0.5);
  assert.ok(matches[0].reasons.some((r) => r.includes("Identical image")));
  assert.ok(matches[0].reasons.some((r) => r.includes("Shared keywords")));
});
