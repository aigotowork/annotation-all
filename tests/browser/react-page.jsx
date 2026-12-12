import { useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";

function OrderRow({ order }) {
  const [count, setCount] = useState(order.initial);
  return <button className="order" onClick={() => setCount((previous) => previous + 1)}>{order.label} {count}</button>;
}

function OrderPortal() {
  return createPortal(<OrderRow order={{ label: "Portal order", initial: 3 }} />, document.querySelector("#portal"));
}

function OrderList() {
  return <><OrderRow order={{ label: "First order", initial: 1 }} /><OrderRow order={{ label: "Second order", initial: 5 }} /><OrderPortal /></>;
}

createRoot(document.querySelector("#react-root")).render(<OrderList />);
