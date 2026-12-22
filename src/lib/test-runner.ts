import type { TestCase, TestResult } from "./types";

/**
 * Execute candidate JavaScript code against public or hidden tests inside an
 * isolated Blob Web Worker with a strict timeout. Never runs code on the server.
 */
export function runTestsInWorker(
  code: string,
  functionName: string,
  tests: TestCase[],
  timeoutMs = 2500
): Promise<TestResult[]> {
  return new Promise((resolve) => {
    const workerSource = `
      function stableEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== typeof b || a === null || b === null) return false;
        if (Array.isArray(a) && Array.isArray(b)) {
          if (a.length !== b.length) return false;
          for (let i = 0; i < a.length; i++) {
            if (!stableEqual(a[i], b[i])) return false;
          }
          return true;
        }
        if (typeof a === 'object' && typeof b === 'object') {
          const keysA = Object.keys(a).sort();
          const keysB = Object.keys(b).sort();
          if (keysA.length !== keysB.length) return false;
          for (let i = 0; i < keysA.length; i++) {
            if (keysA[i] !== keysB[i]) return false;
            if (!stableEqual(a[keysA[i]], b[keysB[i]])) return false;
          }
          return true;
        }
        return false;
      }

      self.onmessage = function(e) {
        const { code, functionName, tests } = e.data;
        let fn;
        try {
          fn = new Function(code + "\\n;return typeof " + functionName + " === 'function' ? " + functionName + " : null;")();
        } catch (err) {
          self.postMessage(tests.map(t => ({
            name: t.name,
            passed: false,
            error: "Syntax/Runtime error: " + (err && err.message ? err.message : String(err))
          })));
          return;
        }
        if (!fn) {
          self.postMessage(tests.map(t => ({
            name: t.name,
            passed: false,
            error: "Function '" + functionName + "' not found."
          })));
          return;
        }
        const results = tests.map(t => {
          try {
            const clonedArgs = JSON.parse(JSON.stringify(t.args));
            const actual = fn.apply(null, clonedArgs);
            const passed = stableEqual(actual, t.expected);
            return { name: t.name, passed, actual, expected: t.expected };
          } catch (err) {
            return {
              name: t.name,
              passed: false,
              error: err && err.message ? err.message : String(err)
            };
          }
        });
        self.postMessage(results);
      };
    `;

    const blob = new Blob([workerSource], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);

    let finished = false;
    const cleanup = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(
        tests.map((t) => ({
          name: t.name,
          passed: false,
          error: `Timed out after ${timeoutMs}ms (possible infinite loop).`,
        }))
      );
    }, timeoutMs);

    worker.onmessage = (event) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cleanup();
      resolve(event.data as TestResult[]);
    };

    worker.onerror = (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cleanup();
      resolve(
        tests.map((t) => ({
          name: t.name,
          passed: false,
          error: err.message || "Worker execution error.",
        }))
      );
    };

    worker.postMessage({ code, functionName, tests });
  });
}
