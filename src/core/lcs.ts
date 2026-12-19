/**
 * Longest Common Subsequence (LCS) algorithms for word matching.
 * These are pure functions used by the diff algorithm to find
 * contiguous word runs shared between two texts.
 */

import { type WordToken, normalizeWord } from "../text/tokens.js";

/**
 * Represents a contiguous run of matching words between two token arrays.
 */
export interface WordRun {
  /** Start index in the first (left) token array */
  ai: number;
  /** Start index in the second (right) token array */
  bi: number;
  /** Number of matching words in the run */
  len: number;
}

/**
 * Find the longest contiguous common run of words between a[aS..aE) and b[bS..bE).
 * Uses exact word matching.
 * @returns null if no run of minLen+ words found
 */
export function longestCommonRun(
  a: WordToken[],
  b: WordToken[],
  aS: number,
  aE: number,
  bS: number,
  bE: number,
  minLen: number,
): WordRun | null {
  const rows = aE - aS;
  const cols = bE - bS;
  if (rows === 0 || cols === 0) return null;

  let bestLen = 0,
    bestAi = 0,
    bestBi = 0;
  let prev = new Uint16Array(cols);
  let curr = new Uint16Array(cols);

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      if (a[aS + i].word === b[bS + j].word) {
        curr[j] = j > 0 ? prev[j - 1] + 1 : 1;
        if (curr[j] > bestLen) {
          bestLen = curr[j];
          bestAi = aS + i - bestLen + 1;
          bestBi = bS + j - bestLen + 1;
        }
      } else {
        curr[j] = 0;
      }
    }
    [prev, curr] = [curr, prev];
    curr.fill(0);
  }

  if (bestLen < minLen) return null;
  return { ai: bestAi, bi: bestBi, len: bestLen };
}

/**
 * Find the longest contiguous common run using normalized word comparison.
 * Normalizes words (lowercase, strip punctuation) before comparing.
 * @returns null if no run of minLen+ words found
 */
export function longestCommonRunNormalized(
  a: WordToken[],
  b: WordToken[],
  aS: number,
  aE: number,
  bS: number,
  bE: number,
  minLen: number,
): WordRun | null {
  const rows = aE - aS;
  const cols = bE - bS;
  if (rows === 0 || cols === 0) return null;

  // dp[i][j] = length of common run ending at a[aS+i-1], b[bS+j-1]
  const dp: number[][] = Array.from({ length: rows + 1 }, () =>
    new Array(cols + 1).fill(0),
  );

  let bestLen = 0;
  let bestAi = 0;
  let bestBi = 0;

  for (let i = 1; i <= rows; i++) {
    for (let j = 1; j <= cols; j++) {
      if (
        normalizeWord(a[aS + i - 1].word) === normalizeWord(b[bS + j - 1].word)
      ) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
        if (dp[i][j] > bestLen) {
          bestLen = dp[i][j];
          bestAi = aS + i - dp[i][j];
          bestBi = bS + j - dp[i][j];
        }
      }
    }
  }

  if (bestLen >= minLen) {
    return { ai: bestAi, bi: bestBi, len: bestLen };
  }
  return null;
}

/**
 * Recursively find all non-overlapping contiguous matching runs (longest first).
 * Returns anchors in left-to-right order.
 */
export function findAnchors(
  a: WordToken[],
  b: WordToken[],
  aS: number,
  aE: number,
  bS: number,
  bE: number,
  minLen: number,
): WordRun[] {
  const best = longestCommonRun(a, b, aS, aE, bS, bE, minLen);
  if (!best) return [];

  const left = findAnchors(a, b, aS, best.ai, bS, best.bi, minLen);
  const right = findAnchors(
    a,
    b,
    best.ai + best.len,
    aE,
    best.bi + best.len,
    bE,
    minLen,
  );

  return [...left, best, ...right];
}

export interface CharDiffPart {
  value: string;
  type: "equal" | "removed" | "added";
}

/**
 * Character-level shortest edit script (Myers diff over Unicode code points).
 * Coalesces adjacent edits and orders `removed` before `added` within each hunk.
 */
export function diffChars(oldStr: string, newStr: string): CharDiffPart[] {
  if (oldStr === newStr) {
    return oldStr ? [{ value: oldStr, type: "equal" }] : [];
  }

  const a = Array.from(oldStr);
  const b = Array.from(newStr);

  // Trim shared prefix and suffix
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const parts: CharDiffPart[] = [];
  if (prefix > 0) {
    parts.push({ value: a.slice(0, prefix).join(""), type: "equal" });
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);

  if (aMid.length === 0) {
    if (bMid.length > 0) parts.push({ value: bMid.join(""), type: "added" });
  } else if (bMid.length === 0) {
    parts.push({ value: aMid.join(""), type: "removed" });
  } else {
    parts.push(...myersDiff(aMid, bMid));
  }

  if (suffix > 0) {
    parts.push({ value: a.slice(a.length - suffix).join(""), type: "equal" });
  }

  return parts;
}

interface CharEdit {
  type: "equal" | "removed" | "added";
  ch: string;
}

function myersDiff(a: string[], b: string[]): CharDiffPart[] {
  const offset = a.length + b.length;
  const trace = buildMyersTrace(a, b, offset);
  const edits = backtrackMyers(a, b, trace, offset);
  return coalesceEdits(edits);
}

function buildMyersTrace(a: string[], b: string[], offset: number): Int32Array[] {
  const n = a.length;
  const m = b.length;
  const v = new Int32Array(2 * offset + 1);
  const trace: Int32Array[] = [];

  for (let d = 0; d <= offset; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      const moveDown = k === -d || (k !== d && v[k - 1 + offset] < v[k + 1 + offset]);
      let x = moveDown ? v[k + 1 + offset] : v[k - 1 + offset] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[k + offset] = x;
      if (x >= n && y >= m) return trace;
    }
  }
  return trace;
}

function backtrackMyers(
  a: string[],
  b: string[],
  trace: Int32Array[],
  offset: number,
): CharEdit[] {
  const edits: CharEdit[] = [];
  let x = a.length;
  let y = b.length;

  for (let d = trace.length - 1; d > 0; d--) {
    const prevV = trace[d];
    const k = x - y;
    const moveDown = k === -d || (k !== d && prevV[k - 1 + offset] < prevV[k + 1 + offset]);
    const prevK = moveDown ? k + 1 : k - 1;
    const prevX = prevV[prevK + offset];
    const prevY = prevX - prevK;

    while (x > prevX && y > prevY) {
      edits.push({ type: "equal", ch: a[x - 1] });
      x--;
      y--;
    }

    if (x === prevX) {
      edits.push({ type: "added", ch: b[y - 1] });
      y--;
    } else {
      edits.push({ type: "removed", ch: a[x - 1] });
      x--;
    }
  }

  while (x > 0 && y > 0) {
    edits.push({ type: "equal", ch: a[x - 1] });
    x--;
    y--;
  }

  edits.reverse();
  return edits;
}

/** Coalesce consecutive edits; within each changed hunk emit removed before added. */
function coalesceEdits(edits: CharEdit[]): CharDiffPart[] {
  const parts: CharDiffPart[] = [];
  let i = 0;

  while (i < edits.length) {
    if (edits[i].type === "equal") {
      let buf = "";
      while (i < edits.length && edits[i].type === "equal") {
        buf += edits[i].ch;
        i++;
      }
      parts.push({ value: buf, type: "equal" });
    } else {
      let rem = "";
      let add = "";
      while (i < edits.length && edits[i].type !== "equal") {
        if (edits[i].type === "removed") rem += edits[i].ch;
        else add += edits[i].ch;
        i++;
      }
      if (rem) parts.push({ value: rem, type: "removed" });
      if (add) parts.push({ value: add, type: "added" });
    }
  }

  return parts;
}
