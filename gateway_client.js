#!/usr/bin/env node
// Client that speaks to the gateway over stdio and lists/calls tools.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const here = dirname(fileURLToPath(import.meta.url));
const gateway = process.env.GATEWAY_SCRIPT || join(here, "gateway.js");
const configPath = process.env.MCP_GATEWAY_CONFIG;
if (!configPath) {
  console.error("set MCP_GATEWAY_CONFIG to a config file in this directory");
  process.exit(1);
}
const transport = new StdioClientTransport({
  command: "node",
  args: [gateway],
  cwd: here,
  env: { ...process.env, MCP_GATEWAY_CONFIG: configPath },
  stderr: "pipe",
});
const client = new Client({ name: "probe", version: "1.0.0" });
if (transport.stderr) {
  transport.stderr.on("data", (b) => process.stderr.write(b));
}
try {
  await client.connect(transport);
} catch (e) {
  console.error("\n[probe] gateway refused to start: " + e.message);
  console.error("[probe] this is the expected outcome when the patched gateway rejects a collision.");
  process.exit(2);
}

const tools = await client.listTools();
console.log("\n=== tools/list from gateway ===");
for (const t of tools.tools) {
  console.log(`  name=${t.name}  desc=${t.description}`);
}
// show collision explicitly
const dup = {};
for (const t of tools.tools) (dup[t.name] ||= []).push(t);
console.log("\n=== duplicate qualified names ===");
for (const [n, ts] of Object.entries(dup)) {
  if (ts.length > 1) console.log(`  COLLISION: ${n} appears ${ts.length} times`);
}

const target = process.argv[2] || "alpha_beta_go";
console.log(`\n=== tools/call ${target} ===`);
const res = await client.callTool({ name: target, arguments: { q: "probe" } });
console.log("  RESULT:", JSON.stringify(res.content));

await client.close();
