// Regenerates the static PNG artwork used in emails (email clients don't render SVG).
// Run: npx tsx scripts/build-email-art.ts
import sharp from "sharp";
import { mountainScene } from "../src/shared/artwork";

async function main() {
  const svg = mountainScene(1200, 240, { near: "#20231E", mid: "#556B2F", far: "#A49B89" }, { seed: 11 });
  await sharp(Buffer.from(svg)).resize(1200, 240).png({ compressionLevel: 9, palette: true }).toFile("public/email/mountains.png");
  console.log("wrote public/email/mountains.png");
}
main();
