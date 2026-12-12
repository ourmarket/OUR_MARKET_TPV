import { ErrorMessage, Field, Form, Formik } from "formik";
import styles from "./login.module.css";
import * as Yup from "yup";
import { useLoginMutation } from "../../api/apiAuth";
import { useDispatch } from "react-redux";
import { setCredentials } from "../../redux/authSlice";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  MdMailOutline,
  MdStorefront,
  MdLockOutline,
  MdVisibility,
  MdVisibilityOff,
} from "react-icons/md";
import ourMarketLogoGold from "../../assets/our-market-logo-gold.svg";

const SignupSchema = Yup.object().shape({
  email: Yup.string().email("Formato invalido").required("*Requerido"),
  password: Yup.string().min(6, "6 caracteres mínimo").required("*Requerido"),
  clientId: Yup.string().required("*Requerido"),
});

export const Login = () => {
  const [login, { isLoading, isError, error }] = useLoginMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const storedEmail = localStorage.getItem("rememberedEmail_tpv");
    const storedClientId = localStorage.getItem("rememberedClientId_tpv");

    if (storedEmail && storedClientId) {
      setRememberMe(true);
    }
  }, []);

  const handleSubmit = async (values) => {
    try {
      const userData = await login({
        email: values.email,
        clientId: values.clientId,
        password: values.password,
      }).unwrap();
      if (userData) {
        dispatch(setCredentials({ ...userData }));

        if (rememberMe) {
          localStorage.setItem("rememberedEmail_tpv", values.email);
          localStorage.setItem("rememberedClientId_tpv", values.clientId);
        } else {
          localStorage.removeItem("rememberedEmail_tpv");
          localStorage.removeItem("rememberedClientId_tpv");
        }

        navigate("/");
      }
    } catch (error) {
      console.log(error);
    }
  };

  return (
    <main className={styles.container}>
      <div className={styles.left}>
        <div className={styles.grid_overlay} aria-hidden="true" />
        <div className={styles.orb_primary} aria-hidden="true" />
        <div className={styles.orb_secondary} aria-hidden="true" />
        <div className={styles.logo_container}>
          <img src={ourMarketLogoGold} alt="Our Market" />
          <div className={styles.logo_divider} />
          <p className={styles.logo_tagline}>Terminal Punto de Venta</p>
        </div>
      </div>
      <div className={styles.right}>
        <div className={styles.form_container}>
          <h2>TPV - Ingresar</h2>
          <Formik
            initialValues={{
              email: rememberMe
                ? localStorage.getItem("rememberedEmail_tpv") || ""
                : "",
              clientId: rememberMe
                ? localStorage.getItem("rememberedClientId_tpv") || ""
                : "",
              password: "",
            }}
            validationSchema={SignupSchema}
            onSubmit={(values, { resetForm }) => {
              handleSubmit(values);
              resetForm();
            }}
          >
            {() => (
              <Form>
                <div className={styles.input__container}>
                  <span className={styles.icon_badge} aria-hidden="true">
                    <MdMailOutline size={20} />
                  </span>
                  <Field
                    type="email"
                    name="email"
                    placeholder="Ingresa tu email"
                  />
                </div>

                <ErrorMessage
                  name="email"
                  component="p"
                  className="form__error"
                />

                <div className={styles.input__container}>
                  <span className={styles.icon_badge} aria-hidden="true">
                    <MdStorefront size={20} />
                  </span>
                  <Field
                    type="text"
                    name="clientId"
                    placeholder="Ingresa el id del cliente"
                  />
                </div>

                <ErrorMessage
                  name="clientId"
                  component="p"
                  className="form__error"
                />

                <div className={styles.input__container}>
                  <span className={styles.icon_badge} aria-hidden="true">
                    <MdLockOutline size={20} />
                  </span>
                  <div className={styles.password_wrapper}>
                    <Field
                      type={showPassword ? "text" : "password"}
                      name="password"
                      placeholder="Ingresa tu contraseña"
                    />
                    <button
                      type="button"
                      className={styles.password_toggle}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Mostrar u ocultar contraseña"
                    >
                      {showPassword ? (
                        <MdVisibilityOff size={18} />
                      ) : (
                        <MdVisibility size={18} />
                      )}
                    </button>
                  </div>
                </div>

                <ErrorMessage
                  name="password"
                  component="p"
                  className="form__error"
                />

                <div className={styles.checkbox}>
                  <input
                    type="checkbox"
                    name="remember"
                    id="remember"
                    checked={rememberMe}
                    onChange={() => setRememberMe(!rememberMe)}
                  />
                  <label htmlFor="remember">Recordar</label>
                </div>

                <button
                  className={`btn-load ${isLoading ? "button--loading" : ""}`}
                  type="submit"
                  disabled={isLoading}
                  style={{ marginTop: "20px" }}
                >
                  <span className="button__text">Enviar</span>
                </button>
                {isError && (
                  <div className={styles.error}>
                    <p>⚠ Error:</p>
                    <p>{error.data?.msg || "Ha ocurrido un error"}</p>
                  </div>
                )}
              </Form>
            )}
          </Formik>
        </div>
      </div>
      <footer>
        <small>
          &copy; {new Date().getFullYear()}, made with ❤ by
          <a href="www.our-market.com.ar">&nbsp;OurMarket&nbsp;</a>
        </small>
      </footer>
    </main>
  );
};
