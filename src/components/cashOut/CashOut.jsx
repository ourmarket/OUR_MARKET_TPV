/* eslint-disable no-unused-vars */
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import styles from "./cashOut.module.css";
import { useDispatch, useSelector } from "react-redux";
import {
  closeCashOut,
  keypadModeCash,
  keypadModeDebt,
  keypadModeTransfer,
  openKeypad,
} from "../../redux/uiSlice";
import { AiOutlineCheck, AiOutlineClose } from "react-icons/ai";
import {
  FaMoneyBillWave,
  FaUniversity,
  FaFileInvoiceDollar,
  FaShoppingBag,
  FaUser,
  FaStar,
} from "react-icons/fa";
import { formatPrice } from "../../utils/formatPrice";
import { Receipt } from "../receipt/Receipt";
import { usePutOrderMutation } from "../../api/apiOrder";
import { usePostOrderMutation } from "../../api/apiOfert";
import { useGetClientQuery, useGetConfigQuery } from "../../api/apiClient";
import Swal from "sweetalert2";
import {
  clearOrdersList,
  clearPayment,
  clearSelectOrder,
  setCash,
  setDebt,
  setTransfer,
} from "../../redux/ordersSlice";
import { clearCart } from "../../redux/orderSlice";
import { useNavigate } from "react-router-dom";
import { CgKeyboard } from "react-icons/cg";
import { usePutCashierSessionMutation } from "../../api/apiCashierSession";

export const CashOut = () => {
  const { selectOrder, payment } = useSelector((store) => store.ordersList);
  const { user } = useSelector((store) => store.auth);
  const { sessionCashier } = useSelector((store) => store.user);
  const isDirectCheckout = Boolean(selectOrder?.isDirectCheckout);
  const id = selectOrder?._id;

  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [sendOrder, { isLoading: l1 }] = usePutOrderMutation();
  const [createDirectOrder, { isLoading: l2 }] = usePostOrderMutation();
  const [updateSession, { isLoading: l3 }] = usePutCashierSessionMutation();

  // --- LÓGICA DE CANJE DE PUNTOS ---
  const [usePoints, setUsePoints] = useState(false);

  const { data: clientResponse } = useGetClientQuery(selectOrder?.client?._id, {
    skip: !selectOrder?.client?._id,
  });
  const clientPoints = clientResponse?.data?.client?.points || 0;

  const { data: configResponse } = useGetConfigQuery();
  const conversionRate = configResponse?.config?.pointsConversionRate || 10;

  const pointsDiscount = usePoints
    ? Math.min(clientPoints / conversionRate, selectOrder.total)
    : 0;
  const pointsUsed = usePoints
    ? Math.min(clientPoints, selectOrder.total * conversionRate)
    : 0;

  const roundMoney = (val) => Math.round(Number(val || 0) * 100) / 100;
  const finalTotal = roundMoney(selectOrder.total - pointsDiscount);
  const totalEntered = roundMoney(
    +payment.cash + +payment.transfer + +payment.debt
  );
  const remaining = roundMoney(finalTotal - totalEntered);
  const isExact = Math.abs(remaining) <= 0.01;
  const isOver = remaining < -0.01;
  // ---------------------------------

  const visibleItems = selectOrder.orderItems.filter(
    (item) => item.visible !== false
  );

  const itemsDiscountAmount = roundMoney(
    visibleItems.reduce((acc, item) => acc + Number(item.discountAmount || 0), 0)
  );
  const orderDiscountAmount = Number(selectOrder.orderDiscountAmount || 0);
  const orderDiscountPercent = Number(selectOrder.orderDiscountPercent || 0);
  const totalCommercialDiscount = roundMoney(
    itemsDiscountAmount + orderDiscountAmount
  );

  const clientDisplayName = `${
    selectOrder.shippingAddress?.name || "Consumidor"
  } ${selectOrder.shippingAddress?.lastName || "Final"}`.trim();

  const handleClose = () => {
    dispatch(closeCashOut());
    dispatch(clearPayment());
  };

  useEffect(() => {
    const handleKeyPress = (event) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyPress);
    return () => {
      window.removeEventListener("keydown", handleKeyPress);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sanitizeAmountInput = (rawValue) => {
    const cleaned = String(rawValue).replace(/^0+(?=\d)/, "");
    return cleaned;
  };

  const handleAmountFocus = (e, setter) => {
    if (e.target.value === "" || Number(e.target.value) === 0) {
      dispatch(setter(""));
    } else {
      e.target.select();
    }
  };

  const handleAmountBlur = (e, setter) => {
    if (e.target.value === "") {
      dispatch(setter(0));
    }
  };

  const handlerCash = () => {
    const rest = Math.max(
      0,
      roundMoney(finalTotal - +payment.transfer - +payment.debt)
    );
    dispatch(setCash(rest));
  };
  const handlerTransfer = () => {
    const rest = Math.max(
      0,
      roundMoney(finalTotal - +payment.cash - +payment.debt)
    );
    dispatch(setTransfer(rest));
  };
  const handlerDebt = () => {
    if (!selectOrder.client) {
      return Swal.fire({
        position: "center",
        icon: "info",
        title: "Solo clientes registrados",
        text: "Para registrar deuda, asigná un cliente registrado a la venta.",
        confirmButtonColor: "#018eb2",
      });
    }
    const rest = Math.max(
      0,
      roundMoney(finalTotal - +payment.transfer - +payment.cash)
    );
    dispatch(setDebt(rest));
  };

  const handleConfirmOrder = async () => {
    if (totalEntered > finalTotal + 0.01) {
      return Swal.fire({
        position: "center",
        icon: "error",
        title: `La suma de pagos (${formatPrice(
          totalEntered
        )}) supera el total de la orden`,
        showConfirmButton: true,
        confirmButtonColor: "#d33",
      });
    }
    if (totalEntered === 0 && finalTotal > 0) {
      return Swal.fire({
        position: "center",
        icon: "error",
        title: `El monto total de pagos no puede ser 0. Si la orden no se abona, completá el total en "DEUDA".`,
        showConfirmButton: true,
        confirmButtonColor: "#d33",
      });
    }
    if (+payment.debt > 0 && !selectOrder.client) {
      return Swal.fire({
        position: "center",
        icon: "error",
        title: "No se puede dejar deuda a Consumidor Final",
        text: "Para registrar un saldo en DEUDA, la orden debe estar asignada a un cliente registrado.",
        showConfirmButton: true,
        confirmButtonColor: "#d33",
      });
    }
    if (Math.abs(totalEntered - finalTotal) > 0.01) {
      return Swal.fire({
        position: "center",
        icon: "error",
        title: `La suma de pagos (${formatPrice(
          totalEntered
        )}) no coincide con el total (${formatPrice(finalTotal)})`,
        showConfirmButton: true,
        confirmButtonColor: "#d33",
      });
    }

    const isPaid =
      Math.abs(roundMoney(+payment.cash + +payment.transfer) - finalTotal) <=
      0.01;

    const order = {
      userCashier: user,
      userSeller: selectOrder.userSeller || user,
      client: selectOrder.client?._id || selectOrder.client || null,
      userId: selectOrder.userId?._id || selectOrder.userId || null,
      cashierMode: false,
      receiptId: selectOrder?.receiptId,

      orderItems: selectOrder.orderItems.map((product) => ({
        uniqueId: product?.uniqueId || null,
        productId: product.productId,
        name: product.name,
        unit: product.unit,
        description: product?.description || null,
        img: product.img,
        totalQuantity: product.totalQuantity,
        totalPrice: product.totalPrice,
        unitPrice: product.unitPrice,
        originalUnitPrice: Number(
          product.originalUnitPrice ?? product.unitPrice
        ),
        discountPercent: Number(product.discountPercent || 0),
        discountAmount: Number(product.discountAmount || 0),
        unitCost: product.unitCost || 0,
        stockId: null,
        stockData: product.stockData || [],
      })),

      shippingAddress: selectOrder.shippingAddress,

      deliveryTruck: selectOrder.deliveryTruck || null,
      employee: null,
      deliveryZone: selectOrder.deliveryZone || null,
      numberOfItems: selectOrder.numberOfItems,
      tax: selectOrder.tax || 0,
      subTotal: selectOrder.subTotal,
      orderDiscountPercent,
      orderDiscountAmount,
      // En POST /orders/local el backend resta pointsDiscount de body.total; en PUT /orders/:id se envía finalTotal
      total: isDirectCheckout ? selectOrder.total : finalTotal,

      status: "Entregado",
      active: false,

      commentary: "",

      payment: {
        cash: +payment.cash,
        transfer: +payment.transfer,
        debt: +payment.debt,
      },

      paid: isPaid,
      discount: roundMoney(totalCommercialDiscount + pointsDiscount),
      pointsUsed: pointsUsed,
      pointsDiscount: pointsDiscount,

      deliveryDate: new Date(),

      state: true,
    };

    try {
      let savedOrderId = id;
      if (isDirectCheckout) {
        const res = await createDirectOrder(order).unwrap();
        savedOrderId = res?.data?.order?._id;
      } else {
        await sendOrder({ id, ...order }).unwrap();
      }

      if (sessionCashier && savedOrderId) {
        await updateSession({
          id: sessionCashier,
          newOrderId: savedOrderId,
        }).unwrap();
      }

      dispatch(closeCashOut());
      Swal.fire({
        position: "center",
        icon: "success",
        title: "Orden cobrada con éxito",
        showConfirmButton: false,
        timer: 1800,
      });

      if (isDirectCheckout) {
        dispatch(clearCart());
        dispatch(clearSelectOrder());
        dispatch(clearPayment());
        navigate("/");
      } else {
        dispatch(clearOrdersList(id));
        dispatch(clearPayment());
      }
    } catch (err) {
      console.error(err);
      Swal.fire({
        position: "center",
        icon: "error",
        title: "Error",
        text: err?.data?.msg || "Ha ocurrido un error, orden no cobrada",
        showConfirmButton: false,
        timer: 2500,
      });
    }
  };

  const isSubmitting = l1 || l2 || l3;

  return (
    <section className={styles.container}>
      <div className={styles.window_container}>
        {/* Header superior */}
        <header className={styles.nav}>
          <div className={styles.nav_left}>
            <div className={styles.nav_title_group}>
              <FaShoppingBag className={styles.nav_icon} />
              <h2>Cobro de Venta</h2>
            </div>
            <span className={styles.header_pill}>
              <FaUser /> {clientDisplayName}
            </span>
            <span className={styles.header_pill_muted}>
              {visibleItems.length}{" "}
              {visibleItems.length === 1 ? "producto" : "productos"}
            </span>
          </div>

          <button
            type="button"
            className={styles.close}
            onClick={handleClose}
            title="Cerrar (Esc)"
          >
            <AiOutlineClose />
            <span>Cancelar</span>
          </button>
        </header>

        {/* Cuerpo dividido en 2 columnas adaptables */}
        <div className={styles.body_grid}>
          {/* COLUMNA IZQUIERDA: Lista de productos + Totales */}
          <div className={styles.left_panel}>
            <div className={styles.table_card}>
              <div className={styles.titles}>
                <span className={styles.col1}>Cant.</span>
                <span className={styles.col2}>Producto</span>
                <span className={styles.col3}>$ Unit.</span>
                <span className={styles.col4}>Total</span>
              </div>

              <div className={styles.products_scroll}>
                {visibleItems.map((product) => {
                  const basePrice = Number(
                    product.originalUnitPrice ?? product.unitPrice
                  );
                  const hasItemDiscount =
                    Number(product.discountAmount || 0) > 0 ||
                    Number(product.unitPrice) < basePrice;

                  return (
                    <div
                      className={styles.product_row}
                      key={product._id || product.uniqueId}
                    >
                      <span className={styles.col1}>
                        <span className={styles.qty_badge}>
                          {product.totalQuantity}
                        </span>
                      </span>
                      <span className={styles.col2}>
                        {product.description || product.name}
                        {hasItemDiscount && product.discountPercent > 0 && (
                          <span
                            style={{
                              marginLeft: "6px",
                              fontSize: "0.75em",
                              color: "#4ade80",
                              fontWeight: 700,
                            }}
                          >
                            (-{product.discountPercent}%)
                          </span>
                        )}
                      </span>
                      <span className={styles.col3}>
                        {hasItemDiscount ? (
                          <>
                            <span
                              style={{
                                textDecoration: "line-through",
                                color: "#737373",
                                fontSize: "0.82em",
                                marginRight: "4px",
                              }}
                            >
                              {formatPrice(basePrice)}
                            </span>
                            <span style={{ color: "#4ade80" }}>
                              {formatPrice(product.unitPrice)}
                            </span>
                          </>
                        ) : (
                          formatPrice(product.unitPrice)
                        )}
                      </span>
                      <span className={styles.col4}>
                        {formatPrice(product.totalPrice)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Puntos de fidelidad (solo clientes registrados) */}
            {selectOrder.client && (
              <div className={styles.points_card}>
                <div className={styles.points_header}>
                  <span className={styles.points_title}>
                    <FaStar /> Puntos disponibles: {clientPoints} pts
                  </span>
                  {clientPoints > 0 && (
                    <span className={styles.points_equiv}>
                      Equivale a -{formatPrice(clientPoints / conversionRate)}
                    </span>
                  )}
                </div>

                {clientPoints > 0 ? (
                  <label className={styles.points_toggle}>
                    <input
                      type="checkbox"
                      checked={usePoints}
                      onChange={(e) => {
                        setUsePoints(e.target.checked);
                        dispatch(clearPayment());
                      }}
                    />
                    <span>Canjear puntos en esta compra</span>
                  </label>
                ) : (
                  <p className={styles.points_hint}>
                    Este cliente acumulará puntos al abonar esta compra.
                  </p>
                )}
              </div>
            )}

            {/* Resumen de importes */}
            <div className={styles.summary_card}>
              <div className={styles.summary_row}>
                <span>Subtotal</span>
                <span>{formatPrice(selectOrder.subTotal)}</span>
              </div>
              {itemsDiscountAmount > 0 && (
                <div className={`${styles.summary_row} ${styles.discount_row}`}>
                  <span>Ahorro en productos</span>
                  <span>-{formatPrice(itemsDiscountAmount)}</span>
                </div>
              )}
              {orderDiscountAmount > 0 && (
                <div className={`${styles.summary_row} ${styles.discount_row}`}>
                  <span>Descuento ({orderDiscountPercent}%)</span>
                  <span>-{formatPrice(orderDiscountAmount)}</span>
                </div>
              )}
              <div className={styles.summary_row}>
                <span>Envío</span>
                <span>{formatPrice(selectOrder.tax || 0)}</span>
              </div>
              {pointsDiscount > 0 && (
                <div className={`${styles.summary_row} ${styles.discount_row}`}>
                  <span>Descuento por puntos</span>
                  <span>-{formatPrice(pointsDiscount)}</span>
                </div>
              )}
              <div className={styles.total_row}>
                <span>TOTAL A COBRAR</span>
                <strong>{formatPrice(finalTotal)}</strong>
              </div>
            </div>
          </div>

          {/* COLUMNA DERECHA: Estado de pago + Medios de pago + Botones finales */}
          <div className={styles.right_panel}>
            {/* Barra de estado en tiempo real */}
            <div className={styles.status_strip}>
              <div className={styles.status_kpi}>
                <span>Total</span>
                <strong>{formatPrice(finalTotal)}</strong>
              </div>
              <div className={styles.status_kpi}>
                <span>Ingresado</span>
                <strong>{formatPrice(totalEntered)}</strong>
              </div>
              <div
                className={`${styles.status_kpi} ${
                  isExact
                    ? styles.kpi_ok
                    : isOver
                    ? styles.kpi_error
                    : styles.kpi_pending
                }`}
              >
                <span>
                  {isExact
                    ? "Estado"
                    : isOver
                    ? "Excedente"
                    : "Falta cubrir"}
                </span>
                <strong>
                  {isExact
                    ? "Completo"
                    : formatPrice(Math.abs(remaining))}
                </strong>
              </div>
            </div>

            {/* Medios de pago */}
            <div className={styles.payment_methods}>
              {/* Efectivo */}
              <div className={`${styles.method_card} ${styles.method_cash}`}>
                <div className={styles.method_header}>
                  <span className={styles.method_label}>
                    <FaMoneyBillWave /> Efectivo
                  </span>
                  <button
                    type="button"
                    onClick={handlerCash}
                    className={styles.btn_fill_cash}
                  >
                    Completar en efectivo
                  </button>
                </div>
                <div className={styles.input_wrapper}>
                  <span className={styles.currency_prefix}>$</span>
                  <input
                    type="number"
                    placeholder="0"
                    autoFocus
                    value={payment.cash === 0 ? "" : payment.cash}
                    onFocus={(e) => handleAmountFocus(e, setCash)}
                    onBlur={(e) => handleAmountBlur(e, setCash)}
                    onChange={(e) =>
                      dispatch(setCash(sanitizeAmountInput(e.target.value)))
                    }
                  />
                  <button
                    type="button"
                    className={styles.btn_keypad}
                    onClick={() => {
                      dispatch(openKeypad());
                      dispatch(keypadModeCash());
                    }}
                    title="Abrir teclado táctil"
                  >
                    <CgKeyboard />
                  </button>
                </div>
              </div>

              {/* Transferencia */}
              <div
                className={`${styles.method_card} ${styles.method_transfer}`}
              >
                <div className={styles.method_header}>
                  <span className={styles.method_label}>
                    <FaUniversity /> Transferencia
                  </span>
                  <button
                    type="button"
                    onClick={handlerTransfer}
                    className={styles.btn_fill_transfer}
                  >
                    Completar en transferencia
                  </button>
                </div>
                <div className={styles.input_wrapper}>
                  <span className={styles.currency_prefix}>$</span>
                  <input
                    type="number"
                    placeholder="0"
                    value={payment.transfer === 0 ? "" : payment.transfer}
                    onFocus={(e) => handleAmountFocus(e, setTransfer)}
                    onBlur={(e) => handleAmountBlur(e, setTransfer)}
                    onChange={(e) =>
                      dispatch(setTransfer(sanitizeAmountInput(e.target.value)))
                    }
                  />
                  <button
                    type="button"
                    className={styles.btn_keypad}
                    onClick={() => {
                      dispatch(openKeypad());
                      dispatch(keypadModeTransfer());
                    }}
                    title="Abrir teclado táctil"
                  >
                    <CgKeyboard />
                  </button>
                </div>
              </div>

              {/* Deuda */}
              <div
                className={`${styles.method_card} ${styles.method_debt} ${
                  !selectOrder.client ? styles.method_disabled : ""
                }`}
              >
                <div className={styles.method_header}>
                  <span className={styles.method_label}>
                    <FaFileInvoiceDollar /> Deuda / Cuenta corriente
                  </span>
                  <button
                    type="button"
                    onClick={handlerDebt}
                    className={styles.btn_fill_debt}
                    disabled={!selectOrder.client}
                  >
                    {selectOrder.client
                      ? "Cargar como deuda"
                      : "Requiere cliente"}
                  </button>
                </div>
                <div className={styles.input_wrapper}>
                  <span className={styles.currency_prefix}>$</span>
                  <input
                    type="number"
                    placeholder="0"
                    disabled={!selectOrder.client}
                    value={payment.debt === 0 ? "" : payment.debt}
                    onFocus={(e) => handleAmountFocus(e, setDebt)}
                    onBlur={(e) => handleAmountBlur(e, setDebt)}
                    onChange={(e) =>
                      dispatch(setDebt(sanitizeAmountInput(e.target.value)))
                    }
                  />
                  <button
                    type="button"
                    className={styles.btn_keypad}
                    disabled={!selectOrder.client}
                    onClick={() => {
                      dispatch(openKeypad());
                      dispatch(keypadModeDebt());
                    }}
                    title="Abrir teclado táctil"
                  >
                    <CgKeyboard />
                  </button>
                </div>
              </div>
            </div>

            {/* Acciones finales */}
            <div className={styles.send_order}>
              <Receipt />

              <button
                className={`${styles.btn_confirm} btn-load ${
                  isSubmitting ? "button--loading" : ""
                }`}
                type="submit"
                onClick={handleConfirmOrder}
                disabled={isSubmitting}
              >
                <span className="button__text">
                  <AiOutlineCheck />
                  Confirmar compra
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
