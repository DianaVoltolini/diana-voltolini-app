// lib/torre/admin-metrics.ts
import type { AdminOrder, AdminProduct } from "./admin-data";

export type AdminPeriod = { start: string; endExclusive: string };
function within(value:string|null, period:AdminPeriod):boolean {
  if(!value) return false;
  const time=Date.parse(value);
  return time>=Date.parse(period.start)&&time<Date.parse(period.endExclusive);
}
export function calculateAdminMetrics(orders:readonly AdminOrder[],period:AdminPeriod,currency="BRL"){
  if(!(Date.parse(period.start)<Date.parse(period.endExclusive))) throw new Error("Período inválido");
  const rows=orders.filter(o=>o.currency===currency);
  const created=rows.filter(o=>within(o.created_at,period));
  const confirmed=created.filter(o=>o.status==="paid");
  const received=rows.filter(o=>o.status==="paid"&&within(o.paid_at,period));
  const pending=created.filter(o=>o.status==="pending");
  const cancelled=created.filter(o=>o.status==="cancelled");
  const sum=(items:readonly AdminOrder[])=>items.reduce((total,o)=>total+o.amount_cents,0);
  return {
    currency, ordersCreated:created.length, confirmedSales:confirmed.length,
    confirmedSalesCents:sum(confirmed), receivedOrders:received.length, receivedCents:sum(received),
    pendingOrders:pending.length,pendingCents:sum(pending),cancelledOrders:cancelled.length,
    otherOrders:created.length-confirmed.length-pending.length-cancelled.length,
    averageTicketCents:confirmed.length?Math.round(sum(confirmed)/confirmed.length):0,
    paidWithoutDate:rows.filter(o=>o.status==="paid"&&!o.paid_at).length
  };
}
export function calculatePortfolioMetrics(products:readonly AdminProduct[],orders:readonly AdminOrder[],period:AdminPeriod,currency="BRL"){
  const byProduct=new Map<string,AdminOrder[]>();
  for(const order of orders){const list=byProduct.get(order.product_id)??[];list.push(order);byProduct.set(order.product_id,list);}
  return products.map(product=>({product,...calculateAdminMetrics(byProduct.get(product.id)??[],period,currency)}));
}
