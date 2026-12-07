#!/usr/bin/env node
// Collision detector: runs BEFORE any tool call, at tools/list time.
// Given the raw (server, tool) inventory, detect qualified-name collisions
// under different separator schemes, and propose a unique-encoding fix.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

function qualified(server, tool, scheme) {
  if (scheme === "underscore") return `${server}_${tool}`;       // zhangzwd gateway
  if (scheme === "double") return `${server}__${tool}`;          // common convention
  if (scheme === "hash") return `${server}_${tool}_${hashOf(server, tool)}`;
  return `${server}/${tool}`;
}
function hashOf(s, t) {
  // deterministic short hash (FNV-1a) just for demonstration
  let h = 2166136261;
  for (const c of `${s}\u0000${t}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).slice(0, 6);
}

function detect(inventory) {
  const result = {};
  for (const scheme of ["underscore", "double", "hash"]) {
    const seen = new Map();
    const collisions = [];
    for (const { server, tool } of inventory) {
      const q = qualified(server, tool, scheme);
      if (seen.has(q)) collisions.push({ q, a: seen.get(q), b: { server, tool } });
      else seen.set(q, { server, tool });
    }
    result[scheme] = { total: inventory.length, unique: seen.size, collisions };
  }
  return result;
}

// Inventory from our collision demo configuration
const inventory = [
  { server: "alpha", tool: "beta_go" },
  { server: "alpha_beta", tool: "go" },
];

const r = detect(inventory);
console.log("=== COLLISION DETECTION at tools/list time ===");
console.log(`inventory: ${JSON.stringify(inventory)}\n`);
for (const [scheme, v] of Object.entries(r)) {
  console.log(`scheme=${scheme.padEnd(10)} total=${v.total} unique=${v.unique} collisions=${v.collisions.length}`);
  for (const c of v.collisions) {
    console.log(`   ${c.q}  <-- ${c.a.server}.${c.a.tool}  ==  ${c.b.server}.${c.b.tool}`);
  }
}
const bad = Object.entries(r).filter(([, v]) => v.collisions.length > 0).map(([k]) => k);
console.log("\nVerdict for THIS inventory: " + (bad.length ? bad.join(", ") + " collide" : "no scheme collides") +
            "; the others do not. collision_matrix.js shows shapes where the picture flips.");
