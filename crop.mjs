// Coordinates are integer boundaries. Right and bottom are exclusive.
export function decide(job, spec) {
  const review = { status: 'REVIEW' }
  if (!Array.isArray(job) || job.length !== 6 || !spec) return review
  const { cols, rows, inset, minPpi } = spec
  const [w, h, l, t, r, b] = job
  for (const v of [w,h,l,t,r,b,cols,rows,inset,minPpi]) {
    if (!Number.isSafeInteger(v) || v < 0 || v > 10_000_000) return review
  }
  if (l >= r || t >= b || r > w || b > h || cols <= 2*inset ||
      rows <= 2*inset || minPpi === 0) return review

  // k = pixels per quarter inch. All feasible k form an integer interval.
  const min = Math.max(Math.ceil(minPpi / 4), Math.ceil((r-l) / (cols-2*inset)),
                       Math.ceil((b-t) / (rows-2*inset)))
  let max = Math.min(Math.floor(w / cols), Math.floor(h / rows))
  if (inset) max = Math.min(max, Math.floor(Math.min(l,t,w-r,h-b) / inset))
  if (min > max) return { status: 'HOLD', min, max }

  // Pick the highest native density and the first legal origin, in reading order.
  const x = Math.max(0, r-(cols-inset)*max)
  const y = Math.max(0, b-(rows-inset)*max)
  return { status: 'FIT', min, max, ppi: 4*max, rect: [x, y, x+cols*max, y+rows*max] }
}

export function evaluate(stage, rule, ticket) {
  if (!['release', 'proof'].includes(stage) || rule?.stage !== stage ||
      rule?.edition !== ticket?.edition || !ticket?.edition || ticket?.format !== 'landscape') {
    return { status: 'REVIEW' }
  }
  return decide(ticket.job, rule)
}
