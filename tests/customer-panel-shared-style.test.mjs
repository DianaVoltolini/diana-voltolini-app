import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = path => readFileSync(new URL("../app/painel/" + path, import.meta.url), "utf8");
const shell = read("customer-sidebar.module.css");
const dashboard = read("dashboard.module.css");
const shared = read("product-page.module.css");

test("approved overview and shared internal pages use identical responsive design tokens", () => {
  for (const token of ["page-padding","page-width","heading-size","section-size","card-title-size","description-size","card-padding","card-radius","card-shadow","header-spacing","button-radius","success-bg","success-ink"]) {
    assert.ok(shell.includes("--dv-" + token + ":"), token);
    assert.ok(dashboard.includes("var(--dv-" + token + ")"), token);
    assert.ok(shared.includes("var(--dv-" + token + ")"), token);
  }
  assert.match(shell,/--dv-heading-size:36px/);
  assert.match(shell,/@media\(max-width:760px\)[\s\S]*--dv-heading-size:30px/);
  assert.match(shell,/--dv-menu-active:#E9A04B/);
  assert.match(shared,/\.primaryAction\{background:var\(--dv-navy\);color:var\(--dv-soft\)/);
  assert.match(shared,/\.secondaryAction\{background:var\(--dv-soft\);color:var\(--dv-navy\)/);
});

test("list pages, customer details, fiscal library and subscription reuse the shared surface", () => {
  for (const path of ["minhas-compras/purchases.module.css","meus-dados/meus-dados.module.css","outros-produtos/page.module.css","assinatura/library.module.css","assinatura/subscription-layout.module.css","analises-fiscais/[id]/service.module.css","painel.module.css"]) {
    const css = read(path);
    assert.match(css,/composes:surface from "[^"]*product-page\.module\.css"/,path);
  }
  for (const path of ["minhas-compras/purchases.module.css","outros-produtos/page.module.css","analises-fiscais/[id]/service.module.css"]) {
    assert.match(read(path),/composes:page from "[^"]*product-page\.module\.css"/,path);
    assert.match(read(path),/composes:container from "[^"]*product-page\.module\.css"/,path);
  }
  for (const path of ["minhas-compras/purchases.module.css","meus-dados/meus-dados.module.css","outros-produtos/page.module.css","assinatura/library.module.css"]) {
    assert.doesNotMatch(read(path),/border-top:\s*[34]px solid/,path);
  }
});

test("personal details keep original edit and save actions, no fixed form widths and correct heading", () => {
  const form = read("meus-dados/details-form.tsx");
  const fields = read("meus-dados/details-form.module.css");
  assert.match(read("meus-dados/page.tsx"),/<ProductPage eyebrow="ÁREA DO CLIENTE" title="Meus Dados"/);
  assert.match(form,/saveCustomerDetails/);
  assert.match(form,/onSubmit=\{submit\}/);
  assert.match(form,/readOnly=\{!editing\}/);
  assert.match(form,/className=\{shared\.primaryAction\}/);
  assert.match(fields,/grid-template-columns:minmax\(0,1fr\)/);
  assert.match(fields,/\.field input\{[^}]*min-width:0/);
  assert.match(fields,/@media\(max-width:580px\)/);
});
