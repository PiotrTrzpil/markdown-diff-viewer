import assert from "node:assert/strict";

function isSubsetMatch(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true;
  if (typeof actual !== "object" || actual === null || typeof expected !== "object" || expected === null) {
    return false;
  }
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length && expected.every((v, i) => isSubsetMatch(actual[i], v));
  }
  return Object.entries(expected as Record<string, unknown>).every(([k, v]) =>
    isSubsetMatch((actual as Record<string, unknown>)[k], v),
  );
}

interface Matchers {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toContain(expected: unknown): void;
  toMatch(expected: RegExp | string): void;
  toHaveLength(expected: number): void;
  toBeDefined(): void;
  toBeUndefined(): void;
  toBeNull(): void;
  toBeTruthy(): void;
  toBeFalsy(): void;
  toBeGreaterThan(n: number): void;
  toBeGreaterThanOrEqual(n: number): void;
  toBeLessThan(n: number): void;
  toBeLessThanOrEqual(n: number): void;
  toThrow(expected?: RegExp | string): void;
  toMatchObject(expected: Record<string, unknown>): void;
}

function makeMatchers(actual: unknown, negated: boolean, message?: string): Matchers {
  const check = (cond: boolean, desc: string) => {
    const pass = negated ? !cond : cond;
    assert.ok(pass, message ?? (negated ? `Expected NOT: ${desc}` : desc));
  };

  return {
    toBe(expected) {
      if (negated) assert.notStrictEqual(actual, expected, message);
      else assert.strictEqual(actual, expected, message);
    },
    toEqual(expected) {
      if (negated) assert.notDeepStrictEqual(actual, expected, message);
      else assert.deepStrictEqual(actual, expected, message);
    },
    toContain(expected) {
      const has =
        typeof actual === "string"
          ? actual.includes(String(expected))
          : Array.isArray(actual)
            ? actual.includes(expected)
            : false;
      check(has, `Expected ${JSON.stringify(actual)} to contain ${JSON.stringify(expected)}`);
    },
    toMatch(expected) {
      const re = typeof expected === "string" ? new RegExp(expected) : expected;
      if (negated) assert.doesNotMatch(String(actual), re, message);
      else assert.match(String(actual), re, message);
    },
    toHaveLength(expected) {
      const len = (actual as { length?: number })?.length;
      if (negated) assert.notStrictEqual(len, expected, message);
      else assert.strictEqual(len, expected, message);
    },
    toBeDefined() {
      check(actual !== undefined, `Expected value to be defined, got undefined`);
    },
    toBeUndefined() {
      check(actual === undefined, `Expected undefined, got ${JSON.stringify(actual)}`);
    },
    toBeNull() {
      check(actual === null, `Expected null, got ${JSON.stringify(actual)}`);
    },
    toBeTruthy() {
      check(Boolean(actual), `Expected truthy value, got ${JSON.stringify(actual)}`);
    },
    toBeFalsy() {
      check(!actual, `Expected falsy value, got ${JSON.stringify(actual)}`);
    },
    toBeGreaterThan(n) {
      check(Number(actual) > n, `Expected ${actual} > ${n}`);
    },
    toBeGreaterThanOrEqual(n) {
      check(Number(actual) >= n, `Expected ${actual} >= ${n}`);
    },
    toBeLessThan(n) {
      check(Number(actual) < n, `Expected ${actual} < ${n}`);
    },
    toBeLessThanOrEqual(n) {
      check(Number(actual) <= n, `Expected ${actual} <= ${n}`);
    },
    toThrow(expected) {
      const fn = actual as () => unknown;
      if (negated) assert.doesNotThrow(fn, message);
      else if (expected instanceof RegExp) assert.throws(fn, expected, message);
      else if (typeof expected === "string") assert.throws(fn, new RegExp(expected), message);
      else assert.throws(fn, message);
    },
    toMatchObject(expected) {
      check(
        isSubsetMatch(actual, expected),
        `Expected ${JSON.stringify(actual)} to match object ${JSON.stringify(expected)}`,
      );
    },
  };
}

export function expect(actual: unknown, message?: string): Matchers & { not: Matchers } {
  const m = makeMatchers(actual, false, message);
  return Object.assign(m, { not: makeMatchers(actual, true, message) });
}
