// Seed a first LMS admin + sample programs.  Run:  npm run seed
import 'dotenv/config';
import { connectDb } from '../db.js';
import { User } from '../models/User.js';
import { Program } from '../models/Program.js';
import { hashPassword } from '../utils/password.js';

const ADMIN_EMAIL = process.env.LMS_SEED_EMAIL || 'admin@menler.in';
const ADMIN_PASSWORD = process.env.LMS_SEED_PASSWORD;

async function run() {
  await connectDb();

  let admin = await User.findOne({ email: ADMIN_EMAIL });
  if (!admin) {
    // No default: this repo has been public, so a password written here is one anybody has.
    if (!ADMIN_PASSWORD) throw new Error('Set LMS_SEED_PASSWORD in server/.env to create the first admin.');
    admin = await User.create({
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      fullName: 'Menler Admin',
      role: 'admin',
      emailVerified: true,
    });
    console.log(`✓ Created admin: ${ADMIN_EMAIL} (password: LMS_SEED_PASSWORD)`);
  } else {
    console.log(`• Admin already exists: ${ADMIN_EMAIL}`);
  }

  if ((await Program.countDocuments()) === 0) {
    await Program.create([
      { title: 'AI Kickstarter', type: 'cohort', description: 'AI Kickstarter programme', published: true },
      { title: 'AI Generalist', type: 'cohort', description: 'AI Generalist programme', published: true },
    ]);
    console.log('✓ Created sample programs: AI Kickstarter, AI Generalist');
  }

  console.log('\nDone. Change the admin password after first login.');
  process.exit(0);
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
