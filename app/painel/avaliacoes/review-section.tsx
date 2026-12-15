import {getCustomerReviews} from "@/lib/customer/reviews";
import CustomerReviewForm,{ReviewStars} from "./review-form";
import {submitCustomerFeedback} from "./actions";
import styles from "./reviews.module.css";

const messages:Record<string,string>={validacao:"Confira a nota, o nome e o comentário antes de enviar.",erro:"Não foi possível registrar sua avaliação. Tente novamente.",indisponivel:"Este produto ou atendimento não está disponível para avaliação, ou já foi avaliado.",existente:"Sua avaliação já foi registrada."};
export default async function CustomerReviewSection({uid,outcome,selectedKey}:{uid:string;outcome?:string;selectedKey?:string}){
 let reviews;
 try {reviews=await getCustomerReviews(uid);}catch{
  return <section id="avaliacao" className={styles.section}><div className={styles.surface}><h2>Avaliações</h2><p className={styles.description}>Não foi possível consultar as avaliações neste momento.</p></div></section>;
 }
 if(!reviews.targets.length&&!reviews.receipts.length&&!outcome)return null;
 return <section className={styles.section} id="avaliacao" aria-labelledby="avaliacao-title"><div className={styles.surface}>
  <div className={styles.head}><h2 id="avaliacao-title">Avalie sua experiência</h2></div>
  {reviews.targets.length>0&&<p className={styles.description}>Sua opinião ajuda a melhorar nossos produtos e serviços.</p>}
  {outcome==="obrigada"&&<p className={styles.success} role="status">Obrigada! Sua avaliação foi registrada.</p>}
  {outcome&&messages[outcome]&&<p className={styles.error} role="alert">{messages[outcome]}</p>}
  {reviews.targets.length>0?<CustomerReviewForm targets={reviews.targets} selectedKey={selectedKey} action={submitCustomerFeedback}/>:<p className={styles.description}>Você não tem avaliações pendentes.</p>}
  {reviews.receipts.length>0&&<details className={styles.receipts}><summary>Avaliações enviadas ({reviews.receipts.length})</summary>
   <ul>{reviews.receipts.map(review=><li key={review.key}><span>{review.label}</span><ReviewStars rating={review.rating}/></li>)}</ul>
  </details>}
 </div></section>;
}
