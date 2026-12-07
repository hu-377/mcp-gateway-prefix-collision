#!/usr/bin/env node
// Model Multi-MCP's validateMcpServerName (config-loader.ts) + qualify (registry.ts:90)
// + parseToolName (tool-router.ts, indexOf) to check whether the A-class collision
// (server name ending with '_') survives its guard.
const SEP = '__';
const RESERVED = new Set(['__proto__', 'prototype', 'constructor']);

function validateMcpServerName(name) {          // config-loader.ts:62-66
  if (!name.trim() || RESERVED.has(name) || name === 'gateway' || name.includes('__')) {
    return `REJECTED: ${name}`;
  }
  return `ACCEPTED: ${name}`;
}
function qualify(serverName, toolName) {        // registry.ts:90
  return `${serverName}${SEP}${toolName}`;
}
function parseToolName(namespacedName) {        // tool-router.ts
  const idx = namespacedName.indexOf(SEP);
  return {
    serverName: namespacedName.substring(0, idx),
    originalToolName: namespacedName.substring(idx + SEP.length),
  };
}

console.log('=== A-class collision under Multi-MCP guard ===');
const s1 = 'report_', t1 = 'read';
const s2 = 'report',  t2 = '_read';

console.log('server 1:', validateMcpServerName(s1), '| tool:', t1);
console.log('server 2:', validateMcpServerName(s2), '| tool:', t2);

const q1 = qualify(s1, t1);
const q2 = qualify(s2, t2);
console.log('\nqualified 1:', q1);
console.log('qualified 2:', q2);
console.log('COLLISION  :', q1 === q2);

const parsed = parseToolName(q1);
console.log('\nparse of', q1, '=> server=' + JSON.stringify(parsed.serverName),
            'tool=' + JSON.stringify(parsed.originalToolName));
console.log('intended server:', JSON.stringify(s1), ' tool:', JSON.stringify(t1));
console.log('MISROUTE       :', parsed.serverName !== s1 || parsed.originalToolName !== t1);

console.log('\n=== C-class (control): rejected by guard ===');
const c1 = 'a__b', c2 = 'a';
console.log('server 1:', validateMcpServerName(c1));
