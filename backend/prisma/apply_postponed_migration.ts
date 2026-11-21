import { prisma } from "../src/lib/prisma";

async function main() {
  console.log("Applying postponementReason migration to Meeting table...");

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Meeting"
    ADD COLUMN IF NOT EXISTS "postponementReason" TEXT;
  `);

  console.log("✓ Column postponementReason ensured on Meeting table.");

  const cols: any = await prisma.$queryRawUnsafe(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'Meeting' AND column_name = 'postponementReason';
  `);
  console.log("Verified column details:", cols);
}

main()
  .catch((e) => {
    console.error("Migration failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
