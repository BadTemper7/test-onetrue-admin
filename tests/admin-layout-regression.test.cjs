"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = name => fs.readFileSync(path.join(__dirname, "..", "src", name), "utf8");
const css = source("index.css");
const booking = source("pages/modules/AdminBookingModule.jsx");
test("shared KPI layouts have no negative margins and fit available width", () => {
  const blocks = [...css.matchAll(/\.otli-module-kpis\s*\{([^}]+)\}/g)].map(m => m[1]);
  assert.ok(blocks.length > 0);
  assert.ok(blocks.every(block => !/margin(?:-[\w-]+)?\s*:\s*-/.test(block)));
  assert.match(css, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 11rem\), 1fr\)\)/);
  assert.match(css, /\.otli-module-frame\s*\{\s*display: grid/);
});
test("operations scope is a normal-flow panel between header and KPI cards", () => {
  const start = booking.indexOf('<section className="card p-5 otli-module-frame">');
  const header = booking.indexOf('otli-module-hero',start);
  const filter = booking.indexOf('<section className="otli-yard-filter-panel"',header);
  const stats = booking.indexOf('otli-module-kpis',filter);
  assert.ok(start >= 0 && start < header && header < filter && filter < stats);
  assert.match(booking.slice(filter,stats), /setSelectedId\(""\); setPage\(1\); setYardId\(value\)/);
});
test("approval presents yard before dependent location controls and LOLO after slots", () => {
  const yard = booking.indexOf('className="otli-approval-yard');
  const area = booking.indexOf('label="Yard area"',yard);
  const slots = booking.indexOf('<AvailableSlotPicker',area);
  const payment = booking.indexOf('label="LOLO payment collection"',slots);
  const end = booking.indexOf('</WorkflowDecisionPanel>',yard);
  assert.ok(yard>=0 && yard<area && area<slots && slots<payment && payment<end);
  assert.match(booking.slice(yard,end), /disabled=\{!approval\.yardId \|\| saving\}/);
  assert.match(booking.slice(yard,end), /disabled=\{!approval\.yardId \|\| !approval\.areaId \|\| saving\}/);
});
test("yard control has accessible labels and preserves selected values during background refresh", () => {
  const field = source("components/ui/YardSelect.jsx");
  assert.match(field,/htmlFor=\{id\}/);
  assert.match(field,/select id=\{id\}/);
  assert.match(field,/aria-describedby/);
  assert.match(field,/disabled=\{disabled \|\| initialLoading\}/);
  assert.match(field,/allowUnassigned/);
  assert.match(field,/Previously selected yard/);
});
test("dashboard and client-verification summaries no longer use floating negative margins", () => {
  const dashboard = source("pages/Dashboard.jsx");
  const clients = source("pages/modules/AdminClients.jsx");
  assert.match(dashboard,/otli-dashboard-toolbar/);
  assert.doesNotMatch(dashboard, /-mt-12/);
  const line=clients.split('\n').find(line=>line.includes('otli-client-verification-kpis'));
  assert.ok(line && !line.includes('-mt-'));
});
test("report actions are separate from the adaptive filter grid", () => {
  const page=source("pages/modules/AdminReports.jsx");
  assert.match(page,/otli-report-filter-grid/);
  assert.match(page,/otli-report-filter-actions/);
  assert.match(page,/onClick=\{applyFilters\}/);
  assert.match(page,/onClick=\{resetFilters\}/);
  assert.match(css,/\.otli-report-filter-actions\s*\{[^}]*grid-column: 1 \/ -1/);
});
test("notification dropdown stays within the mobile viewport and scrolls", () => {
  assert.match(source("components/layout/Header.jsx"),/otli-notification-menu-list/);
  assert.match(css,/\.otli-notification-menu\s*\{\s*position: fixed; left: \.75rem; right: \.75rem;/);
  assert.match(css,/max-height: calc\(100dvh - 5rem\)/);
});
