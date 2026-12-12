export function OrdersLayout({ header, children, footer }) {
  return (
    <main className="orders-layout">
      <header className="orders-header">{header}</header>
      <section className="orders-workspace" aria-label="订单管理">{children}</section>
      <footer className="orders-footer">{footer}</footer>
    </main>
  );
}
