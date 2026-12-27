// @vitest-environment node
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import {
  collectClientCalls,
  compareWithSpec,
  readSpecOperations,
} from '../../scripts/contract/client-paths.mjs';

const PRELUDE = `
declare function apiClient<T>(path: string, options?: { method?: string; body?: string }): Promise<T>;
declare function apiDownload(path: string, options?: object): Promise<unknown>;
`;

function collect(source: string) {
  const fileName = '/client.ts';
  const file = ts.createSourceFile(fileName, PRELUDE + source, ts.ScriptTarget.ES2022, true);
  const options: ts.CompilerOptions = { target: ts.ScriptTarget.ES2022, noLib: true, strict: true };
  const host: ts.CompilerHost = {
    ...ts.createCompilerHost(options),
    getSourceFile: (name) => (name === fileName ? file : undefined),
    fileExists: (name) => name === fileName,
  };
  const program = ts.createProgram([fileName], options, host);
  const { calls, errors } = collectClientCalls(program, {
    include: (name: string) => name === fileName,
  });
  return { calls: calls.map(({ method, path }) => `${method} ${path}`), errors };
}

describe('collectClientCalls', () => {
  it('reads literal, template and query-string paths with their method', () => {
    const { calls, errors } = collect(`
      apiClient('/categories');
      async function cancel(id: string) {
        await apiClient(\`/orders/\${encodeURIComponent(id)}/cancel\`, { method: 'POST' });
      }
      async function list(page: number) {
        await apiClient(\`/orders?page=\${page}\`);
      }
    `);
    expect(errors).toEqual([]);
    expect(calls).toEqual(['GET /categories', 'POST /orders/{}/cancel', 'GET /orders']);
  });

  it('follows path builders, conditionals and string-literal unions', () => {
    const { calls, errors } = collect(`
      const base = (id: string) => \`/products/\${id}/reviews\`;
      function buildPath(id: string, query: string) {
        const path = base(id);
        return query ? \`\${path}?\${query}\` : path;
      }
      async function list(id: string, query: string) {
        const path = buildPath(id, query);
        await apiClient(path);
      }
      async function exportCsv(kind: 'products' | 'orders') {
        await apiDownload(\`/admin/\${kind}/export\`);
      }
    `);
    expect(errors).toEqual([]);
    expect(calls).toEqual([
      'GET /products/{}/reviews',
      'GET /admin/products/export',
      'GET /admin/orders/export',
    ]);
  });

  it('reports calls it cannot read instead of skipping them', () => {
    const { errors } = collect(`
      async function wrapper(path: string) { await apiClient(path); }
      async function mixed(name: string) { await apiClient(\`/orders/x-\${name}\`); }
      async function hidden(options: { method: string }) { await apiClient('/orders', options); }
    `);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toContain('the path is a parameter');
    expect(errors[1]).toContain('cannot resolve the request path');
    expect(errors[2]).toContain('cannot read the request method');
  });
});

describe('compareWithSpec', () => {
  const schema = ts.createSourceFile(
    'schema.d.ts',
    `export interface paths {
      "/api/v1/orders": { get: { responses: 1 }; post?: never };
      "/api/v1/orders/{orderId}": { get: operations["x"] };
    }`,
    ts.ScriptTarget.Latest,
    true,
  );
  const operations = readSpecOperations(schema);
  const call = (method: string, path: string) => ({ method, path, at: 'client.ts:1' });

  it('accepts documented operations and reports the rest', () => {
    const known = [call('GET', '/orders'), call('GET', '/orders/{}')];
    const unknown = [call('POST', '/orders'), call('GET', '/orders/export'), call('GET', '/order')];
    expect(compareWithSpec([...known, ...unknown], operations).missing).toEqual(unknown);
  });

  it('allows planned operations only while the spec lacks them and the client uses them', () => {
    const vote = { method: 'POST', path: '/orders/{orderId}/vote', source: 'REQ-000' };
    const calls = [call('POST', '/orders/{}/vote'), call('GET', '/orders')];
    expect(compareWithSpec(calls, operations, [vote])).toEqual({ missing: [], stalePlanned: [] });

    const released = { method: 'GET', path: '/orders', source: 'REQ-000' };
    expect(compareWithSpec(calls, operations, [vote, released]).stalePlanned).toEqual([released]);
    expect(compareWithSpec([], operations, [vote]).stalePlanned).toEqual([vote]);
  });
});
