import { createSlice } from "@reduxjs/toolkit";

const roundMoney = (val) => Math.round(Number(val || 0) * 100) / 100;

const buildUpdatedOrder = (order, productUpdate, overrideOrderDiscountPct) => {
  const visibleItems = productUpdate.filter((p) => p.visible !== false);
  const subTotal = roundMoney(
    productUpdate.reduce((acc, cur) => acc + Number(cur.totalPrice || 0), 0)
  );
  const orderDiscountPercent =
    visibleItems.length === 0 || subTotal <= 0
      ? 0
      : overrideOrderDiscountPct !== undefined
      ? roundMoney(overrideOrderDiscountPct)
      : Number(order.orderDiscountPercent || 0);
  const orderDiscountAmount =
    orderDiscountPercent > 0
      ? roundMoney((subTotal * orderDiscountPercent) / 100)
      : 0;
  const itemsDiscount = roundMoney(
    productUpdate.reduce((acc, cur) => acc + Number(cur.discountAmount || 0), 0)
  );
  const tax = Number(order.tax || 0);
  const total = Math.max(0, roundMoney(subTotal - orderDiscountAmount + tax));

  return {
    ...order,
    orderItems: productUpdate,
    subTotal,
    orderDiscountPercent,
    orderDiscountAmount,
    discount: roundMoney(itemsDiscount + orderDiscountAmount),
    total,
    numberOfItems: visibleItems.length,
  };
};

const syncOrdersList = (state, updatedOrder) => {
  state.selectOrder = updatedOrder;
  state.orders = state.orders.map((order) =>
    order._id === updatedOrder._id ? updatedOrder : order
  );
};

const ordersListSlice = createSlice({
  name: "ordersList",
  initialState: {
    orders: [],
    selectOrder: null,

    activeProduct: null,
    payment: {
      cash: 0,
      transfer: 0,
      debt: 0,
    },
  },
  reducers: {
    setCash: (state, action) => {
      state.payment = {
        ...state.payment,
        cash: action.payload,
      };
    },
    setTransfer: (state, action) => {
      state.payment = {
        ...state.payment,
        transfer: action.payload,
      };
    },
    setDebt: (state, action) => {
      state.payment = {
        ...state.payment,
        debt: action.payload,
      };
    },
    clearPayment: (state) => {
      state.payment = {
        cash: 0,
        transfer: 0,
        debt: 0,
      };
    },

    addOrder: (state, action) => {
      const newOrder = {
        ...action.payload,
        orderDiscountPercent: Number(action.payload.orderDiscountPercent || 0),
        orderDiscountAmount: Number(action.payload.orderDiscountAmount || 0),
        orderItems: action.payload.orderItems.map((product) => ({
          ...product,
          originalUnitPrice: Number(
            product.originalUnitPrice ?? product.unitPrice
          ),
          discountPercent: Number(product.discountPercent || 0),
          discountAmount: Number(product.discountAmount || 0),
          maxDiscount:
            product.maxDiscount !== undefined && product.maxDiscount !== null
              ? Number(product.maxDiscount)
              : null,
          originalTotalQuantity: product.totalQuantity,
          originalUnitCost: product.unitCost,
          visible: true,
        })),
      };
      state.orders = [...state.orders, newOrder];
    },

    addOrders: (state, action) => {
      state.orders = action.payload.map((order) => ({
        ...order,
        orderDiscountPercent: Number(order.orderDiscountPercent || 0),
        orderDiscountAmount: Number(order.orderDiscountAmount || 0),
        orderItems: order.orderItems.map((product) => ({
          ...product,
          originalUnitPrice: Number(
            product.originalUnitPrice ?? product.unitPrice
          ),
          discountPercent: Number(product.discountPercent || 0),
          discountAmount: Number(product.discountAmount || 0),
          maxDiscount:
            product.maxDiscount !== undefined && product.maxDiscount !== null
              ? Number(product.maxDiscount)
              : null,
          originalTotalQuantity: product.totalQuantity,
          originalUnitCost: product.unitCost,
          visible: true,
        })),
      }));
    },
    addSelectOrder: (state, action) => {
      state.selectOrder = action.payload;
      state.payment = {
        cash: 0,
        transfer: 0,
        debt: 0,
      };
    },
    clearSelectOrder: (state) => {
      state.selectOrder = null;
      state.selectOrderOriginalItems = null;
    },
    setActiveProduct: (state, action) => {
      state.activeProduct = action.payload;
    },
    clearActiveProduct: (state) => {
      state.activeProduct = null;
    },
    updateQuantityActiveProduct: (state, action) => {
      const productUpdate = state.selectOrder.orderItems.map((product) => {
        if (product.uniqueId === action.payload.id) {
          const nextQty = +action.payload.value;
          const basePrice = Number(
            product.originalUnitPrice ?? product.unitPrice
          );
          return {
            ...product,
            originalUnitPrice: basePrice,
            totalPrice: roundMoney(nextQty * product.unitPrice),
            totalQuantity: nextQty,
            discountAmount: roundMoney(
              Math.max(0, basePrice - product.unitPrice) * nextQty
            ),
            visible: action.payload.visible,
          };
        } else {
          return product;
        }
      });

      const updated = buildUpdatedOrder(state.selectOrder, productUpdate);
      syncOrdersList(state, updated);
    },
    updatePriceActiveProduct: (state, action) => {
      const productUpdate = state.selectOrder.orderItems.map((product) => {
        if (product.uniqueId === action.payload.id) {
          const basePrice = Number(
            product.originalUnitPrice ?? product.unitPrice
          );
          const nextUnitPrice = +action.payload.value;
          return {
            ...product,
            originalUnitPrice: basePrice,
            totalPrice: roundMoney(nextUnitPrice * product.totalQuantity),
            unitPrice: nextUnitPrice,
            discountAmount: roundMoney(
              Math.max(0, basePrice - nextUnitPrice) * product.totalQuantity
            ),
            discountPercent:
              basePrice > 0 && nextUnitPrice < basePrice
                ? roundMoney(((basePrice - nextUnitPrice) / basePrice) * 100)
                : 0,
          };
        } else {
          return product;
        }
      });

      const updated = buildUpdatedOrder(state.selectOrder, productUpdate);
      syncOrdersList(state, updated);
    },
    applyActiveProductDiscount: (state, action) => {
      const { id, newUnitPrice, discountPercent } = action.payload;
      const productUpdate = state.selectOrder.orderItems.map((product) => {
        if (product.uniqueId === id) {
          const basePrice = Number(
            product.originalUnitPrice ?? product.unitPrice
          );
          const clampedUnit = Math.max(
            0,
            Math.min(basePrice, roundMoney(newUnitPrice))
          );
          const effectivePct =
            discountPercent !== undefined
              ? roundMoney(discountPercent)
              : basePrice > 0
              ? roundMoney(((basePrice - clampedUnit) / basePrice) * 100)
              : 0;
          return {
            ...product,
            originalUnitPrice: basePrice,
            unitPrice: clampedUnit,
            totalPrice: roundMoney(clampedUnit * product.totalQuantity),
            discountPercent: effectivePct,
            discountAmount: roundMoney(
              Math.max(0, basePrice - clampedUnit) * product.totalQuantity
            ),
          };
        }
        return product;
      });

      const updated = buildUpdatedOrder(state.selectOrder, productUpdate);
      syncOrdersList(state, updated);
    },
    clearActiveProductDiscount: (state, action) => {
      const id = action.payload;
      const productUpdate = state.selectOrder.orderItems.map((product) => {
        if (product.uniqueId === id) {
          const basePrice = Number(
            product.originalUnitPrice ?? product.unitPrice
          );
          return {
            ...product,
            originalUnitPrice: basePrice,
            unitPrice: basePrice,
            totalPrice: roundMoney(basePrice * product.totalQuantity),
            discountPercent: 0,
            discountAmount: 0,
          };
        }
        return product;
      });

      const updated = buildUpdatedOrder(state.selectOrder, productUpdate);
      syncOrdersList(state, updated);
    },
    applyActiveOrderDiscount: (state, action) => {
      const pct = Math.max(0, Math.min(100, roundMoney(action.payload.percent)));
      const updated = buildUpdatedOrder(
        state.selectOrder,
        state.selectOrder.orderItems,
        pct
      );
      syncOrdersList(state, updated);
    },
    clearActiveOrderDiscount: (state) => {
      const updated = buildUpdatedOrder(
        state.selectOrder,
        state.selectOrder.orderItems,
        0
      );
      syncOrdersList(state, updated);
    },
    clearAllActiveDiscounts: (state) => {
      const productUpdate = state.selectOrder.orderItems.map((product) => {
        const basePrice = Number(
          product.originalUnitPrice ?? product.unitPrice
        );
        return {
          ...product,
          originalUnitPrice: basePrice,
          unitPrice: basePrice,
          totalPrice: roundMoney(basePrice * product.totalQuantity),
          discountPercent: 0,
          discountAmount: 0,
        };
      });
      const updated = buildUpdatedOrder(state.selectOrder, productUpdate, 0);
      syncOrdersList(state, updated);
    },
    deleteActiveProduct: (state, action) => {
      const productUpdate = state.selectOrder.orderItems.filter(
        (product) => product.uniqueId !== action.payload
      );
      const updated = buildUpdatedOrder(state.selectOrder, productUpdate);
      syncOrdersList(state, updated);
      state.activeProduct = null;
    },
    deleteOrder: (state, action) => {
      state.orders = state.orders.filter(
        (order) => order._id !== action.payload
      );
      state.selectOrder = null;
      state.activeProduct = null;
    },
    updateProductOrder: (state, action) => {
      const newProduct = action.payload;
      const productUpdate = [
        ...state.selectOrder.orderItems,
        {
          ...newProduct,
          originalUnitPrice: Number(
            newProduct.originalUnitPrice ?? newProduct.unitPrice
          ),
          discountPercent: Number(newProduct.discountPercent || 0),
          discountAmount: Number(newProduct.discountAmount || 0),
          maxDiscount:
            newProduct.maxDiscount !== undefined &&
            newProduct.maxDiscount !== null
              ? Number(newProduct.maxDiscount)
              : null,
          originalTotalQuantity: newProduct.totalQuantity,
          originalUnitCost: newProduct.unitCost,
          visible: true,
        },
      ];

      const updated = buildUpdatedOrder(state.selectOrder, productUpdate);
      syncOrdersList(state, updated);
    },
    clearOrdersList: (state, action) => {
      state.selectOrder = null;
      state.activeProduct = null;
      state.orders = state.orders.filter(
        (order) => order._id !== action.payload
      );
    },
  },
});

export const {
  addOrder,
  addOrders,
  addSelectOrder,
  clearSelectOrder,
  setActiveProduct,
  clearActiveProduct,
  updateQuantityActiveProduct,
  updatePriceActiveProduct,
  applyActiveProductDiscount,
  clearActiveProductDiscount,
  applyActiveOrderDiscount,
  clearActiveOrderDiscount,
  clearAllActiveDiscounts,
  deleteActiveProduct,
  deleteOrder,
  updateProductOrder,
  clearOrdersList,
  setCash,
  setDebt,
  setTransfer,
  clearPayment,
} = ordersListSlice.actions;
export default ordersListSlice.reducer;
