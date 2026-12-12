import { createSlice } from "@reduxjs/toolkit";

const uiSlice = createSlice({
  name: "ui",
  initialState: {
    keypad: false,
    popupProducts: false,
    mode: "letter", // scanner, code, letter
    menu: false,
    keypad_mode: "", //cash, transfer, debt
    cashOut: false,
    selector: false,
    selectLocalOrder: false,
    selectDeliveryOrder: false,
    windows: "ventas", //ventas, caja
    scaleModal: false,
    scaleModalTab: "scale", // scale | manual | config
    scaleModalMode: "edit", // add | edit | config
    pendingProduct: null, // { product, maxStock, ofertId }
    discountModal: false,
  },
  reducers: {
    openKeypad: (state) => {
      state.keypad = true;
    },
    closeKeypad: (state) => {
      state.keypad = false;
    },
    openMenu: (state) => {
      state.menu = true;
    },
    closeMenu: (state) => {
      state.menu = false;
    },
    openSelector: (state) => {
      state.selector = true;
    },
    closeSelector: (state) => {
      state.selector = false;
    },
    openLocalOrder: (state) => {
      state.selectLocalOrder = true;
      state.selector = false;
    },
    closeLocalOrder: (state) => {
      state.selectLocalOrder = false;
    },
    openDeliveryOrder: (state) => {
      state.selectDeliveryOrder = true;
      state.selector = false;
    },
    closeDeliveryOrder: (state) => {
      state.selectDeliveryOrder = false;
    },
    openPopupProducts: (state) => {
      state.popupProducts = true;
    },
    closePopupProducts: (state) => {
      state.popupProducts = false;
    },
    changeMode: (state, action) => {
      state.mode = action.payload;
    },
    keypadModeQuantity: (state) => {
      state.keypad_mode = "quantity";
    },
    keypadModeQuantityCashier: (state) => {
      state.keypad_mode = "quantity_cashier";
    },
    keypadModePrice: (state) => {
      state.keypad_mode = "price";
    },
    keypadModeCash: (state) => {
      state.keypad_mode = "cash";
    },
    keypadModeTransfer: (state) => {
      state.keypad_mode = "transfer";
    },
    keypadModeDebt: (state) => {
      state.keypad_mode = "debt";
    },
    openCashOut: (state) => {
      state.cashOut = true;
    },
    closeCashOut: (state) => {
      state.cashOut = false;
    },
    cashMode: (state) => {
      state.windows = "caja";
    },
    sellMode: (state) => {
      state.windows = "ventas";
    },
    openScaleModal: (state) => {
      state.scaleModal = true;
      state.scaleModalMode = "edit";
      state.scaleModalTab = "scale";
      state.pendingProduct = null;
    },
    openScaleModalForAdd: (state, action) => {
      state.scaleModal = true;
      state.scaleModalMode = "add";
      state.pendingProduct = action.payload;
    },
    openScaleModalForEdit: (state) => {
      state.scaleModal = true;
      state.scaleModalMode = "edit";
      state.pendingProduct = null;
    },
    openScaleConfig: (state) => {
      state.scaleModal = true;
      state.scaleModalMode = "config";
      state.scaleModalTab = "config";
      state.pendingProduct = null;
    },
    closeScaleModal: (state) => {
      state.scaleModal = false;
      state.pendingProduct = null;
    },
    setScaleModalTab: (state, action) => {
      state.scaleModalTab = action.payload;
    },
    openDiscountModal: (state) => {
      state.discountModal = true;
    },
    closeDiscountModal: (state) => {
      state.discountModal = false;
    },
  },
});

export const {
  openKeypad,
  closeKeypad,
  keypadModeQuantityCashier,
  changeMode,
  openMenu,
  closeMenu,
  keypadModeQuantity,
  keypadModePrice,
  openPopupProducts,
  closePopupProducts,
  openCashOut,
  closeCashOut,
  keypadModeCash,
  keypadModeTransfer,
  keypadModeDebt,
  openSelector,
  closeSelector,
  openLocalOrder,
  closeLocalOrder,
  openDeliveryOrder,
  closeDeliveryOrder,
  cashMode,
  sellMode,
  openScaleModal,
  openScaleModalForAdd,
  openScaleModalForEdit,
  openScaleConfig,
  closeScaleModal,
  setScaleModalTab,
  openDiscountModal,
  closeDiscountModal,
} = uiSlice.actions;
export default uiSlice.reducer;
