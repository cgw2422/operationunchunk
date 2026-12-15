// Usage: npm run photos:import
// Imports the photos in Photos/ into the media library once (see src/lib/seed/photos.ts).
import "dotenv/config";
import { db } from "../src/lib/db";
import { importPersonalPhotos } from "../src/lib/seed/photos";

importPersonalPhotos(db, { log: (m) => console.log(m) })
  .then((r) => console.log(r.imported ? `✔ ${r.imported} photos in the media library.` : `Nothing to do (${r.skipped}).`))
  .catch((e) => { console.error("✖", e.message); process.exitCode = 1; })
  .finally(() => db.$disconnect());
