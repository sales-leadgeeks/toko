import type ts from 'typescript';

export interface ClientCall {
  method: string;
  /** Path below `/api/v1`, with `{}` for every value known only at runtime. */
  path: string;
  /** `file:line` of the call. */
  at: string;
}

export interface SpecOperation {
  method: string;
  path: string;
}

export interface PlannedOperation extends SpecOperation {
  /** The API request or handoff entry that covers it. */
  source: string;
}

export function collectClientCalls(
  program: ts.Program,
  options: { include: (fileName: string) => boolean; rootDir?: string },
): { calls: ClientCall[]; errors: string[] };

export function readSpecOperations(schema: ts.SourceFile, prefix?: string): SpecOperation[];

export function matchesOperation(call: SpecOperation, operation: SpecOperation): boolean;

export function compareWithSpec(
  calls: ClientCall[],
  operations: SpecOperation[],
  planned?: PlannedOperation[],
): { missing: ClientCall[]; stalePlanned: PlannedOperation[] };
