// tests/commerce-v2-material-library-categories.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const editor=read("app/torre/biblioteca/materiais/novo/page.tsx");
const save=read("app/torre/biblioteca/materiais/salvar/route.ts");
const list=read("app/torre/biblioteca/materiais/materials-table.tsx");
const main=read("app/torre/biblioteca/materiais/page.tsx");
const sql=read("supabase/migrations/20261118_commerce_v2_material_subjects_independent_library.sql");
const sidebar=read("app/torre/sidebar.tsx");
test("cadastro separa tipo, classificação, título e arquivo obrigatório",()=>{
 assert.match(editor,/Título do material/);
 assert.match(editor,/name="subject_code"/);
 assert.match(editor,/\+ Tipos de Material/);
 assert.match(editor,/\+ Categoria/);
 assert.match(editor,/required=\{!material\?\.original_filename\}/);
 assert.ok(editor.indexOf("Descrição — o que contém este material")<editor.indexOf("Enviar arquivo"));
 assert.ok(editor.indexOf("Disponível para aluno — permite")<editor.indexOf("Em quais produtos este material será entregue?"));
});
test("materiais sem cursos e sem anexo novo são tratados corretamente",()=>{
 assert.doesNotMatch(save,/eligibleProductIds\.length === 0/);
 assert.match(save,/eligibleProductIds\.length\)\{/);
 assert.match(save,/if\(!file && !existingResult\?\.data\?\.original_filename\)/);
 assert.match(save,/eligibleProductIds\[0\]\?\?null/);
 assert.match(save,/productId \?\? "biblioteca"/);
 assert.match(sql,/alter column product_id drop not null/);
 assert.match(sql,/subject_code text not null default 'geral'/);
});
test("categoria filtra o acervo e a navegação mantém os atalhos nas áreas corretas",()=>{
 assert.match(list,/Todas as categorias/);
 assert.match(list,/item\.subject_code !== subject/);
 assert.match(main,/subjects=\{subjects\}/);
 assert.match(sidebar,/Meus Materiais/);
 assert.match(sidebar,/Biblioteca<\/span>[\s\S]*?Meus Materiais[\s\S]*?Meus Produtos[\s\S]*?Minhas Landpages/);
 assert.match(sidebar,/ÁREA COMERCIAL/);
 assert.equal((sidebar.match(/\/torre\/comercio-v2\/produtos","Meus Produtos"/g)??[]).length,1);
 assert.doesNotMatch(sidebar,/Produtos e Preços|Ofertas e Preços|\/torre\/comercio-v2\/ofertas/);
 assert.match(sidebar,/Minhas Landpages/);
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all .*anon,authenticated/i);
});

const productList=read("app/torre/comercio-v2/produtos/page.tsx");
const productEditor=read("app/torre/comercio-v2/produtos/novo/page.tsx");
test("Meus Produtos mantém a listagem e concentra preços no cadastro",()=>{
 assert.match(productList,/>Meus Produtos<\/h1>/);
 assert.match(productList,/Materiais para entrega/);
 assert.match(productList,/Configurar entregas/);
 assert.doesNotMatch(productList,/regular_price_cents|<th>Preço<\/th>/);
 assert.match(productEditor,/<form action=\{saveCommerceV2Product\}/);
 for(const name of ["regular_price","promotional_price","promo_starts_on","promo_ends_on"]) assert.ok(productEditor.includes(`name="${name}"`));
 assert.match(productEditor,/Histórico de preços/);
 assert.match(productEditor,/Materiais relacionados/);
});
