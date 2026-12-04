export function parseEncounterLink(value: string) {
  const url = value.length <= 500 ? URL.parse(value) : null;
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null;

  if (url.hostname === "meet.google.com" && /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/.test(url.pathname)) {
    return { href: url.href, label: "Entrar no encontro" };
  }
  if (url.hostname === "calendar.app.google" && /^\/[\w-]+\/?$/.test(url.pathname)) {
    return { href: url.href, label: "Abrir no Google Agenda" };
  }
  return null;
}
