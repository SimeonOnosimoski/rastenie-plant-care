import React from "react";
import ReactDOM from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { StatusBar } from "@capacitor/status-bar";
import App from "./App";
import "./index.css";

// Шумско зелена статусна лента на Android (безбедно прескокнувај во веб).
if (Capacitor.getPlatform() === "android") {
  void StatusBar.setBackgroundColor({ color: "#1F4E3D" }).catch(() => undefined);
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
