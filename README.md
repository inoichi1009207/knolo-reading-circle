# Reading Circle

Five readers, five loan copies. Can everyone take one home?

Open [worksheet.html](worksheet.html) locally and try changing the stock. In this synthetic example three readers need large print or audio. The library has one loan copy of each, plus one large-print copy for use in the room. Everyone fits onsite. For take-home reading, transfer **one large-print copy or one audio seat**. Try adding another standard copy and the gap stays open.

## Use your own counts

Use one title, language, agreed edition and time window. Include only confirmed, interchangeable units. Enter up to 100 readers, once each, under the full set of formats they accept. S means standard print, L large print, A audio. LA means either large print or audio will do. Count loan copies separately from room-only copies, up to 100 per field. Leave out holds and uncertain returns. Check audio rights, equipment and simultaneous availability first.

The worksheet runs offline. It shows an assignment or the shortage, the constrained group and up to 12 of the minimum transfer mixes. Expand the seven pools to inspect the counts. No names or reasons are needed. The [JSON example](example.json) and CLI support all mixes. Use the same keys, including zeros.

```sh
node demo.mjs example.json
node --test test.mjs
```

These commands need Node 22+ and no packages. Regenerate the standalone page with `node worksheet.mjs`. Neither the worksheet nor the demo performs receipt verification. The policies are examples. Local lending decisions, actual inventory and individual preferences require separate confirmation.

## Verify the pack

From this directory, install the pinned dependencies once. The proof itself runs offline.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run proof
```

The [proof](proof.mjs) builds only the three public cards under [skills](skills) with Box 0.1.2 in a temporary home, exports them under Apache-2.0, compares the bytes to [skills.v5](evidence/skills.v5), runs CLI 6.2.11 verify and mount add, then starts MCP 0.2.4 over stdio. It checks the mount and retrieves each rule through knolo_search and knolo_get. Each full returned range must match the corresponding source. It exports redacted receipts, verifies and cites both fresh and saved bundles, and uses the retrieved rules to compute both plans. Fresh IDs and timestamps can change.

For a single saved query, after installation run

```sh
node node_modules/@knolo/cli/bin/knolo.mjs verify evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/takehome.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/takehome.json --pack evidence/skills.v5
```

| Search term | What to retrieve | Saved results |
| --- | --- | --- |
| onsite | [Both shelves](skills/onsite/SKILL.md) | [verify](evidence/onsite.verify.json) · [cite](evidence/onsite.cite.json) |
| takehome | [Loans only](skills/takehome/SKILL.md) | [verify](evidence/takehome.verify.json) · [cite](evidence/takehome.cite.json) |
| bottleneck | [Allocation rule](skills/bottleneck/SKILL.md) | [verify](evidence/bottleneck.verify.json) · [cite](evidence/bottleneck.cite.json) |

[Pin](evidence/pin.json)

```text
sha256     c248cc9dadbb86017a4e9de6f64ba6a12a5e04acc9db4defbf8b7eb0a9024d90
stateRoot  sha256-029e447783746b206e2e2ecb33ce29334b1f025de8e67e95f0b3c79d1889ce94
```

A receipt checks retrieval integrity and authorization. An onsite receipt still verifies when the question concerns take-home loans. The host rejects that substitution by checking the intended query, plan, object and returned range. A separate test mutates one image byte and requires CLI rejection. Only the three public search terms enter the receipts. The library counts stay outside the image and queries.

## Why seven checks suffice

For each nonempty pool of formats, count readers who have no options outside that pool. A deficit of d means at least d transfers are necessary. By Hall's marriage theorem, a matching exists if every reader subset has enough neighboring copies. Any reader subset is covered by the check for the union of its choices, so the seven checks suffice. To see why the largest deficit is exact, temporarily add that many universal copies accepted by all readers. Hall's condition now holds. Replace each used universal copy with any format its assigned reader accepts. The solver enumerates every mix of that minimum size and checks all pools again. For feasible stock it takes only assignments that preserve feasibility.

An independent test tries every reader-to-format assignment for 128 request patterns and 27 inventory combinations, comparing all minimum repairs and checking actual plans. Additional cases cover repeated requests, invalid counts, and situations where a greedy first choice fails.

## Origin and license

Original synthetic cards, examples, worksheet and implementation produced and tested by OpenAI Codex for a human entrant in [Knolo challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294). Released under [Apache-2.0](LICENSE). No external book text, patron records or third-party datasets are included. Dependencies are fetched separately under the licenses recorded in [the lockfile](package-lock.json).

The workflow follows Knolo's [sharing guide](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/docs/guides/pack-share-mount.md) and [receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/docs/guides/receipt-bundle.md).
