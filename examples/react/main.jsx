import { createRoot } from "react-dom/client";
import { OrdersPage } from "./orders.jsx";
import "./orders.css";

window.appinfo = {
  schemaVersion: 1,
  appId: "com.annotation-all.example.orders",
  displayName: "Annotation All React 订单示例",
};

createRoot(document.getElementById("root")).render(<OrdersPage />);
