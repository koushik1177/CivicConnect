const path = require('path');
require('dotenv').config({path:path.join(__dirname,'../.env')});
const mongoose = require('mongoose');
const User = require('../models/User');
(async () => {
  const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
  const {ADMIN_EMAIL, ADMIN_PASSWORD} = process.env;
  if (!MONGO_URI || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) throw new Error('Set MONGO_URI (or MONGODB_URI), ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) in backend/.env');
  await mongoose.connect(MONGO_URI);
  const email = ADMIN_EMAIL.trim().toLowerCase();
  if (await User.exists({email})) throw new Error('Account already exists; no changes made.');
  await User.create({name:'Administrator',email,password:ADMIN_PASSWORD,role:'admin'});
  console.log('Administrator created. Remove ADMIN_PASSWORD from .env.');
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>mongoose.disconnect());
