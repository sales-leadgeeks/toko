#!/usr/bin/env node
/**
 * Fails when the client calls a path or method that `openapi.yaml` does not list.
 *
 * Usage: pnpm api:paths [--list]
 *
 * Endpoints the client uses before the spec documents them go in
 * `planned-endpoints.json` with the handoff or API request that covers them. An
 * entry must be removed once the spec has it, or once nothing calls it.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

import { collectClientCalls, compareWithSpec, readSpecOperations } from './client-paths.mjs';

const rootDir = fileURLToPath(new URL('../..', import.meta.url));
const config = ts.readConfigFile(`${rootDir}/tsconfig.json`, ts.sys.readFile);
const { options, fileNames } = ts.parseJsonConfigFileContent(config.config, ts.sys, rootDir);

const isClientSource = (file) =>
  file.startsWith(`${rootDir}src/`) &&
  !file.startsWith(`${rootDir}src/mocks/`) &&
  !/__tests__|\.test\.tsx?$/.test(file);

const program = ts.createProgram(
  fileNames.filter((file) => isClientSource(file)),
  options,
);
const schemaPath = `${rootDir}src/lib/api/generated/schema.d.ts`;
const schema = ts.createSourceFile(
  schemaPath,
  readFileSync(schemaPath, 'utf8'),
  ts.ScriptTarget.Latest,
  true,
);
const planned = JSON.parse(
  readFileSync(new URL('./planned-endpoints.json', import.meta.url), 'utf8'),
);

const { calls, errors } = collectClientCalls(program, { include: isClientSource, rootDir });
const operations = readSpecOperations(schema);
const { missing, stalePlanned } = compareWithSpec(calls, operations, planned);

if (process.argv.includes('--list')) {
  for (const { method, path, at } of calls) console.log(`${method.padEnd(6)} ${path}  ${at}`);
}

for (const error of errors) console.error(error);
for (const { method, path, at } of missing) {
  console.error(`${at}: ${method} ${path} is not in openapi.yaml`);
}
for (const { method, path } of stalePlanned) {
  console.error(
    `planned-endpoints.json: ${method} ${path} is now in openapi.yaml or unused; remove it`,
  );
}

if (errors.length || missing.length || stalePlanned.length || !calls.length) {
  console.error('api:paths failed');
  process.exitCode = 1;
} else {
  console.log(`api:paths OK (${calls.length} client calls match ${operations.length} operations)`);
}
