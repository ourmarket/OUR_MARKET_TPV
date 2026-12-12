/* eslint-disable react/prop-types */
import { useDispatch, useSelector } from "react-redux";
import styles from "./ticket.module.css";
import {
  openCashOut,
  openDeliveryOrder,
  openDiscountModal,
  openLocalOrder,
  openScaleModalForEdit,
  openSelector,
} from "../../redux/uiSlice";
import {
  addDeliveryTruck,
  clearActiveProduct,
  clearCart,
  clearClient,
  deleteProduct,
  setActiveProduct,
} from "../../redux/orderSlice";
import { addSelectOrder } from "../../redux/ordersSlice";
import { IS_SINGLE_CASHIER_MODE } from "../../config/tpvMode";
import { formatPrice } from "../../utils/formatPrice";
import { v4 as uuidv4 } from "uuid";
import Swal from "sweetalert2";
import { usePostOrderMutation } from "../../api/apiOfert";
import { useContext, useEffect } from "react";
import { SocketContext } from "../../context/SocketContext";
import { AiOutlineDelete } from "react-icons/ai";
import { useNavigate } from "react-router-dom";
import { BsTruck } from "react-icons/bs";
import { FaEdit, FaTag } from "react-icons/fa";
import { useScale } from "../../context/ScaleContext";

const roundMoney = (val) => Math.round(Number(val || 0) * 100) / 100;
const formatPct = (val) => {
  const num = roundMoney(val);
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, "");
};

const Product = ({ product }) => {
  const { active } = useSelector((store) => store.order);
  const dispatch = useDispatch();

  const handleClick = () => {
    if (active == product.uniqueId) {
      dispatch(clearActiveProduct());
    } else {
      dispatch(clearActiveProduct());
      dispatch(
        setActiveProduct({
          uniqueId: product.uniqueId,
          maxStock: product.maxStock,
        })
      );
    }
  };

  const basePrice = Number(product.originalUnitPrice ?? product.unitPrice);
  const hasDiscount =
    Number(product.discountAmount || 0) > 0 ||
    Number(product.unitPrice) < basePrice;

  return (
    <div
      className={
        active !== product.uniqueId ? styles.product : styles.product_active
      }
      onClick={handleClick}
    >
      <div className={styles.flex}>
        <div>
          <h4 className={styles.product_title}>
            <span className={styles.quantity}>{product.totalQuantity}</span>
            <span>
              {product.description} / Unid.(
              {hasDiscount ? (
                <>
                  <span className={styles.original_price}>
                    {formatPrice(basePrice)}
                  </span>{" "}
                  <span className={styles.discounted_price}>
                    {formatPrice(product.unitPrice)}
                  </span>
                </>
              ) : (
                formatPrice(product.unitPrice)
              )}
              )
              {hasDiscount && product.discountPercent > 0 && (
                <span className={styles.discount_pill}>
                  -{formatPct(product.discountPercent)}%
                </span>
              )}
            </span>
          </h4>
        </div>
        <h4>{formatPrice(product.totalPrice)}</h4>
      </div>
    </div>
  );
};

export const Ticket = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { socket } = useContext(SocketContext);
  const { status: scaleStatus } = useScale();

  const {
    products,
    client,
    active,
    subTotal,
    orderDiscountPercent,
    orderDiscountAmount,
    deliveryTruck,
    shippingAddress,
    shippingCost,
    sentToDeliveryTruck,
  } = useSelector((store) => store.order);

  const { user } = useSelector((store) => store.auth);
  const { sessionCashier } = useSelector((store) => store.user);

  const [sendOrder, { isLoading: l1, isError: e1 }] = usePostOrderMutation();

  const isDirectCashierCheckout = IS_SINGLE_CASHIER_MODE && !deliveryTruck;

  const itemsDiscountAmount = roundMoney(
    products.reduce((acc, item) => acc + Number(item.discountAmount || 0), 0)
  );
  const totalCommercialDiscount = roundMoney(
    itemsDiscountAmount + Number(orderDiscountAmount || 0)
  );
  const hasAnyDiscount = totalCommercialDiscount > 0;
  const finalTicketTotal = Math.max(
    0,
    roundMoney(
      Number(subTotal || 0) -
        Number(orderDiscountAmount || 0) +
        Number(shippingCost || 0)
    )
  );

  const handleDelete = () => {
    dispatch(deleteProduct(active));
  };

  const buildOrderPayload = () => {
    const isConsumidorFinal = !client;
    return {
      userCashier: deliveryTruck || isDirectCashierCheckout ? user : null, // id del usuario cajero
      userSeller: user, // id del usuario vendedor
      client: client
        ? deliveryTruck
          ? client.client?._id || client._id
          : client._id
        : null, // Id del cliente o null
      userId: client?.user?._id || null,
      cashierMode: !deliveryTruck && !isDirectCashierCheckout ? true : false, // para ser vista por el cajero al buscar en db
      receiptId: Date.now(),

      orderItems: products.map((item) => ({
        visible: true,
        uniqueId: item.uniqueId,
        productId: item.productId,
        name: item.name,
        unit: item.unit,
        description: item.description,
        img: item.img,
        totalQuantity: item.totalQuantity,
        totalPrice: item.totalPrice,
        unitPrice: item.unitPrice,
        originalUnitPrice: Number(item.originalUnitPrice ?? item.unitPrice),
        discountPercent: Number(item.discountPercent || 0),
        discountAmount: Number(item.discountAmount || 0),
        unitCost: 0,
        stockId: null,
        stockData: [],
      })),

      shippingAddress: {
        addressId: shippingAddress?.addressId || null,
        name: client?.user?.name || "Consumidor",
        lastName: client?.user?.lastName || "Final",
        phone: client?.user?.phone || null,
        address:
          shippingAddress?.address ||
          (isConsumidorFinal ? "Venta en local" : null),
        flor: shippingAddress?.flor || null,
        department: shippingAddress?.department || null,
        city: shippingAddress?.city || null,
        province: shippingAddress?.province || null,
        zip: shippingAddress?.zip || null,
        lat: shippingAddress?.lat || null,
        lng: shippingAddress?.lng || null,
      },

      deliveryTruck: deliveryTruck || null,
      employee: null, //este esta de mas, borrar
      deliveryZone: client?.deliveryZone?._id || null,
      numberOfItems: products.length,
      tax: shippingCost,
      subTotal: subTotal,
      orderDiscountPercent: Number(orderDiscountPercent || 0),
      orderDiscountAmount: Number(orderDiscountAmount || 0),
      total: finalTicketTotal,

      status: "Pendiente", // Entregado
      active: sentToDeliveryTruck ? sentToDeliveryTruck : false, //solo si es de reparto

      commentary: "",

      payment: {
        cash: 0,
        transfer: 0,
        debt: 0,
      },

      paid: false,
      discount: totalCommercialDiscount,

      deliveryDate: null,

      state: true, // cambiar en producción

      //datos que no va a DB
      orderId: uuidv4(),
      clientFullName: client
        ? `${client.user?.name || ""} ${client.user?.lastName || ""}`.trim()
        : "Consumidor Final",
      date: new Date(),
    };
  };

  const handleOpenDirectCashOut = () => {
    if (!sessionCashier) {
      return Swal.fire({
        position: "center",
        icon: "warning",
        title: "Caja cerrada",
        text: "Primero realizá la apertura de caja para poder cobrar.",
        confirmButtonColor: "#018eb2",
      });
    }

    const draftOrder = buildOrderPayload();
    dispatch(
      addSelectOrder({
        ...draftOrder,
        client: client || null,
        isDirectCheckout: true,
      })
    );
    dispatch(openCashOut());
  };

  const handleSendOrder = async () => {
    const order = buildOrderPayload();
    console.log(order);
    const res1 = await sendOrder(order);

    if (!e1 && res1?.data?.data?.order) {
      socket.emit("order", res1.data.data.order);

      if (deliveryTruck) {
        Swal.fire({
          position: "center",
          icon: "success",
          title: "Orden enviada al repartidor",
          showConfirmButton: false,
          timer: 2500,
        });
      } else {
        Swal.fire({
          position: "center",
          icon: "success",
          title: "Orden enviada a caja",
          showConfirmButton: false,
          timer: 1500,
        });
      }

      dispatch(clearCart());
      navigate("/");
    }
  };

  useEffect(() => {
    if (e1)
      Swal.fire({
        position: "center",
        icon: "error",
        title: "Error",
        text: "Ha ocurrido un error, orden no enviada",
        showConfirmButton: false,
        timer: 2500,
      });
  }, [e1]);

  return (
    <section className={styles.container}>
      <div className={styles.navbar}>
        <button
          className={styles.ticket_btn_delete}
          onClick={handleDelete}
          disabled={!active ? true : false}
        >
          <AiOutlineDelete /> Borrar
        </button>
        <button
          className={styles.ticket_btn_edit}
          onClick={() => dispatch(openScaleModalForEdit())}
          disabled={!active ? true : false}
          title={
            scaleStatus === "connected"
              ? "Editar cantidad o pesar con balanza (Balanza conectada)"
              : "Editar cantidad o peso"
          }
        >
          <span
            className={`${styles.scale_dot} ${
              scaleStatus === "connected" ? styles.scale_dot_connected : ""
            }`}
          />
          <FaEdit /> Editar
        </button>
        <button
          className={`${styles.ticket_btn_discount} ${
            hasAnyDiscount ? styles.ticket_btn_discount_active : ""
          }`}
          onClick={() => dispatch(openDiscountModal())}
          disabled={!products || products.length === 0}
          title="Aplicar descuento por precio unitario, % producto o % del total"
        >
          <FaTag /> Descuento
        </button>
      </div>
      <div className={styles.products}>
        {products.map((product) => (
          <Product product={product} key={product.uniqueId} />
        ))}
      </div>
      <div className={styles.bottom}>
        {deliveryTruck && (
          <div className={styles.deliveryOrder}>
            <h4>
              <BsTruck /> Orden de reparto
            </h4>
          </div>
        )}

        <div className={styles.client}>
          {client && deliveryTruck && (
            <div className={styles.client_cf}>
              <div
                style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}
                onClick={() => dispatch(openDeliveryOrder())}
                title="Click para cambiar datos de reparto"
              >
                <h4 style={{ fontSize: "17px", margin: 0 }}>Cliente:</h4>
                <h4 style={{ margin: 0 }}>{`${client.user?.name || ""} ${client.user?.lastName || ""}`}</h4>
              </div>
              <button
                type="button"
                className={styles.btn_remove_client}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch(clearClient());
                  dispatch(addDeliveryTruck(null));
                }}
                title="Quitar cliente y volver a Consumidor Final"
              >
                Quitar
              </button>
            </div>
          )}
          {client && !deliveryTruck && (
            <div className={styles.client_cf}>
              <div
                style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}
                onClick={() => dispatch(openLocalOrder())}
                title="Click para cambiar cliente"
              >
                <h4 style={{ fontSize: "17px", margin: 0 }}>Cliente:</h4>
                <h4 style={{ margin: 0 }}>{`${client.user?.name || ""} ${client.user?.lastName || ""}`}</h4>
              </div>
              <button
                type="button"
                className={styles.btn_remove_client}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch(clearClient());
                }}
                title="Quitar cliente y volver a Consumidor Final"
              >
                Quitar
              </button>
            </div>
          )}
          {!client && (
            <div className={styles.client_cf}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h4 style={{ fontSize: "17px", margin: 0 }}>Cliente:</h4>
                <span className={styles.badge_cf}>Consumidor Final</span>
              </div>
              <button
                type="button"
                className={styles.btn_assign_client}
                onClick={() => dispatch(openSelector())}
                title="Asignar un cliente registrado o entrega"
              >
                + Asignar
              </button>
            </div>
          )}
        </div>
        <div className={styles.total}>
          <div className={styles.flex}>
            <h4>Subtotal</h4>
            <h4>{formatPrice(subTotal || 0)}</h4>
          </div>
          {itemsDiscountAmount > 0 && (
            <div className={`${styles.flex} ${styles.discount_line}`}>
              <h4>Ahorro en productos</h4>
              <h4>-{formatPrice(itemsDiscountAmount)}</h4>
            </div>
          )}
          {orderDiscountAmount > 0 && (
            <div className={`${styles.flex} ${styles.discount_line}`}>
              <h4>Descuento ({formatPct(orderDiscountPercent)}%)</h4>
              <h4>-{formatPrice(orderDiscountAmount)}</h4>
            </div>
          )}
          <div className={styles.flex}>
            <h4>Envío</h4>
            <h4>{formatPrice(shippingCost || 0)}</h4>
          </div>
          <div className={styles.divider}></div>
          <div
            className={styles.flex}
            style={{ fontSize: "30px", fontWeight: 800, letterSpacing: "2px" }}
          >
            <h4>Total</h4>
            <h4>{formatPrice(products.length > 0 ? finalTicketTotal : 0)}</h4>
          </div>
        </div>
        <div className={styles.footer}>
          <button
            className={`btn-load ${l1 ? "button--loading" : ""}`}
            type="submit"
            onClick={
              isDirectCashierCheckout
                ? handleOpenDirectCashOut
                : handleSendOrder
            }
            disabled={
              !products ||
              products.length === 0 ||
              l1 ||
              (IS_SINGLE_CASHIER_MODE && !sessionCashier)
            }
            style={{ width: "50%", padding: "20px" }}
          >
            <span className="button__text">
              {isDirectCashierCheckout ? "$ Cobrar" : "Enviar"}
            </span>
          </button>
          <button
            className={styles.ticket_btn_cancel}
            onClick={() => dispatch(clearCart())}
          >
            Cancelar
          </button>
        </div>
      </div>
    </section>
  );
};
