/**
 * Finds every API request the client can send and compares it with the paths in
 * the generated OpenAPI types. Used by `check-client-paths.mjs` (`pnpm api:paths`).
 *
 * The first argument of each transport call is evaluated symbolically: literals,
 * templates, conditionals, `const` variables, string-literal unions and the
 * return values of local path builders are followed; every other value becomes
 * the placeholder `{}`. Anything that cannot be reduced to a path is reported
 * as an error instead of being skipped, so a call can never drop out silently.
 */
import ts from 'typescript';

/** Functions that send a request, and the method used when no `method` option is given. */
const TRANSPORTS = {
  apiClient: { method: 'GET' },
  apiDownload: { method: 'GET', fixed: true },
  serverApiGet: { method: 'GET', fixed: true },
  fetchWithCreds: { method: 'GET' },
};
/** Type of an injected GET transport (`createCatalogApi`). */
const TRANSPORT_TYPES = new Set(['CatalogGet']);

export const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

const HOLE = '{}';
const MAX_DEPTH = 12;

const unique = (values) => [...new Set(values)];
const combine = (left, right) => unique(left.flatMap((l) => right.map((r) => l + r)));

function isParameterOf(symbol) {
  return symbol?.valueDeclaration && ts.isParameter(symbol.valueDeclaration);
}

function returnExpressions(fn) {
  if (!fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  const found = [];
  const visit = (node) => {
    if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
    else if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
  };
  ts.forEachChild(fn.body, visit);
  return found;
}

function createEvaluator(checker) {
  const literalTypes = (node) => {
    const type = checker.getTypeAtLocation(node);
    const parts = type.isUnion() ? type.types : [type];
    return parts.length && parts.every((part) => part.isStringLiteral())
      ? parts.map((part) => part.value)
      : null;
  };

  const resolve = (node) => {
    let symbol = checker.getSymbolAtLocation(node);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    return symbol;
  };

  /** Every string `node` can evaluate to, with `{}` for unknown parts. */
  function evaluate(node, env = new Map(), depth = 0) {
    if (depth > MAX_DEPTH) return [HOLE];
    const next = (child, scope = env) => evaluate(child, scope, depth + 1);

    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isNonNullExpression(node) ||
      ts.isSatisfiesExpression(node)
    ) {
      return next(node.expression);
    }
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isTemplateExpression(node)) {
      return node.templateSpans.reduce(
        (acc, span) => combine(combine(acc, next(span.expression)), [span.literal.text]),
        [node.head.text],
      );
    }
    if (ts.isConditionalExpression(node)) {
      return unique([...next(node.whenTrue), ...next(node.whenFalse)]);
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      return combine(next(node.left), next(node.right));
    }
    if (ts.isIdentifier(node)) {
      const symbol = resolve(node);
      if (symbol && env.has(symbol)) return env.get(symbol);
      const literals = literalTypes(node);
      if (literals) return literals;
      const declaration = symbol?.valueDeclaration;
      if (
        declaration &&
        ts.isVariableDeclaration(declaration) &&
        declaration.initializer &&
        ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const
      ) {
        return next(declaration.initializer);
      }
      return [HOLE];
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (ts.isIdentifier(callee) && callee.text === 'encodeURIComponent') {
        return next(node.arguments[0]);
      }
      const symbol = ts.isIdentifier(callee) ? resolve(callee) : undefined;
      const declaration = symbol?.valueDeclaration;
      const fn =
        declaration && ts.isVariableDeclaration(declaration)
          ? declaration.initializer
          : declaration;
      if (fn && ts.isFunctionLike(fn) && !fn.getSourceFile().isDeclarationFile) {
        const scope = new Map();
        fn.parameters.forEach((parameter, index) => {
          const argument = node.arguments[index];
          const parameterSymbol = checker.getSymbolAtLocation(parameter.name);
          if (argument && parameterSymbol) scope.set(parameterSymbol, next(argument));
        });
        const results = returnExpressions(fn).flatMap((expression) => next(expression, scope));
        if (results.length) return unique(results);
      }
      return [HOLE];
    }
    return literalTypes(node) ?? [HOLE];
  }

  return { evaluate, resolve };
}

function transportOf(node, checker) {
  if (!ts.isIdentifier(node.expression)) return null;
  const { text } = node.expression;
  if (Object.hasOwn(TRANSPORTS, text)) return TRANSPORTS[text];
  const alias = checker.getTypeAtLocation(node.expression).aliasSymbol?.name;
  return alias && TRANSPORT_TYPES.has(alias) ? { method: 'GET', fixed: true } : null;
}

/** The request methods selected by the options argument, or null when it cannot be read. */
function methodsOf(options, transport, evaluate) {
  if (!options || transport.fixed) return [transport.method];
  if (!ts.isObjectLiteralExpression(options)) return null;
  let methods = [transport.method];
  for (const property of options.properties) {
    if (ts.isSpreadAssignment(property)) return null;
    if (property.name?.getText() !== 'method') continue;
    if (!ts.isPropertyAssignment(property)) return null;
    methods = evaluate(property.initializer);
  }
  return methods.some((method) => method.includes(HOLE)) ? null : methods;
}

const enclosingFunctionName = (node) => {
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isFunctionDeclaration(current)) return current.name?.text;
  }
  return undefined;
};

/**
 * @returns {{ calls: {method: string, path: string, at: string}[], errors: string[] }}
 */
export function collectClientCalls(program, { include, rootDir = '' }) {
  const checker = program.getTypeChecker();
  const { evaluate, resolve } = createEvaluator(checker);
  const calls = [];
  const errors = [];

  for (const source of program.getSourceFiles()) {
    if (source.isDeclarationFile || !include(source.fileName)) continue;

    const visit = (node) => {
      ts.forEachChild(node, visit);
      if (!ts.isCallExpression(node) || !node.arguments.length) return;
      const transport = transportOf(node, checker);
      if (!transport) return;

      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      const file = source.fileName.replace(rootDir, '').replace(/^\//, '');
      const at = `${file}:${line + 1}`;
      const [pathArgument, options] = node.arguments;

      if (ts.isIdentifier(pathArgument) && isParameterOf(resolve(pathArgument))) {
        // The body of a known transport, or the arrow that injects one into createCatalogApi.
        const wrapper = enclosingFunctionName(node);
        const injected = ts.isArrowFunction(node.parent) && ts.isCallExpression(node.parent.parent);
        if ((wrapper && Object.hasOwn(TRANSPORTS, wrapper)) || injected) return;
        errors.push(`${at}: the path is a parameter; add the wrapper to TRANSPORTS`);
        return;
      }

      const methods = methodsOf(options, transport, evaluate);
      if (!methods) {
        errors.push(`${at}: cannot read the request method; pass a literal options object`);
        return;
      }

      const paths = unique(evaluate(pathArgument).map((path) => path.split('?')[0]));
      for (const path of paths) {
        const readable =
          path.startsWith('/') &&
          path.split('/').every((segment) => segment === HOLE || !segment.includes(HOLE));
        if (!readable) {
          errors.push(`${at}: cannot resolve the request path (got "${path}")`);
          continue;
        }
        for (const method of methods) calls.push({ method: method.toUpperCase(), path, at });
      }
    };
    visit(source);
  }
  return { calls, errors };
}

/** Reads `{ METHOD, path }` pairs from the generated `paths` interface. */
export function readSpecOperations(schemaSource, prefix = '/api/v1') {
  const operations = [];
  ts.forEachChild(schemaSource, (node) => {
    if (!ts.isInterfaceDeclaration(node) || node.name.text !== 'paths') return;
    for (const member of node.members) {
      const path = member.name.text;
      for (const operation of member.type.members) {
        const method = operation.name.getText(schemaSource);
        const documented = operation.type && operation.type.kind !== ts.SyntaxKind.NeverKeyword;
        if (!METHODS.includes(method) || !documented) continue;
        operations.push({
          method: method.toUpperCase(),
          path: path.startsWith(prefix) ? path.slice(prefix.length) : path,
        });
      }
    }
  });
  return operations;
}

/** `{}` matches a `{param}` segment only and a literal matches the same literal only. */
export function matchesOperation(call, operation) {
  if (call.method !== operation.method) return false;
  const actual = call.path.split('/');
  const expected = operation.path.split('/');
  return (
    actual.length === expected.length &&
    actual.every((segment, index) =>
      segment === HOLE ? /^\{.+\}$/.test(expected[index]) : segment === expected[index],
    )
  );
}

/**
 * @param planned operations the client already uses although the spec does not list them yet
 */
export function compareWithSpec(calls, operations, planned = []) {
  const inSpec = (call) => operations.some((operation) => matchesOperation(call, operation));
  const isPlanned = (call) => planned.some((entry) => matchesOperation(call, entry));
  return {
    missing: calls.filter((call) => !inSpec(call) && !isPlanned(call)),
    stalePlanned: planned.filter(
      (entry) =>
        operations.some((op) => op.method === entry.method && op.path === entry.path) ||
        !calls.some((call) => matchesOperation(call, entry)),
    ),
  };
}
