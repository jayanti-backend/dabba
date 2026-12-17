# Agent: Tests: menus, capacity, discovery

Source: `agent-aa0f1f210e03c9206.jsonl`

## User · 2026-12-16 17:23:17

QA Lead for "Dabba" (home-cooked meal subscriptions). Root: "/Users/coditas/Documents/AI Engineer/session 4 " (trailing space — quote paths). Docs only, no code.

Read: docs/specs/_TEMPLATE.md (test-case template part), docs/specs/menus.md, docs/specs/capacity.md, docs/specs/discovery.md, and docs/tests/cooks.md as a style example.

Write exactly three files, nothing else:
- docs/tests/menus.md (~30 cases)
- docs/tests/capacity.md (~30 cases; concurrency P0: N parallel reserves vs max, reserve+lower-max race, release idempotency, reallocation vs subscription contention)
- docs/tests/discovery.md (~25 cases; hard filters never weighted: allergen/Jain/area/capacity; new-cook boost; Bayesian rating; deterministic ordering; no PII)
Map each case to that spec's AC/FR IDs. Mark ~30% P0. Write each file as soon as it's drafted (one Write per file); keep moving — no long deliberation. Reply only: files written + case counts.

- `Bash` Read template, specs, and style example

> **tool result** <persisted-output>
> Output too large (49.9KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/bw4zln4yu.txt
> 
> Preview (first 2KB):
> # Spec template (every module spec MUST use these headings)
> 
> ```
> # <Module> — Specification
> Requirements covered: <IDs from docs/requirements.md>
> Open questions touched: <Q-IDs from open-questions.md>
> 
> ## 1. Purpose
> ## 2. Functional requirements      (numbered <MOD>-FR-n, each tagged with requirement IDs)
> ## 3. Business rules               (<MOD>-BR-n; any ambiguo … [+1601 chars]

- `Read` /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/bw4zln4yu.txt

> **tool result** 1	# Spec template (every module spec MUST use these headings)
> 2	
> 3	```
> 4	# <Module> — Specification
> 5	Requirements covered: <IDs from docs/requirements.md>
> 6	Open questions touched: <Q-IDs from open-questions.md>
> 7	
> 8	## 1. Purpose
> 9	## 2. Functional requirements      (numbered <MOD>-FR-n, each tagged with requirement IDs)
> 10	## 3. Business rules               (<MOD>-BR-n; any ambiguous rule = read from policy key, cite Q-ID, never hard-code)
> 11	## 4. Data model                   (exact Postgres DDL: tables, columns, types, constraints, indexes; money = bigint paise; dates = date; times = time … [+52592 chars]

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/menus.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/menus.md (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/capacity.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/capacity.md (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/discovery.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/discovery.md (file state is current in your context — no need to Read it back)

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/discovery.md

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/discovery.md has been updated successfully. (file state is current in your context — no need to Read it back)

### Assistant · 2026-12-16 17:27:19

I wrote all three test-case files. Each case maps to its spec's acceptance-criteria (AC) or functional-requirement (FR) IDs, or to a business rule or spec section where no AC fits. My P0 share came out above your ~30%.

| File | Cases | P0 |
|---|---|---|
| `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/menus.md` | 34 | 13 (38%) |
| `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/capacity.md` | 37 | 18 (49%) |
| `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/discovery.md` | 30 | 14 (47%) |

- **Capacity has the most P0s** because I marked every invariant and race case P0. That covers the 50- and 20-way parallel reserves, the reserve vs lowered-max race, release idempotency (sequential and concurrent), and reallocation vs a new subscription on the last slot. The concurrency cases must run on real Postgres 16, because the dev database only allows one connection.
- **Discovery's hard filters**: one test each for allergen, Jain, area and capacity shows a cook that would score top is still excluded. The other topics you asked for (new-cook boost, Bayesian rating, deterministic ordering, no personal data) all have tests too. I recomputed the spec's scoring example by hand and both scores match (0.706401 and 0.820000).

To get back to about 30%, I'd demote the input-validation and single-path cases in the discovery and menus lists first.
