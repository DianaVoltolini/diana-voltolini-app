import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const css = read("app/painel/customer-sidebar.module.css");
const dashboard = read("app/painel/dashboard.module.css");
const sidebar = read("app/painel/customer-sidebar.tsx");
const layout = read("app/painel/layout.tsx");
const page = read("app/painel/page.tsx");

test("approved palette and centered logo use shared layout tokens", () => {
  assert.match(css, /--dv-soft:#FFFFFF/);
  assert.match(css, /--dv-menu-bg:#F6F3EB/);
  assert.match(css, /--dv-menu-active:#E9A04B/);
  assert.match(css, /--dv-navy:#0D1B2A/);
  assert.match(css, /--dv-border:#E4DFD4/);
  assert.match(css, /\.brand\{[^}]*justify-content:center;[^}]*width:var\(--sidebar-width\)/);
  assert.match(css, /\.body\{[^}]*grid-template-columns:var\(--sidebar-width\)/);
  assert.match(css, /\.link\[aria-current="page"\]\{background:var\(--dv-menu-active\);color:var\(--dv-navy\)/);
  assert.match(layout, /src="\/brand\/logo-light.png"/);
});

test("both menus share conditional navigation and original logout action", () => {
  assert.match(layout, /<CustomerMobileMenu \{\.\.\.navigationProps\}/);
  assert.match(layout, /<CustomerSidebar \{\.\.\.navigationProps\}/);
  assert.match(layout, /logoutAction: logout/);
  assert.match(layout, /<MaterialUpdatesBell notices=\{notices\}/);
  assert.match(sidebar, /<CustomerNavigation \{\.\.\.props\}/);
  assert.match(sidebar, /<CustomerNavigation \{\.\.\.props\} mobile/);
  for(const [condition, route] of [["ebooks","ebooks"],["encounters","encontro-online"],["diagnostics","diagnosticos"],["hasFiscalAnalysis","analises-fiscais"]]){
    assert.ok(sidebar.includes(condition + ' && item("/painel/' + route + '"'));
  }
  assert.match(sidebar, /\(subscriber \|\| hasFiscalHistory\) && item\("\/painel\/minha-assinatura"/);
  assert.match(sidebar, /path\.startsWith\(href \+ "\/"\)/);
  assert.match(sidebar, /path\.startsWith\("\/painel\/assinatura\/"\)/);
  assert.match(sidebar, /Visitar site[\s\S]*<form action=\{logoutAction\}>[\s\S]*Sair da conta/);
  assert.match(sidebar, /event\.key === "Escape"/);
});

test("white cards retain downloaded materials, actions, status flags and responsive layout", () => {
  assert.match(dashboard,/\.card\{background:var\(--dv-soft\)/);
  assert.match(dashboard,/\.subscriptionCard::before\{[^}]*height:3px/);
  assert.match(dashboard,/\.subscriptionCard \.cardActions a\{background:var\(--dv-navy\)/);
  assert.match(dashboard,/\.cards\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(dashboard,/\.cards,\.quick\{grid-template-columns:1fr/);
  for(const category of ["subscription","encounter","ebook","analysis","diagnostic"]) assert.ok(page.includes('category: "'+category+'"'));
  assert.match(page,/orderedCards\.map\(card/);
  assert.match(page,/card\.tone \? styles\[card\.tone \+ "Chip"\] : styles\.chip/);
  assert.match(page,/card\.download\s*\? <a href=\{card\.href\}>\{card\.action\}/);
  assert.match(page,/: <Link href=\{card\.href\}>\{card\.action\}/);
  assert.match(page,/renewalOpen && <div/);
  assert.match(page,/pendingDiagnostics\.length > 0 && diagnostic/);
  assert.match(page,/pendingAnalyses\.length > 0 && analysis/);
  assert.match(page,/!cards\.length/);
});
