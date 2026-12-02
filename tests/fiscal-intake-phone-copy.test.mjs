import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const page=read("app/solicitar-analise-fiscal/page.tsx");
const input=read("app/solicitar-analise-fiscal/FiscalWhatsappInput.tsx");
const mask=read("app/solicitar-analise-fiscal/whatsapp-format.ts");
test("máscara de WhatsApp anterior preservada para compatibilidade",()=>{
 assert.match(input,/formatFiscalWhatsapp\(event\.target\.value\)/);
 assert.match(input,/placeholder="\(47\) 9 9285-1601"/);
 assert.match(mask,/export function normalizeFiscalWhatsapp/);
});
test("formulário antigo não recebe mais solicitações neste aplicativo",()=>{
 assert.match(page,/redirect\(/);
 assert.doesNotMatch(page,/submitPublicFiscalAnalysisRequest|<form/);
});
