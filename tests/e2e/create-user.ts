// Creates an extra test user for E2E security checks (run by global-setup against the TEST database).
import { createUserWithRoles } from "../../src/lib/founder";
import { db } from "../../src/lib/db";

const [email, password, role] = process.argv.slice(2);
createUserWithRoles({ email, name: `E2E ${role}`, password, roles: [role] })
  .then(() => db.$disconnect())
  .catch((e) => { console.error(e); process.exit(1); });
