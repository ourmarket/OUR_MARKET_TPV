import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { GrClose } from "react-icons/gr";
import {
  FaBalanceScale,
  FaBackspace,
  FaCheck,
  FaCog,
  FaKeyboard,
  FaPlug,
  FaSyncAlt,
  FaUnlink,
} from "react-icons/fa";
import { closeScaleModal, setScaleModalTab } from "../../redux/uiSlice";
import { addProduct, updateQuantityProduct } from "../../redux/orderSlice";
import { updateQuantityActiveProduct } from "../../redux/ordersSlice";
import { clearSearchOfert, updateOfert } from "../../redux/ofertsSlice";
import { useScale } from "../../context/ScaleContext";
import { SCALE_PRESETS } from "../../utils/scaleParser";
import { formatPrice } from "../../utils/formatPrice";
import { formatQuantity } from "../../utils/formatQuantity";
import styles from "./scaleModal.module.css";

const BAUD_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];

export const ScaleModal = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isCashier = pathname === "/caja";

  const { scaleModalTab, scaleModalMode, pendingProduct } = useSelector(
    (store) => store.ui
  );
  const { products, active, maxStock } = useSelector((store) => store.order);
  const { selectOrder, activeProduct } = useSelector(
    (store) => store.ordersList
  );

  const {
    isSupported,
    config,
    status,
    error,
    weight,
    stable,
    portLabel,
    rawLogs,
    connect,
    disconnect,
    requestWeightOnce,
    updateConfig,
    clearLogs,
  } = useScale();

  const [formConfig, setFormConfig] = useState(config);
  const [savedNotice, setSavedNotice] = useState(false);
  const [manualText, setManualText] = useState("");
  const manualInputRef = useRef(null);

  useEffect(() => {
    setFormConfig(config);
  }, [config]);

  // Al abrir en modo agregar o editar, elegir pestaña inicial según si la balanza está conectada
  useEffect(() => {
    if (scaleModalMode === "config") {
      dispatch(setScaleModalTab("config"));
    } else {
      dispatch(
        setScaleModalTab(status === "connected" ? "scale" : "manual")
      );
    }
    setManualText("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scaleModalMode, pendingProduct?.product?.uniqueId, active, activeProduct]);

  useEffect(() => {
    if (scaleModalTab === "manual") {
      setTimeout(() => {
        manualInputRef.current?.focus();
      }, 30);
    }
  }, [scaleModalTab]);

  // Producto objetivo: pendiente (al agregar) o seleccionado en el ticket/orden (al editar)
  const targetItem = useMemo(() => {
    if (scaleModalMode === "add" && pendingProduct?.product) {
      return pendingProduct.product;
    }
    if (scaleModalMode === "edit") {
      if (isCashier) {
        if (!selectOrder || !activeProduct) return null;
        return (
          selectOrder.orderItems.find((p) => p.uniqueId === activeProduct) ||
          null
        );
      }
      if (!active) return null;
      return products.find((p) => p.uniqueId === active) || null;
    }
    return null;
  }, [
    scaleModalMode,
    pendingProduct,
    isCashier,
    selectOrder,
    activeProduct,
    active,
    products,
  ]);

  const effectiveMaxStock = useMemo(() => {
    if (!targetItem) return null;
    if (scaleModalMode === "add") {
      return pendingProduct?.maxStock ?? targetItem.maxStock ?? null;
    }
    if (isCashier) {
      if (!Array.isArray(targetItem.stockAvailable)) return null;
      const available = targetItem.stockAvailable.reduce(
        (acc, curr) => acc + curr.stock,
        0
      );
      return available + (targetItem.originalTotalQuantity || 0);
    }
    return maxStock || targetItem.maxStock || null;
  }, [targetItem, scaleModalMode, pendingProduct, isCashier, maxStock]);

  const parsedManualQty = useMemo(() => {
    const normalized = String(manualText).replace(",", ".").trim();
    if (!normalized) return null;
    const num = parseFloat(normalized);
    return Number.isFinite(num) ? num : null;
  }, [manualText]);

  const activePreviewQty =
    scaleModalTab === "scale" ? weight : parsedManualQty;

  const calculatedTotal = useMemo(() => {
    if (!targetItem || activePreviewQty === null || activePreviewQty <= 0) {
      return 0;
    }
    return activePreviewQty * targetItem.unitPrice;
  }, [targetItem, activePreviewQty]);

  const commitQuantity = (qtyValue) => {
    if (!targetItem) return;

    const numericQty = Number(qtyValue);
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      return Swal.fire({
        position: "center",
        icon: "warning",
        title: "Cantidad o peso inválido",
        text: "Ingresá un valor mayor a 0.",
        confirmButtonColor: "#018eb2",
      });
    }

    if (effectiveMaxStock && numericQty > effectiveMaxStock) {
      return Swal.fire({
        position: "center",
        icon: "error",
        title: `La cantidad (${numericQty}) supera el stock existente (${formatQuantity(
          effectiveMaxStock
        )})`,
        showConfirmButton: true,
        confirmButtonColor: "#d33",
      });
    }

    if (scaleModalMode === "add" && pendingProduct?.product) {
      const productToAdd = {
        ...pendingProduct.product,
        totalQuantity: numericQty,
        totalPrice: numericQty * pendingProduct.product.unitPrice,
      };
      dispatch(
        addProduct({
          product: productToAdd,
          maxStock: pendingProduct.maxStock,
        })
      );
      if (pendingProduct.ofertId) {
        dispatch(updateOfert({ id: pendingProduct.ofertId }));
      }
      dispatch(clearSearchOfert());
      dispatch(closeScaleModal());
      navigate("/");
      return;
    }

    if (isCashier) {
      dispatch(
        updateQuantityActiveProduct({
          id: activeProduct,
          value: numericQty,
          visible: true,
        })
      );
    } else {
      dispatch(
        updateQuantityProduct({
          id: active,
          value: numericQty,
        })
      );
    }

    dispatch(closeScaleModal());
  };

  const handleKeypadClick = (token) => {
    if (token === ".") {
      setManualText((prev) => {
        if (prev.includes(".")) return prev;
        return prev === "" ? "0." : `${prev}.`;
      });
      return;
    }
    if (token === "BACK") {
      setManualText((prev) => prev.slice(0, -1));
      return;
    }
    if (token === "CLEAR") {
      setManualText("");
      return;
    }
    setManualText((prev) => `${prev}${token}`);
  };

  const handleManualInputChange = (e) => {
    const val = e.target.value.replace(",", ".");
    if (/^\d*\.?\d*$/.test(val)) {
      setManualText(val);
    }
  };

  const handlePresetChange = (presetKey) => {
    const preset = SCALE_PRESETS[presetKey];
    if (!preset || presetKey === "custom") {
      setFormConfig((prev) => ({ ...prev, preset: "custom" }));
      return;
    }
    setFormConfig((prev) => ({
      ...prev,
      preset: presetKey,
      baudRate: preset.baudRate,
      dataBits: preset.dataBits,
      stopBits: preset.stopBits,
      parity: preset.parity,
      readMode: preset.readMode,
      pollCommand: preset.pollCommand,
      pollIntervalMs: preset.pollIntervalMs,
      unitDivisor: preset.unitDivisor,
      decimals: preset.decimals,
    }));
  };

  const handleFieldChange = (field, value) => {
    setFormConfig((prev) => ({
      ...prev,
      preset: "custom",
      [field]: value,
    }));
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    await updateConfig(formConfig, true);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        dispatch(closeScaleModal());
        return;
      }
      if (event.key === "Enter" && targetItem) {
        if (
          scaleModalTab === "scale" &&
          status === "connected" &&
          weight !== null &&
          weight > 0
        ) {
          event.preventDefault();
          commitQuantity(weight);
        } else if (
          scaleModalTab === "manual" &&
          parsedManualQty !== null &&
          parsedManualQty > 0
        ) {
          event.preventDefault();
          commitQuantity(parsedManualQty);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scaleModalTab, targetItem, status, weight, parsedManualQty]);

  const statusLabel =
    status === "connected"
      ? "Balanza conectada"
      : status === "connecting"
      ? "Conectando..."
      : status === "error"
      ? "Error balanza"
      : "Balanza desconectada";

  const statusClass =
    status === "connected"
      ? styles.status_connected
      : status === "connecting"
      ? styles.status_connecting
      : styles.status_disconnected;

  const modalTitle =
    scaleModalMode === "add"
      ? "Cargar cantidad o peso"
      : scaleModalMode === "edit"
      ? "Editar cantidad o peso"
      : "Configurar Balanza RS232";

  const confirmVerb =
    scaleModalMode === "add" ? "Agregar al ticket" : "Guardar cambio";

  return (
    <section
      className={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) dispatch(closeScaleModal());
      }}
    >
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.header_left}>
            <FaBalanceScale className={styles.header_icon} />
            <div>
              <h3>{modalTitle}</h3>
              {portLabel && status === "connected" && (
                <span className={styles.port_sub}>{portLabel}</span>
              )}
            </div>
          </div>

          <div className={styles.header_right}>
            <span className={`${styles.status_badge} ${statusClass}`}>
              <span className={styles.status_dot} />
              {statusLabel}
            </span>
            <button
              type="button"
              className={styles.close_btn}
              onClick={() => dispatch(closeScaleModal())}
              title="Cerrar (Esc)"
            >
              <GrClose />
            </button>
          </div>
        </div>

        {/* Resumen del producto (si estamos agregando o editando) */}
        {targetItem && scaleModalTab !== "config" && (
          <div className={styles.product_banner}>
            <div className={styles.product_info}>
              <h4>{targetItem.description}</h4>
              <p>
                Precio: <strong>{formatPrice(targetItem.unitPrice)}</strong>
                {effectiveMaxStock !== null && (
                  <>
                    {" "}
                    &nbsp;|&nbsp; Stock:{" "}
                    <strong>{formatQuantity(effectiveMaxStock)}</strong>
                  </>
                )}
                {scaleModalMode === "edit" && (
                  <>
                    {" "}
                    &nbsp;|&nbsp; Actual:{" "}
                    <strong>{targetItem.totalQuantity}</strong>
                  </>
                )}
              </p>
            </div>
            <div className={styles.product_total}>
              <span>Importe</span>
              <strong>{formatPrice(calculatedTotal)}</strong>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className={styles.tabs}>
          {scaleModalMode !== "config" && (
            <>
              <button
                type="button"
                className={`${styles.tab_btn} ${
                  scaleModalTab === "scale" ? styles.tab_active : ""
                }`}
                onClick={() => dispatch(setScaleModalTab("scale"))}
              >
                <FaBalanceScale /> Balanza
              </button>
              <button
                type="button"
                className={`${styles.tab_btn} ${
                  scaleModalTab === "manual" ? styles.tab_active : ""
                }`}
                onClick={() => dispatch(setScaleModalTab("manual"))}
              >
                <FaKeyboard /> Manual
              </button>
            </>
          )}
          <button
            type="button"
            className={`${styles.tab_btn} ${
              scaleModalTab === "config" ? styles.tab_active : ""
            }`}
            onClick={() => dispatch(setScaleModalTab("config"))}
          >
            <FaCog /> Configurar
          </button>
        </div>

        {/* Alerta de compatibilidad */}
        {!isSupported && scaleModalTab !== "manual" && (
          <div className={styles.alert_error}>
            <strong>Navegador no compatible:</strong> Web Serial API requiere{" "}
            <b>Google Chrome</b> o <b>Microsoft Edge</b> en <code>localhost</code>{" "}
            o <code>HTTPS</code>.
          </div>
        )}

        {/* Alerta de error */}
        {error && scaleModalTab !== "manual" && (
          <div className={styles.alert_error}>
            <span>{error}</span>
          </div>
        )}

        {/* TAB: BALANZA */}
        {scaleModalTab === "scale" && (
          <div className={styles.body}>
            <div className={styles.lcd_panel}>
              <div className={styles.lcd_top}>
                <span className={styles.lcd_label}>PESO EN BALANZA</span>
                {status === "connected" ? (
                  <span
                    className={
                      stable ? styles.badge_stable : styles.badge_unstable
                    }
                  >
                    {weight === null
                      ? "Esperando lectura..."
                      : stable
                      ? "Estable"
                      : "Estabilizando..."}
                  </span>
                ) : (
                  <span className={styles.badge_offline}>Sin conexión</span>
                )}
              </div>

              <div className={styles.lcd_value}>
                {status === "connected" && weight !== null
                  ? weight.toFixed(config.decimals ?? 3)
                  : "---"}
                <span className={styles.lcd_unit}>kg</span>
              </div>

              <div className={styles.lcd_actions}>
                {status !== "connected" ? (
                  <button
                    type="button"
                    className={styles.btn_connect}
                    onClick={() => connect(formConfig)}
                    disabled={!isSupported || status === "connecting"}
                  >
                    <FaPlug /> Conectar balanza (COM5)
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className={styles.btn_small}
                      onClick={requestWeightOnce}
                      title="Enviar comando de lectura a la balanza"
                    >
                      <FaSyncAlt /> Leer ahora
                    </button>
                    <button
                      type="button"
                      className={styles.btn_small_danger}
                      onClick={disconnect}
                    >
                      <FaUnlink /> Desconectar
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className={styles.footer_actions}>
              <button
                type="button"
                className={styles.btn_apply}
                onClick={() => commitQuantity(weight)}
                disabled={
                  !targetItem ||
                  status !== "connected" ||
                  weight === null ||
                  weight <= 0
                }
              >
                <FaCheck /> {confirmVerb}
                {weight !== null && weight > 0
                  ? ` (${weight.toFixed(config.decimals ?? 3)} kg)`
                  : ""}
              </button>
              <button
                type="button"
                className={styles.btn_cancel}
                onClick={() => dispatch(closeScaleModal())}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* TAB: MANUAL */}
        {scaleModalTab === "manual" && (
          <div className={styles.body}>
            <div className={styles.manual_display}>
              <input
                ref={manualInputRef}
                type="text"
                inputMode="decimal"
                className={styles.manual_input}
                value={manualText}
                onChange={handleManualInputChange}
                placeholder="0"
              />
              <button
                type="button"
                className={styles.btn_back}
                onClick={() => handleKeypadClick("BACK")}
                title="Borrar último dígito"
              >
                <FaBackspace />
              </button>
            </div>

            <div className={styles.keypad_grid}>
              {["7", "8", "9", "4", "5", "6", "1", "2", "3"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  className={styles.key_btn}
                  onClick={() => handleKeypadClick(digit)}
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                className={`${styles.key_btn} ${styles.key_clear}`}
                onClick={() => handleKeypadClick("CLEAR")}
              >
                C
              </button>
              <button
                type="button"
                className={styles.key_btn}
                onClick={() => handleKeypadClick("0")}
              >
                0
              </button>
              <button
                type="button"
                className={styles.key_btn}
                onClick={() => handleKeypadClick(".")}
              >
                .
              </button>
            </div>

            <div className={styles.footer_actions}>
              <button
                type="button"
                className={styles.btn_apply}
                onClick={() => commitQuantity(parsedManualQty)}
                disabled={
                  !targetItem ||
                  parsedManualQty === null ||
                  parsedManualQty <= 0
                }
              >
                <FaCheck /> {confirmVerb}
                {parsedManualQty !== null && parsedManualQty > 0
                  ? ` (${parsedManualQty})`
                  : ""}
              </button>
              <button
                type="button"
                className={styles.btn_cancel}
                onClick={() => dispatch(closeScaleModal())}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* TAB: CONFIGURAR */}
        {scaleModalTab === "config" && (
          <form className={styles.body} onSubmit={handleSaveConfig}>
            <div className={styles.conn_bar}>
              <button
                type="button"
                className={styles.btn_connect}
                onClick={() => connect(formConfig)}
                disabled={!isSupported || status === "connecting"}
              >
                <FaPlug />{" "}
                {status === "connected"
                  ? "Cambiar puerto COM"
                  : "Conectar puerto COM (ej: COM5)"}
              </button>
              {status === "connected" && (
                <>
                  <button
                    type="button"
                    className={styles.btn_small}
                    onClick={requestWeightOnce}
                  >
                    <FaSyncAlt /> Probar comando
                  </button>
                  <button
                    type="button"
                    className={styles.btn_small_danger}
                    onClick={disconnect}
                  >
                    <FaUnlink /> Desconectar
                  </button>
                </>
              )}
            </div>

            <div className={styles.form_grid}>
              <label className={styles.field_full}>
                <span>Perfil / Marca de balanza</span>
                <select
                  value={formConfig.preset}
                  onChange={(e) => handlePresetChange(e.target.value)}
                >
                  {Object.entries(SCALE_PRESETS).map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>Baudios (Baud rate)</span>
                <select
                  value={formConfig.baudRate}
                  onChange={(e) =>
                    handleFieldChange("baudRate", Number(e.target.value))
                  }
                >
                  {BAUD_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>Bits de datos</span>
                <select
                  value={formConfig.dataBits}
                  onChange={(e) =>
                    handleFieldChange("dataBits", Number(e.target.value))
                  }
                >
                  <option value={8}>8</option>
                  <option value={7}>7</option>
                </select>
              </label>

              <label className={styles.field}>
                <span>Bits de parada</span>
                <select
                  value={formConfig.stopBits}
                  onChange={(e) =>
                    handleFieldChange("stopBits", Number(e.target.value))
                  }
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </label>

              <label className={styles.field}>
                <span>Paridad</span>
                <select
                  value={formConfig.parity}
                  onChange={(e) => handleFieldChange("parity", e.target.value)}
                >
                  <option value="none">Ninguna (N)</option>
                  <option value="even">Par (E)</option>
                  <option value="odd">Impar (O)</option>
                </select>
              </label>

              <label className={styles.field}>
                <span>Modo de lectura</span>
                <select
                  value={formConfig.readMode}
                  onChange={(e) =>
                    handleFieldChange("readMode", e.target.value)
                  }
                >
                  <option value="continuous">Continuo (envío automático)</option>
                  <option value="polling">Por comando (Polling)</option>
                </select>
              </label>

              <label className={styles.field}>
                <span>Comando de solicitud</span>
                <select
                  value={formConfig.pollCommand}
                  onChange={(e) =>
                    handleFieldChange("pollCommand", e.target.value)
                  }
                >
                  <option value="ENQ">ENQ (0x05 - Systel/Kretz)</option>
                  <option value="STX">STX (0x02)</option>
                  <option value="P">P + Enter (Toledo/Moretti)</option>
                  <option value="W">W + Enter</option>
                  <option value="SI">SI + Enter (Mettler/CAS)</option>
                  <option value="CUSTOM">Personalizado (Hex o ASCII)</option>
                </select>
              </label>

              {formConfig.pollCommand === "CUSTOM" && (
                <label className={styles.field_full}>
                  <span>Comando personalizado (ej: 05 o P\r\n)</span>
                  <input
                    type="text"
                    value={formConfig.customCommand || ""}
                    onChange={(e) =>
                      handleFieldChange("customCommand", e.target.value)
                    }
                    placeholder="Ej: 05  o  P\r\n"
                  />
                </label>
              )}

              <label className={styles.field}>
                <span>Conversión de unidad</span>
                <select
                  value={String(formConfig.unitDivisor)}
                  onChange={(e) => {
                    const val = e.target.value;
                    handleFieldChange(
                      "unitDivisor",
                      val === "auto" ? "auto" : Number(val)
                    );
                  }}
                >
                  <option value="auto">Automático (detecta kg/g)</option>
                  <option value="1">Sin dividir (ya viene en kg)</option>
                  <option value="1000">Dividir por 1000 (gramos → kg)</option>
                  <option value="100">Dividir por 100 (2 decimales)</option>
                </select>
              </label>

              <label className={styles.field}>
                <span>Intervalo polling (ms)</span>
                <input
                  type="number"
                  min={150}
                  max={5000}
                  step={50}
                  value={formConfig.pollIntervalMs}
                  onChange={(e) =>
                    handleFieldChange("pollIntervalMs", Number(e.target.value))
                  }
                  disabled={formConfig.readMode !== "polling"}
                />
              </label>
            </div>

            <label className={styles.checkbox_row}>
              <input
                type="checkbox"
                checked={Boolean(formConfig.autoReconnect)}
                onChange={(e) =>
                  setFormConfig((prev) => ({
                    ...prev,
                    autoReconnect: e.target.checked,
                  }))
                }
              />
              <span>
                Reconectar automáticamente al abrir el TPV (si el puerto ya fue
                autorizado)
              </span>
            </label>

            <div className={styles.save_row}>
              <button type="submit" className={styles.btn_save}>
                Guardar configuración
              </button>
              {savedNotice && (
                <span className={styles.saved_msg}>
                  ✓ Configuración guardada
                </span>
              )}
            </div>

            {/* Monitor RS232 en vivo */}
            <div className={styles.monitor}>
              <div className={styles.monitor_header}>
                <span>
                  Monitor RS232 en vivo{" "}
                  {weight !== null && (
                    <strong>
                      — Peso actual: {weight.toFixed(config.decimals ?? 3)} kg
                    </strong>
                  )}
                </span>
                <button
                  type="button"
                  className={styles.btn_clear_log}
                  onClick={clearLogs}
                >
                  Limpiar
                </button>
              </div>
              <div className={styles.monitor_list}>
                {rawLogs.length === 0 ? (
                  <p className={styles.monitor_empty}>
                    Sin tramas recibidas todavía. Conectá el puerto COM5 y pesá
                    algo o presioná &quot;Probar comando&quot;.
                  </p>
                ) : (
                  rawLogs.map((log) => (
                    <div key={log.id} className={styles.monitor_row}>
                      <span className={styles.log_time}>{log.time}</span>
                      <span className={styles.log_ascii}>{log.ascii}</span>
                      <span className={styles.log_hex}>{log.hex}</span>
                      <span
                        className={
                          log.ok ? styles.log_ok : styles.log_unparsed
                        }
                      >
                        {log.ok
                          ? `${log.parsedWeight.toFixed(
                              config.decimals ?? 3
                            )} kg`
                          : log.overload
                          ? "SOBRECARGA"
                          : "—"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
