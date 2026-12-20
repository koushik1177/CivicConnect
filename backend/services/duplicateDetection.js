const crypto = require("crypto");
const { distanceKm } = require("./civicAI");

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "for",
  "from", "has", "have", "he", "her", "here", "his", "in", "is", "it", "its",
  "near", "of", "on", "or", "our", "she", "that", "the", "their", "there",
  "these", "they", "this", "to", "was", "were", "will", "with", "very",
  "please", "issue", "problem", "report", "reported", "area", "road",
]);

function tokenize(text) {
  if (typeof text !== "string" || !text.trim()) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function termFrequency(tokens) {
  const tf = new Map();
  for (const t of tokens) {
    tf.set(t, (tf.get(t) || 0) + 1);
  }
  return tf;
}

/**
 * Compute cosine similarity over term-frequency vectors of two texts.
 * Returns { score: 0..1, matchedKeywords: string[] }.
 */
function computeTextSimilarity(textA, textB) {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (tokensA.length === 0 || tokensB.length === 0) {
    return { score: 0, matchedKeywords: [] };
  }

  const tfA = termFrequency(tokensA);
  const tfB = termFrequency(tokensB);

  let dot = 0;
  let magA = 0;
  let magB = 0;
  const matchedKeywords = [];

  for (const [term, countA] of tfA.entries()) {
    magA += countA * countA;
    if (tfB.has(term)) {
      dot += countA * tfB.get(term);
      matchedKeywords.push(term);
    }
  }
  for (const countB of tfB.values()) {
    magB += countB * countB;
  }

  if (magA === 0 || magB === 0) {
    return { score: 0, matchedKeywords: [] };
  }

  const score = dot / (Math.sqrt(magA) * Math.sqrt(magB));
  return {
    score: Number(Math.min(1, Math.max(0, score)).toFixed(4)),
    matchedKeywords: matchedKeywords.slice(0, 8),
  };
}

function computeImageSha256(buffer) {
  if (!buffer) return null;
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function computeImageSimilarity(candidate, existingIssue) {
  const candidateHashes = Array.isArray(candidate.imageHashes)
    ? candidate.imageHashes.filter(Boolean)
    : [];
  const existingHashes = Array.isArray(existingIssue.imageHashes)
    ? existingIssue.imageHashes.filter(Boolean)
    : [];

  if (candidateHashes.length > 0 && existingHashes.length > 0) {
    const existingSet = new Set(existingHashes);
    const exactMatch = candidateHashes.some((h) => existingSet.has(h));
    if (exactMatch) {
      return { score: 1, reason: "Identical image file uploaded", matchedObjects: [] };
    }
  }

  const candObjects = Array.isArray(candidate.objects_detected)
    ? candidate.objects_detected.map((s) => String(s).toLowerCase().trim()).filter(Boolean)
    : [];
  const existObjects = Array.isArray(existingIssue.aiAnalysis?.objects_detected)
    ? existingIssue.aiAnalysis.objects_detected
        .map((s) => String(s).toLowerCase().trim())
        .filter(Boolean)
    : [];

  if (candObjects.length > 0 && existObjects.length > 0) {
    const setA = new Set(candObjects);
    const setB = new Set(existObjects);
    const intersection = [...setA].filter((x) => setB.has(x));
    const unionSize = new Set([...setA, ...setB]).size;
    if (unionSize > 0 && intersection.length > 0) {
      return {
        score: Number((intersection.length / unionSize).toFixed(4)),
        reason: `Similar visual elements detected: ${intersection.slice(0, 4).join(", ")}`,
        matchedObjects: intersection.slice(0, 6),
      };
    }
  }

  return { score: null, reason: null, matchedObjects: [] };
}

function formatDistance(km) {
  if (km < 1) {
    return `${Math.round(km * 1000)}m away`;
  }
  return `${km.toFixed(2)}km away`;
}

/**
 * Score a single existing issue against a candidate submission.
 * Never fabricates scores; weights are normalized over available signals.
 */
function scoreDuplicateCandidate(candidate, existingIssue, { radiusKm = 3 } = {}) {
  const candidateText = `${candidate.title || ""} ${candidate.description || ""}`.trim();
  const existingText = `${existingIssue.title || ""} ${existingIssue.description || ""}`.trim();

  const { score: textScore, matchedKeywords } = computeTextSimilarity(
    candidateText,
    existingText
  );

  let distKm = null;
  let locationScore = null;
  if (
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng) &&
    Number.isFinite(existingIssue.location?.lat) &&
    Number.isFinite(existingIssue.location?.lng)
  ) {
    distKm = distanceKm(
      { lat: candidate.lat, lng: candidate.lng },
      { lat: existingIssue.location.lat, lng: existingIssue.location.lng }
    );
    if (distKm <= radiusKm) {
      locationScore = Number(Math.max(0, 1 - distKm / radiusKm).toFixed(4));
    } else {
      locationScore = 0;
    }
  }

  const imageSim = computeImageSimilarity(candidate, existingIssue);

  // Weighted combination over available signals
  const weights = [];
  if (candidateText.length > 0 && existingText.length > 0) {
    weights.push({ value: textScore, weight: 0.5 });
  }
  if (locationScore !== null) {
    weights.push({ value: locationScore, weight: 0.35 });
  }
  if (imageSim.score !== null) {
    weights.push({ value: imageSim.score, weight: 0.15 });
  }

  const totalWeight = weights.reduce((sum, w) => sum + w.weight, 0);
  const overallScore =
    totalWeight > 0
      ? Number(
          (
            weights.reduce((sum, w) => sum + w.value * w.weight, 0) / totalWeight
          ).toFixed(4)
        )
      : 0;

  const reasons = [];
  if (distKm !== null && distKm <= radiusKm) {
    reasons.push(`Located ${formatDistance(distKm)}`);
  }
  if (
    candidate.category &&
    existingIssue.category &&
    String(candidate.category).toLowerCase() === String(existingIssue.category).toLowerCase()
  ) {
    reasons.push(`Same category (${existingIssue.category})`);
  }
  if (matchedKeywords.length > 0) {
    reasons.push(`Shared keywords: ${matchedKeywords.slice(0, 5).join(", ")}`);
  }
  if (imageSim.reason) {
    reasons.push(imageSim.reason);
  }

  return {
    overallScore,
    textScore,
    locationScore,
    imageScore: imageSim.score,
    distanceKm: distKm !== null ? Number(distKm.toFixed(3)) : null,
    matchedKeywords,
    reasons,
  };
}

/**
 * Filter and rank potential duplicate unresolved issues.
 */
function rankDuplicateCandidates(candidate, existingIssues, options = {}) {
  const radiusKm = options.radiusKm || 3;
  const minScore = options.minScore ?? 0.25;
  const limit = options.limit || 5;

  const scored = [];
  for (const issue of existingIssues) {
    const result = scoreDuplicateCandidate(candidate, issue, { radiusKm });

    // Exclude issues that are explicitly outside the radius when coordinates exist for both
    if (result.distanceKm !== null && result.distanceKm > radiusKm) {
      continue;
    }

    const sameCategoryNearby =
      result.distanceKm !== null &&
      result.distanceKm <= 0.5 &&
      candidate.category &&
      String(issue.category).toLowerCase() === String(candidate.category).toLowerCase();

    if (result.overallScore >= minScore || result.textScore >= 0.35 || sameCategoryNearby) {
      scored.push({
        issue,
        ...result,
      });
    }
  }

  scored.sort((a, b) => b.overallScore - a.overallScore);
  return scored.slice(0, limit);
}

module.exports = {
  tokenize,
  computeTextSimilarity,
  computeImageSha256,
  computeImageSimilarity,
  scoreDuplicateCandidate,
  rankDuplicateCandidates,
};
