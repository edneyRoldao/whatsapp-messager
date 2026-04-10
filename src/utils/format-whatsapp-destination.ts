export function formatWhatsappDestination(
  destination: string | undefined | null
): string | null {
  if (destination == null || String(destination).trim() === "") {
    return null;
  }

  const trimmed = String(destination).trim();

  if (trimmed.includes("@c.us") || trimmed.includes("@g.us")) {
    return trimmed;
  }

  const digitsOnly = trimmed.replace(/\D/g, "");
  if (digitsOnly === "") {
    return null;
  }

  const withCountry = digitsOnly.startsWith("55")
    ? digitsOnly
    : `55${digitsOnly}`;

  return `${withCountry}@c.us`;
}
