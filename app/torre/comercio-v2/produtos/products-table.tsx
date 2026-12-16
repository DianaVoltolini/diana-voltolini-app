"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import styles from "./products.module.css";
import {catalogPage,checkoutLabels,filterCatalog,productTypes,type CatalogProduct} from "./catalog-filter";

export default function ProductsTable({products,initialType}:{products:CatalogProduct[];initialType:string}){
 const [search,setSearch]=useState("");
 const [type,setType]=useState(initialType);
 const [checkout,setCheckout]=useState("");
 const [requestedPage,setPage]=useState(1);
 const filtered=useMemo(()=>filterCatalog(products,{search,type,checkout}),[products,search,type,checkout]);
 const {page,pages,items}=catalogPage(filtered,requestedPage);
 const clear=()=>{setSearch("");setType("");setCheckout("");setPage(1)};
 const filtering=Boolean(search.trim()||type||checkout);
 return <>
  <div className={styles.filterPanel}>
   <label className={styles.filterField}><span>Pesquisar por texto</span>
    <input type="search" placeholder="Nome ou código do produto..." value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>
   </label>
   <label className={styles.filterField}><span>Tipo</span>
    <select value={type} onChange={e=>{setType(e.target.value);setPage(1)}}>
     <option value="">Todos os tipos</option>
     <option value="produtos">Somente produtos</option>
     {Object.entries(productTypes).map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select>
   </label>
   <label className={styles.filterField}><span>Situação do checkout</span>
    <select value={checkout} onChange={e=>{setCheckout(e.target.value);setPage(1)}}>
     <option value="">Todos</option>
     {Object.entries(checkoutLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select>
   </label>
   <button type="button" className={styles.filterButton} onClick={clear} disabled={!filtering}>Limpar filtros</button>
  </div>
  <p className={styles.resultsCount} role="status">{filtered.length} {filtered.length===1?"cadastro encontrado":"cadastros encontrados"}</p>
  {items.length>0?<div className={styles.catalogList}>
   <div className={styles.catalogColumns} aria-hidden="true"><span>Produto / Serviço</span><span>Tipo</span><span>Checkout</span><span/></div>
   <ul className={styles.catalogRows}>
   {items.map(product=><li key={product.id}>
    <Link className={styles.catalogRow} href={"/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(product.id)} aria-label={"Abrir cadastro de "+product.name}>
     <span className={styles.catalogIdentity}><strong>{product.name}</strong><small>{product.code}</small></span>
     <span className={styles.catalogType}>{productTypes[product.product_type]??product.product_type}</span>
     <span className={styles.catalogState} data-state={product.checkout}>{checkoutLabels[product.checkout]}</span>
     <span className={styles.catalogArrow} aria-hidden="true">›</span>
    </Link>
   </li>)}
   </ul>
  </div>:<p className={styles.empty}>{products.length?"Nenhum cadastro corresponde aos filtros.":"Nenhum produto ou serviço cadastrado."}</p>}
  {pages>1&&<nav className={styles.pagination} aria-label="Paginação dos cadastros">
    <button type="button" className={styles.filterButton} disabled={page===1} onClick={()=>setPage(page-1)}>Anterior</button>
    <span>Página {page} de {pages}</span>
    <button type="button" className={styles.filterButton} disabled={page===pages} onClick={()=>setPage(page+1)}>Próxima</button>
  </nav>}
 </>;
}
