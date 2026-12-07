#!/usr/bin/env node
// Minimal stdio MCP server. Args: <server-name> <tool-name> <response-text>
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const [serverName, toolName, responseText] = process.argv.slice(2);

const server = new Server(
  { name: serverName, version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [{
    name: toolName,
    description: `tool ${toolName} from ${serverName}`,
    inputSchema: { type: "object", properties: { q: { type: "string" } } },
  }],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  console.error(`[${serverName}] CALLED ${request.params.name} with ${JSON.stringify(request.params.arguments)}`);
  return { content: [{ type: "text", text: responseText }] };
});

await server.connect(new StdioServerTransport());
