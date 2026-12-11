import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "../pages/LoginPage";
import { HomePage } from "../pages/HomePage";
import { ProductsPage } from "../pages/ProductsPage";
import { CashierPage } from "../pages/CashierPage";
import { StocksPage } from "../pages/StocksPage";
import PersistLogin from "./PersitRouter";
import RequireAuth from "./RequiereAuth";
import { ResumePage } from "../pages/ResumePage";
import { IS_SINGLE_CASHIER_MODE } from "../config/tpvMode";

export const AppRouter = () => {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<PersistLogin />}>
          <Route element={<RequireAuth />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/categoria/:id" element={<ProductsPage />} />
            <Route path="/oferta/:id" element={<StocksPage />} />
            <Route
              path="/caja"
              element={
                IS_SINGLE_CASHIER_MODE ? (
                  <Navigate to="/" replace />
                ) : (
                  <CashierPage />
                )
              }
            />
            <Route path="/caja/resumen" element={<ResumePage />} />
          </Route>
        </Route>
      </Routes>
    </HashRouter>
  );
};
