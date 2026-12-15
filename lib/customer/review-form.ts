export const ratingLabels=["","Insatisfatório","Poderia melhorar","Bom","Muito bom","Excelente"] as const;
export type ReviewFields={rating:number;comment:string;reviewer_name:string;allow_publication:boolean;allow_name_publication:boolean};

export function parseReviewForm(form:FormData):ReviewFields|null{
 const rating=Number(form.get("rating"));
 const comment=String(form.get("comment")??"").trim();
 const reviewer_name=String(form.get("reviewer_name")??"").trim();
 const consent=String(form.get("consent")??"private");
 if(!Number.isInteger(rating)||rating<1||rating>5||comment.length<10||comment.length>2000||
  reviewer_name.length<2||reviewer_name.length>120||!["private","anonymous","named"].includes(consent))return null;
 return {rating,comment,reviewer_name,allow_publication:consent!=="private",allow_name_publication:consent==="named"};
}

export type ReviewTarget={key:string;kind:"analysis"|"order";id:string;label:string;scopeKey:string};
export type ReviewReceipt={key:string;label:string;rating:number};
export type ReviewOrder={id:string;product_id:string;paid_at:string|null};
export type ReviewProduct={id:string;code:string;name:string};

export function orderReviewTarget(order:ReviewOrder,product:ReviewProduct,completedDiagnostics:Map<string,string>):ReviewTarget|null{
 if(!order.paid_at||order.product_id!==product.id)return null;
 const code=product.code.toLowerCase();
 if(code==="analise-fiscal-individual")return null;
 const diagnostic=code==="diagnostico-expresso-ibs-cbs";
 if(diagnostic&&!completedDiagnostics.has(order.id))return null;
 return {key:"order:"+order.id,kind:"order",id:order.id,
  label:product.name+(diagnostic?" · "+completedDiagnostics.get(order.id):""),
  scopeKey:diagnostic?"order:"+order.id:"product:"+product.id};
}

export function uniqueReviewTargets(targets:ReviewTarget[]):ReviewTarget[]{
 const seen=new Set<string>();
 return targets.filter(target=>{if(seen.has(target.scopeKey))return false;seen.add(target.scopeKey);return true;});
}
