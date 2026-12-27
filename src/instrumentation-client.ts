import { config } from 'zod/v4/core';

// zod compiles its parsers with `new Function` when it can, and probes for it even when it cannot.
// The Content Security Policy forbids that, and each probe would be reported as a violation.
config({ jitless: true });
