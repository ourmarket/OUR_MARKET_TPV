/* eslint-disable no-underscore-dangle */
/* eslint-disable no-param-reassign */
/* eslint-disable no-else-return */
/* eslint-disable arrow-body-style */
import { createSlice } from "@reduxjs/toolkit";

const roundMoney = (val) => Math.round(Number(val || 0) * 100) / 100;

const recalculateTotals = (state) => {
  const sub = roundMoney(
    state.products.reduce((acc, cur) => acc + Number(cur.totalPrice || 0), 0)
  );
  state.subTotal = sub;

  if (state.products.length === 0 || sub <= 0) {
    state.orderDiscountPercent = 0;
    state.orderDiscountAmount = 0;
  } else {
    state.orderDiscountAmount =
      state.orderDiscountPercent > 0
        ? roundMoney((sub * state.orderDiscountPercent) / 100)
        : 0;
  }
};

const orderSlice = createSlice({
  name: "order",
  initialState: {
    products: [],
    client: null,
    shippingAddress: null,
    deliveryTruck: null,
    shippingCost: 0,
    subTotal: 0,
    orderDiscountPercent: 0,
    orderDiscountAmount: 0,
    receiptId: null,
    validStockQuantity: true,
    active: null,
    maxStock: null,
    sentToDeliveryTruck: null,
  },
  reducers: {
    addProduct: (state, action) => {
      const incoming = action.payload.product;
      const originalUnitPrice = Number(
        incoming.originalUnitPrice ?? incoming.unitPrice
      );
      const unitPrice = Number(incoming.unitPrice);
      const totalQuantity = Number(incoming.totalQuantity);
      const productWithBase = {
        ...incoming,
        originalUnitPrice,
        discountPercent: Number(incoming.discountPercent || 0),
        discountAmount: roundMoney(
          Math.max(0, originalUnitPrice - unitPrice) * totalQuantity
        ),
        maxDiscount:
          incoming.maxDiscount !== undefined && incoming.maxDiscount !== null
            ? Number(incoming.maxDiscount)
            : null,
      };

      state.products = [...state.products, productWithBase];
      state.maxStock = action.payload.maxStock;
      recalculateTotals(state);
    },
    addClient: (state, action) => {
      state.client = action.payload;
      state.receiptId = Date.now();
      if (action.payload.address) {
        state.shippingAddress = {
          addressId: action.payload._id,
          address: action.payload.address,
          flor: action.payload.flor,
          department: action.payload.department,
          city: action.payload.city,
          province: action.payload.province,
          zip: action.payload.zip,
          phone: action.payload.phone,
          type: action.payload.type,
          lat: action.payload?.lat || null,
          lng: action.payload?.lng || null,
        };
      }
    },
    addDeliveryTruck: (state, action) => {
      state.deliveryTruck = action.payload;
    },
    clearClient: (state) => {
      state.client = null;
    },
    deleteProduct: (state, action) => {
      state.products = state.products.filter(
        (product) => product.uniqueId !== action.payload
      );
      state.active = null;
      recalculateTotals(state);
    },
    updateProduct: (state, action) => {
      state.products = state.products.map((product) => {
        if (product.uniqueId === action.payload.id) {
          const basePrice = Number(
            product.originalUnitPrice ?? action.payload.basePrice
          );
          const nextUnitPrice = +action.payload.basePrice;
          const nextQty = +action.payload.finalQuantity;
          return {
            ...product,
            originalUnitPrice: basePrice,
            totalPrice: +action.payload.finalPrice,
            totalQuantity: nextQty,
            unitPrice: nextUnitPrice,
            discountAmount: roundMoney(
              Math.max(0, basePrice - nextUnitPrice) * nextQty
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

      recalculateTotals(state);
    },
    updateQuantityProduct: (state, action) => {
      state.products = state.products.map((product) => {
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
          };
        } else {
          return product;
        }
      });

      recalculateTotals(state);
    },
    applyProductDiscount: (state, action) => {
      const { id, newUnitPrice, discountPercent } = action.payload;
      state.products = state.products.map((product) => {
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
          const nextTotal = roundMoney(clampedUnit * product.totalQuantity);
          const nextDiscountAmount = roundMoney(
            Math.max(0, basePrice - clampedUnit) * product.totalQuantity
          );
          return {
            ...product,
            originalUnitPrice: basePrice,
            unitPrice: clampedUnit,
            totalPrice: nextTotal,
            discountPercent: effectivePct,
            discountAmount: nextDiscountAmount,
          };
        }
        return product;
      });

      recalculateTotals(state);
    },
    clearProductDiscount: (state, action) => {
      const id = action.payload;
      state.products = state.products.map((product) => {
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

      recalculateTotals(state);
    },
    applyOrderDiscount: (state, action) => {
      const pct = Math.max(0, Math.min(100, roundMoney(action.payload.percent)));
      state.orderDiscountPercent = pct;
      recalculateTotals(state);
    },
    clearOrderDiscount: (state) => {
      state.orderDiscountPercent = 0;
      state.orderDiscountAmount = 0;
    },
    clearAllDiscounts: (state) => {
      state.products = state.products.map((product) => {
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
      state.orderDiscountPercent = 0;
      state.orderDiscountAmount = 0;
      recalculateTotals(state);
    },
    addShippingAddress: (state, action) => {
      state.shippingAddress = action.payload.shippingAddress;
      state.shippingCost = action.payload.shippingCost;
    },
    addShippingCost: (state, action) => {
      state.shippingCost = action.payload;
      state.subTotal = state.subTotal + action.payload;
    },
    isValidStockOrder: (state, action) => {
      state.validStockQuantity = action.payload;
    },
    sentToDeliveryTruck: (state, action) => {
      state.sentToDeliveryTruck = action.payload;
    },
    clearCart: (state) => {
      state.products = [];
      state.shippingAddress = null;
      state.deliveryTruck = null;
      state.client = null;
      state.shippingCost = 0;
      state.subTotal = 0;
      state.orderDiscountPercent = 0;
      state.orderDiscountAmount = 0;
      state.receiptId = null;
      state.validStockQuantity = true;
      state.active = null;
      state.maxStock = null;
      state.sentToDeliveryTruck = null;
    },
    setActiveProduct: (state, action) => {
      state.active = action.payload.uniqueId;
      state.maxStock = action.payload.maxStock;
    },
    clearActiveProduct: (state) => {
      state.active = null;
    },
  },
});

export const {
  addProduct,
  deleteProduct,
  updateProduct,
  addShippingAddress,
  clearCart,
  addClient,
  clearClient,
  isValidStockOrder,
  setActiveProduct,
  clearActiveProduct,
  updateQuantityProduct,
  applyProductDiscount,
  clearProductDiscount,
  applyOrderDiscount,
  clearOrderDiscount,
  clearAllDiscounts,
  addDeliveryTruck,
  addShippingCost,
  sentToDeliveryTruck,
} = orderSlice.actions;
export default orderSlice.reducer;
