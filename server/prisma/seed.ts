/**
 * Dev and pilot seed. Safe to run more than once.
 *  - First ADMIN from ADMIN_EMAIL / ADMIN_PASSWORD, only when there are no users.
 *  - Cards C-01 … C-30.
 *  - Outside production: three sample candidates for today with 4 rounds each.
 */
import 'dotenv/config';
import argon2 from 'argon2';
import { createPrismaClient } from '../src/lib/prisma';

const CARD_COUNT = 30;
// India has no daylight saving, so a fixed offset is fine for sample data.
const IST_OFFSET = '+05:30';

const prisma = createPrismaClient(process.env.DATABASE_URL ?? '');

async function seedAdmin() {
  const users = await prisma.user.count();
  if (users > 0) return 'skipped (users exist)';
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return 'skipped (ADMIN_EMAIL / ADMIN_PASSWORD not set)';
  await prisma.user.create({
    data: {
      name: 'Administrator',
      email: email.toLowerCase(),
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: 'ADMIN',
    },
  });
  return `created ${email.toLowerCase()}`;
}

async function seedCards() {
  for (let i = 1; i <= CARD_COUNT; i++) {
    const code = `C-${String(i).padStart(2, '0')}`;
    await prisma.card.upsert({ where: { code }, update: {}, create: { code, label: `Card ${i}` } });
  }
  return `${CARD_COUNT} cards present`;
}

function todayIst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function seedSampleCandidates() {
  if (process.env.NODE_ENV === 'production') return 'skipped (production)';
  const date = todayIst();
  const at = (hhmm: string) => new Date(`${date}T${hhmm}:00${IST_OFFSET}`);
  const samples = [
    { externalId: 'SAMPLE-1', fullName: 'Asha Rao', phone: '919876500001', start: 10 },
    { externalId: 'SAMPLE-2', fullName: 'Ravi Kumar', phone: '919876500002', start: 11 },
    { externalId: 'SAMPLE-3', fullName: 'Neha Shah', phone: '919876500003', start: 12 },
  ];
  for (const s of samples) {
    const h = (n: number) => String(n).padStart(2, '0');
    const rounds = [
      {
        roundType: 'LVL1',
        scheduledStart: at(`${h(s.start)}:00`),
        scheduledEnd: at(`${h(s.start + 1)}:00`),
        panel: 'Panel A',
      },
      {
        roundType: 'LVL2',
        scheduledStart: at(`${h(s.start + 1)}:30`),
        scheduledEnd: at(`${h(s.start + 2)}:30`),
        panel: 'Panel B',
      },
      {
        roundType: 'MANAGERIAL',
        scheduledStart: at(`${h(s.start + 3)}:00`),
        scheduledEnd: at(`${h(s.start + 4)}:00`),
        panel: 'Panel C',
      },
      {
        roundType: 'HR',
        scheduledStart: at(`${h(s.start + 4)}:30`),
        scheduledEnd: at(`${h(s.start + 5)}:00`),
        panel: 'HR',
      },
    ] as const;
    await prisma.candidate.upsert({
      where: { externalId: s.externalId },
      update: {},
      create: {
        externalId: s.externalId,
        fullName: s.fullName,
        phone: s.phone,
        email: `${s.externalId.toLowerCase()}@example.com`,
        interviewDate: new Date(`${date}T00:00:00Z`),
        rounds: { create: rounds.map((r) => ({ ...r })) },
      },
    });
  }
  return `${samples.length} sample candidates for ${date}`;
}

async function main() {
  console.log('admin:     ', await seedAdmin());
  console.log('cards:     ', await seedCards());
  console.log('candidates:', await seedSampleCandidates());
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
