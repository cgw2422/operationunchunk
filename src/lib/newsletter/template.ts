import { makeBlock, type NewsletterBlock } from "@/shared/newsletter";

/** The Daily UnChunk default structure (brief §34). Every section is optional and rearrangeable. */
export function defaultDailyUnchunkTemplate(): NewsletterBlock[] {
  return [
    makeBlock("header"),
    makeBlock("intro", { html: "<p>Hey friends,</p><p></p>" }),
    makeBlock("missionGlance"),
    makeBlock("featuredArticle"),
    makeBlock("dailyStats"),
    makeBlock("foodDiary"),
    makeBlock("familyMoments"),
    makeBlock("biggestWin"),
    makeBlock("struggles"),
    makeBlock("faithReflection"),
    makeBlock("scripture"),
    makeBlock("video"),
    makeBlock("tomorrowGoals"),
    makeBlock("richText", {
      heading: "",
      html: "<p>Cody Woods<br>Founder, Operation Unchunk</p><p><em>Faith first. Family always. Progress every day.</em></p><p><strong>LESS CHUNK. MORE LIFE.</strong></p>",
    }),
    makeBlock("footer"),
  ];
}

export function welcomeEmailBlocks(): NewsletterBlock[] {
  return [
    makeBlock("header", { showIssue: false }),
    makeBlock("richText", {
      heading: "",
      html: `<p>Hey there!</p><p>First off, thank you for joining Operation Unchunk!</p><p>I'm Cody, a husband, dad, follower of Jesus Christ, and a guy who has a little more chunk than he'd like to admit. Okay, maybe a lot more.</p><p>I've spent years telling myself that I need to get healthier. I've started diets, made excuses, lost weight, gained it back, and said "I'll start Monday" more times than I can count.</p><p>But it's time for something to change.</p>`,
    }),
    makeBlock("richText", {
      heading: "The Why Behind the Weight",
      html: `<p>This journey isn't just about seeing a smaller number on the scale.</p><p>It's about honoring God with the life He's given me. It's about being a more present husband, an active father, and making memories with my children instead of watching from the sidelines.</p><p>It's about losing weight and gaining life.</p>`,
    }),
    makeBlock("richText", {
      heading: "What You've Signed Up For",
      html: `<p>Through The Daily UnChunk, I'm going to take you behind the scenes of my journey. You'll get:</p><ul><li>My daily weigh-ins and progress.</li><li>What I'm eating and drinking.</li><li>My exercise and daily activities.</li><li>The victories, struggles, and setbacks.</li><li>Father-son adventures and plenty of laughs.</li><li>Scripture and faith-based encouragement.</li><li>Honest reflections on what I'm learning along the way.</li></ul><p>I'm not a fitness expert. I'm not a nutritionist. I'm just an everyday guy who decided it's time to make a change.</p><p>You're not following a finished transformation. You're watching one happen.</p>`,
    }),
    makeBlock("richText", { heading: "Faith. Family. Health.", html: `<p>These are the three pillars behind Operation Unchunk.</p><p>One scripture that I want to keep at the center of this journey is:</p>` }),
    makeBlock("scripture"),
    makeBlock("richText", {
      heading: "",
      html: `<p>There will be good days and difficult days. I won't always get everything right, but through faith, discipline, and God's grace, I'll keep moving forward.</p>`,
    }),
    makeBlock("richText", {
      heading: "Now, I Want to Hear From You",
      html: `<p>Whether you're here to cheer me on, get a few laughs, or begin a journey of your own, I'd love to know what brought you here.</p><p>Hit reply and introduce yourself. If you're working toward a goal of your own, tell me about it!</p><p>We're all a work in progress, and there's no reason we have to do it alone.</p><p>Thank you for being here from the beginning. I'm excited to see where this journey takes us.</p><p>God bless,</p><p>Cody Woods<br>Founder, Operation Unchunk</p><p><em>Faith first. Family always. Progress every day.</em></p><p><strong>LESS CHUNK. MORE LIFE.</strong></p><p>P.S. If you're not already following me on TikTok, you can find me at <a href="https://www.tiktok.com/@operationunchunk">https://www.tiktok.com/@operationunchunk</a>. That's where you'll see the daily adventures, the laughs, and probably my son roasting me on a regular basis.</p>`,
    }),
    makeBlock("footer"),
  ];
}

export const WELCOME_DEFAULTS = {
  subject: "Welcome to Operation Unchunk! 🫡",
  previewText: "One dad, a whole lot of chunk, and a mission rooted in faith, driven by family, and bigger than weight loss.",
};
