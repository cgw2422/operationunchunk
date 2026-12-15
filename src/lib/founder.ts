import { db } from "./db";
import { hashPassword, passwordProblem } from "./auth/password";
import { audit } from "./audit";
import { isValidTimeZone } from "@/shared/dates";

export async function founderExists() {
  return (await db.user.count({ where: { isFounder: true } })) > 0;
}

export async function createUserWithRoles(input: { email: string; name: string; password: string; roles: string[]; isFounder?: boolean; timezone?: string }) {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  const pw = passwordProblem(input.password);
  if (pw) throw new Error(pw);
  if (await db.user.findUnique({ where: { email } })) throw new Error("A user with that email already exists.");
  const roles = await db.role.findMany({ where: { key: { in: input.roles } } });
  if (roles.length !== input.roles.length) throw new Error("Unknown role. Run the baseline seed first (npm run db:seed).");
  const tz = input.timezone && isValidTimeZone(input.timezone) ? input.timezone : "America/Chicago";
  return db.user.create({
    data: {
      email,
      name: input.name.trim() || "Member",
      passwordHash: await hashPassword(input.password),
      isFounder: !!input.isFounder,
      adultConfirmedAt: new Date(),
      roles: { create: roles.map((r) => ({ roleId: r.id })) },
      preferences: { create: { timezone: tz } },
      membership: { create: { plan: "FREE" } },
    },
  });
}

/** One-time founder creation. Refuses if a founder already exists. */
export async function createFounder(input: { email: string; name: string; password: string; timezone?: string }) {
  if (await founderExists()) throw new Error("A founder account already exists.");
  const u = await createUserWithRoles({ ...input, roles: ["founder"], isFounder: true });
  await audit(u.id, "founder.created", "User", u.id);
  return u;
}
