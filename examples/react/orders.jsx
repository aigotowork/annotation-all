import { useRef, useState } from "react";
import { OrdersLayout } from "./layouts/OrdersLayout.jsx";

const initialOrders = [
  { id: "1042", customer: "山间咖啡", item: "手冲咖啡豆 · 12 袋", total: 1280, status: "pending" },
  { id: "1041", customer: "北岸书店", item: "阅读灯 · 8 台", total: 1920, status: "completed" },
  { id: "1040", customer: "青禾工作室", item: "办公文具套装 · 6 套", total: 468, status: "pending" },
  { id: "1039", customer: "海风花店", item: "包装纸 · 20 卷", total: 360, status: "cancelled" },
];
const statusLabels = { pending: "待处理", completed: "已完成", cancelled: "已取消" };
const currency = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });

export function OrdersPage() {
  const [orders, setOrders] = useState(initialOrders);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [notice, setNotice] = useState("订单操作仅在本页演示，刷新即可恢复。");
  const actionRefs = useRef(new Map());
  const feedbackRef = useRef(null);
  const search = query.trim().toLocaleLowerCase();
  const visibleOrders = orders.filter((order) =>
    (status === "all" || order.status === status)
    && `${order.id} ${order.customer}`.toLocaleLowerCase().includes(search)
  );

  function changeOrderStatus(id, nextStatus) {
    const currentOrder = orders.find((order) => order.id === id);
    if (!currentOrder || currentOrder.status === nextStatus) return;

    setOrders((current) => current.map((order) =>
      order.id === id ? { ...order, status: nextStatus } : order
    ));
    setNotice(`订单 #${id} 状态已更新：${statusLabels[currentOrder.status]} → ${statusLabels[nextStatus]}。`);
    requestAnimationFrame(() => {
      const nextAction = actionRefs.current.get(id);
      (nextAction ?? feedbackRef.current)?.focus();
    });
  }

  function resetExample() {
    setOrders(initialOrders);
    setQuery("");
    setStatus("all");
    setNotice("示例订单和筛选条件已重置。");
  }

  return (
    <OrdersLayout header={<OrdersHeader onReset={resetExample} />} footer={<SourceGuide />}>
      <OrderFilters query={query} status={status} onQueryChange={setQuery} onStatusChange={setStatus} />
      <OrderTable orders={visibleOrders} onStatusChange={changeOrderStatus} actionRefs={actionRefs} />
      <OrderFeedback ref={feedbackRef} count={visibleOrders.length} total={orders.length} notice={notice} />
    </OrdersLayout>
  );
}

function OrdersHeader({ onReset }) {
  return (
    <>
      <div><p className="eyebrow">标注练习 / React 开发模式</p><h1>订单管理</h1></div>
      <button type="button" onClick={onReset}>重置示例</button>
    </>
  );
}

function OrderFilters({ query, status, onQueryChange, onStatusChange }) {
  return (
    <form className="order-filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <label className="order-search">搜索订单
        <input type="search" value={query} placeholder="订单号或客户名称" onChange={(event) => onQueryChange(event.target.value)} />
      </label>
      <label>订单状态
        <select value={status} onChange={(event) => onStatusChange(event.target.value)}>
          <option value="all">全部状态</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </form>
  );
}

function OrderTable({ orders, onStatusChange, actionRefs }) {
  return (
    <div className="order-table-scroll">
      <table>
        <caption className="visually-hidden">近期订单及处理操作</caption>
        <thead><tr><th scope="col">订单 / 商品</th><th scope="col">客户</th><th scope="col">金额</th><th scope="col">状态</th><th scope="col">操作</th></tr></thead>
        <tbody>
          {orders.map((order) => <OrderRow key={order.id} order={order} onStatusChange={onStatusChange} actionRefs={actionRefs} />)}
          {orders.length === 0 ? <tr><td className="empty-orders" colSpan={5}>没有匹配的订单，请调整搜索或状态筛选。</td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}

function OrderRow({ order, onStatusChange, actionRefs }) {
  return (
    <tr data-order-id={order.id}>
      <th scope="row"><span className="order-number">#{order.id}</span><span className="order-item">{order.item}</span></th>
      <td className="order-customer">{order.customer}</td>
      <td className="order-amount">{currency.format(order.total)}</td>
      <td><OrderStatus status={order.status} /></td>
      <td><OrderActions order={order} onStatusChange={onStatusChange} actionRefs={actionRefs} /></td>
    </tr>
  );
}

function OrderStatus({ status }) {
  return <span className={`order-status order-status--${status}`}>{statusLabels[status]}</span>;
}

function OrderActions({ order, onStatusChange, actionRefs }) {
  return (
    <div className="order-actions" role="group" aria-label={`订单 #${order.id} 操作`}>
      {order.status === "pending" ? (
        <>
          <button className="primary-action" type="button" ref={(element) => actionRefs.current.set(order.id, element)} onClick={() => onStatusChange(order.id, "completed")}>完成</button>
          <button type="button" ref={(element) => actionRefs.current.set(order.id, element)} onClick={() => onStatusChange(order.id, "cancelled")}>取消</button>
        </>
      ) : <button type="button" ref={(element) => actionRefs.current.set(order.id, element)} onClick={() => onStatusChange(order.id, "pending")}>重新打开</button>}
    </div>
  );
}

function OrderFeedback({ count, total, notice, ...props }) {
  return (
    <div {...props} className="order-feedback" role="status" aria-live="polite" tabIndex={-1}>
      <span>显示 {count} / {total} 笔订单</span><span>{notice}</span>
    </div>
  );
}

function SourceGuide() {
  return (
    <>
      <p>React 19 · 本地依赖 · JSX 开发来源</p>
      <p>在扩展中选择客户、状态或操作按钮，查看 <code>OrderRow</code>、<code>OrderStatus</code>、<code>OrderActions</code> 的组件路径与源码位置。</p>
      <p>来源：<code>examples/react/orders.jsx</code> · <a href="http://127.0.0.1:4398/">静态 HTML 练习页</a></p>
    </>
  );
}
