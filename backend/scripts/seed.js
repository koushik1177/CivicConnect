const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const User = require("../models/User");
const Issue = require("../models/Issue");
const ActivityLog = require("../models/ActivityLog");

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/civicconnect";
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "CivicDemo123";

async function runSeed() {
  await mongoose.connect(MONGO_URI);
  console.log("Connected to MongoDB for seeding...");

  const accounts = [
    { name: "Demo Admin", email: "admin@civicconnect.local", role: "admin", approvalStatus: "approved" },
    { name: "Demo Citizen", email: "citizen@civicconnect.local", role: "citizen", approvalStatus: "approved" },
    { name: "Roads Officer", email: "roads@civicconnect.local", role: "department", department: "roads", approvalStatus: "approved" },
    { name: "Water Officer", email: "water@civicconnect.local", role: "department", department: "water", approvalStatus: "approved" },
  ];

  const userMap = {};
  for (const acc of accounts) {
    let user = await User.findOne({ email: acc.email });
    if (!user) {
      user = await User.create({ ...acc, password: DEMO_PASSWORD, isActive: true });
      console.log(`Created ${acc.role}: ${acc.email}`);
    }
    userMap[acc.email] = user;
  }

  const existingCount = await Issue.countDocuments();
  if (existingCount === 0) {
    const citizen = userMap["citizen@civicconnect.local"];
    const admin = userMap["admin@civicconnect.local"];
    const roads = userMap["roads@civicconnect.local"];

    const issue1 = await Issue.create({
      title: "Large pothole near Central Junction",
      description: "Deep asphalt pothole causing slow traffic and water accumulation.",
      category: "roads",
      department: "roads",
      priority: "high",
      status: "in_progress",
      verificationStatus: "approved",
      verifiedBy: admin._id,
      verifiedAt: new Date(),
      assignedTo: roads._id,
      reportedBy: citizen._id,
      location: { address: "Central Junction, Main Road", lat: 17.385, lng: 78.4867 },
    });

    const issue2 = await Issue.create({
      title: "Leaking water pipeline on Market Street",
      description: "Continuous clean water leakage near the corner valve box.",
      category: "water",
      department: "water",
      priority: "medium",
      status: "resolved",
      verificationStatus: "approved",
      verifiedBy: admin._id,
      verifiedAt: new Date(Date.now() - 86400000),
      resolvedAt: new Date(),
      reportedBy: citizen._id,
      location: { address: "Market Street, Block B", lat: 17.389, lng: 78.491 },
    });

    await ActivityLog.create([
      { issueId: issue1._id, action: "CREATED", performedBy: citizen._id, newStatus: "pending", remarks: "Reported via seed" },
      { issueId: issue1._id, action: "DEPARTMENT_ASSIGNED", performedBy: admin._id, newStatus: "in_progress", remarks: "Assigned to roads" },
      { issueId: issue2._id, action: "RESOLVED", performedBy: admin._id, newStatus: "resolved", remarks: "Pipeline valve repaired" },
    ]);
    console.log("Seeded 2 sample civic issues.");
  } else {
    console.log(`Database already has ${existingCount} issue(s); skipping sample issue creation.`);
  }
}

runSeed()
  .catch((err) => {
    console.error("Seed error:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
