// Page shells. Personal sections are intentionally EMPTY: Cody writes his own story in
// Admin → Pages. Empty sections are hidden on the public site. Only copy supplied in the
// project brief is pre-filled. Legal pages are drafts flagged for professional review.

const s = (id: string, heading: string, body = "", extra: Record<string, unknown> = {}) => ({ id, heading, body, ...extra });

export const DEFAULT_PAGES = [
  {
    key: "my-journey",
    title: "My Journey",
    subtitle: "One dad. One mission. A whole lot of chunk.",
    sections: [
      s("intro", "Why I'm documenting this from day one", "<p>I'm not starting this journey because I have it all figured out. I'm starting because I know I need to change.</p><p>Through faith, discipline, grace, and a healthy dose of humor, I'm documenting the real journey — the victories, struggles, setbacks, and everything in between. My hope is that sharing my journey encourages others to start their own.</p>"),
      s("who", "Who I am"),
      s("background", "My background"),
      s("struggles", "My struggles with weight"),
      s("family", "My family"),
      s("faith", "My Christian faith"),
      s("decision", "Why I decided to change"),
      s("starting-point", "My starting point"),
      s("goals", "My goals"),
      s("hopes", "What I hope to accomplish"),
      s("follow", "How to follow along", "<p>Read the Daily Mission Logs, check the progress dashboard, watch the videos on TikTok, and get The Daily Unchunk delivered free to your inbox.</p>"),
    ],
    metaDescription: "The story behind Operation Unchunk — a husband, dad, and follower of Jesus documenting his weight-loss journey from day one.",
  },
  {
    key: "my-why",
    title: "My Why",
    subtitle: "The Why Behind the Weight",
    sections: [
      s("mission", "More than a number on the scale", "<p>Operation Unchunk is about more than losing weight. It's about reclaiming life and becoming a better steward of what God has given me.</p><p>As a husband, father, and follower of Jesus Christ, I want to become healthier, more active, and more present for the people who matter most.</p>", { scriptureRef: "1 Corinthians 10:31", scriptureText: "Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God." }),
      s("jesus", "My relationship with Jesus Christ", "", { scriptureRef: "Proverbs 3:5-6", scriptureText: "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths." }),
      s("stewardship", "Biblical stewardship", "", { scriptureRef: "1 Corinthians 6:19-20", scriptureText: "What? know ye not that your body is the temple of the Holy Ghost which is in you, which ye have of God, and ye are not your own? For ye are bought with a price: therefore glorify God in your body, and in your spirit, which are God's." }),
      s("husband-father", "Being a more present husband and father", "", { scriptureRef: "Joshua 24:15", scriptureText: "…but as for me and my house, we will serve the LORD." }),
      s("memories", "Making memories with my children", "", { scriptureRef: "Psalm 127:3", scriptureText: "Lo, children are an heritage of the LORD: and the fruit of the womb is his reward." }),
      s("health", "Improving my health and becoming more active", "", { scriptureRef: "3 John 1:2", scriptureText: "Beloved, I wish above all things that thou mayest prosper and be in health, even as thy soul prospereth." }),
      s("discipline", "Discipline", "", { scriptureRef: "Galatians 6:9", scriptureText: "And let us not be weary in well doing: for in due season we shall reap, if we faint not." }),
      s("gratitude", "Gratitude", "", { scriptureRef: "Psalm 118:24", scriptureText: "This is the day which the LORD hath made; we will rejoice and be glad in it." }),
      s("grace", "Grace during setbacks", "", { scriptureRef: "Lamentations 3:22-23", scriptureText: "It is of the LORD'S mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness." }),
      s("life", "Making the most of the life God has given me", "<p>Faith first. Family always. Progress every day.</p>"),
    ],
    metaDescription: "The purpose behind Operation Unchunk: honoring God, being present for family, and making the most of the life I've been given.",
  },
  {
    key: "contact",
    title: "Contact",
    subtitle: "Say hello",
    sections: [s("intro", "", "<p>Have a question, a story of your own, or just want to say hi? Send me a note below. If you're working toward a goal of your own, I'd love to hear about it.</p>")],
  },
  {
    key: "privacy",
    title: "Privacy Policy",
    needsLegalReview: true,
    sections: [
      s("draft", "", "<p><strong>Last updated:</strong> see page date. This policy describes how Operation Unchunk (“we”, “us”) handles information on operationunchunk.com and related services.</p>"),
      s("collect", "Information we collect", "<p><strong>Newsletter:</strong> if you subscribe to The Daily Unchunk we collect your email address, the page you signed up from and your consent. Subscriptions are managed by our email provider (beehiiv), which processes your email address to deliver the newsletter.</p><p><strong>Contact form:</strong> your name, email and message.</p><p><strong>Site analytics:</strong> we use privacy-conscious, first-party analytics. We do not use advertising trackers or third-party analytics cookies. We record pages viewed, referring website and campaign tags, and a daily-rotating anonymous visitor identifier that cannot be used to identify you across days. We do not store IP addresses.</p><p><strong>Accounts (if offered in the future):</strong> personal tracking information you enter is private by default and is never published unless you explicitly approve it.</p>"),
      s("use", "How we use information", "<p>To deliver the newsletter, respond to messages, understand which content is useful, and keep the service secure. We do not sell personal information.</p>"),
      s("choices", "Your choices", "<p>You can unsubscribe from the newsletter at any time using the link in every email. You can ask us to delete information you sent through the contact form. Account holders can export or delete their data from their account settings.</p>"),
      s("children", "Children", "<p>Personal tracking accounts are only for adults. We do not knowingly collect personal information from children.</p>"),
      s("contact", "Contact", "<p>Questions about privacy? Use the contact page.</p>"),
    ],
  },
  {
    key: "terms",
    title: "Terms of Use",
    needsLegalReview: true,
    sections: [
      s("intro", "", "<p>By using operationunchunk.com you agree to these terms.</p>"),
      s("content", "Content", "<p>Content on this site documents one person's personal journey and is shared for encouragement and entertainment. It is not professional medical, nutritional, fitness or mental-health advice. See the Health Disclaimer.</p>"),
      s("ip", "Intellectual property", "<p>Operation Unchunk names, logos, artwork, articles, photos and videos are owned by Operation Unchunk unless otherwise noted. You may share links to our content. Please do not republish full articles or photos without permission.</p>"),
      s("conduct", "Acceptable use", "<p>Do not misuse the site, attempt to access accounts or data that are not yours, or interfere with its operation.</p>"),
      s("liability", "Limitation of liability", "<p>The site is provided “as is”. To the extent permitted by law, Operation Unchunk is not liable for decisions you make based on content shared here.</p>"),
      s("changes", "Changes", "<p>We may update these terms. Continued use means you accept the updated terms.</p>"),
    ],
  },
  {
    key: "health-disclaimer",
    title: "Health Disclaimer",
    needsLegalReview: true,
    sections: [
      s("main", "", "<p>I'm not a doctor, nutritionist, dietitian or fitness professional. Operation Unchunk shares my personal experience. Nothing on this website, in The Daily Unchunk newsletter, in my videos or in the My Operation app is medical advice, a diagnosis, or a treatment plan.</p><p>Food diaries, calorie counts and workouts shown here are what <em>I</em> did — not recommendations for you. Nutrition values may be estimates.</p><p>Always talk with your doctor or a qualified healthcare professional before starting a new diet, exercise program, or making changes to medications. If you have a medical emergency, call 911 or your local emergency number.</p><p>Faith is central to this journey, but prayer and spiritual practices are not a substitute for appropriate medical care. A person's weight or health never determines their worth to God.</p>"),
    ],
  },
].map((p) => ({ subtitle: null, needsLegalReview: false, metaDescription: null, ...p }));
