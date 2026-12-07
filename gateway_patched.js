#!/usr/bin/env node
// Patched gateway: reject qualified-name collisions at registration time.
// Diff from original gateway.js is only the collision check block below.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { readFileSync } from "fs";

const configPath = process.env.MCP_GATEWAY_CONFIG;
const config = JSON.parse(readFileSync(configPath, "utf-8"));
const serverConfigs = config.mcpServers;
const children = {};
const nameOwners = new Map();   // qualified name -> server

for (const [name, cfg] of Object.entries(serverConfigs)) {
  const transport = new StdioClientTransport({ command: cfg.command, args: cfg.args || [] });
  const client = new Client({ name: `gateway-${name}`, version: "1.0.0" });
  await client.connect(transport);
  const result = await client.listTools();
  const tools = result.tools.map(t => ({ ...t, name: `${name}_${t.name}` }));

  // PATCH: detect collision BEFORE accepting this server's tools
  for (const t of tools) {
    const owner = nameOwners.get(t.name);
    if (owner) {
      console.error(`[PATCH] COLLISION rejected: ${t.name} already owned by '${owner}', conflict with '${name}'`);
      process.exit(2);
    }
  }
  for (const t of tools) nameOwners.set(t.name, name);

  children[name] = { client, tools };
  console.error(`[PATCH] registered ${name}: ${tools.length} tools (no collision)`);
}
console.error("[PATCH] all tools registered; gateway ready");

const server = new Server({ name: "mcp-gateway-patched", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.values(children).flatMap(c => c.tools),
}));
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  for (const [serverName, child] of Object.entries(children)) {
    const match = child.tools.find(t => t.name === req.params.name);
    if (match) {
      const originalName = req.params.name.slice(serverName.length + 1);
      return await child.client.callTool({ name: originalName, arguments: req.params.arguments });
    }
  }
  throw new Error(`unknown tool: ${req.params.name}`);
});
await server.connect(new StdioServerTransport());
