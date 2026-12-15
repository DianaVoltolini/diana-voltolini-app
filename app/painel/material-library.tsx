import MaterialCard from "./material-card";
import CustomerIcon from "./customer-icon";
import {groupMaterials, materialDateLabel, materialFreshness, type MaterialEntry} from "@/lib/customer/material-library";
import shared from "./product-page.module.css";
import styles from "./material-library.module.css";

export default function MaterialLibrary({title,accessLabel,entries,emptyMessage="Nenhum material publicado até o momento."}:{
  title:string;accessLabel?:string;entries:MaterialEntry[];emptyMessage?:string;
}) {
  const {available,scheduled}=groupMaterials(entries);
  return <section className={styles.library} aria-label={title}>
    <header className={styles.header}>
      <div><h3 className={shared.sectionTitle}>{title}</h3>{accessLabel&&<p className={styles.access}>{accessLabel}</p>}</div>
      {entries.length>0&&<span className={available.length?shared.status:shared.neutral}>{available.length} de {entries.length} disponíveis</span>}
    </header>
    {available.length>0&&<section className={styles.group} aria-label="Disponíveis para acesso">
      <h4 className={styles.groupTitle}>Disponíveis para acesso</h4>
      <div className={styles.grid}>{available.map(entry=><MaterialCard key={entry.id} entry={entry} freshness={materialFreshness(entry)}/>)}</div>
    </section>}
    {scheduled.length>0&&<section className={styles.group} aria-label="Próximas liberações">
      <h4 className={styles.groupTitle}>Próximas liberações</h4>
      {scheduled.map(([day,items])=><div className={styles.schedule} key={day||"pending"}>
        <p className={styles.scheduleDate}><CustomerIcon name="calendar"/>{day?"Disponíveis a partir de "+materialDateLabel(day):"Aguardando liberação"}</p>
        <div className={styles.grid}>{items.map(entry=><MaterialCard key={entry.id} entry={entry} compact/>)}</div>
      </div>)}
    </section>}
    {!entries.length&&<p className={styles.empty}>{emptyMessage}</p>}
  </section>;
}
