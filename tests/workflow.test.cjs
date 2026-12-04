const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const root = path.join(__dirname, "..");

function loadBackend(responses) {
  const handlers = new Map();
  const events = [];
  const requests = [];
  const writes = [];
  const mocks = {
    electron: {
      app: { whenReady: () => ({ then() {} }), on() {} },
      ipcMain: { handle: (name, handler) => handlers.set(name, handler) }
    },
    "node:fs/promises": {
      mkdir: async () => {},
      writeFile: async (filePath, buffer) => writes.push({ filePath, buffer })
    }
  };
  const context = vm.createContext({
    require: (name) => mocks[name] || require(name),
    process: { env: {}, platform: "win32" },
    __dirname: path.join(root, "electron"),
    Buffer, URL, AbortController, setTimeout, clearTimeout,
    testWindow: {
      isDestroyed: () => false,
      webContents: { send: (channel, payload) => events.push({ channel, payload }) }
    },
    fetch: async (url, init) => {
      requests.push({ url, init });
      assert.ok(responses.length, "Unexpected HTTP request");
      const response = responses.shift();
      return { ok: response.ok !== false, status: response.status || 200,
        json: async () => response.body, text: async () => response.text || "" };
    }
  });
  vm.runInContext(fs.readFileSync(path.join(root, "electron", "main.cjs"), "utf8"), context);
  vm.runInContext('mainWindow = testWindow; acquireToken = async () => "test-token";', context);
  return { handlers, events, requests, writes };
}

test("solution discovery expands publishers and follows pagination", async () => {
  const backend = loadBackend([
    { body: { value: [{ solutionid: "a", uniquename: "alpha", publisherid: {
      publisherid: "pub-a", friendlyname: "Publisher A", uniquename: "publisher_a"
    } }], "@odata.nextLink": "https://example.crm.dynamics.com/api/data/v9.2/solutions?$skiptoken=next" } },
    { body: { value: [{ solutionid: "b", uniquename: "beta" }] } }
  ]);
  const result = await backend.handlers.get("solutions:list")(null, { environmentUrl: "https://example.crm.dynamics.com" });
  assert.equal(result.solutions.length, 2);
  assert.equal(result.solutions[0].publisherId, "pub-a");
  assert.equal(result.solutions[0].publisherName, "Publisher A");
  assert.equal(result.solutions[0].publisherUniqueName, "publisher_a");
  assert.equal(result.solutions[1].publisherName, "Unknown publisher");
  assert.match(backend.requests[0].url, /\$expand=publisherid/);
  assert.match(backend.requests[1].url, /\$skiptoken=next/);
});

test("solution discovery rejects pagination outside the environment", async () => {
  const backend = loadBackend([{ body: { value: [], "@odata.nextLink": "https://other.example/solutions" } }]);
  await assert.rejects(backend.handlers.get("solutions:list")(null, {
    environmentUrl: "https://example.crm.dynamics.com"
  }), /outside the selected environment/);
  assert.equal(backend.requests.length, 1);
});

test("both export modes report saving, success and failure with accurate progress", async () => {
  const JSZip = require("jszip");
  const zip = new JSZip();
  zip.file("solution.xml", "<ImportExportXml><SolutionManifest><Version>1.0</Version><Publisher><UniqueName>publisher_a</UniqueName></Publisher></SolutionManifest></ImportExportXml>");
  const data = await zip.generateAsync({ type: "base64" });
  const backend = loadBackend([
    { body: { ExportSolutionFile: data } },
    { ok: false, status: 500, text: "Export unavailable" },
    { body: { ExportSolutionFile: data } },
    { body: { ExportSolutionFile: data } }
  ]);
  const result = await backend.handlers.get("solutions:download")(null, {
    environmentUrl: "https://example.crm.dynamics.com",
    folderPath: "C:\\exports",
    exportMode: "both",
    selectedSolutions: [
      { uniqueName: "alpha", displayName: "Alpha", version: "1.0" },
      { uniqueName: "beta", displayName: "Beta", version: "1.0" }
    ]
  });
  const progress = backend.events.filter((event) => event.channel === "download:progress").map((event) => event.payload);
  assert.equal(progress[0].phase, "starting");
  assert.equal(progress[0].percent, 0);
  assert.equal(progress.filter((entry) => entry.phase === "saving").length, 3);
  assert.equal(result.results.length, 4);
  assert.deepEqual(Array.from(result.results, (entry) => entry.percent), [25, 50, 75, 100]);
  assert.equal(result.results[1].phase, "error");
  assert.match(result.results[1].error, /Export unavailable/);
  assert.equal(backend.writes.length, 3);
  assert.ok(backend.writes.some((entry) => entry.filePath.includes("Unmanaged")));
  assert.ok(backend.writes.some((entry) => entry.filePath.includes("Managed")));
});

function loadProgressComponent() {
  const source = fs.readFileSync(path.join(root, "src", "components", "ProgressIndicator.tsx"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  vm.runInNewContext(compiled.outputText, { exports, require });
  return exports.ProgressIndicator;
}

const ProgressIndicator = loadProgressComponent();
function renderProgress(props) {
  return renderToStaticMarkup(React.createElement(ProgressIndicator, props));
}

test("progress is visible immediately before the first IPC event", () => {
  const html = renderProgress({ entries: [], total: 4, isDownloading: true });
  assert.match(html, /Downloading solutions/);
  assert.match(html, /Preparing download/);
  assert.match(html, /aria-valuenow="0"/);
  assert.match(html, /0 of 4 ZIP files processed/);
});

test("progress deduplicates events, counts failures and flags interruption", () => {
  const entries = [
    { solutionName: "alpha", phase: "starting", message: "Starting" },
    { solutionName: "alpha", phase: "completed", message: "Done" },
    { solutionName: "alpha", phase: "completed", message: "Done" },
    { solutionName: "beta", phase: "error", message: "Failed", error: "Access denied" }
  ];
  const html = renderProgress({ entries, total: 2, isDownloading: false });
  assert.match(html, /aria-valuenow="100"/);
  assert.match(html, /1 saved \| 1 failed/);
  assert.match(html, /Download needs attention/);
  assert.match(html, /Access denied/);
  const interrupted = renderProgress({ entries: [{ solutionName: "alpha", phase: "starting", message: "Starting" }], total: 2, isDownloading: false });
  assert.match(interrupted, /Interrupted/);
  assert.match(interrupted, /aria-valuenow="0"/);
});

function loadSolutionListModule() {
  const source = fs.readFileSync(path.join(root, "src", "components", "ListSolutions.tsx"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  vm.runInNewContext(compiled.outputText, { exports, require });
  return exports;
}

const solutionListModule = loadSolutionListModule();
const sampleSolutions = [
  {
    id: "10",
    uniqueName: "zeta",
    displayName: "Zeta",
    version: "1.2",
    publisherId: "publisher-b",
    publisherName: "Publisher B",
    publisherUniqueName: "publisher_b"
  },
  {
    id: "2",
    uniqueName: "alpha",
    displayName: "Alpha",
    version: "1.10",
    publisherId: "publisher-a",
    publisherName: "Publisher A",
    publisherUniqueName: "publisher_a"
  },
  {
    id: "1",
    uniqueName: "beta",
    displayName: "Beta",
    version: "2.0",
    publisherId: "publisher-a",
    publisherName: "Publisher A",
    publisherUniqueName: "publisher_a"
  }
];

test("solution list combines search, filters, and sorting", () => {
  const selected = new Set(["alpha"]);
  const results = solutionListModule.filterAndSortSolutions(sampleSolutions, selected, {
    search: "publisher a",
    publisher: "publisher-a",
    selection: "all",
    sortField: "version",
    sortDirection: "asc"
  });
  assert.deepEqual(Array.from(results, (solution) => solution.uniqueName), ["alpha", "beta"]);

  const selectedResults = solutionListModule.filterAndSortSolutions(sampleSolutions, selected, {
    search: "",
    publisher: "all",
    selection: "selected",
    sortField: "displayName",
    sortDirection: "desc"
  });
  assert.deepEqual(Array.from(selectedResults, (solution) => solution.uniqueName), ["alpha"]);
});

test("solution list renders accessible filter and sort controls", () => {
  const html = renderToStaticMarkup(React.createElement(solutionListModule.ListSolutions, {
    solutions: sampleSolutions,
    selected: new Set(),
    disabled: false,
    onToggle() {},
    onSelectAll() {},
    onClear() {}
  }));
  assert.match(html, /<label for="solution-search">Search solutions<\/label>/);
  assert.match(html, /<label for="publisher-filter">Publisher<\/label>/);
  assert.match(html, /<label for="selection-filter">Selection<\/label>/);
  assert.match(html, /<label for="solution-sort">Sort by<\/label>/);
  assert.match(html, /aria-sort="ascending"/);
  assert.match(html, />Ascending<\/button>/);
});
