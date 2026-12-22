/* Minimal ambient types for Node built-ins used in zero-dependency test suite. */

interface ImportMeta {
  dirname: string;
}

declare module "node:assert/strict" {
  export function ok(value: unknown, message?: string): asserts value;
  export function equal<T>(actual: unknown, expected: T, message?: string): void;
  export function notEqual(actual: unknown, expected: unknown, message?: string): void;
  export function deepEqual(actual: unknown, expected: unknown, message?: string): void;
  export function match(str: string, regex: RegExp, message?: string): void;
  const assert: {
    ok: typeof ok;
    equal: typeof equal;
    notEqual: typeof notEqual;
    deepEqual: typeof deepEqual;
    match: typeof match;
  };
  export default assert;
}

declare module "node:test" {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
}

declare module "node:fs" {
  export interface BinaryBuffer {
    readUInt32BE(offset: number): number;
  }
  export function existsSync(p: string): boolean;
  export function readFileSync(p: string, enc: "utf8"): string;
  export function readFileSync(p: string): BinaryBuffer;
  const fs: { existsSync: typeof existsSync; readFileSync: typeof readFileSync };
  export default fs;
}

declare module "node:path" {
  export function resolve(...parts: string[]): string;
  export function join(...parts: string[]): string;
  const path: { resolve: typeof resolve; join: typeof join };
  export default path;
}

declare module "node:vm" {
  export function runInNewContext(
    code: string,
    context: Record<string, unknown>,
    opts?: { filename?: string },
  ): unknown;
  const vm: { runInNewContext: typeof runInNewContext };
  export default vm;
}
