export const SCALE_STORAGE_KEY = "tpv_scale_config";

export const SCALE_PRESETS = {
  auto: {
    label: "Automático (Genérica)",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    readMode: "continuous",
    pollCommand: "ENQ",
    pollIntervalMs: 400,
    unitDivisor: "auto",
    decimals: 3,
  },
  systel: {
    label: "Systel (Croma / Bumer / Clipse)",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    readMode: "continuous",
    pollCommand: "ENQ",
    pollIntervalMs: 400,
    unitDivisor: "auto",
    decimals: 3,
  },
  kretz: {
    label: "Kretz (Report / Novel / Aura)",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    readMode: "polling",
    pollCommand: "ENQ",
    pollIntervalMs: 400,
    unitDivisor: "auto",
    decimals: 3,
  },
  toledo: {
    label: "Toledo / Moretti / CAS",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    readMode: "continuous",
    pollCommand: "P",
    pollIntervalMs: 400,
    unitDivisor: "auto",
    decimals: 3,
  },
  custom: {
    label: "Personalizado",
  },
};

export const DEFAULT_SCALE_CONFIG = {
  preset: "auto",
  baudRate: 9600,
  dataBits: 8,
  stopBits: 1,
  parity: "none",
  readMode: "continuous", // "continuous" | "polling"
  pollCommand: "ENQ", // "ENQ" | "STX" | "P" | "W" | "SI" | "CUSTOM"
  customCommand: "",
  pollIntervalMs: 400,
  unitDivisor: "auto", // "auto" | 1 | 100 | 1000
  decimals: 3,
  autoReconnect: true,
  portInfo: null, // { usbVendorId, usbProductId }
};

export const loadScaleConfig = () => {
  try {
    const raw = localStorage.getItem(SCALE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCALE_CONFIG };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SCALE_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_SCALE_CONFIG };
  }
};

export const saveScaleConfig = (config) => {
  try {
    localStorage.setItem(SCALE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
};

export const buildPollCommandBytes = (pollCommand, customCommand = "") => {
  switch (pollCommand) {
    case "ENQ":
      return new Uint8Array([0x05]);
    case "STX":
      return new Uint8Array([0x02]);
    case "P":
      return new TextEncoder().encode("P\r\n");
    case "W":
      return new TextEncoder().encode("W\r\n");
    case "SI":
      return new TextEncoder().encode("SI\r\n");
    case "CUSTOM": {
      const trimmed = (customCommand || "").trim();
      if (!trimmed) return new Uint8Array([0x05]);

      // Soporta bytes hex separados por espacio (ej: "0x05" o "05 0D 0A")
      const hexTokens = trimmed.split(/\s+/);
      const isHexList = hexTokens.every((t) => /^(0x)?[0-9a-fA-F]{2}$/.test(t));
      if (isHexList) {
        return new Uint8Array(
          hexTokens.map((t) => parseInt(t.replace(/^0x/i, ""), 16))
        );
      }

      // Soporta escapes \r y \n en texto ASCII
      const unescaped = trimmed.replace(/\\r/g, "\r").replace(/\\n/g, "\n");
      return new TextEncoder().encode(unescaped);
    }
    default:
      return new Uint8Array([0x05]);
  }
};

export const bytesToHex = (bytes) =>
  Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
    .join(" ");

export const formatPrintableAscii = (bytes) => {
  const controlNames = {
    0x02: "<STX>",
    0x03: "<ETX>",
    0x04: "<EOT>",
    0x05: "<ENQ>",
    0x06: "<ACK>",
    0x0a: "<LF>",
    0x0d: "<CR>",
    0x15: "<NAK>",
  };
  return Array.from(bytes)
    .map((b) => {
      if (controlNames[b]) return controlNames[b];
      if (b >= 32 && b <= 126) return String.fromCharCode(b);
      return `<0x${b.toString(16).toUpperCase().padStart(2, "0")}>`;
    })
    .join("");
};

/**
 * Parsea una trama de balanza RS232 y extrae el peso en kilogramos.
 * Soporta formatos comunes de Systel, Kretz, Toledo, Moretti, CAS y genéricas:
 * - "ST,GS,+  1.250kg"
 * - "US,NT,-000.450 kg"
 * - "\x02001.250\x03"
 * - "\x020001250\r\n" (gramos sin punto decimal -> 1.250 kg)
 * - "001,250" (coma decimal)
 * - " 1.250"
 */
export const parseScaleFrame = (rawText, config = DEFAULT_SCALE_CONFIG) => {
  if (!rawText || typeof rawText !== "string") {
    return { ok: false, raw: rawText || "" };
  }

  // Quitar caracteres de control excepto espacios y signos
  const strippedControl = Array.from(rawText)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code <= 0x1f || code === 0x7f ? " " : ch;
    })
    .join("");
  const cleaned = strippedControl.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return { ok: false, raw: rawText };
  }

  // Sobrecarga / error explícito de balanza
  if (/\b(OL|OVER|ERR|ERROR)\b/i.test(cleaned)) {
    return { ok: false, overload: true, raw: cleaned };
  }

  // Detectar estabilidad explícita en el protocolo (ej: ST = estable, US = inestable)
  let explicitStable = null;
  if (/(^|[\s,])ST([\s,]|$)/i.test(cleaned)) {
    explicitStable = true;
  } else if (/(^|[\s,])(US|UN)([\s,]|$)/i.test(cleaned)) {
    explicitStable = false;
  }

  // Detectar unidad explícita
  let detectedUnit = null;
  if (/\bkg\b|kg$/i.test(cleaned)) {
    detectedUnit = "kg";
  } else if (/\b(g|gr|grs)\b|\d\s*(g|gr)$/i.test(cleaned)) {
    detectedUnit = "g";
  }

  // Buscar el primer número con signo opcional y separador decimal opcional (. o ,)
  const match = cleaned.match(/([+-])?\s*(\d+(?:[.,]\d+)?)/);
  if (!match) {
    return { ok: false, raw: cleaned };
  }

  const sign = match[1] === "-" ? -1 : 1;
  const numStrRaw = match[2];
  const hasDecimal = /[.,]/.test(numStrRaw);
  const normalizedNumStr = numStrRaw.replace(",", ".");
  let value = parseFloat(normalizedNumStr);

  if (!Number.isFinite(value)) {
    return { ok: false, raw: cleaned };
  }

  const divisorSetting = config?.unitDivisor ?? "auto";

  if (divisorSetting === "auto") {
    if (detectedUnit === "g") {
      value = value / 1000;
    } else if (!hasDecimal) {
      // Muchas balanzas Kretz/Systel envían 5 a 7 dígitos en gramos sin punto (ej: "001250" = 1.250 kg)
      if (numStrRaw.length >= 4) {
        value = value / 1000;
      }
    }
  } else {
    const numericDivisor = Number(divisorSetting);
    if (Number.isFinite(numericDivisor) && numericDivisor > 0) {
      value = value / numericDivisor;
    }
  }

  value = sign * value;
  const decimals = Number.isInteger(config?.decimals) ? config.decimals : 3;
  const factor = Math.pow(10, decimals);
  value = Math.round(value * factor) / factor;

  // Evitar -0
  if (Object.is(value, -0) || Math.abs(value) < 0.0001) {
    value = 0;
  }

  return {
    ok: true,
    weight: value,
    explicitStable,
    unit: "kg",
    raw: cleaned,
  };
};
