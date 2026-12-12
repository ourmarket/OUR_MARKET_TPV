/* eslint-disable react/prop-types */
import "./receipt.css";
import React, { useRef } from "react";
import ReactToPrint from "react-to-print";
import { useSelector } from "react-redux";
import Barcode from "react-barcode";
import { dateToLocalDate } from "../../utils/formatDate";
import { formatPrice } from "../../utils/formatPrice";
import { AiOutlinePrinter } from "react-icons/ai";

export const Receipt = () => {
  let componentRef = useRef();
  const { selectOrder } = useSelector((store) => store.ordersList);
  const { superUserData } = useSelector((store) => store.auth);
  return (
    <div className="receipt__wrapper">
      {/* button to trigger printing of target component */}
      <ReactToPrint
        trigger={() => (
          <button type="button" id="receipt__btn">
            <AiOutlinePrinter />
            <span>Imprimir ticket</span>
          </button>
        )}
        content={() => componentRef}
      />

      {/* component to be printed */}
      <div style={{ display: "none" }}>
        <Ticket
          ref={(el) => (componentRef = el)}
          selectOrder={selectOrder}
          superUserData={superUserData || null}
        />
      </div>
    </div>
  );
};

class Ticket extends React.Component {
  render() {
    const orderDiscountAmount = Number(
      this.props.selectOrder?.orderDiscountAmount || 0
    );
    const orderDiscountPercent = Number(
      this.props.selectOrder?.orderDiscountPercent || 0
    );
    const receiptTotal =
      this.props.selectOrder?.total !== undefined
        ? this.props.selectOrder.total
        : this.props.selectOrder?.subTotal;

    return (
      <div className="container-ticket">
        <div className="ticket">
          <div className="head-ticket">
            <p className="x-bold">
              {this.props.superUserData
                ? this.props.superUserData.businessName
                : ""}
            </p>
            <p className="bold">
              {this.props.superUserData ? this.props.superUserData.city : ""}
            </p>
            <p className="bold">
              {this.props.superUserData ? this.props.superUserData.address : ""}
            </p>

            <br />
            <p className="bold">Ticket interno</p>
            <p>Fecha: {dateToLocalDate(new Date())}hs</p>
            <p>
              Cliente:{" "}
              {`${this.props.selectOrder?.shippingAddress?.name || "Consumidor"} ${this.props.selectOrder?.shippingAddress?.lastName || "Final"}`}
            </p>
          </div>
          <div className="ticket-barcode">
            <Barcode
              value={this.props.selectOrder?.receiptId || Date.now()}
              height={80}
              fontSize={20}
              width={3}
            />
          </div>

          <div className="body-ticket">
            <div className="products">
              {this.props.selectOrder.orderItems
                .filter((item) => item.visible !== false)
                .map((product) => (
                  <div
                    className="products__item"
                    key={product._id || product.uniqueId}
                  >
                    <div>
                      <p>
                        {`${product.description}. (${
                          product.totalQuantity
                        } unid. x ${formatPrice(product.unitPrice)})`}
                      </p>
                    </div>
                    <p className="prix">{formatPrice(product.totalPrice)}</p>
                  </div>
                ))}
            </div>
            <div className="hr-lg" />
            {orderDiscountAmount > 0 && (
              <>
                <div className="products__item">
                  <p>Subtotal</p>
                  <p>{formatPrice(this.props.selectOrder.subTotal)}</p>
                </div>
                <div className="products__item">
                  <p>Descuento ({orderDiscountPercent}%)</p>
                  <p>-{formatPrice(orderDiscountAmount)}</p>
                </div>
              </>
            )}
            <div className="products__item">
              <p className="ticket__total">Total</p>
              <p className="ticket__total">{formatPrice(receiptTotal)}</p>
            </div>
            <div className="hr-lg" />
          </div>
          <div className="footer-ticket">
            <p className="title-footer">
              Muchas gracias
              <br />
              por su compra
            </p>
          </div>
        </div>
      </div>
    );
  }
}
