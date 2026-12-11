// Modos disponibles en .env mediante VITE_APP_TPV_MODE:
// - "vendedor_cajero" (por defecto): flujo de dos personas (Vendedor envía a Caja -> Cajero cobra en /caja)
// - "cajero" (o "single"): flujo de una sola persona (el Cajero abre caja, selecciona productos, pesa/coloca cantidad y cobra directo)

const rawMode = (import.meta.env.VITE_APP_TPV_MODE || "vendedor_cajero")
  .trim()
  .toLowerCase();

export const TPV_MODE =
  rawMode === "cajero" || rawMode === "single" ? "cajero" : "vendedor_cajero";

export const IS_SINGLE_CASHIER_MODE = TPV_MODE === "cajero";
