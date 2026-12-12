const orders = [
  { id: "#20261207-081", destination: "新加坡 · Orchard", status: "待发货" },
  { id: "#20261207-079", destination: "马来西亚 · KLCC", status: "运输中" },
  { id: "#20261206-194", destination: "中国 · 杭州", status: "已完成" },
];

export function SampleHostPage() {
  return <main className="sample-page">
    <header className="sample-header">
      <div><p>运营中心 / 订单管理</p><h1>发布清单</h1></div>
      <button className="sample-primary">创建发布</button>
    </header>
    <section data-component="OrderList" className="sample-card">
      <div className="sample-card-heading"><strong>最近发布</strong><span>共 24 条记录</span></div>
      <div data-component="OrderPortal">
        {orders.map(({ id, destination, status }, index) => <article key={id} data-component="OrderRow" className="sample-row">
          <div><strong>{id}</strong><span>{destination}</span></div>
          <span>更新于今天 10:24</span>
          <span className={`sample-status sample-status-${index}`}>{status}</span>
          <button>查看</button>
        </article>)}
      </div>
      <footer className="sample-footer">已显示 3 条记录 <span>上一页　 1 / 8　 下一页</span></footer>
    </section>
  </main>;
}
