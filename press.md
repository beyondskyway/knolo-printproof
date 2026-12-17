# Kestrel release | KestrelPress | edition B

These are invented production rules for this demo. Apply only to final landscape output. A proof cannot authorize printing. The subject rectangle must survive a cut with clearance. Do not infer the rectangle from a thumbnail or a file's nominal DPI.

```json
{"stage":"release","edition":"B","cols":25,"rows":17,"inset":1,"minPpi":300}
```

The trimmed card is 6 by 4 inches. Add one eighth inch of bleed at every edge. Keep the subject one eighth inch inside trim. The outer crop therefore measures 25 by 17 quarter inches. Its protected interior measures 23 by 15 quarter inches. The supplier requires a whole number k of native pixels per quarter inch, with 4k pixels per inch. Never upscale or rotate.

For a source of W by H and half-open subject [L,R) by [T,B), the subject must fit the interior. This requires k at least max(75, ceil((R-L)/23), ceil((B-T)/15)). The crop must fit the source and leave a full k at each subject edge. Hence k is at most min(floor(W/25), floor(H/17), L, T, W-R, H-B).

The bounds are sufficient. Pick k at the upper bound if the interval is nonempty. The legal x origins run from max(0,R-24k) to min(W-25k,L-k), the y origins from max(0,B-16k) to min(H-17k,T-k). Intersecting these constraints gives the same bounds on k. Report the crop coordinates or the two conflicting limits. If inputs are unknown, request review.
