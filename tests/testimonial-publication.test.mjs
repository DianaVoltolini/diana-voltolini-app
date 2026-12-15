import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const exports={};
vm.runInNewContext(ts.transpileModule(read("lib/customer/testimonial-publication.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports});
const {readPublication,readSettings,mayPublish,publicLocations,disabledSettings,disabledPublication,readPublicProduct}=exports;
const form=(fields={})=>{const data=new FormData();for(const [key,value] of Object.entries(fields))data.set(key,value);return data;};
const named={allow_publication:true,allow_name_publication:true,reviewer_name:"Cliente"};
const anonymous={allow_publication:true,allow_name_publication:false,reviewer_name:"Cliente"};
const privateReview={...named,allow_publication:false};
test("divulgação desabilitada por padrão; convite público é independente",()=>{
 assert.equal(disabledSettings.show_home,false);assert.equal(disabledSettings.show_product_pages,false);assert.equal(disabledSettings.show_invite,false);
 const config=readSettings(form({show_invite:"on"}));
 assert.equal(config.show_home,false);assert.equal(config.show_product_pages,false);assert.equal(config.show_invite,true);
 assert.equal(publicLocations(disabledPublication,config,named).length,0);
});
test("consentimento é obrigatório e nome ausente não pode ser publicado nominalmente",()=>{
 assert.equal(mayPublish(named),true);assert.equal(mayPublish(anonymous),true);assert.equal(mayPublish(privateReview),false);
 assert.equal(mayPublish({...named,reviewer_name:null}),false);
 assert.equal(readPublication(form({on_home:"on"}),privateReview,"ebook-ibscbs-001"),null);
 assert.equal(readPublication(form({on_product:"on"}),{...named,reviewer_name:" "},"ebook-ibscbs-001"),null);
});
test("experiência livre pode ser divulgada na página inicial, mas não na página de produto inexistente",()=>{
 assert.equal(readPublication(form({on_home:"on"}),anonymous,"aula-gratuita").on_home,true);
 for(const source of ["aula-gratuita","material-gratuito","atendimento-anterior","outro",null])
  assert.equal(readPublication(form({on_product:"on"}),anonymous,source),null);
 assert.equal(readPublication(form({on_product:"on"}),anonymous,"EBOOK-IBSCBS-001").on_product,true);
 assert.equal(readPublicProduct(form({public_product_code:"ebook-ibscbs-001"})),"ebook-ibscbs-001");
 assert.equal(readPublicProduct(form({public_product_code:"aula-gratuita"})),null);
});
test("interno/teste desativa ambos os locais e suspende publicação mesmo quando configurações ligadas",()=>{
 const internal=readPublication(form({internal_only:"on",on_home:"on",on_product:"on"}),named,"ebook-ibscbs-001");
 assert.equal(internal.internal_only,true);assert.equal(internal.on_home,false);assert.equal(internal.on_product,false);
 assert.equal(publicLocations(internal,{show_home:true,show_product_pages:true,show_invite:true},named).length,0);
 const selected={on_home:true,on_product:true,internal_only:false};
 assert.equal(publicLocations(selected,disabledSettings,named).length,0);
 assert.deepEqual(Array.from(publicLocations(selected,{show_home:true,show_product_pages:false,show_invite:false},named)),["Página inicial"]);
});
test("servidor autentica administrador e revalida consentimento; fonte pública é separada",()=>{
 const actions=read("app/torre/avaliacoes/publication-actions.ts");
 assert.equal((actions.match(/await requireAdmin\(\)/g)||[]).length,2);
 assert.match(actions,/public_testimonial_feedback/);assert.match(actions,/readPublication\(form,review,productCode\)/);
 const page=read("app/torre/avaliacoes/page.tsx");
 assert.match(page,/compra não verificada/);assert.match(page,/Vincular a um produto/);assert.match(page,/E-mail \(privado\):/);assert.match(page,/newsletter_consented_at/);assert.match(page,/public_feedback_id/);
});
test("migração limita envio público, protege dados originais e revalida consentimento no feed",()=>{
 const sql=read("supabase/migrations/20261215_testimonial_publication.sql");
 for(const table of ["testimonial_settings","testimonial_publications","public_testimonial_feedback"])
  assert.match(sql,new RegExp("ALTER TABLE public\\."+table+" ENABLE ROW LEVEL SECURITY"));
 assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/show_invite\) THEN/);
 assert.match(sql,/>= 60/);assert.match(sql,/>= 3/);assert.match(sql,/contact_email text/);assert.match(sql,/p_email text, p_newsletter boolean/);
 assert.match(sql,/SECURITY INVOKER/);assert.match(sql,/security_invoker = true/);
 assert.match(sql,/s.allow_publication AND NOT s.internal_only/);
 const view=sql.slice(sql.indexOf("CREATE OR REPLACE VIEW"));
 assert.doesNotMatch(view,/contact_email|newsletter_consented_at|request_id|user_id/);
 assert.match(view,/CASE WHEN s.allow_name_publication/);
 assert.match(view,/REVOKE ALL ON public.testimonial_public_feed FROM PUBLIC, anon, authenticated/);
});

test("inscrição na lista existente é atômica, deduplicada e depende exclusivamente da caixa de newsletter",()=>{
 const sql=read("supabase/migrations/20261215_testimonial_publication.sql");
 assert.match(sql,/p_newsletter IS TRUE AND normalized_email IS NULL/);
 assert.match(sql,/normalized_email,CASE WHEN p_newsletter IS TRUE THEN now\(\) ELSE NULL END/);
 const newsletter=sql.slice(sql.indexOf("IF p_newsletter IS TRUE THEN"),sql.indexOf("RETURN 'submitted'"));
 assert.match(newsletter,/INSERT INTO public.marketing_newsletter_subscribers/);
 assert.match(newsletter,/ON CONFLICT \(email\) DO UPDATE/);
 assert.match(newsletter,/newsletter_opt_in=true/);
 assert.match(newsletter,/DELETE FROM public.marketing_email_unsubscribes WHERE lower\(btrim\(email\)\)=normalized_email/);
 assert.match(newsletter,/END IF/);
 assert.equal((sql.match(/INSERT INTO public.marketing_newsletter_subscribers/g)||[]).length,1);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.submit_public_testimonial\(text,integer,text,boolean,boolean,text,boolean\) FROM PUBLIC,anon,authenticated/);
});

test("migração aditiva mantém regras de consentimento e usa created_at de cada uma das três origens",()=>{
 const original=read("supabase/migrations/20261215_testimonial_publication.sql");
 const next=read("supabase/migrations/20261215_testimonial_review_date.sql");
 assert.equal((next.match(/f.created_at AS reviewed_at/g)||[]).length,3);
 assert.match(next,/s.updated_at, s.reviewed_at/);
 // Comparação literal da view antiga após retirar a adição: evita mudanças acidentais de filtros, grants ou consentimento.
 assert.equal(next.slice(next.indexOf("CREATE OR REPLACE VIEW")).replaceAll(", f.created_at AS reviewed_at","").replace("s.updated_at, s.reviewed_at","s.updated_at"),original.slice(original.indexOf("CREATE OR REPLACE VIEW")));
 assert.doesNotMatch(next,/contact_email|newsletter_consented_at|user_id|\bDROP\b|\bDELETE\b/);
});
