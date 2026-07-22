// ai-config.js — Paste your Anthropic API key here
// This file is for local use only. Never share this file or commit it to git.

var AI_CONFIG = {
  // Paste your Claude API key below (starts with "sk-ant-...")
  apiKey: "YOUR_API_KEY_HERE",

  // Model to use — claude-haiku-4-5-20251001 is fast and cost-efficient for study tools
  model: "claude-haiku-4-5-20251001",

  // Max tokens for chat replies
  chatMaxTokens: 512,

  // Max tokens for exam generation
  examMaxTokens: 4096
};
