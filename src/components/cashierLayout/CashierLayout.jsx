/* eslint-disable no-unused-vars */
/* eslint-disable react/prop-types */
import styles from "./homeLayout.module.css";
import { useSelector } from "react-redux";
import { Keypad } from "../keypad/Keypad";
import { Menu } from "../menu/Menu";
import { OrderDetail } from "../orderDetail/OrderDetail";
import { NavbarOrder } from "../navbarOrder/NavbarOrder";
import { PopupProducts } from "../popupProducts/PopupProducts";
import { CashOut } from "../cashOut/CashOut";
import { Delivery } from "../selectClient/Delivery";
import { Local } from "../selectClient/Local";
import { Selector } from "../selectClient/Selector";
import { Pagination } from "../pagination/Pagination";
import { LoginSessionCashier } from "../loginSessionCashier/LoginSessionCashier";
import { ScaleModal } from "../scale/ScaleModal";
import { DiscountModal } from "../discount/DiscountModal";

export const CashierLayout = ({ children }) => {
  const {
    keypad,
    popupProducts,
    cashOut,
    selector,
    selectLocalOrder,
    selectDeliveryOrder,
    scaleModal,
    discountModal,
  } = useSelector((store) => store.ui);
  const { sessionCashier } = useSelector((store) => store.user);
  return (
    <>
      <Menu />
      {cashOut && <CashOut />}
      {popupProducts && <PopupProducts />}
      {keypad && <Keypad />}
      {scaleModal && <ScaleModal />}
      {discountModal && <DiscountModal />}
      {selector && <Selector />}
      {selectLocalOrder && <Local />}
      {selectDeliveryOrder && <Delivery />}
      <section className={styles.container}>
        <div className={styles.products_container}>
          <NavbarOrder />
          {!sessionCashier ? <LoginSessionCashier /> : children}

          <Pagination />
        </div>
        <div className={styles.ticket_container}>
          <OrderDetail />
        </div>
      </section>
    </>
  );
};
