#!/usr/bin/env node
// Collision matrix across separator schemes and inventory shapes.
// Each inventory is a list of (server, tool) pairs that map to the SAME or DIFFERENT qualified names.
function q(server, tool, scheme) {
  if (scheme === "underscore") return `${server}_${tool}`;
  if (scheme === "double") return `${server}__${tool}`;
  if (scheme === "hash") {
    let h = 2166136261;
    for (const c of `${server}\u0000${tool}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return `${server}_${tool}_${(h>>>0).toString(16).slice(0,6)}`;
  }
}
function countCollisions(inv, scheme) {
  const s = new Set(); let c = 0;
  for (const [server, tool] of inv) {
    const name = q(server, tool, scheme);
    if (s.has(name)) c++; else s.add(name);
  }
  return c;
}
const cases = [
  { name: "A: server ends with _", inv: [["report_", "read"], ["report", "_read"]] },
  { name: "B: tool starts with _", inv: [["alpha", "beta_go"], ["alpha_beta", "go"]] },
  { name: "C: server contains __", inv: [["a__b", "c"], ["a", "b__c"]] },
  { name: "D: no ambiguity", inv: [["github", "read"], ["gitlab", "read"]] },
];
console.log("=== COLLISION MATRIX ===");
console.log("case".padEnd(26), "underscore", "double", "hash");
for (const c of cases) {
  const u = countCollisions(c.inv, "underscore");
  const d = countCollisions(c.inv, "double");
  const h = countCollisions(c.inv, "hash");
  console.log(c.name.padEnd(26), String(u).padEnd(11), String(d).padEnd(7), String(h));
  console.log("   ", c.inv.map(([s,t])=>`${s}.${t} -> ${q(s,t,'underscore')}`).join("  |  "));
}
