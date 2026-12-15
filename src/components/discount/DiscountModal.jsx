import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { GrClose } from "react-icons/gr";
import {
  FaBackspace,
  FaCheck,
  FaCog,
  FaDollarSign,
  FaPercentage,
  FaReceipt,
  FaTag,
  FaUndo,
} from "react-icons/fa";
import { closeDiscountModal } from "../../redux/uiSlice";
import {
  applyOrderDiscount,
  applyProductDiscount,
  clearAllDiscounts,
  clearOrderDiscount,
  clearProductDiscount,
} from "../../redux/orderSlice";
import {
  applyActiveOrderDiscount,
  applyActiveProductDiscount,
  clearActiveOrderDiscount,
  clearActiveProductDiscount,
  clearAllActiveDiscounts,
} from "../../redux/ordersSlice";
import {
  useGetConfigQuery,
  useUpdateDiscountLimitMutation,
} from "../../api/apiClient";
import { useGetOfertsQuery } from "../../api/apiOfert";
import { formatPrice } from "../../utils/formatPrice";
import styles from "./discountModal.module.css";

const STORAGE_KEY = "tpv_max_discount_percent";
const DEFAULT_MAX_DISCOUNT = 10;

const roundMoney = (val) => Math.round(Number(val || 0) * 100) / 100;
const formatPct = (val) => {
  const num = roundMoney(val);
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, "");
};

const readStoredMaxDiscount = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_MAX_DISCOUNT;
};

export const DiscountModal = () => {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const isCashier = pathname === "/caja";

  const orderState = useSelector((store) => store.order);
  const { selectOrder, activeProduct } = useSelector(
    (store) => store.ordersList
  );
  const reduxOferts = useSelector((store) => store.oferts?.allOferts || []);

  const { data: configResponse } = useGetConfigQuery();
  const { data: ofertsResponse } = useGetOfertsQuery(1);
  const [saveDiscountLimitApi, { isLoading: savingConfig }] =
    useUpdateDiscountLimitMutation();

  const [maxDiscountPercent, setMaxDiscountPercent] = useState(
    readStoredMaxDiscount
  );
  const [configInput, setConfigInput] = useState(String(readStoredMaxDiscount()));
  const [configFeedback, setConfigFeedback] = useState(null); // { type: 'success'|'error', msg }

  useEffect(() => {
    const serverCap = configResponse?.config?.maxDiscountPercent;
    if (
      serverCap !== undefined &&
      serverCap !== null &&
      Number.isFinite(Number(serverCap)) &&
      Number(serverCap) >= 0 &&
      Number(serverCap) <= 100
    ) {
      const parsed = Number(serverCap);
      setMaxDiscountPercent(parsed);
      setConfigInput(String(parsed));
      try {
        localStorage.setItem(STORAGE_KEY, String(parsed));
      } catch {
        // ignore storage errors
      }
    }
  }, [configResponse?.config?.maxDiscountPercent]);

  // Productos y estado de la orden activa (modo ventas o modo cajero)
  const items = useMemo(() => {
    if (isCashier) {
      return (selectOrder?.orderItems || []).filter((p) => p.visible !== false);
    }
    return orderState.products || [];
  }, [isCashier, selectOrder, orderState.products]);

  const activeItemId = isCashier ? activeProduct : orderState.active;
  const currentSubTotal = isCashier
    ? Number(selectOrder?.subTotal || 0)
    : Number(orderState.subTotal || 0);
  const shippingCost = isCashier
    ? Number(selectOrder?.tax || 0)
    : Number(orderState.shippingCost || 0);
  const currentOrderDiscountPercent = isCashier
    ? Number(selectOrder?.orderDiscountPercent || 0)
    : Number(orderState.orderDiscountPercent || 0);
  const currentOrderDiscountAmount = isCashier
    ? Number(selectOrder?.orderDiscountAmount || 0)
    : Number(orderState.orderDiscountAmount || 0);

  // Producto seleccionado dentro del modal
  const [selectedItemId, setSelectedItemId] = useState(() => {
    if (activeItemId && items.some((i) => i.uniqueId === activeItemId)) {
      return activeItemId;
    }
    return items[0]?.uniqueId || null;
  });

  // Pestaña activa: unit_price | item_percent | total_percent | config
  const [tab, setTab] = useState(() => {
    if (activeItemId && items.some((i) => i.uniqueId === activeItemId)) {
      return "unit_price";
    }
    return items.length > 0 ? "total_percent" : "config";
  });

  const [inputText, setInputText] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (
      selectedItemId &&
      !items.some((i) => i.uniqueId === selectedItemId)
    ) {
      setSelectedItemId(items[0]?.uniqueId || null);
    }
  }, [items, selectedItemId]);

  const selectedItem = useMemo(
    () => items.find((i) => i.uniqueId === selectedItemId) || items[0] || null,
    [items, selectedItemId]
  );

  // Reiniciar input al cambiar pestaña o producto seleccionado
  useEffect(() => {
    setConfigFeedback(null);
    if (tab === "unit_price" && selectedItem) {
      const hasDiscount = Number(selectedItem.discountAmount || 0) > 0;
      setInputText(hasDiscount ? String(selectedItem.unitPrice) : "");
    } else if (tab === "item_percent" && selectedItem) {
      const pct = Number(selectedItem.discountPercent || 0);
      setInputText(pct > 0 ? String(pct) : "");
    } else if (tab === "total_percent") {
      setInputText(
        currentOrderDiscountPercent > 0
          ? String(currentOrderDiscountPercent)
          : ""
      );
    } else if (tab === "config") {
      setConfigInput(String(maxDiscountPercent));
    }

    setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedItem?.uniqueId]);

  // Mapas de descuento máximo propio por oferta (catálogo actualizado + fallback al ítem)
  const catalogOferts = useMemo(() => {
    const apiList = ofertsResponse?.data?.oferts;
    if (Array.isArray(apiList) && apiList.length > 0) return apiList;
    return Array.isArray(reduxOferts) ? reduxOferts : [];
  }, [ofertsResponse?.data?.oferts, reduxOferts]);

  const { ofertCapById, ofertCapByProductId } = useMemo(() => {
    const byId = new Map();
    const byProductId = new Map();

    catalogOferts.forEach((ofert) => {
      const md = ofert?.maxDiscount;
      if (md === null || md === undefined) return;
      const num = Number(md);
      if (!Number.isFinite(num) || num < 0 || num > 100) return;

      const clean = roundMoney(num);
      if (ofert._id) {
        byId.set(String(ofert._id), clean);
      }
      const prodId = ofert?.product?._id || ofert?.product;
      if (prodId) {
        const key = String(prodId);
        // Si varias ofertas comparten producto y la orden histórica no trae ofertId,
        // conservamos el tope más restrictivo para evitar superar el límite.
        if (!byProductId.has(key) || clean < byProductId.get(key)) {
          byProductId.set(key, clean);
        }
      }
    });

    return { ofertCapById: byId, ofertCapByProductId: byProductId };
  }, [catalogOferts]);

  const resolveItemDiscountCap = useMemo(() => {
    return (item) => {
      if (!item) {
        return { cap: maxDiscountPercent, isCustom: false };
      }

      if (item.ofertId && ofertCapById.has(String(item.ofertId))) {
        return { cap: ofertCapById.get(String(item.ofertId)), isCustom: true };
      }

      if (
        item.maxDiscount !== null &&
        item.maxDiscount !== undefined &&
        Number.isFinite(Number(item.maxDiscount))
      ) {
        const clamped = Math.max(
          0,
          Math.min(100, roundMoney(Number(item.maxDiscount)))
        );
        return { cap: clamped, isCustom: true };
      }

      const prodId =
        typeof item.productId === "object"
          ? item.productId?._id
          : item.productId;
      if (prodId && ofertCapByProductId.has(String(prodId))) {
        return {
          cap: ofertCapByProductId.get(String(prodId)),
          isCustom: true,
        };
      }

      return { cap: maxDiscountPercent, isCustom: false };
    };
  }, [ofertCapById, ofertCapByProductId, maxDiscountPercent]);

  // Totales originales de la orden (antes de descuentos)
  const originalSubTotal = useMemo(
    () =>
      roundMoney(
        items.reduce((acc, item) => {
          const base = Number(item.originalUnitPrice ?? item.unitPrice);
          return acc + base * Number(item.totalQuantity || 0);
        }, 0)
      ),
    [items]
  );

  // Presupuesto total de descuento ponderado según el tope propio de cada oferta (o el global)
  const { maxTicketDiscountBudget, customCapItemsCount, effectiveTicketCapPct } =
    useMemo(() => {
      let budget = 0;
      let customCount = 0;
      items.forEach((item) => {
        const base = Number(item.originalUnitPrice ?? item.unitPrice);
        const lineOriginal = base * Number(item.totalQuantity || 0);
        const { cap, isCustom } = resolveItemDiscountCap(item);
        if (isCustom) customCount += 1;
        budget += (lineOriginal * cap) / 100;
      });
      const roundedBudget = roundMoney(budget);
      const weightedPct =
        originalSubTotal > 0
          ? roundMoney((roundedBudget / originalSubTotal) * 100)
          : maxDiscountPercent;
      return {
        maxTicketDiscountBudget: roundedBudget,
        customCapItemsCount: customCount,
        effectiveTicketCapPct: weightedPct,
      };
    }, [items, resolveItemDiscountCap, originalSubTotal, maxDiscountPercent]);

  const itemsDiscountAmount = useMemo(
    () => roundMoney(Math.max(0, originalSubTotal - currentSubTotal)),
    [originalSubTotal, currentSubTotal]
  );

  const hasAnyItemDiscount = useMemo(
    () => items.some((i) => Number(i.discountAmount || 0) > 0),
    [items]
  );

  // Datos base del producto seleccionado y su tope efectivo
  const { cap: effectiveItemMaxDiscount, isCustom: itemHasCustomCap } = useMemo(
    () => resolveItemDiscountCap(selectedItem),
    [resolveItemDiscountCap, selectedItem]
  );
  const itemBasePrice = selectedItem
    ? Number(selectedItem.originalUnitPrice ?? selectedItem.unitPrice)
    : 0;
  const itemQty = selectedItem ? Number(selectedItem.totalQuantity || 0) : 0;
  const itemOriginalTotal = roundMoney(itemBasePrice * itemQty);
  const itemMinUnitPrice = roundMoney(
    itemBasePrice * (1 - effectiveItemMaxDiscount / 100)
  );
  const itemHasDiscount =
    selectedItem &&
    (Number(selectedItem.discountAmount || 0) > 0 ||
      Number(selectedItem.unitPrice) < itemBasePrice);

  const parsedInput = useMemo(() => {
    const normalized = String(inputText).replace(",", ".").trim();
    if (!normalized) return null;
    const num = parseFloat(normalized);
    return Number.isFinite(num) ? num : null;
  }, [inputText]);

  // Máximo % adicional permitido sobre el total respetando los topes propios de cada oferta y descuentos ya aplicados
  const maxRemainingTotalPct = useMemo(() => {
    if (originalSubTotal <= 0 || currentSubTotal <= 0) {
      return effectiveTicketCapPct;
    }
    const remainingBudget = Math.max(
      0,
      maxTicketDiscountBudget - itemsDiscountAmount
    );
    const pct = (remainingBudget / currentSubTotal) * 100;
    return Math.min(100, roundMoney(pct));
  }, [
    originalSubTotal,
    currentSubTotal,
    effectiveTicketCapPct,
    maxTicketDiscountBudget,
    itemsDiscountAmount,
  ]);

  // Evaluación y validación en vivo según la pestaña activa
  const calculation = useMemo(() => {
    const capLabel = itemHasCustomCap
      ? "el descuento máximo de esta oferta"
      : "el tope máximo global";

    if (tab === "unit_price") {
      if (!selectedItem) {
        return { valid: false, error: "No hay productos en el ticket." };
      }
      if (effectiveItemMaxDiscount <= 0) {
        return {
          valid: false,
          error: itemHasCustomCap
            ? "Esta oferta tiene bloqueados los descuentos en TPV (tope propio: 0%)."
            : "El tope máximo de descuento global está configurado en 0%.",
        };
      }
      if (parsedInput === null) {
        return { valid: false, error: null };
      }
      if (parsedInput <= 0) {
        return { valid: false, error: "El precio unitario debe ser mayor a $0." };
      }
      if (parsedInput >= itemBasePrice) {
        return {
          valid: false,
          error: `Ingresá un precio menor al precio base (${formatPrice(
            itemBasePrice
          )}).`,
        };
      }

      const unitDiff = roundMoney(itemBasePrice - parsedInput);
      const pct = (unitDiff / itemBasePrice) * 100;
      const newLineTotal = roundMoney(parsedInput * itemQty);
      const savings = roundMoney(itemOriginalTotal - newLineTotal);

      if (pct > effectiveItemMaxDiscount + 0.01) {
        return {
          valid: false,
          error: `Supera ${capLabel} del ${formatPct(
            effectiveItemMaxDiscount
          )}%. Precio unitario mínimo: ${formatPrice(itemMinUnitPrice)}.`,
          newUnitPrice: parsedInput,
          pct,
          savings,
          newLineTotal,
        };
      }

      // Verificar tope combinado si además hay descuento global en el total
      if (currentOrderDiscountPercent > 0 && originalSubTotal > 0) {
        const otherSubTotal = roundMoney(
          currentSubTotal - Number(selectedItem.totalPrice || 0)
        );
        const nextSubTotal = roundMoney(otherSubTotal + newLineTotal);
        const nextOrderDiscount = roundMoney(
          (nextSubTotal * currentOrderDiscountPercent) / 100
        );
        const combinedDiscount = roundMoney(
          originalSubTotal - nextSubTotal + nextOrderDiscount
        );
        if (combinedDiscount > maxTicketDiscountBudget + 0.05) {
          const combinedPct = (combinedDiscount / originalSubTotal) * 100;
          return {
            valid: false,
            error: `Combinado con el descuento del total (${formatPct(
              currentOrderDiscountPercent
            )}%), el descuento total sería ${formatPct(
              combinedPct
            )}% y supera el límite permitido del ticket (${formatPct(
              effectiveTicketCapPct
            )}%).`,
            newUnitPrice: parsedInput,
            pct,
            savings,
            newLineTotal,
          };
        }
      }

      return {
        valid: true,
        error: null,
        newUnitPrice: roundMoney(parsedInput),
        pct: roundMoney(pct),
        savings,
        newLineTotal,
      };
    }

    if (tab === "item_percent") {
      if (!selectedItem) {
        return { valid: false, error: "No hay productos en el ticket." };
      }
      if (effectiveItemMaxDiscount <= 0) {
        return {
          valid: false,
          error: itemHasCustomCap
            ? "Esta oferta tiene bloqueados los descuentos en TPV (tope propio: 0%)."
            : "El tope máximo de descuento global está configurado en 0%.",
        };
      }
      if (parsedInput === null) {
        return { valid: false, error: null };
      }
      if (parsedInput <= 0) {
        return { valid: false, error: "Ingresá un porcentaje mayor a 0%." };
      }

      const newUnitPrice = roundMoney(itemBasePrice * (1 - parsedInput / 100));
      const newLineTotal = roundMoney(newUnitPrice * itemQty);
      const savings = roundMoney(itemOriginalTotal - newLineTotal);

      if (parsedInput > effectiveItemMaxDiscount + 0.001) {
        return {
          valid: false,
          error: `Supera ${capLabel} del ${formatPct(
            effectiveItemMaxDiscount
          )}%.`,
          newUnitPrice,
          pct: parsedInput,
          savings,
          newLineTotal,
        };
      }

      if (currentOrderDiscountPercent > 0 && originalSubTotal > 0) {
        const otherSubTotal = roundMoney(
          currentSubTotal - Number(selectedItem.totalPrice || 0)
        );
        const nextSubTotal = roundMoney(otherSubTotal + newLineTotal);
        const nextOrderDiscount = roundMoney(
          (nextSubTotal * currentOrderDiscountPercent) / 100
        );
        const combinedDiscount = roundMoney(
          originalSubTotal - nextSubTotal + nextOrderDiscount
        );
        if (combinedDiscount > maxTicketDiscountBudget + 0.05) {
          const combinedPct = (combinedDiscount / originalSubTotal) * 100;
          return {
            valid: false,
            error: `Combinado con el descuento del total (${formatPct(
              currentOrderDiscountPercent
            )}%), el descuento total sería ${formatPct(
              combinedPct
            )}% y supera el límite permitido del ticket (${formatPct(
              effectiveTicketCapPct
            )}%).`,
            newUnitPrice,
            pct: parsedInput,
            savings,
            newLineTotal,
          };
        }
      }

      return {
        valid: true,
        error: null,
        newUnitPrice,
        pct: roundMoney(parsedInput),
        savings,
        newLineTotal,
      };
    }

    if (tab === "total_percent") {
      if (items.length === 0 || currentSubTotal <= 0) {
        return { valid: false, error: "No hay productos en el ticket." };
      }
      if (maxRemainingTotalPct <= 0) {
        return {
          valid: false,
          error:
            customCapItemsCount > 0
              ? "No hay margen de descuento disponible según los topes configurados en las ofertas del ticket."
              : "No hay margen de descuento disponible según el tope configurado.",
        };
      }
      if (parsedInput === null) {
        return { valid: false, error: null };
      }
      if (parsedInput <= 0) {
        return { valid: false, error: "Ingresá un porcentaje mayor a 0%." };
      }

      const orderDiscountAmount = roundMoney(
        (currentSubTotal * parsedInput) / 100
      );
      const newTicketTotal = Math.max(
        0,
        roundMoney(currentSubTotal - orderDiscountAmount + shippingCost)
      );

      if (parsedInput > maxRemainingTotalPct + 0.01) {
        const combinedDiscount = roundMoney(
          itemsDiscountAmount + orderDiscountAmount
        );
        if (
          itemsDiscountAmount > 0 &&
          combinedDiscount > maxTicketDiscountBudget + 0.05
        ) {
          return {
            valid: false,
            error: `Con los descuentos ya aplicados en productos, el máximo adicional sobre el total es ${formatPct(
              maxRemainingTotalPct
            )}% para respetar el límite del ticket (${formatPct(
              effectiveTicketCapPct
            )}%).`,
            pct: parsedInput,
            savings: orderDiscountAmount,
            newTicketTotal,
          };
        }

        return {
          valid: false,
          error:
            customCapItemsCount > 0
              ? `Supera el máximo permitido para este ticket (${formatPct(
                  maxRemainingTotalPct
                )}%) según los topes de las ofertas cargadas.`
              : `Supera el tope máximo permitido del ${formatPct(
                  maxRemainingTotalPct
                )}%.`,
          pct: parsedInput,
          savings: orderDiscountAmount,
          newTicketTotal,
        };
      }

      return {
        valid: true,
        error: null,
        pct: roundMoney(parsedInput),
        savings: orderDiscountAmount,
        newTicketTotal,
      };
    }

    return { valid: false, error: null };
  }, [
    tab,
    selectedItem,
    parsedInput,
    itemBasePrice,
    itemQty,
    itemOriginalTotal,
    itemMinUnitPrice,
    effectiveItemMaxDiscount,
    itemHasCustomCap,
    currentOrderDiscountPercent,
    originalSubTotal,
    currentSubTotal,
    items.length,
    shippingCost,
    itemsDiscountAmount,
    maxRemainingTotalPct,
    maxTicketDiscountBudget,
    effectiveTicketCapPct,
    customCapItemsCount,
  ]);

  // Botones rápidos de porcentaje respetando el tope efectivo de la pestaña activa
  const activeTabCap =
    tab === "item_percent" ? effectiveItemMaxDiscount : maxRemainingTotalPct;

  const quickPercentages = useMemo(() => {
    const base = [2, 5, 8, 10];
    if (activeTabCap >= 25) {
      base.push(25);
    }
    if (activeTabCap > 0 && !base.includes(activeTabCap) && activeTabCap <= 50) {
      base.push(activeTabCap);
    }
    return [...new Set(base)].sort((a, b) => a - b);
  }, [activeTabCap]);

  const handleApply = () => {
    if (!calculation.valid) return;

    if (tab === "unit_price" && selectedItem) {
      const payload = {
        id: selectedItem.uniqueId,
        newUnitPrice: calculation.newUnitPrice,
        discountPercent: calculation.pct,
      };
      dispatch(
        isCashier
          ? applyActiveProductDiscount(payload)
          : applyProductDiscount(payload)
      );
      dispatch(closeDiscountModal());
      return;
    }

    if (tab === "item_percent" && selectedItem) {
      const payload = {
        id: selectedItem.uniqueId,
        newUnitPrice: calculation.newUnitPrice,
        discountPercent: calculation.pct,
      };
      dispatch(
        isCashier
          ? applyActiveProductDiscount(payload)
          : applyProductDiscount(payload)
      );
      dispatch(closeDiscountModal());
      return;
    }

    if (tab === "total_percent") {
      const payload = { percent: calculation.pct };
      dispatch(
        isCashier
          ? applyActiveOrderDiscount(payload)
          : applyOrderDiscount(payload)
      );
      dispatch(closeDiscountModal());
    }
  };

  const handleRemoveCurrentDiscount = () => {
    if (
      (tab === "unit_price" || tab === "item_percent") &&
      selectedItem
    ) {
      dispatch(
        isCashier
          ? clearActiveProductDiscount(selectedItem.uniqueId)
          : clearProductDiscount(selectedItem.uniqueId)
      );
      setInputText("");
      return;
    }

    if (tab === "total_percent") {
      dispatch(isCashier ? clearActiveOrderDiscount() : clearOrderDiscount());
      setInputText("");
    }
  };

  const handleClearAll = () => {
    dispatch(isCashier ? clearAllActiveDiscounts() : clearAllDiscounts());
    setInputText("");
  };

  const handleSaveConfig = async (e) => {
    e?.preventDefault();
    const normalized = String(configInput).replace(",", ".").trim();
    const parsed = Number(normalized);

    if (!normalized || !Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      setConfigFeedback({
        type: "error",
        msg: "Ingresá un porcentaje válido entre 0% y 100%.",
      });
      return;
    }

    const cleanVal = roundMoney(parsed);
    setMaxDiscountPercent(cleanVal);
    try {
      localStorage.setItem(STORAGE_KEY, String(cleanVal));
    } catch {
      // ignore storage errors
    }

    try {
      await saveDiscountLimitApi({ maxDiscountPercent: cleanVal }).unwrap();
      setConfigFeedback({
        type: "success",
        msg: `Tope máximo actualizado a ${formatPct(cleanVal)}% y guardado en el sistema.`,
      });
    } catch (err) {
      setConfigFeedback({
        type: "success",
        msg: `Tope máximo actualizado localmente a ${formatPct(
          cleanVal
        )}% (${err?.data?.msg || "sin conexión al servidor"}).`,
      });
    }
  };

  const handleKeypadClick = (token) => {
    if (
      ((tab === "unit_price" || tab === "item_percent") &&
        effectiveItemMaxDiscount <= 0) ||
      (tab === "total_percent" && maxRemainingTotalPct <= 0)
    ) {
      return;
    }
    if (token === ".") {
      setInputText((prev) => {
        if (prev.includes(".")) return prev;
        return prev === "" ? "0." : `${prev}.`;
      });
      return;
    }
    if (token === "BACK") {
      setInputText((prev) => prev.slice(0, -1));
      return;
    }
    if (token === "CLEAR") {
      setInputText("");
      return;
    }
    setInputText((prev) => `${prev}${token}`);
  };

  const handleInputChange = (e) => {
    const val = e.target.value.replace(",", ".");
    if (/^\d*\.?\d*$/.test(val)) {
      setInputText(val);
    }
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        dispatch(closeDiscountModal());
        return;
      }
      if (event.key === "Enter" && tab !== "config" && calculation.valid) {
        event.preventDefault();
        handleApply();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, calculation, selectedItem]);

  return (
    <section
      className={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) dispatch(closeDiscountModal());
      }}
    >
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.header_left}>
            <FaTag className={styles.header_icon} />
            <div>
              <h3>Aplicar Descuento</h3>
              <span className={styles.header_sub}>
                Precio base unitario, % por producto o % del total
              </span>
            </div>
          </div>

          <div className={styles.header_right}>
            <button
              type="button"
              className={styles.cap_badge}
              onClick={() => setTab("config")}
              title="Click para editar el tope máximo de descuento"
            >
              <FaCog /> Tope máx: {formatPct(maxDiscountPercent)}%
            </button>
            <button
              type="button"
              className={styles.close_btn}
              onClick={() => dispatch(closeDiscountModal())}
              title="Cerrar (Esc)"
            >
              <GrClose />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tab_btn} ${
              tab === "unit_price" ? styles.tab_active : ""
            }`}
            onClick={() => setTab("unit_price")}
          >
            <FaDollarSign /> Precio Unit.
          </button>
          <button
            type="button"
            className={`${styles.tab_btn} ${
              tab === "item_percent" ? styles.tab_active : ""
            }`}
            onClick={() => setTab("item_percent")}
          >
            <FaPercentage /> % Producto
          </button>
          <button
            type="button"
            className={`${styles.tab_btn} ${
              tab === "total_percent" ? styles.tab_active : ""
            }`}
            onClick={() => setTab("total_percent")}
          >
            <FaReceipt /> % del Total
          </button>
          <button
            type="button"
            className={`${styles.tab_btn} ${styles.tab_btn_config} ${
              tab === "config" ? styles.tab_active : ""
            }`}
            onClick={() => setTab("config")}
          >
            <FaCog /> Tope
          </button>
        </div>

        {/* TAB: PRECIO UNITARIO / % PRODUCTO */}
        {(tab === "unit_price" || tab === "item_percent") && (
          <div className={styles.body}>
            {selectedItem ? (
              <>
                <div className={styles.product_banner}>
                  <div className={styles.product_select_row}>
                    <label htmlFor="discount-product-select">Producto</label>
                    <select
                      id="discount-product-select"
                      className={styles.product_select}
                      value={selectedItem.uniqueId}
                      onChange={(e) => setSelectedItemId(e.target.value)}
                    >
                      {items.map((item) => {
                        const base = Number(
                          item.originalUnitPrice ?? item.unitPrice
                        );
                        const { cap, isCustom } = resolveItemDiscountCap(item);
                        const capTag = isCustom
                          ? cap === 0
                            ? " · Sin desc."
                            : ` · Máx ${formatPct(cap)}%`
                          : "";
                        return (
                          <option key={item.uniqueId} value={item.uniqueId}>
                            {item.totalQuantity} x {item.description} (Base:{" "}
                            {formatPrice(base)}
                            {capTag})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className={styles.product_stats}>
                    <span>
                      Base unit.: <strong>{formatPrice(itemBasePrice)}</strong>{" "}
                      &nbsp;|&nbsp; Cant.: <strong>{itemQty}</strong>
                    </span>
                    <span
                      className={`${styles.min_price_chip} ${
                        effectiveItemMaxDiscount <= 0
                          ? styles.min_price_chip_blocked
                          : itemHasCustomCap
                          ? styles.min_price_chip_custom
                          : ""
                      }`}
                    >
                      {effectiveItemMaxDiscount <= 0
                        ? itemHasCustomCap
                          ? "Tope oferta: 0% (Sin desc.)"
                          : "Tope global: 0% (Sin desc.)"
                        : itemHasCustomCap
                        ? `Tope oferta: ${formatPct(
                            effectiveItemMaxDiscount
                          )}% · Mín: ${formatPrice(itemMinUnitPrice)}`
                        : `Mín. permitido: ${formatPrice(
                            itemMinUnitPrice
                          )} (${formatPct(effectiveItemMaxDiscount)}% global)`}
                    </span>
                  </div>
                </div>

                {tab === "item_percent" && (
                  <div className={styles.presets_row}>
                    {quickPercentages.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className={`${styles.preset_btn} ${
                          parsedInput === pct ? styles.preset_btn_active : ""
                        }`}
                        disabled={pct > effectiveItemMaxDiscount}
                        onClick={() => setInputText(String(pct))}
                      >
                        {formatPct(pct)}%
                      </button>
                    ))}
                  </div>
                )}

                <div
                  className={`${styles.input_display} ${
                    calculation.error ? styles.input_display_error : ""
                  }`}
                >
                  {tab === "unit_price" && (
                    <span className={styles.input_affix}>$</span>
                  )}
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="decimal"
                    className={styles.manual_input}
                    value={inputText}
                    onChange={handleInputChange}
                    disabled={effectiveItemMaxDiscount <= 0}
                    placeholder={
                      effectiveItemMaxDiscount <= 0
                        ? "Descuento bloqueado (0%)"
                        : tab === "unit_price"
                        ? `Ej: ${Math.round(itemMinUnitPrice)}`
                        : `0 - ${formatPct(effectiveItemMaxDiscount)}`
                    }
                  />
                  {tab === "item_percent" && (
                    <span className={styles.input_affix}>%</span>
                  )}
                  <button
                    type="button"
                    className={styles.btn_back}
                    onClick={() => handleKeypadClick("BACK")}
                    title="Borrar último dígito"
                  >
                    <FaBackspace />
                  </button>
                </div>

                {calculation.error && (
                  <div className={styles.alert_error}>{calculation.error}</div>
                )}

                {parsedInput !== null &&
                  calculation.newUnitPrice !== undefined && (
                    <div className={styles.preview_card}>
                      <div className={styles.preview_kpi}>
                        <span>Nuevo Precio Unit.</span>
                        <strong>{formatPrice(calculation.newUnitPrice)}</strong>
                      </div>
                      <div
                        className={`${styles.preview_kpi} ${styles.preview_savings}`}
                      >
                        <span>
                          Ahorro ({formatPct(calculation.pct || 0)}%)
                        </span>
                        <strong>-{formatPrice(calculation.savings || 0)}</strong>
                      </div>
                      <div
                        className={`${styles.preview_kpi} ${styles.preview_final}`}
                      >
                        <span>Subtotal ítem</span>
                        <strong>
                          {formatPrice(calculation.newLineTotal || 0)}
                        </strong>
                      </div>
                    </div>
                  )}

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
                    onClick={handleApply}
                    disabled={!calculation.valid}
                  >
                    <FaCheck /> Aplicar descuento
                  </button>
                  {itemHasDiscount && (
                    <button
                      type="button"
                      className={styles.btn_remove}
                      onClick={handleRemoveCurrentDiscount}
                      title="Restaurar precio base del producto"
                    >
                      <FaUndo /> Quitar
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.btn_cancel}
                    onClick={() => dispatch(closeDiscountModal())}
                  >
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <div className={styles.alert_error}>
                Agregá al menos un producto al ticket para aplicar un descuento.
              </div>
            )}
          </div>
        )}

        {/* TAB: % DEL TOTAL */}
        {tab === "total_percent" && (
          <div className={styles.body}>
            <div className={styles.ticket_banner}>
              <div className={styles.ticket_banner_row}>
                <span>Subtotal actual del ticket ({items.length} ítems)</span>
                <strong>{formatPrice(currentSubTotal)}</strong>
              </div>
              {itemsDiscountAmount > 0 && (
                <div
                  className={`${styles.ticket_banner_row} ${styles.ticket_banner_accent}`}
                >
                  <span>Descuento ya aplicado en productos</span>
                  <strong>-{formatPrice(itemsDiscountAmount)}</strong>
                </div>
              )}
              {currentOrderDiscountAmount > 0 && (
                <div
                  className={`${styles.ticket_banner_row} ${styles.ticket_banner_accent}`}
                >
                  <span>
                    Descuento actual del total (
                    {formatPct(currentOrderDiscountPercent)}%)
                  </span>
                  <strong>-{formatPrice(currentOrderDiscountAmount)}</strong>
                </div>
              )}
              <div className={styles.ticket_banner_row}>
                <span>Máximo aplicable sobre el total</span>
                <span
                  className={`${styles.min_price_chip} ${
                    maxRemainingTotalPct <= 0
                      ? styles.min_price_chip_blocked
                      : customCapItemsCount > 0
                      ? styles.min_price_chip_custom
                      : ""
                  }`}
                >
                  Hasta {formatPct(maxRemainingTotalPct)}%
                </span>
              </div>
              {customCapItemsCount > 0 && (
                <div className={styles.ticket_banner_note}>
                  * Calculado respetando el tope propio de {customCapItemsCount}{" "}
                  {customCapItemsCount === 1 ? "oferta" : "ofertas"} en el ticket
                  (límite ponderado: {formatPct(effectiveTicketCapPct)}%).
                </div>
              )}
            </div>

            <div className={styles.presets_row}>
              {quickPercentages.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`${styles.preset_btn} ${
                    parsedInput === pct ? styles.preset_btn_active : ""
                  }`}
                  disabled={pct > maxRemainingTotalPct + 0.01}
                  onClick={() => setInputText(String(pct))}
                >
                  {formatPct(pct)}%
                </button>
              ))}
            </div>

            <div
              className={`${styles.input_display} ${
                calculation.error ? styles.input_display_error : ""
              }`}
            >
              <input
                ref={inputRef}
                type="text"
                inputMode="decimal"
                className={styles.manual_input}
                value={inputText}
                onChange={handleInputChange}
                placeholder={`0 - ${formatPct(maxRemainingTotalPct)}`}
              />
              <span className={styles.input_affix}>%</span>
              <button
                type="button"
                className={styles.btn_back}
                onClick={() => handleKeypadClick("BACK")}
                title="Borrar último dígito"
              >
                <FaBackspace />
              </button>
            </div>

            {calculation.error && (
              <div className={styles.alert_error}>{calculation.error}</div>
            )}

            {parsedInput !== null && calculation.savings !== undefined && (
              <div className={styles.preview_card}>
                <div className={styles.preview_kpi}>
                  <span>Subtotal</span>
                  <strong>{formatPrice(currentSubTotal)}</strong>
                </div>
                <div
                  className={`${styles.preview_kpi} ${styles.preview_savings}`}
                >
                  <span>Descuento ({formatPct(calculation.pct || 0)}%)</span>
                  <strong>-{formatPrice(calculation.savings || 0)}</strong>
                </div>
                <div
                  className={`${styles.preview_kpi} ${styles.preview_final}`}
                >
                  <span>Nuevo Total</span>
                  <strong>
                    {formatPrice(calculation.newTicketTotal || 0)}
                  </strong>
                </div>
              </div>
            )}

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
                onClick={handleApply}
                disabled={!calculation.valid}
              >
                <FaCheck /> Aplicar al total
              </button>
              {(currentOrderDiscountPercent > 0 || hasAnyItemDiscount) && (
                <button
                  type="button"
                  className={styles.btn_remove}
                  onClick={
                    currentOrderDiscountPercent > 0
                      ? handleRemoveCurrentDiscount
                      : handleClearAll
                  }
                  title={
                    currentOrderDiscountPercent > 0
                      ? "Quitar descuento del total"
                      : "Quitar todos los descuentos del ticket"
                  }
                >
                  <FaUndo />{" "}
                  {currentOrderDiscountPercent > 0 ? "Quitar" : "Quitar todos"}
                </button>
              )}
              <button
                type="button"
                className={styles.btn_cancel}
                onClick={() => dispatch(closeDiscountModal())}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* TAB: CONFIGURAR TOPE MÁXIMO */}
        {tab === "config" && (
          <form className={styles.body} onSubmit={handleSaveConfig}>
            <div className={styles.config_card}>
              <p className={styles.config_desc}>
                Configurá el <strong>tope máximo de descuento</strong> permitido
                en el TPV. Este límite se aplica al bajar el precio base
                unitario, al aplicar un % por producto o un % sobre el total del
                ticket.
              </p>

              <div className={styles.config_field}>
                <label htmlFor="max-discount-input">
                  Tope máximo permitido (%)
                </label>
                <div className={styles.input_display}>
                  <input
                    id="max-discount-input"
                    ref={inputRef}
                    type="text"
                    inputMode="decimal"
                    className={styles.manual_input}
                    value={configInput}
                    onChange={(e) => {
                      const val = e.target.value.replace(",", ".");
                      if (/^\d*\.?\d*$/.test(val)) {
                        setConfigInput(val);
                        setConfigFeedback(null);
                      }
                    }}
                    placeholder="10"
                  />
                  <span className={styles.input_affix}>%</span>
                </div>
              </div>

              <div className={styles.presets_row}>
                {[5, 10, 15, 20, 25, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`${styles.preset_btn} ${
                      Number(configInput) === preset
                        ? styles.preset_btn_active
                        : ""
                    }`}
                    onClick={() => {
                      setConfigInput(String(preset));
                      setConfigFeedback(null);
                    }}
                  >
                    {preset}%
                  </button>
                ))}
              </div>

              <p className={styles.config_hint}>
                Valor por defecto: <strong>10%</strong>. Podés ingresar
                cualquier valor entre 0% y 100%. Si una oferta tiene un{" "}
                <strong>descuento máximo propio</strong> configurado desde el
                panel, ese tope tiene prioridad sobre el límite global.
              </p>
            </div>

            {configFeedback && (
              <div
                className={
                  configFeedback.type === "error"
                    ? styles.alert_error
                    : styles.alert_success
                }
              >
                {configFeedback.msg}
              </div>
            )}

            <div className={styles.footer_actions}>
              <button
                type="submit"
                className={styles.btn_save_config}
                disabled={savingConfig}
              >
                <FaCheck />{" "}
                {savingConfig ? "Guardando..." : "Guardar tope máximo"}
              </button>
              <button
                type="button"
                className={styles.btn_cancel}
                onClick={() => dispatch(closeDiscountModal())}
              >
                Cerrar
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
