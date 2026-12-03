import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Find the clue-compatible placement nearest to an arbitrary real-valued line.
// A fixed number of cells are black, so maximizing their sum is equivalent to
// minimizing squared distance. The DP coordinate is the number of spare blanks.
function makeLine(runs, cells) {
  runs = runs.filter(Boolean)
  const spare = cells.length - runs.reduce((a, b) => a + b, 0) - Math.max(0, runs.length - 1)
  const stride = spare + 1
  const best = new Float64Array(stride)
  const placed = new Uint8Array(stride * runs.length)
  const sums = new Float64Array(cells.length + 1)
  return (values, output) => {
    for (let i = 0; i < cells.length; i++) {
      sums[i + 1] = sums[i] + values[cells[i]]
      output[cells[i]] = 0
    }
    let start = 0, offset = 0
    best.fill(0)
    for (const size of runs) {
      let previous = -Infinity
      for (let slack = 0; slack < stride; slack++) {
        const pos = start + slack
        const candidate = best[slack] + sums[pos + size] - sums[pos]
        if (candidate >= previous) {
          previous = candidate
          placed[offset + slack] = 1
        } else {
          placed[offset + slack] = 0
        }
        best[slack] = previous
      }
      start += size + 1
      offset += stride
    }
    let slack = spare
    for (let j = runs.length - 1; j >= 0; j--) {
      start -= runs[j] + 1
      offset -= stride
      while (!placed[offset + slack]) slack--
      const position = start + slack
      for (let i = 0; i < runs[j]; i++) output[cells[position + i]] = 1
    }
  }
}

function solve(width, height, clues) {
  const count = width * height
  const rows = Array.from({ length: height }, (_, y) =>
    makeLine(clues[y], Array.from({ length: width }, (_, x) => y * width + x)))
  const columns = Array.from({ length: width }, (_, x) =>
    makeLine(clues[height + x], Array.from({ length: height }, (_, y) => y * width + x)))
  const rowField = new Float64Array(count), columnField = new Float64Array(count)
  const a = new Uint8Array(count), b = new Uint8Array(count)
  let random = 6011, fewest = count + 1, closest = a.slice()
  // Both projections reach the same grid exactly when all clues are satisfied.
  // A weak relaxation prevents neutral row/column disagreements from cycling.
  const attempts = [[0.7, 0.001, 5000], [0.55, 0.005, 5000], [0.95, 0.001, 5500]]
  for (const [step, damping, limit] of attempts) {
    let stale = 0, attemptBest = count + 1
    for (let i = 0; i < count; i++) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0
      rowField[i] = random / 2 ** 32
      columnField[i] = 1 - rowField[i]
    }
    for (let iteration = 0; iteration < limit; iteration++) {
      for (const project of rows) project(rowField, a)
      for (const project of columns) project(columnField, b)
      let differences = 0
      for (let i = 0; i < count; i++) {
        const middle = a[i] + b[i] - (rowField[i] + columnField[i]) / 2
        differences += Math.abs(a[i] - b[i])
        rowField[i] += step * (middle - a[i]) + damping * (a[i] - rowField[i])
        columnField[i] += step * (middle - b[i]) + damping * (b[i] - columnField[i])
      }
      if (!differences) return a
      if (differences < fewest) {
        closest.set(a)
        fewest = differences
      }
      if (differences < attemptBest) {
        attemptBest = differences
        stale = 0
      } else if (++stale > 1050) break
    }
  }
  return closest
}

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input'
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output'
for (const id of readdirSync(input).sort()) {
  const [dimensions, ...clues] = readFileSync(join(input, id, 'puzzle.txt'), 'utf8')
    .trim().split(/\r?\n/).map(line => line.trim().split(/\s+/).map(Number))
  const [width, height] = dimensions, cells = solve(width, height, clues)
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from(cells.subarray(y * width, (y + 1) * width), c => c ? '#' : '.').join(''))
  mkdirSync(join(output, id), { recursive: true })
  writeFileSync(join(output, id, 'solution.txt'), rows.join('\n') + '\n')
}
