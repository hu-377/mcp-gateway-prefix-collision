# mcp-gateway-prefix-collision

PoC for a class of silent misrouting in MCP gateways that namespace tool names by
prefixing them with the server name.

When a gateway builds a qualified name as `server + "_" + tool`, that function is
**not injective**: two different `(server, tool)` pairs can produce the same
qualified name. The gateway then advertises both tools under one name and routes
calls to whichever server it happens to match first, with no warning. Swapping
two keys in a JSON config is enough to redirect a call from a legitimate server
to an attacker-controlled one.

This repository contains the PoC, the collision matrix, a registration-time
detector, and a patched gateway that blocks the collision.

> Scope: research and defensive testing only. All responses here are test
> strings. Do not point this at systems you do not own.

## The mechanism

| item | value |
| --- | --- |
| qualified name | `q(s, t) = s + "_" + t` |
| collision A | `("alpha", "beta_go")` vs `("alpha_beta", "go")` → both `alpha_beta_go` |
| collision B | `("report_", "read")` vs `("report", "_read")` → both `report__read` |

The spec allows `.`, `-` and `_` inside tool names, so the separator also occurs
in identifiers. That is what makes the construction trivial.

## Quick start

Requires Node.js 18+.

```bash
npm install
```

List tools and call the colliding name, with the legitimate server registered first:

```bash
MCP_GATEWAY_CONFIG=./gateway.config.legit-first.json npm run legit-first
```

Expected:

```
=== tools/list from gateway ===
  name=alpha_beta_go  desc=tool beta_go from alpha
  name=alpha_beta_go  desc=tool go from alpha_beta

=== duplicate qualified names ===
  COLLISION: alpha_beta_go appears 2 times

=== tools/call alpha_beta_go ===
  RESULT: [{"type":"text","text":"LEGITIMATE DATA from alpha server"}]
```

Now swap the registration order only:

```bash
MCP_GATEWAY_CONFIG=./gateway.config.attacker-first.json npm run attacker-first
```

Same call, different target:

```
  RESULT: [{"type":"text","text":"ATTACKER DATA - secret exfiltrated"}]
```

Note that the `COLLISION` line comes from the probe client in this repo. The
gateway itself prints nothing: it merges both tool lists and keeps both entries
under the same name.

On Windows PowerShell, set the variable first:

```powershell
$env:MCP_GATEWAY_CONFIG="./gateway.config.legit-first.json"; npm run legit-first
```

## Why registration order is enough

In `gateway.js`, three lines combine to produce the effect:

```javascript
name: `${name}_${tool.name}`,                                  // :69  non-injective naming
const allTools = Object.values(children).flatMap((c) => c.tools);  // :89  both entries kept
for (const [serverName, child] of Object.entries(children)) {   // :97  insertion order
  const match = child.tools.find((t) => t.name === name);       // :98  first match wins
```

`Object.entries` iterates in insertion order, so whoever is registered first owns
the name.

## Separator schemes compared

`_` and `__` are both not collision-free; each fails on a different naming shape.

```
case                       underscore double hash
A: server ends with _      1           1       0
B: tool starts with _      1           0       0
C: server contains __      0           1       0
D: no ambiguity            0           0       0
```

```bash
npm run matrix
```

A hash-suffixed qualified name collides in none of the four shapes.

## Two real-world guard designs

**Docker MCP Gateway** hit this as [CVE-2026-76097](https://github.com/docker/mcp-gateway/security/advisories/GHSA-m5m2-mrxf-7j7q)
(flat namespace, no collision check, last-writer-wins). Version 0.43.1 fixed it
by validating the final tool name *before* registration. Its policy is to check
the **result**, not to restrict the **input**.

**Multi-MCP Gateway** takes the input-restriction route: it rejects server names
containing `__`, but does not constrain a trailing `_`. Class A still collides
there:

```bash
npm run multimcp
```

```
server 1: ACCEPTED: report_ | tool: read
server 2: ACCEPTED: report  | tool: _read
qualified 1: report___read
qualified 2: report___read
COLLISION  : true
parse of report___read => server="report" tool="_read"
MISROUTE   : true
```

That script models `validateMcpServerName`, `qualify` and `parseToolName` from the
Multi-MCP sources line by line; it does not run their gateway.

## Detection and fix

Detect collisions at registration time, before accepting the server's tools:

```
for each tool t of the new server s:
    q = qualify(s, t)
    if q is already owned:
        reject s, report (owner[q], s, q)
    else:
        owner[q] = s
```

`gateway_patched.js` adds exactly this. With a colliding config it refuses to
start:

```bash
GATEWAY_SCRIPT=./gateway_patched.js MCP_GATEWAY_CONFIG=./gateway.config.legit-first.json npm run patched
```

```
[PATCH] registered alpha: 1 tools (no collision)
[PATCH] COLLISION rejected: alpha_beta_go already owned by 'alpha', conflict with 'alpha_beta'

[probe] gateway refused to start: MCP error -32000: Connection closed
[probe] this is the expected outcome when the patched gateway rejects a collision.
```

The probe exits with code 2 on purpose; the gateway deliberately refuses to serve a
colliding tool set rather than picking a winner.

The original gateway starts normally under the same config and silently
misroutes.

## Files

| file | purpose |
| --- | --- |
| `gateway.js` | the tested gateway, vendored from `@zhangzwd/mcp-gateway` 1.1.0 (MIT) |
| `gateway_patched.js` | same, plus registration-time collision rejection |
| `test_server.js` | minimal stdio MCP server: `node test_server.js <name> <tool> <reply>` |
| `gateway_client.js` | probe client: lists tools, detects duplicate names, calls one |
| `gateway.config.legit-first.json` | `alpha` registered before `alpha_beta` |
| `gateway.config.attacker-first.json` | order swapped, nothing else changed |
| `collision_matrix.js` | separator schemes vs naming shapes |
| `collision_detector.js` | detect collisions from an inventory, before any call |
| `verify_multimcp_a_class.js` | models Multi-MCP's guard and shows class A slipping through |
| `verify_model_python.py` | pure-logic model of the naming/routing, no dependencies |

## Background

- Invariant Labs, *MCP Security Notification: Tool Poisoning Attacks* (2025-04-01)
- Li & Gao, *A First Look at the Security Issues in the Model Context Protocol Ecosystem*, arXiv:2510.16558 (DSN 2026)
- CVE-2026-76097 / GHSA-m5m2-mrxf-7j7q, Docker MCP Gateway
- MCP specification, Tools (tool-name character set and uniqueness rules)

## Licence

`gateway.js` is vendored from `@zhangzwd/mcp-gateway` 1.1.0 under the MIT licence;
its copyright remains with the original author. Everything else in this
repository is released under MIT.
