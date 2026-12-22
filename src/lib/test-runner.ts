import type { SupportedLanguage, TestCase, TestResult } from "./types";

/**
 * Lightweight browser-side TypeScript -> JavaScript transpiler for function exercises.
 * Strips type aliases, generics, parameter annotations, return annotations, and `as` casts.
 */
function stripTypeScriptTypes(source: string): string {
  return source
    .replace(/^\s*type\s+\w+\s*=\s*[^;]+;\s*$/gm, "")
    .replace(/^\s*interface\s+\w+\s*\{[\s\S]*?\}\s*$/gm, "")
    .replace(/(function\s+\w+)\s*<[^>]+>/g, "$1")
    .replace(/(new\s+\w+)\s*<[^>]+>/g, "$1")
    .replace(/(\b(?:const|let|var)\s+\w+)\s*:\s*[^=;\n]+(?==|;|\n)/g, "$1")
    .replace(/\)\s*:\s*[A-Za-z0-9_<>{}\[\]\s,|&'"]+(?=\s*\{)/g, ")")
    .replace(/(\b(?:function\s+\w+|\()\s*[^)]*\))/g, (sig) =>
      sig.replace(/(\??\s*:\s*[^,)=]+)/g, "")
    )
    .replace(/\s+as\s+[A-Za-z0-9_<>{}\[\],|&'"\s]+(?=[;,)\n])/g, "");
}

function runJsInWorker(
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

let pyodidePromise: Promise<any> | null = null;

function loadPyodideInstance(): Promise<any> {
  if (pyodidePromise) return pyodidePromise;
  pyodidePromise = new Promise((resolve, reject) => {
    const w = window as unknown as Record<string, any>;
    if (w.loadPyodide) {
      w.loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/" })
        .then(resolve)
        .catch(reject);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
    script.async = true;
    script.onload = () => {
      w.loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/" })
        .then(resolve)
        .catch(reject);
    };
    script.onerror = () => {
      pyodidePromise = null;
      reject(new Error("Could not load Python runtime (Pyodide WASM)."));
    };
    document.head.appendChild(script);
  });
  return pyodidePromise;
}

async function runPythonInPyodide(
  code: string,
  functionName: string,
  tests: TestCase[]
): Promise<TestResult[]> {
  try {
    const pyodide = await loadPyodideInstance();
    pyodide.globals.set("__sp_user_code", code);
    pyodide.globals.set("__sp_fn_name", functionName);
    pyodide.globals.set("__sp_tests_json", JSON.stringify(tests));

    const jsonStr: string = await pyodide.runPythonAsync(`
import json, copy

ns = {}
results = []
tests = json.loads(__sp_tests_json)
try:
    exec(__sp_user_code, ns)
    fn = ns.get(__sp_fn_name)
    if not callable(fn):
        for t in tests:
            results.append({"name": t["name"], "passed": False, "error": f"Function '{__sp_fn_name}' not found."})
    else:
        for t in tests:
            try:
                args = copy.deepcopy(t["args"])
                actual = fn(*args)
                expected = t["expected"]
                results.append({
                    "name": t["name"],
                    "passed": actual == expected,
                    "actual": actual,
                    "expected": expected,
                })
            except Exception as err:
                results.append({"name": t["name"], "passed": False, "error": str(err)})
except Exception as err:
    for t in tests:
        results.append({"name": t["name"], "passed": False, "error": f"Syntax/Runtime error: {err}"})

json.dumps(results)
`);
    return JSON.parse(jsonStr) as TestResult[];
  } catch (err) {
    return tests.map((t) => ({
      name: t.name,
      passed: false,
      error: err instanceof Error ? err.message : "Python runtime failed.",
    }));
  }
}

export function runTestsByLanguage(
  language: SupportedLanguage,
  code: string,
  functionName: string,
  tests: TestCase[]
): Promise<TestResult[]> {
  if (language === "python") {
    return runPythonInPyodide(code, functionName, tests);
  }
  const executable = language === "typescript" ? stripTypeScriptTypes(code) : code;
  return runJsInWorker(executable, functionName, tests);
}
