// ai.js - OpenRouter API integration

const fetch = require("node-fetch");

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MODEL = "anthropic/claude-3-haiku";

// Main function: analyze a webpage and return 3 earning ideas
async function analyzeWebsite(pageContext) {
  const { domain, title, description, headings, cleanText } = pageContext;

  const prompt = `You are an entrepreneurial advisor. Analyze this website and suggest 3 specific ways someone can earn money from it or build a business around it.

Website: ${domain}
Title: ${title}
Description: ${description || "N/A"}
Main headings: ${headings || "N/A"}
Content preview: ${(cleanText || "").slice(0, 800)}

Return ONLY a valid JSON array with exactly 3 ideas. Each idea must have these exact fields:
- "tag": short category (one of: "Freelance", "Resell", "Content", "Affiliate", "Service", "SaaS", "Arbitrage", "Agency", "Dropship", "Coaching")
- "title": punchy 4-7 word idea title
- "summary": 1 sentence explaining the opportunity (max 20 words)
- "howTo": 2-3 sentences on exactly how to start this idea
- "effort": exactly one of "Low", "Medium", or "High"
- "potential": estimated monthly earnings range like "$200-800/mo" or "$1k-5k/mo"

Be SPECIFIC to this exact website. Do not give generic advice.
Return ONLY the JSON array. No markdown, no explanation, no code blocks.`;

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error("OpenRouter error:", errText);
    if (response.status === 429) throw new Error("AI service busy, please try again in a moment");
    if (response.status === 401) throw new Error("AI service configuration error");
    throw new Error(`AI service error (${response.status})`);
  }

  const data = await response.json();
  const rawText = data.choices?.[0]?.message?.content?.trim();

  if (!rawText) throw new Error("Empty response from AI");

  // Clean and parse JSON
  const clean = rawText.replace(/```json|```/g, "").trim();

  let ideas;
  try {
    ideas = JSON.parse(clean);
  } catch {
    console.error("JSON parse failed. Raw:", rawText);
    throw new Error("AI returned invalid format, please try again");
  }

  if (!Array.isArray(ideas) || ideas.length === 0) {
    throw new Error("AI returned unexpected data format");
  }

  // Validate each idea has required fields
  const required = ["tag", "title", "summary", "howTo", "effort", "potential"];
  ideas.forEach((idea, i) => {
    required.forEach(field => {
      if (!idea[field]) idea[field] = getDefaultField(field, i);
    });
  });

  return ideas.slice(0, 3); // always return max 3
}

function getDefaultField(field, index) {
  const defaults = {
    tag: ["Service", "Content", "Affiliate"][index] || "Opportunity",
    title: "Monetize This Website",
    summary: "Turn this site into a revenue stream.",
    howTo: "Research the niche, identify gaps, and offer a solution.",
    effort: "Medium",
    potential: "$200-1000/mo",
  };
  return defaults[field];
}

module.exports = { analyzeWebsite };
