// Shared presentation model. This module does not grant access; callers supply
// links only after applying the existing entitlement rules on the server.
export type MaterialEntry = {
  id: string;
  title: string;
  category: string;
  format?: string;
  description?: string;
  detail?: string;
  available: boolean;
  downloadHref?: string;
  previewHref?: string;
  readHref?: string;
  coverHref?: string;
  releaseDate?: string | null;
  pendingLabel?: string;
  publicationDate?: string | null;
  updatedAt?: string | null;
};

const labels: Record<string, string> = {
  ebook: "E-book digital", slides: "Apresentação", worksheet: "Planilha",
  checklist: "Checklist", script: "Material prático", image: "Imagem",
  support: "Material de apoio", other: "Material complementar",
  report: "Relatório técnico", document: "Documento", content: "Conteúdo fiscal",
};

export function materialCategoryLabel(category: string) {
  return labels[category] ?? labels.other;
}

export function materialFormat(mime?: string | null) {
  const formats: Record<string, string> = {
    "application/pdf": "PDF",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
    "application/zip": "ZIP", "application/x-zip-compressed": "ZIP", "text/plain": "TXT",
    "image/png": "PNG", "image/jpeg": "JPG", "image/webp": "WEBP",
  };
  return mime ? formats[mime] : undefined;
}

export function materialDateLabel(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split("-").reverse().join("/");
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo"}).format(new Date(time)) : "";
}

export function materialFreshness(entry: MaterialEntry, now = Date.now()) {
  if (!entry.available) return undefined;
  const recent = (value?: string | null) => {
    if (!value) return false;
    const diff = now - Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T03:00:00Z" : value);
    return Number.isFinite(diff) && diff >= 0 && diff < 7 * 86400000;
  };
  return recent(entry.updatedAt) ? "Atualizado" : recent(entry.publicationDate) ? "Novo" : undefined;
}

export function groupMaterials(entries: MaterialEntry[]) {
  const available = entries.filter(entry => entry.available);
  const pending = new Map<string, MaterialEntry[]>();
  for (const entry of entries.filter(entry => !entry.available)) {
    const key = entry.releaseDate || "";
    pending.set(key, [...(pending.get(key) ?? []), entry]);
  }
  return {available, scheduled:[...pending.entries()].sort(([a],[b]) => a === b ? 0 : !a ? 1 : !b ? -1 : a.localeCompare(b))};
}
