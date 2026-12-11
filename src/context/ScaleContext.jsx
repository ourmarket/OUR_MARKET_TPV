/* eslint-disable react/prop-types */
/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  buildPollCommandBytes,
  bytesToHex,
  formatPrintableAscii,
  loadScaleConfig,
  parseScaleFrame,
  saveScaleConfig,
} from "../utils/scaleParser";

export const ScaleContext = createContext(null);

const MAX_LOGS = 20;

const describePort = (port) => {
  try {
    const info = port?.getInfo?.();
    if (info?.usbVendorId && info?.usbProductId) {
      const vid = info.usbVendorId.toString(16).toUpperCase().padStart(4, "0");
      const pid = info.usbProductId.toString(16).toUpperCase().padStart(4, "0");
      return `Puerto Serie USB (VID:${vid} PID:${pid})`;
    }
    return "Puerto Serie RS232";
  } catch {
    return "Puerto Serie RS232";
  }
};

export const ScaleProvider = ({ children }) => {
  const isSupported =
    typeof navigator !== "undefined" && "serial" in navigator;

  const [config, setConfig] = useState(() => loadScaleConfig());
  const [status, setStatus] = useState("disconnected"); // disconnected | connecting | connected | error
  const [error, setError] = useState(null);
  const [weight, setWeight] = useState(null);
  const [stable, setStable] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [portLabel, setPortLabel] = useState("");
  const [rawLogs, setRawLogs] = useState([]);

  const configRef = useRef(config);
  const portRef = useRef(null);
  const readerRef = useRef(null);
  const readLoopPromiseRef = useRef(null);
  const keepReadingRef = useRef(false);
  const pollTimerRef = useRef(null);
  const flushTimerRef = useRef(null);
  const recentWeightsRef = useRef([]);
  const isConnectingRef = useRef(false);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const writeBytesToPort = useCallback(async (bytes) => {
    const port = portRef.current;
    if (!port || !port.writable) return false;
    let writer = null;
    try {
      writer = port.writable.getWriter();
      await writer.write(bytes);
      return true;
    } catch (err) {
      console.warn("Error enviando comando a balanza:", err);
      return false;
    } finally {
      if (writer) {
        try {
          writer.releaseLock();
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const requestWeightOnce = useCallback(async () => {
    const cfg = configRef.current;
    const bytes = buildPollCommandBytes(cfg.pollCommand, cfg.customCommand);
    return writeBytesToPort(bytes);
  }, [writeBytesToPort]);

  const startPollingIfNeeded = useCallback(
    (cfg) => {
      stopPolling();
      if (cfg.readMode === "polling" && portRef.current?.writable) {
        const interval = Math.max(150, Number(cfg.pollIntervalMs) || 400);
        // Pedido inicial inmediato
        const bytes = buildPollCommandBytes(cfg.pollCommand, cfg.customCommand);
        writeBytesToPort(bytes);
        pollTimerRef.current = setInterval(() => {
          const currentCfg = configRef.current;
          const cmd = buildPollCommandBytes(
            currentCfg.pollCommand,
            currentCfg.customCommand
          );
          writeBytesToPort(cmd);
        }, interval);
      }
    },
    [stopPolling, writeBytesToPort]
  );

  const processFrameBytes = useCallback((frameBytes) => {
    if (!frameBytes || frameBytes.length === 0) return;

    const decoder = new TextDecoder("latin1");
    const rawText = decoder.decode(frameBytes);
    const parsed = parseScaleFrame(rawText, configRef.current);

    const logEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString("es-AR", { hour12: false }),
      ascii: formatPrintableAscii(frameBytes),
      hex: bytesToHex(frameBytes),
      ok: parsed.ok,
      parsedWeight: parsed.ok ? parsed.weight : null,
      overload: Boolean(parsed.overload),
    };

    setRawLogs((prev) => [logEntry, ...prev].slice(0, MAX_LOGS));

    if (parsed.ok) {
      setWeight(parsed.weight);
      setLastUpdated(Date.now());
      setError(null);

      // Evaluar estabilidad
      const history = [...recentWeightsRef.current, parsed.weight].slice(-3);
      recentWeightsRef.current = history;

      if (parsed.explicitStable !== null) {
        setStable(parsed.explicitStable);
      } else if (history.length >= 2) {
        const last = history[history.length - 1];
        const prev = history[history.length - 2];
        setStable(Math.abs(last - prev) <= 0.002);
      } else {
        setStable(true);
      }
    } else if (parsed.overload) {
      setStable(false);
      setError("Sobrecarga en la balanza");
    }
  }, []);

  const disconnect = useCallback(async () => {
    keepReadingRef.current = false;
    stopPolling();

    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }

    if (readerRef.current) {
      try {
        await readerRef.current.cancel();
      } catch {
        // ignore cancel error
      }
    }

    if (readLoopPromiseRef.current) {
      try {
        await readLoopPromiseRef.current;
      } catch {
        // ignore
      }
      readLoopPromiseRef.current = null;
    }

    if (portRef.current) {
      try {
        await portRef.current.close();
      } catch {
        // ignore close error
      }
      portRef.current = null;
    }

    readerRef.current = null;
    recentWeightsRef.current = [];
    setStatus("disconnected");
    setStable(false);
    setPortLabel("");
  }, [stopPolling]);

  const startReadLoop = useCallback(
    async (port) => {
      const byteBuffer = [];

      const flushBuffer = () => {
        if (byteBuffer.length > 0) {
          const frame = new Uint8Array(byteBuffer.splice(0, byteBuffer.length));
          processFrameBytes(frame);
        }
      };

      while (port.readable && keepReadingRef.current) {
        let reader = null;
        try {
          reader = port.readable.getReader();
          readerRef.current = reader;

          while (keepReadingRef.current) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!value || value.length === 0) continue;

            if (flushTimerRef.current) {
              clearTimeout(flushTimerRef.current);
              flushTimerRef.current = null;
            }

            for (let i = 0; i < value.length; i += 1) {
              const b = value[i];

              // Si llega STX y ya había datos acumulados, cerramos la trama anterior
              if (b === 0x02 && byteBuffer.length > 0) {
                flushBuffer();
              }

              byteBuffer.push(b);

              // Fin de trama por LF, CR o ETX
              if (b === 0x0a || b === 0x0d || b === 0x03) {
                flushBuffer();
              } else if (byteBuffer.length >= 64) {
                flushBuffer();
              }
            }

            // Si la balanza no envía CR/LF/ETX, volcamos tras 180ms sin nuevos bytes
            if (byteBuffer.length > 0) {
              flushTimerRef.current = setTimeout(() => {
                flushBuffer();
              }, 180);
            }
          }
        } catch (err) {
          if (keepReadingRef.current) {
            console.error("Error leyendo puerto serie:", err);
            setError(err?.message || "Se perdió la comunicación con la balanza");
            setStatus("error");
          }
          break;
        } finally {
          if (reader) {
            try {
              reader.releaseLock();
            } catch {
              // ignore
            }
          }
          readerRef.current = null;
        }
      }
    },
    [processFrameBytes]
  );

  const openPort = useCallback(
    async (port, overrideConfig = null) => {
      if (!port) return false;
      const cfg = overrideConfig ? { ...configRef.current, ...overrideConfig } : configRef.current;

      setStatus("connecting");
      setError(null);

      try {
        // Si ya está abierto, cerramos primero limpiamente
        if (portRef.current && portRef.current !== port) {
          await disconnect();
        } else if (portRef.current === port && port.readable) {
          await disconnect();
        }

        await port.open({
          baudRate: Number(cfg.baudRate) || 9600,
          dataBits: Number(cfg.dataBits) || 8,
          stopBits: Number(cfg.stopBits) || 1,
          parity: cfg.parity || "none",
          flowControl: "none",
        });

        portRef.current = port;
        keepReadingRef.current = true;
        recentWeightsRef.current = [];

        const info = port.getInfo?.();
        if (info?.usbVendorId && info?.usbProductId) {
          const updated = {
            ...cfg,
            portInfo: {
              usbVendorId: info.usbVendorId,
              usbProductId: info.usbProductId,
            },
          };
          setConfig(updated);
          configRef.current = updated;
          saveScaleConfig(updated);
        }

        setPortLabel(describePort(port));
        setStatus("connected");
        setError(null);

        readLoopPromiseRef.current = startReadLoop(port);
        startPollingIfNeeded(cfg);

        return true;
      } catch (err) {
        console.error("Error abriendo puerto serie:", err);
        let friendlyMsg = err?.message || "No se pudo abrir el puerto COM";
        if (err?.name === "NetworkError" || /open|busy|in use/i.test(friendlyMsg)) {
          friendlyMsg =
            "El puerto COM está ocupado por otro programa o desconectado. Cerrá cualquier otro software que use COM5 e intentá de nuevo.";
        }
        setError(friendlyMsg);
        setStatus("error");
        return false;
      }
    },
    [disconnect, startPollingIfNeeded, startReadLoop]
  );

  const connect = useCallback(
    async (overrideConfig = null) => {
      if (!isSupported) {
        setError(
          "Este navegador no soporta Web Serial API. Usá Google Chrome o Microsoft Edge en localhost o HTTPS."
        );
        setStatus("error");
        return false;
      }
      if (isConnectingRef.current) return false;
      isConnectingRef.current = true;

      try {
        const port = await navigator.serial.requestPort();
        return await openPort(port, overrideConfig);
      } catch (err) {
        if (err?.name === "NotFoundError") {
          // El usuario canceló el selector de puerto
          return false;
        }
        setError(err?.message || "No se pudo seleccionar el puerto COM");
        setStatus("error");
        return false;
      } finally {
        isConnectingRef.current = false;
      }
    },
    [isSupported, openPort]
  );

  const reconnectSavedPort = useCallback(
    async (overrideConfig = null) => {
      if (!isSupported || isConnectingRef.current) return false;
      isConnectingRef.current = true;
      try {
        const ports = await navigator.serial.getPorts();
        if (!ports || ports.length === 0) return false;

        const savedInfo = (overrideConfig || configRef.current)?.portInfo;
        let targetPort = ports[0];
        if (savedInfo?.usbVendorId && savedInfo?.usbProductId) {
          const match = ports.find((p) => {
            const info = p.getInfo?.();
            return (
              info?.usbVendorId === savedInfo.usbVendorId &&
              info?.usbProductId === savedInfo.usbProductId
            );
          });
          if (match) targetPort = match;
        }

        return await openPort(targetPort, overrideConfig);
      } catch {
        return false;
      } finally {
        isConnectingRef.current = false;
      }
    },
    [isSupported, openPort]
  );

  const updateConfig = useCallback(
    async (partialConfig, applyNow = true) => {
      const prev = configRef.current;
      const next = { ...prev, ...partialConfig };
      setConfig(next);
      configRef.current = next;
      saveScaleConfig(next);

      if (!applyNow || status !== "connected" || !portRef.current) return;

      const serialChanged =
        Number(prev.baudRate) !== Number(next.baudRate) ||
        Number(prev.dataBits) !== Number(next.dataBits) ||
        Number(prev.stopBits) !== Number(next.stopBits) ||
        prev.parity !== next.parity;

      if (serialChanged) {
        const existingPort = portRef.current;
        await disconnect();
        await openPort(existingPort, next);
      } else {
        startPollingIfNeeded(next);
      }
    },
    [disconnect, openPort, startPollingIfNeeded, status]
  );

  const clearLogs = useCallback(() => {
    setRawLogs([]);
  }, []);

  // Reconexión automática silenciosa al iniciar el TPV si ya se autorizó el puerto
  useEffect(() => {
    if (!isSupported) return;
    if (configRef.current.autoReconnect) {
      reconnectSavedPort();
    }

    const handleHardwareDisconnect = (event) => {
      if (portRef.current && event.target === portRef.current) {
        disconnect();
        setError("La balanza fue desconectada del puerto COM.");
      }
    };

    navigator.serial.addEventListener("disconnect", handleHardwareDisconnect);
    return () => {
      navigator.serial.removeEventListener(
        "disconnect",
        handleHardwareDisconnect
      );
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ScaleContext.Provider
      value={{
        isSupported,
        config,
        status,
        error,
        weight,
        stable,
        lastUpdated,
        portLabel,
        rawLogs,
        connect,
        reconnectSavedPort,
        disconnect,
        requestWeightOnce,
        updateConfig,
        clearLogs,
      }}
    >
      {children}
    </ScaleContext.Provider>
  );
};

export const useScale = () => {
  const ctx = useContext(ScaleContext);
  if (!ctx) {
    throw new Error("useScale debe usarse dentro de ScaleProvider");
  }
  return ctx;
};
