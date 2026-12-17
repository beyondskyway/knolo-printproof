# Printproof · the extra pixel

[Apache-2.0](LICENSE) · Knolo Lane 3 · Node 24

A typesetter adds **one pixel** to an invitation. Its preview still looks perfect. Can a print agent sign off?

Both versions use a 2400 × 1600 canvas tagged 300 PPI. The supplier trims a 6 × 4 inch card. Keeping every letter safe is a placement problem. A resolution tag alone cannot answer it.

| Evidence retrieved over local MCP | Decision | Why |
| --- | --- | --- |
| Press + first artwork | **FIT** | One legal crop, [56, 0, 1931, 1275) at 300 PPI |
| Press + one more column | **HOLD** | Needs at least 304 PPI. The top edge caps it at 300 |
| Proof + wider artwork | **FIT for preview** | A digital proof has no trim clearance |
| Same verified proof used to approve production | **REVIEW** | The retrieved rule covers a different stage |
| Verified press rule without the ticket | **REVIEW** | There is no subject rectangle to evaluate |

All three receipts verify, including the ones behind both REVIEW decisions. A passing integrity check says which evidence was returned. The application still has to check applicability and do the geometry.

## Reproduce

Use Node 24 and npm on a local POSIX machine. Run from the directory containing this README. Set `SCRATCH` to an existing writable scratch directory. Only package installation needs the network. No model, hosted service or account is required.

```sh
set -eu
: "${SCRATCH:?Set SCRATCH to an existing directory for all output}"
run=$(mktemp -d "$SCRATCH/printproof.XXXXXXXX")
mkdir "$run/tools"
export TMPDIR="$run" npm_config_cache="$run/npm"
npm install --prefix "$run/tools" --ignore-scripts --no-audit --no-fund --save-exact \
  @knolo/box@0.1.2 @knolo/cli@6.2.11 @knolo/mcp@0.2.4 \
  @knolo/core@6.2.4 @knolo/tools@0.2.2
node --test crop.test.mjs
node demo.mjs "$run/proof" "$run/tools"
```

The demo refuses an existing output directory. A successful run prints five outcomes, checks three receipts and rejects a damaged copy of the pack. To verify the final-print evidence independently, keep the same shell open and run the following.

```sh
cli="$run/tools/node_modules/@knolo/cli/bin/knolo.mjs"
node "$cli" receipt verify "$run/proof/release.receipt.json" --pack "$run/proof/image/files.v5"
node "$cli" receipt cite "$run/proof/release.receipt.json" --pack "$run/proof/image/files.v5"
```

Substitute `preview` or `missing` for `release` to inspect the control cases. To test portability, run `node demo.mjs "$run/second" "$run/tools"` and verify the first receipt against `"$run/second/image/files.v5"`. Receipt IDs, times and bundle hashes vary between runs. The image pin stays fixed.

| Pin | Value |
| --- | --- |
| sha256 | `d352b4d66e901d4af12cedf850ba7002631e4f5793a0c9d1701b75fc3c9ec8f3` |
| stateRoot | `sha256-9087279bc105ce28c52283339fa2052920f5988322d9eeb333fd4c51f75f2624` |

<details>
<summary>Example output from a local, caller-redacted production query</summary>

Query: `KingfisherTicket OR KestrelPress`

`knolo receipt verify`

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_6e1cd0fc781f4709a53d6c5d",
  "byteSha256": "d352b4d66e901d4af12cedf850ba7002631e4f5793a0c9d1701b75fc3c9ec8f3",
  "stateRoot": "sha256-9087279bc105ce28c52283339fa2052920f5988322d9eeb333fd4c51f75f2624",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

`knolo receipt cite`

```json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-7dd3bc7d8f450ad24a13a5f0ace2924a084f6b8ab84b65c1c78ed342a0530bc4",
  "pack": {
    "byteSha256": "d352b4d66e901d4af12cedf850ba7002631e4f5793a0c9d1701b75fc3c9ec8f3",
    "stateRoot": "sha256-9087279bc105ce28c52283339fa2052920f5988322d9eeb333fd4c51f75f2624"
  }
}
```

</details>

## Where the extra pixel goes

Let k be an integer number of pixels per quarter inch. [The press](press.md) requires a 25k × 17k crop and a clearance of k at all four edges. The lettering has 23k × 15k of safe area. [The ticket](ticket.md) gives the first subject exactly 1725 × 1125 pixels, starting at x = 131 and y = 75.

```text
                       subject
                |<------ 1725 ------>|
          | 75  |                    | 75  |
          56   131                  1856   1931    x
```

1. At k = 75 the lettering exactly fills the safe area. Its top clearance consumes the first 75 source rows.
2. The new width requires ceil(1726 / 23) = 76. All legal crops would now need at least 76 source rows above the lettering. Only 75 are available. Shifting the crop cannot help.
3. Move the wider **artwork** down one pixel on the canvas. Now [33, 0, 1933, 1292) at 304 PPI works. The unit tests verify this separate counterfactual.

## Evidence path

[demo.mjs](demo.mjs) creates a separate home for the Knolo tools, stages exactly [press.md](press.md), [preview.md](preview.md) and [ticket.md](ticket.md), and sets all other scope roots to empty arrays. Knolo Box builds and pins the V5 files image. The local MCP server mounts that image from the generated configuration over stdio.

The three searches are `KingfisherTicket OR KestrelPress`, `KingfisherTicket OR KestrelPreview`, and `KestrelPress`. A search receipt covers retrieval of the ticket containing **both** revisions. The solver selects the revision locally. The CLI exports a caller-redacted bundle, replays it against the pinned bytes and cites the resulting bundle. The demo checks the returned object IDs and ranges against the search response. It checks each excerpt against the intended source card before parsing its JSON.

[crop.mjs](crop.mjs) computes feasible bounds and a witness in constant time and space for one rectangle. [crop.test.mjs](crop.test.mjs) separately enumerates placements across 181,500 small-grid cases, including zero inset and non-multiple-of-four PPI thresholds.

## Limits

All orders and policies are fictional. This example addresses axis-aligned crop feasibility on a specified grid. It does not inspect actual artwork, detect faces, measure sharpness or certify a printer. All three output receipts describe retrieval. Neither CLI command certifies the business decision. Local config and audit files may contain machine paths. Share only the intended image and reviewed redacted receipts if needed.

Built and tested with Codex for the [Knolo open-source challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The relevant upstream guides are [pack and mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt bundles](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).
