export const PUBLIC_PRODUCT_CODES = [
 "analise-fiscal-individual", "diagnostico-expresso-ibs-cbs", "assinatura-fiscal-001",
 "ebook-ibscbs-001", "ebook-ibscbs-002", "enc-rt-2027-001",
] as const;
export type PublicationFlags={on_home:boolean;on_product:boolean;internal_only:boolean;public_product_code?:string|null};
export type TestimonialSettings={show_home:boolean;show_product_pages:boolean;show_invite:boolean};
export const disabledSettings:TestimonialSettings={show_home:false,show_product_pages:false,show_invite:false};
export const disabledPublication:PublicationFlags={on_home:false,on_product:false,internal_only:false};
export type Consent={allow_publication:boolean;allow_name_publication:boolean;reviewer_name:string|null};
export function mayPublish(review:Consent):boolean{
 return review.allow_publication&&(!review.allow_name_publication||!!review.reviewer_name?.trim());
}
export function readSettings(form:FormData):TestimonialSettings{
 return {show_home:form.get("show_home")==="on",show_product_pages:form.get("show_product_pages")==="on",show_invite:form.get("show_invite")==="on"};
}
export function readPublication(form:FormData,review:Consent,productCode:string|null):PublicationFlags|null{
 const internal_only=form.get("internal_only")==="on";
 if(internal_only)return {...disabledPublication,internal_only:true};
 const on_home=form.get("on_home")==="on";
 const on_product=form.get("on_product")==="on";
 if((on_home||on_product)&&!mayPublish(review))return null;
 if(on_product&&!PUBLIC_PRODUCT_CODES.some(code=>code===productCode?.toLowerCase()))return null;
 return {on_home,on_product,internal_only:false};
}
export function publicLocations(flags:PublicationFlags,settings:TestimonialSettings,review:Consent):string[]{
 if(flags.internal_only||!mayPublish(review))return [];
 return [flags.on_home&&settings.show_home?"Página inicial":null,
  flags.on_product&&settings.show_product_pages?"Página do produto":null].filter((value):value is string=>!!value);
}

export const PUBLIC_PRODUCT_LABELS:Record<string,string>={
 "analise-fiscal-individual":"Análise Fiscal Individual",
 "diagnostico-expresso-ibs-cbs":"Diagnóstico Expresso IBS/CBS",
 "assinatura-fiscal-001":"Fiscal na Prática",
 "ebook-ibscbs-001":"IBS e CBS na Prática",
 "ebook-ibscbs-002":"CBS e IBS nos serviços",
 "enc-rt-2027-001":"Encontro Online",
};
export function readPublicProduct(form:FormData):string|null{
 const value=String(form.get("public_product_code")??"");
 return PUBLIC_PRODUCT_CODES.some(code=>code===value)?value:null;
}
