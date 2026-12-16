export const productTypes:Record<string,string>={ebook:"E-book",online_event:"Encontro online",course:"Curso",service:"Serviço",other:"Outro"};
export const checkoutLabels={
 enabled:"Habilitado",disabled:"Não habilitado",unlinked:"Sem vínculo",proposal:"Por proposta",unknown:"Indisponível"
} as const;
export type CheckoutState=keyof typeof checkoutLabels;
export type CatalogProduct={id:string;name:string;code:string;product_type:string;checkout:CheckoutState};
export const PAGE_SIZE=15;
export type CatalogFilters={search:string;type:string;checkout:string};
export function normalizeCatalogText(value:string){
 return value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("pt-BR").trim();
}
export function validCatalogType(value:unknown):string{
 if(value==="servicos")return "service";
 return typeof value==="string"&&(value==="produtos"||Object.hasOwn(productTypes,value))?value:"";
}
export function filterCatalog(rows:CatalogProduct[],filters:CatalogFilters){
 const words=normalizeCatalogText(filters.search).split(/\s+/).filter(Boolean);
 return rows.filter(p=>{
  if(filters.type==="produtos"&&p.product_type==="service")return false;
  if(filters.type==="servicos"&&p.product_type!=="service")return false;
  if(filters.type&&filters.type!=="produtos"&&filters.type!=="servicos"&&p.product_type!==filters.type)return false;
  if(filters.checkout&&p.checkout!==filters.checkout)return false;
  const text=normalizeCatalogText(p.name+" "+p.code+" "+(productTypes[p.product_type]??p.product_type));
  return words.every(word=>text.includes(word));
 });
}
export function catalogPage(rows:CatalogProduct[],requested:number){
 const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
 const page=Number.isSafeInteger(requested)?Math.min(pages,Math.max(1,requested)):1;
 return {page,pages,items:rows.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE)};
}
