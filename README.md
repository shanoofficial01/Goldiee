# Goldiee

A multi-route, Informatica IDMC-style data engineering playground uniting four interconnected modules inside a shared, persistent multi-project workspace:

- **MDM (Master Data Management)** — Entity modeling, source systems & crosswalks (XREF), ranking & survivorship, trust downgrades, fuzzy/exact match & merge, **first-class unmerge & false-merge recovery** (selective detachment, full unmerge, live diffs, Do-Not-Match guards, and 1-click rollback), page/UI layout builder, and stewardship queues.
- **CDGC (Cloud Data Governance & Catalog)** — Faceted catalog explorer, domains & business glossary, CDE registry, automated classification scans, interactive 5-stage lineage graph with column-level tracing, quality scorecards, stakeholders/ownership, and change workflows.
- **CDI (Cloud Data Integration)** — Connections, draggable visual mapping designer (`source`, `expression`, `filter`, `lookup`, `joiner`, `router`, `cdq_check`, `target`), safe expression engine with `$$` parameters, live stage data preview, taskflows, logs, and schedules.
- **CDQ (Cloud Data Quality)** — Null/regex/range/domain/referential/custom SQL rule specifications, table profiling & anomaly detection, reusable rule sets, quarantine triage, CSV error report export, and live trust-score feeds into MDM and CDGC.
- **CSV-as-Database Engine** — Client-side SQLite (`sql.js`) + IndexedDB engine supporting CSV import, type & PK/FK inference (preserving leading zeros), SQL workbench queries, versioned reloads, snapshot restore, and JSON/SQLite project export/import.

## Live Site

**[https://shanoofficial01.github.io/Goldiee/](https://shanoofficial01.github.io/Goldiee/)**

## Local Development

```bash
npm install
npm run dev       # Start Vite dev server on http://localhost:5173
npm test          # Run Vitest unit & integration suite
npm run build     # Type-check and build production bundle to ./dist
npm start         # Serve ./dist with Node.js on PORT (default 8080)
```

### GitHub Pages Build

```bash
npm run build:pages
```

This builds `./dist` with `VITE_BASE=/Goldiee/` so asset URLs, `sql-wasm.wasm`, and client-side routes work properly on GitHub Pages.
