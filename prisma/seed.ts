import "dotenv/config";
import { db } from "../src/lib/db";
import { seedBaseline } from "../src/lib/seed/baseline";

seedBaseline(db)
  .then(() => console.log("✔ Baseline data seeded (roles, categories, flags, KJV scripture, pages, template). No personal data created."))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
