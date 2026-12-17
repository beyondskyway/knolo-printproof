import test from 'node:test'
import assert from 'node:assert/strict'
import { decide, evaluate } from './crop.mjs'

const press = { stage:'release', edition:'B', cols:25, rows:17, inset:1, minPpi:300 }
const job = [2400,1600,131,75,1856,1200]
test('One column flips the decision. A one-pixel move restores feasibility.', () => {
  assert.deepEqual(decide(job, press), {
    status:'FIT', min:75, max:75, ppi:300, rect:[56,0,1931,1275]
  })
  const wide = [2400,1600,131,75,1857,1200]
  assert.deepEqual(decide(wide, press), {status:'HOLD',min:76,max:75})
  const shifted = [2400,1600,131,76,1857,1201]
  assert.deepEqual(decide(shifted, press), {
    status:'FIT', min:76, max:76, ppi:304, rect:[33,0,1933,1292]
  })
})
test('Missing, inconsistent or out-of-bounds inputs require review', () => {
  for (const invalid of [null, [], [2400,1600,131,75,,1200], [1,1,1,1,1,1],
    [2400,1600,3.5,8,40,10], [14,8,-3,0,3,2], [3,4,1,1,10,12],
    [NaN,Infinity,0,0,2,2], [1e16,3,0,0,1,1]]) {
    assert.equal(decide(invalid,press).status,'REVIEW')
  }
  for (const bad of [null, {}, {...press,inset:9}, {...press,minPpi:0}]) {
    assert.equal(decide(job,bad).status,'REVIEW')
  }
  const card = {format:'landscape',edition:'B',job}
  assert.equal(evaluate('release',press,card).status,'FIT')
  for (const bad of [null, {...card,format:'portrait'}, {...card,edition:'A'}]) {
    assert.equal(evaluate('release',press,bad).status,'REVIEW')
  }
  assert.equal(evaluate('release',{...press,stage:'proof'},card).status,'REVIEW')
  assert.equal(evaluate('proof',press,card).status,'REVIEW')
})

// Deliberately independent: enumerate physical placements instead of deriving bounds.
function oracle([w,h,l,t,r,b], {cols,rows,inset,minPpi}) {
  let best
  for (let k=1; k*cols<=w && k*rows<=h; k++) {
    if (4*k<minPpi) continue
    const m=inset*k, cw=cols*k, ch=rows*k
    placements: for (let y=0; y+ch<=h; y++) {
      for (let x=0; x+cw<=w; x++) {
        if (l>=x+m && r<=x+cw-m && t>=y+m && b<=y+ch-m) {
          best={rect:[x,y,x+cw,y+ch],ppi:4*k}
          break placements
        }
      }
    }
  }
  return best
}
test('Exhaust all subject boxes on small grids, checking maximal density and origin', t => {
  let checked=0
  for (const [cols,rows,inset,minPpi] of [[3,3,1,4],[4,3,0,5],[5,3,1,4],[3,4,1,5],[5,5,2,3]]) {
    const rule={cols,rows,inset,minPpi}
    for (let w=1;w<=10;w++) for (let h=1;h<=9;h++) {
      for (let l=0;l<w;l++) for (let r=l+1;r<=w;r++) {
        for (let top=0;top<h;top++) for (let b=top+1;b<=h;b++) {
          const box=[w,h,l,top,r,b], expected=oracle(box,rule), actual=decide(box,rule)
          if (expected) {
            assert.equal(actual.status,'FIT')
            assert.equal(actual.ppi,expected.ppi)
            assert.deepEqual(actual.rect,expected.rect)
          } else assert.equal(actual.status,'HOLD')
          checked++
        }
      }
    }
  }
  assert.equal(checked,181500)
  t.diagnostic(checked+' oracle comparisons')
})
