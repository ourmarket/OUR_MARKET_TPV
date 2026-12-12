/* eslint-disable react/prop-types */
import { Navbar } from "../navbar/Navbar";
import { Pagination } from "../pagination/Pagination";
import styles from "./homeLayout.module.css";
import { useSelector } from "react-redux";
import { Keypad } from "../keypad/Keypad";
import { Ticket } from "../tickets/Ticket";
import { Menu } from "../menu/Menu";
import { Local } from "../selectClient/Local";
import { Delivery } from "../selectClient/Delivery";
import { Selector } from "../selectClient/Selector";
import { ScaleModal } from "../scale/ScaleModal";
import { DiscountModal } from "../discount/DiscountModal";
import { CashOut } from "../cashOut/CashOut";
import { LoginSessionCashier } from "../loginSessionCashier/LoginSessionCashier";
import { IS_SINGLE_CASHIER_MODE } from "../../config/tpvMode";

export const HomeLayout = ({ children }) => {
  const {
    keypad,
    cashOut,
    selector,
    selectLocalOrder,
    selectDeliveryOrder,
    scaleModal,
    discountModal,
  } = useSelector((store) => store.ui);
  const { sessionCashier } = useSelector((store) => store.user);

  const needsCashierSession = IS_SINGLE_CASHIER_MODE && !sessionCashier;

  return (
    <>
      <Menu />
      {cashOut && <CashOut />}
      {keypad && <Keypad />}
      {scaleModal && <ScaleModal />}
      {discountModal && <DiscountModal />}
      {selector && <Selector />}
      {selectLocalOrder && <Local />}
      {selectDeliveryOrder && <Delivery />}
      <section className={styles.container}>
        <div className={styles.products_container}>
          <Navbar />
          {needsCashierSession ? <LoginSessionCashier /> : children}
          <Pagination />
        </div>
        <div className={styles.ticket_container}>
          <Ticket />
        </div>
      </section>
    </>
  );
};
